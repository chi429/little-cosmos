import { expect, test, type Page } from '@playwright/test';
import { noOverflow, smallControls, watchErrors } from './helpers';

const SHOTS = process.env.SHOTS;

const EARLIER = ['first-life', 'frozen-frontier', 'ring-maker', 'ocean-of-life', 'two-moons', 'stable-system', 'red-giant'];
const maris = { id: 'maris', name: 'Maris', type: 'ocean', radius: 0.85, distance: 1.08, color: '#8a9a5e', moons: 1, seed: 238, phase: 0.75, atmosphere: 0.45, water: 0.6, waterTarget: 0.6, life: 1, lifeSeeded: true, lights: 0.8, stability: 1 };
const crumb = { id: 'crumb', name: 'Crumb', type: 'rocky', radius: 0.32, distance: 6.4, eccentricity: 0, orbitSpeed: 2, color: '#9b8672', atmosphere: 0, moons: 0, land: { kind: 'craters', height: 1.2, detail: 1, shuffle: 0 }, seed: 733, phase: 2.9 };
const vesper = { id: 'vesper', name: 'Vesper', type: 'ocean', radius: 0.92, distance: 11, eccentricity: 0, orbitSpeed: 2, color: '#9a9484', atmosphere: 0.45, land: { kind: 'islands', height: 0.8, detail: 1, shuffle: 0 }, water: 0.78, waterTarget: 0.78, seed: 316, phase: 0.6 };

const file = (universe: object, progress: object, completed = EARLIER) => JSON.stringify({
  format: 'little-cosmos', version: 1, universe,
  missions: { progress, completed, unlocked: ['bloom', 'aurora', 'pearl', 'lantern', 'crystal'], discoveries: [...completed, 'world-maker', 'moonrise', 'first-light', 'not-alone'] },
});
const HOME = { name: 'The Daydream System', mode: 'discovery', planets: [maris] };
/** Somebody who has just finished The Red Giant. */
const before = file(HOME, { missionId: 'red-giant', status: 'complete', planetId: null, flags: [] });

const FLAGS = ['pair', 'swell', 'gone', 'found', 'pictured'] as const;
/** The story, as far as this. */
const upTo = (last: (typeof FLAGS)[number], planets: object[] = [crumb, vesper]) => {
  const flags = FLAGS.slice(0, FLAGS.indexOf(last) + 1);
  const giant = last === 'pair' ? { type: 'blue-giant', size: 8, warmth: 10 } : last === 'swell' ? { type: 'red-giant', size: 600, warmth: 10 } : { type: 'black-hole', size: 1 };
  return file({ name: 'The Vanishing Star', mode: 'discovery', star: { ...giant, others: [{ type: 'yellow', size: 1 }], vanishing: true }, planets },
    { missionId: 'vanishing-star', status: 'active', planetId: 'crumb', flags });
};
const own = file(HOME, { missionId: 'vanishing-star', status: 'active', planetId: null, flags: [] });

const open = async (page: Page, autosave: string, waiting?: string) => {
  await page.addInitScript(([a, o]) => {
    if (localStorage.getItem('little-cosmos:save:autosave')) return;
    localStorage.setItem('little-cosmos:save:autosave', a!);
    if (o) localStorage.setItem('little-cosmos:save:own', o);
  }, [autosave, waiting]);
  await page.goto('/');
  await page.getByRole('button', { name: /^Return to/ }).click();
};
const mission = (page: Page) => page.getByRole('region', { name: 'Mission' });
const press = (page: Page, name: string) => mission(page).getByRole('button', { name }).click();
const objective = (page: Page) => page.getByTestId('objective');
const hud = (page: Page) => page.locator('[data-layout]');
const over = (page: Page, seconds: number) => expect(hud(page)).not.toHaveAttribute('inert', '', { timeout: (seconds + 12) * 1000 });
const shutter = (page: Page) => page.getByRole('button', { name: 'Take the picture' });
const done = (page: Page) => page.getByRole('dialog', { name: 'It was there all along.' });

for (const [label, viewport] of [
  ['desktop', { width: 1440, height: 900 }],
  ['phone-390', { width: 390, height: 844 }],
] as const) {
  const phone = label.startsWith('phone');
  test.describe(label, () => {
    test.use({ viewport, hasTouch: phone, isMobile: phone, deviceScaleFactor: SHOTS ? 2 : 1 });

    test('The Vanishing Star, start to finish', async ({ page }) => {
      test.setTimeout(170_000);
      const clean = watchErrors(page);
      const shot = async (name: string) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/vs-${label}-${name}.png`, scale: 'css' }); };

      await open(page, before);
      await expect(mission(page)).toContainText('The Vanishing Star');
      await press(page, 'Begin mission');
      await expect(page.getByRole('button', { name: /^Select Maris/ })).toBeVisible(); // still at home
      await press(page, 'Go there');
      await expect(objective(page)).toHaveText('Let the giant grow old.');
      await expect(page.getByRole('button', { name: 'Select star 1, Blue giant' })).toBeVisible();
      await page.waitForTimeout(1500);
      await shot('1-pair');

      await press(page, 'Let it grow old');
      await expect(hud(page)).toHaveAttribute('inert', '');
      await over(page, 12);
      await expect(objective(page)).toHaveText('It is as large as it will ever be. Watch it go.');
      await shot('2-red');

      await press(page, 'Watch it go');
      await expect(hud(page)).toHaveAttribute('inert', '');
      await over(page, 28);
      await expect(objective(page)).toHaveText('Something is still there. Find it.');
      // Nothing on the screen names it, or gives it away.
      await expect(page.getByRole('button', { name: 'Select star 1, Gone out' })).toBeVisible();
      await expect(page.getByText('Black hole')).toHaveCount(0);
      await page.waitForTimeout(1500);
      await shot('3-gone');

      await press(page, 'Look there');
      await expect(objective(page)).toHaveText('Take a picture of something you can’t see.');
      await expect(page.getByText('Black hole').first()).toBeVisible();
      await page.waitForTimeout(3000);
      await shot('4-found');

      await press(page, 'Open the camera');
      await expect(page.getByText('Bent starlight').first()).toBeVisible();
      await shutter(page).click();
      await expect(objective(page)).toHaveText('Give it Crumb.', { timeout: 12_000 });

      if (phone) await press(page, 'Adjust orbit');
      await press(page, 'Give it Crumb');
      await expect(objective(page)).toHaveText('Stay and watch Crumb.');
      await page.waitForTimeout(6000);
      await shot('5-giving');
      await expect(done(page)).toBeVisible({ timeout: 60_000 });
      await expect(page.getByRole('button', { name: /^Select Crumb/ })).toHaveCount(0);
      await page.waitForTimeout(4000);
      await shot('6-complete');
      await noOverflow(page);

      await done(page).getByRole('button', { name: 'Back to The Daydream System' }).click();
      await expect(page.getByRole('button', { name: /^Select Maris/ })).toBeVisible();
      await expect(mission(page)).toContainText('First Footprints');
      clean();
    });
  });
}

for (const [label, viewport] of [
  ['tablet', { width: 1024, height: 768 }],
  ['phone-320', { width: 320, height: 568 }],
  ['phone on its side', { width: 740, height: 360 }],
] as const) {
  const phone = label.startsWith('phone');
  test.describe(label, () => {
    test.use({ viewport, hasTouch: phone, isMobile: phone, deviceScaleFactor: SHOTS ? 2 : 1 });
    for (const last of FLAGS) {
      test(`fits after ${last}`, async ({ page }) => {
        const clean = watchErrors(page);
        await open(page, upTo(last), own);
        await expect(objective(page)).toBeVisible();
        await page.waitForTimeout(1500);
        await noOverflow(page);
        expect(await smallControls(page)).toEqual([]);
        if (last === 'gone') {
          await press(page, 'Look there');
          await page.waitForTimeout(2500);
          await noOverflow(page);
          expect(await smallControls(page)).toEqual([]);
        }
        if (SHOTS) await page.screenshot({ path: `${SHOTS}/vs-${label}-${last}.png`, scale: 'css' });
        clean();
      });
    }
  });
}

test.describe('without any help', () => {
  test.use({ viewport: { width: 1440, height: 900 } });
  test('what is left of it can be found by tapping the empty middle', async ({ page }) => {
    const clean = watchErrors(page);
    await open(page, upTo('gone'), own);
    await expect(objective(page)).toHaveText('Something is still there. Find it.');
    await page.waitForTimeout(3500);
    // The view is centred on it, in the room that the mission leaves on its right.
    await page.mouse.click(815, 437);
    await expect(objective(page)).toHaveText('Take a picture of something you can’t see.');
    clean();
  });
});

test('it can be skipped, and played without a mouse or much movement', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const clean = watchErrors(page);
  await open(page, upTo('swell'), own);
  await mission(page).getByRole('button', { name: 'Watch it go' }).press('Enter');
  await expect(hud(page)).toHaveAttribute('inert', '');
  await page.waitForTimeout(6000);
  await page.keyboard.press('Escape');
  await over(page, 0);
  await expect(objective(page)).toHaveText('Something is still there. Find it.');
  await mission(page).getByRole('button', { name: 'Look there' }).press('Enter');
  await expect(objective(page)).toHaveText('Take a picture of something you can’t see.');
  clean();
});

test('their own system waits under Load until they go back to it', async ({ page }) => {
  const clean = watchErrors(page);
  await open(page, before);
  await press(page, 'Begin mission');
  await press(page, 'Go there');
  await expect(objective(page)).toHaveText('Let the giant grow old.');
  await page.waitForTimeout(3000); // saved by itself
  await page.reload();
  await page.getByRole('button', { name: 'Return to The Vanishing Star' }).click();
  await page.getByRole('button', { name: 'Load', exact: true }).click();
  const load = page.getByRole('dialog', { name: 'Load a universe' });
  await expect(load).toContainText('Your own system');
  await expect(load).toContainText('The Daydream System');
  await load.getByRole('button', { name: 'Go back' }).click();
  await expect(page.getByRole('button', { name: /^Select Maris/ })).toBeVisible();
  await expect(objective(page)).toHaveText('Go and meet a giant star.');
  await page.getByRole('button', { name: 'Load', exact: true }).click();
  await expect(load).not.toContainText('Your own system');
  clean();
});
