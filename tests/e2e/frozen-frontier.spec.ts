import { expect, test } from '@playwright/test';
import { noOverflow, pick, slide, watchErrors } from './helpers';

const SHOTS = process.env.SHOTS;

/** A save from a player who has finished First Life, as older versions wrote it. */
const afterFirstLife = JSON.stringify({
  format: 'little-cosmos', version: 1,
  universe: {
    name: 'The Daydream System', mode: 'discovery',
    planets: [
      { id: 'ember', name: 'Ember', type: 'rocky', radius: 0.62, distance: 0.46, color: '#c2602f', seed: 77, phase: 2.2 },
      { id: 'nova', name: 'Nova', type: 'rocky', radius: 0.92, distance: 1.02, color: '#a9684c', atmosphere: 0.45, water: 0.6, waterTarget: 0.6, life: 1, lifeSeeded: true, stability: 1, seed: 412, phase: 0.9 },
      { id: 'solace', name: 'Solace', type: 'gas', radius: 1.95, distance: 2.45, rings: true, moons: 2, seed: 19, phase: 5.35 },
    ],
  },
  missions: {
    progress: { missionId: 'first-life', status: 'complete', planetId: 'nova', flags: ['select'] },
    completed: ['first-life'], unlocked: ['rocky', 'ocean', 'gas', 'ice', 'bloom'], discoveries: ['first-life', 'world-maker'],
  },
});

for (const [label, viewport] of [
  ['desktop', { width: 1440, height: 900 }],
  ['phone-390', { width: 390, height: 844 }],
  ['phone-320', { width: 320, height: 568 }],
] as const) {
  const phone = label !== 'desktop';
  test.describe(label, () => {
    test.use({ viewport, hasTouch: phone, isMobile: phone, deviceScaleFactor: SHOTS ? 2 : 1 });

    test('The Frozen Frontier, start to finish', async ({ page }) => {
      const clean = watchErrors(page);
      const shot = async (name: string) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/ff-${label}-${name}.png`, scale: 'css' }); };
      const mission = page.getByRole('region', { name: 'Mission' });
      const objective = page.getByTestId('objective');
      const state = page.getByTestId('env-state');

      await page.addInitScript((save) => {
        if (!localStorage.getItem('little-cosmos:save:autosave')) localStorage.setItem('little-cosmos:save:autosave', save);
      }, afterFirstLife);
      await page.goto('/');
      await page.getByRole('button', { name: /^Return to/ }).click();
      await expect(mission).toContainText('The Frozen Frontier');
      await page.waitForTimeout(2400);
      await shot('1-offer');
      await mission.getByRole('button', { name: 'Begin mission' }).click();
      await mission.getByRole('button', { name: 'Find Eira' }).click();
      await expect(objective).toHaveText('Select Eira.');
      await page.waitForTimeout(1200);
      await pick(page, 'Eira');
      await expect(state).toHaveText('Frozen');
      await expect(objective).toContainText('between 1.45 and 1.65 AU');
      await page.waitForTimeout(2400);
      await shot('2-eira-frozen');

      // Straight into the warm zone is not the answer.
      await slide(page, 'Orbital distance', 1.1);
      await expect(mission).toContainText('Too close');
      if (SHOTS) await page.waitForTimeout(3000);
      await shot('2b-goal');
      await slide(page, 'Orbital distance', 1.55);
      await expect(objective).toContainText('Round out');
      await page.waitForTimeout(1800);
      await shot('3-round-orbit');
      await slide(page, 'Eccentricity', 0.04);
      await expect(objective).toHaveText('Warm Eira above 0°C.');
      await expect(state).toHaveText('Frozen');
      await page.waitForTimeout(1500);
      await shot('4-frontier');

      await expect(page.getByRole('button', { name: 'Seed life' })).toBeDisabled();
      await mission.getByRole('button', { name: 'Thicken air' }).click();
      await expect(mission).toContainText('and rising');
      await expect(mission.getByRole('progressbar')).toBeVisible();
      await expect(objective).toHaveText('Seed life and let it spread.', { timeout: 25_000 });
      await page.waitForTimeout(1200);
      await shot('5-thawed');

      await mission.getByRole('button', { name: 'Seed life' }).click();
      await expect(state).toHaveText('Life detected');
      if (SHOTS) await page.waitForTimeout(8000);
      await shot('6-life');
      if (phone) await page.getByRole('button', { name: 'Close inspector' }).click();
      if (phone) await page.getByRole('button', { name: /^Speed 1×/ }).click();
      else await page.getByRole('radio', { name: '3×' }).click();

      const done = page.getByRole('dialog', { name: 'The frontier is awake.' });
      await expect(done).toBeVisible({ timeout: 35_000 });
      await page.waitForTimeout(3600);
      await noOverflow(page);
      await shot('7-complete');
      await done.getByRole('button', { name: 'Create an Aurora world' }).click();
      await expect(page.getByRole('combobox', { name: 'Planet type' })).toHaveValue('aurora');
      await expect(state).toHaveText('Thriving ecosystem');
      await page.waitForTimeout(3000);
      await shot('8-aurora');
      await noOverflow(page);
      clean();
    });
  });
}
