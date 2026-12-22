import { expect, test } from '@playwright/test';
import { enter, noOverflow, pick, slide, watchErrors } from './helpers';

const SHOTS = process.env.SHOTS;

for (const [label, viewport] of [
  ['desktop', { width: 1440, height: 900 }],
  ['phone-390', { width: 390, height: 844 }],
] as const) {
  const phone = label !== 'desktop';
  test.describe(label, () => {
    test.use({ viewport, hasTouch: phone, isMobile: phone, deviceScaleFactor: SHOTS ? 2 : 1 });

    test('First Life, start to finish', async ({ page }) => {
      const clean = watchErrors(page);
      const shot = async (name: string) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${label}-${name}.png`, scale: 'css' }); };
      const mission = page.getByRole('region', { name: 'Mission' });
      const objective = page.getByTestId('objective');

      await enter(page, 'discovery');
      await page.waitForTimeout(2600);
      await shot('1-system');
      await page.getByRole('button', { name: 'Begin mission' }).click();
      await mission.getByRole('button', { name: 'Create Nova' }).click();
      await expect(objective).toHaveText('Select Nova.');
      await pick(page, 'Nova');
      await expect(objective).toContainText('between 0 and 45°C');
      await expect(page.getByTestId('env-state')).toHaveText('Too hot');
      await expect(page.getByRole('button', { name: 'Add water' })).toBeDisabled();
      await page.waitForTimeout(2200);
      await shot('2-nova-barren');

      await slide(page, 'Orbital distance', 3);
      await expect(page.getByTestId('env-state')).toHaveText('Too cold');
      await expect(mission).toContainText('too cold');
      await slide(page, 'Orbital distance', 1.15);
      await expect(objective).toHaveText('Give Nova its first oceans.');
      await expect(page.getByTestId('env-state')).toHaveText('Potentially habitable');
      await page.waitForTimeout(2300);
      await shot('3-habitable-zone');

      await expect(page.getByRole('button', { name: 'Seed life' })).toBeDisabled();
      await mission.getByRole('button', { name: 'Add water' }).click();
      await expect(objective).toHaveText('Seed life and let it spread.', { timeout: 20_000 });
      await shot('4-oceans');

      await mission.getByRole('button', { name: 'Seed life' }).click();
      await expect(page.getByTestId('env-state')).toHaveText('Life detected');
      if (SHOTS) await page.waitForTimeout(9000);
      await shot('5-life-spreading');
      if (!SHOTS) {
        if (phone) await page.getByRole('button', { name: 'Close inspector' }).click();
        if (phone) await page.getByRole('button', { name: /^Speed 1×/ }).click();
        else await page.getByRole('radio', { name: '3×' }).click();
      }

      const done = page.getByRole('dialog', { name: 'Your world is alive.' });
      await expect(done).toBeVisible({ timeout: 35_000 });
      await page.waitForTimeout(3600);
      await shot('6-complete');
      await done.getByRole('button', { name: 'Create a Bloom world' }).click();
      await expect(page.getByRole('combobox', { name: 'Planet type' })).toHaveValue('bloom');
      await expect(page.getByTestId('env-state')).toHaveText('Thriving ecosystem');
      await page.waitForTimeout(3000);
      await shot('7-bloom');
      // The camera must have flown to the new world, leaving no far-away name label.
      await expect(page.getByRole('button', { name: 'See whole system' })).toBeVisible();
      expect(await page.locator('[data-planet-label]').evaluateAll((els) => els.filter((e) => e.classList.contains('text-star')).map((e) => (e as HTMLElement).style.opacity))).toEqual(['0']);
      await noOverflow(page);
      clean();
    });
  });
}
