import { expect, test, type Page } from '@playwright/test';
import { locate, noOverflow, pick, slide, smallControls, watchErrors } from './helpers';

const SHOTS = process.env.SHOTS;

const maris = { id: 'maris', name: 'Maris', type: 'ocean', radius: 0.98, distance: 1.5, color: '#8a9a5e', atmosphere: 0.45, water: 0.7, waterTarget: 0.7, seed: 238, phase: 0.75 };
/** A save from a player who has finished the first three missions, as older versions wrote it. */
const afterRings = JSON.stringify({
  format: 'little-cosmos', version: 1,
  universe: { name: 'The Daydream System', mode: 'discovery', planets: [maris] },
  missions: {
    progress: { missionId: 'ring-maker', status: 'complete', planetId: null, flags: [] },
    completed: ['first-life', 'frozen-frontier', 'ring-maker'], unlocked: ['bloom', 'aurora', 'pearl'],
    discoveries: ['first-life', 'frozen-frontier', 'ring-maker', 'world-maker', 'moonrise'],
  },
});
const open = async (page: Page, save: string) => {
  await page.addInitScript((s) => {
    if (!localStorage.getItem('little-cosmos:save:autosave')) localStorage.setItem('little-cosmos:save:autosave', s);
  }, save);
  await page.goto('/');
  await page.getByRole('button', { name: /^Return to/ }).click();
};

/** Moves across a world in loose loops, with a finger or a mouse, until the task moves on. */
async function draw(page: Page, name: string, phone: boolean, done: () => Promise<boolean>) {
  const cdp = phone ? await page.context().newCDPSession(page) : null;
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', at?: { x: number; y: number }) =>
    cdp!.send('Input.dispatchTouchEvent', { type, touchPoints: at ? [at] : [] });
  const reach = phone ? 70 : 150;
  let strokes = 0;
  while (strokes < 12 && !(await done())) {
    const { x, y } = await locate(page, name);
    const at = (i: number) => ({ x: x + reach * Math.sin(i / 7 + strokes), y: y + reach * 0.7 * Math.cos(i / 5 + strokes) });
    if (cdp) await touch('touchStart', at(0));
    for (let i = 1; i <= 36; i++) {
      if (cdp) await touch('touchMove', at(i));
      else await page.mouse.move(at(i).x, at(i).y);
      await page.waitForTimeout(16);
    }
    if (cdp) await touch('touchEnd');
    strokes++;
  }
  return strokes;
}

for (const [label, viewport] of [
  ['desktop', { width: 1440, height: 900 }],
  ['tablet', { width: 1024, height: 768 }],
  ['phone-390', { width: 390, height: 844 }],
  ['phone-320', { width: 320, height: 568 }],
] as const) {
  const phone = label.startsWith('phone');
  test.describe(label, () => {
    test.use({ viewport, hasTouch: phone, isMobile: phone, deviceScaleFactor: SHOTS ? 2 : 1 });

    test('Ocean of Life, start to finish', async ({ page }) => {
      const clean = watchErrors(page);
      const shot = async (name: string) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/ol-${label}-${name}.png`, scale: 'css' }); };
      const mission = page.getByRole('region', { name: 'Mission' });
      const objective = page.getByTestId('objective');
      const hud = page.locator('[data-layout]');

      await open(page, afterRings);
      await expect(mission).toContainText('Ocean of Life');
      await mission.getByRole('button', { name: 'Begin mission' }).click();
      await mission.getByRole('button', { name: 'Find Naia' }).click();
      await expect(objective).toHaveText('Select Naia.');
      await mission.getByRole('button', { name: 'Show me Naia' }).click();
      await expect(objective).toHaveText('Raise the sea until only islands are left.');
      await expect(page.getByRole('slider', { name: 'Water', exact: true })).toBeVisible();
      await page.waitForTimeout(1500);
      await shot('1-shallow');
      await noOverflow(page);
      expect(await smallControls(page)).toEqual([]);

      await slide(page, 'Water', 1);
      await expect(mission).toContainText('A little too deep');
      await slide(page, 'Water', 0.86);
      await expect(objective).toHaveText('Seed life in the sea.');
      await page.waitForTimeout(700);
      await shot('2-islands');
      await mission.getByRole('button', { name: 'Seed life' }).click();
      await expect(objective).toHaveText('Wait for the first light.');
      await expect(mission.getByRole('progressbar')).toBeVisible();
      if (phone) await page.getByRole('button', { name: 'Close inspector' }).click();
      if (label === 'desktop') await page.getByRole('radio', { name: '8×' }).click();
      else for (const speed of ['1×', '3×']) await page.getByRole('button', { name: new RegExp(`^Speed ${speed}`) }).click();
      await page.waitForTimeout(1500);
      await shot('3-waiting');

      // Reaching the clock on a phone means stepping back, so there the lights wait to be visited.
      if (phone) await mission.getByRole('button', { name: 'Show the night side' }).click({ timeout: 20_000 });
      // The panels step aside, and nothing is announced until the lanterns are lit.
      await expect(hud).toHaveAttribute('inert', '', { timeout: 20_000 });
      await page.waitForTimeout(7000);
      await shot('4-first-lights');
      if (!phone) await expect(page.getByText('First light', { exact: true })).toHaveCount(0);
      await expect(hud).not.toHaveAttribute('inert', '', { timeout: 12_000 });
      await expect(objective).toHaveText('Draw on the glowing sea.');
      if (!phone) await expect(page.getByText('First light', { exact: true })).toBeVisible();
      await page.waitForTimeout(1500);
      await noOverflow(page);

      const done = page.getByRole('dialog', { name: 'Somebody left a light on.' });
      const strokes = await draw(page, 'Naia', phone, () => done.isVisible());
      await shot('5-drawing');
      expect(strokes).toBeLessThan(8);
      await expect(done).toBeVisible({ timeout: 4000 });
      await page.waitForTimeout(1500);
      await noOverflow(page);
      await shot('6-complete');
      await done.getByRole('button', { name: 'Create a Lantern world' }).click();
      await expect(page.getByRole('combobox', { name: 'Planet type' })).toHaveValue('lantern');
      await page.getByRole('button', { name: 'See its night side' }).click();
      if (SHOTS) await page.waitForTimeout(3500);
      await shot('7-lantern');
      await noOverflow(page);

      // Naia is still lit next time, without the moment playing again.
      await page.waitForTimeout(1500);
      await page.reload();
      await page.getByRole('button', { name: /^Return to/ }).click();
      await pick(page, 'Naia');
      await page.waitForTimeout(1500);
      await expect(hud).not.toHaveAttribute('inert', '');
      await expect(page.getByRole('button', { name: 'See its night side' })).toBeVisible();
      clean();
    });
  });
}

/** Maris, alive and a moment away from its first light. */
const nearlyLit = JSON.stringify({
  format: 'little-cosmos', version: 1,
  universe: {
    name: 'T', mode: 'free',
    planets: [{ ...maris, distance: 1.22, life: 1, lifeSeeded: true, stability: 1, lights: 0.045 }, { id: 'ember', name: 'Ember', type: 'rocky', radius: 0.6, distance: 0.5, seed: 7 }],
  },
});

test('lights that come on while you are elsewhere wait for you, and Escape skips the moment', async ({ page }) => {
  const clean = watchErrors(page);
  const hud = page.locator('[data-layout]');
  await open(page, nearlyLit);
  await pick(page, 'Ember');
  await expect(page.getByText('First lights on Maris')).toBeVisible({ timeout: 8000 });
  await page.waitForTimeout(1500);
  await expect(hud).not.toHaveAttribute('inert', '');
  await pick(page, 'Maris');
  await expect(hud).toHaveAttribute('inert', '', { timeout: 6000 });
  await page.waitForTimeout(7200);
  await page.keyboard.press('Escape');
  await expect(hud).not.toHaveAttribute('inert', '', { timeout: 1500 });
  await expect(page.getByRole('button', { name: 'See its day side' })).toBeVisible();
  clean();
});

test.describe('with reduced motion', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } });
  test('the first lights still come on, without the camera gliding', async ({ page }) => {
    const clean = watchErrors(page);
    const hud = page.locator('[data-layout]');
    await open(page, nearlyLit);
    await pick(page, 'Maris');
    await expect(hud).toHaveAttribute('inert', '', { timeout: 8000 });
    await page.waitForTimeout(400);
    const from = await locate(page, 'Maris');
    await page.waitForTimeout(3000);
    const to = await locate(page, 'Maris');
    expect(Math.hypot(to.x - from.x, to.y - from.y)).toBeLessThan(12);
    await expect(hud).not.toHaveAttribute('inert', '', { timeout: 14_000 });
    clean();
  });
});

test('the world list still has room beside an open panel on a tablet', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await open(page, nearlyLit);
  await pick(page, 'Maris');
  await expect(page.getByRole('button', { name: 'Close inspector' })).toBeVisible();
  const list = await page.getByRole('navigation', { name: 'Planets' }).locator('ul').boundingBox();
  expect(list!.width).toBeGreaterThan(150);
});
