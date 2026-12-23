import { expect, test, type Page } from '@playwright/test';
import { noOverflow, smallControls, watchErrors } from './helpers';

const SHOTS = process.env.SHOTS;

const world = (id: string, name: string, type: string, distance: number, phase: number, more: object = {}) =>
  ({ id, name, type, radius: 0.85, distance, color: '#dcbf95', moons: 0, seed: 238, phase, ...more });
const alive = { atmosphere: 0.45, water: 0.6, waterTarget: 0.6, life: 1, lifeSeeded: true, lights: 0.8, stability: 1 };
const maris = world('maris', 'Maris', 'ocean', 1.08, 0.75, { ...alive, color: '#8a9a5e', moons: 1 });
const nova = world('nova', 'Nova', 'rocky', 1.36, 3.6, { ...alive, seed: 77, color: '#c98f5a' });
const ember = world('ember', 'Ember', 'rocky', 0.5, 2.2, { color: '#b0643c' });
const EARLIER = ['first-life', 'frozen-frontier', 'ring-maker', 'ocean-of-life', 'two-moons', 'stable-system'];
/** A save from a player who has finished every mission before this one, as older versions wrote it. */
const saved = (mode: 'free' | 'discovery', planets: object[], completed = EARLIER, universe: object = {}) => JSON.stringify({
  format: 'little-cosmos', version: 1,
  universe: { name: 'The Daydream System', mode, planets, ...universe },
  missions: {
    progress: { missionId: completed.at(-1), status: 'complete', planetId: null, flags: [] },
    completed, unlocked: ['bloom', 'aurora', 'pearl', 'lantern', 'crystal'], discoveries: [...completed, 'world-maker', 'moonrise', 'first-light', 'not-alone'],
  },
});
const open = async (page: Page, save: string) => {
  await page.addInitScript((s) => {
    if (!localStorage.getItem('little-cosmos:save:autosave')) localStorage.setItem('little-cosmos:save:autosave', s);
  }, save);
  await page.goto('/');
  await page.getByRole('button', { name: /^Return to/ }).click();
};
const mission = (page: Page) => page.getByRole('region', { name: 'Mission' });
const objective = (page: Page) => page.getByTestId('objective');
const hud = (page: Page) => page.locator('[data-layout]');

/** Starts the next part of the star's life, and watches it to the end. */
async function grow(page: Page, button: string, seconds: number, during?: () => Promise<void>) {
  await mission(page).getByRole('button', { name: button }).click();
  await expect(hud(page)).toHaveAttribute('inert', '');
  await during?.();
  await expect(hud(page)).not.toHaveAttribute('inert', '', { timeout: (seconds + 8) * 1000 });
}

/** Drags a world to a point that is this many times as far from the star, or on to the star itself. */
async function carry(page: Page, name: string, times: number, touch: boolean) {
  const grip = page.locator(`[data-carry="${name}"]`);
  await expect(grip).toBeVisible();
  await page.waitForTimeout(1600); // the view has come to rest
  const at = await grip.evaluate((el: HTMLElement) => ({ x: Number(el.dataset.x), y: Number(el.dataset.y) }));
  const star = await grip.evaluate((el: HTMLElement) => { const [x, y] = el.dataset.star!.split(',').map(Number); return { x: x!, y: y! }; });
  const { width, height } = page.viewportSize()!;
  // As far as the screen goes, and no further.
  const share = Math.min(1, ...([['x', width], ['y', height]] as const).map(([k, most]) => {
    const step = (at[k] - star[k]) * (times - 1);
    return step > 0 ? (most - 8 - at[k]) / step : step < 0 ? (at[k] - 8) / -step : 1;
  }));
  const to = { x: at.x + (at.x - star.x) * (times - 1) * share, y: at.y + (at.y - star.y) * (times - 1) * share };
  const cdp = touch ? await page.context().newCDPSession(page) : null;
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', p?: { x: number; y: number }) =>
    cdp!.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [p] : [] });
  if (cdp) await send('touchStart', at);
  else { await page.mouse.move(at.x, at.y); await page.mouse.down(); }
  for (let i = 1; i <= 12; i++) {
    const p = { x: at.x + ((to.x - at.x) * i) / 12, y: at.y + ((to.y - at.y) * i) / 12 };
    if (cdp) await send('touchMove', p);
    else await page.mouse.move(p.x, p.y);
    await page.waitForTimeout(30);
  }
  await page.waitForTimeout(200);
  if (cdp) await send('touchEnd');
  else await page.mouse.up();
  await expect(grip).toHaveCount(0);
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

    test('The Red Giant, start to finish', async ({ page }) => {
      test.setTimeout(150_000);
      const clean = watchErrors(page);
      const shot = async (name: string) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/rg-${label}-${name}.png`, scale: 'css' }); };
      const fits = async () => { await noOverflow(page); expect(await smallControls(page)).toEqual([]); };

      await open(page, saved('discovery', [ember, maris, nova]));
      await expect(mission(page)).toContainText('The Red Giant');
      await mission(page).getByRole('button', { name: 'Begin mission' }).click();
      await expect(objective(page)).toHaveText('Let the star grow old.');
      await page.waitForTimeout(1500);
      await shot('1-young');
      await fits();

      await grow(page, 'Let it grow old', 9);
      await expect(objective(page)).toHaveText('The warm zone has moved. Carry Maris and Nova out to it.');
      await expect(page.locator('[data-carry]')).toHaveCount(2);
      await page.waitForTimeout(1500);
      await shot('2-amber');
      await fits();
      await carry(page, 'Maris', 5, phone);
      await expect(objective(page)).toHaveText('The warm zone has moved. Carry Nova out to it.');
      await carry(page, 'Nova', 5, phone);

      await expect(objective(page)).toHaveText('The star isn’t finished. Let it swell again.');
      await grow(page, 'Let it swell', 9);
      await page.waitForTimeout(1500);
      await shot('3-red');
      await fits();
      await carry(page, 'Maris', 5, phone);
      await mission(page).getByRole('button', { name: 'Carry Nova' }).click();

      await expect(objective(page)).toHaveText('Everyone is safe. Let the star breathe out.');
      await grow(page, 'Let it breathe out', 26, async () => {
        await page.waitForTimeout(13_500);
        await shot('4-cloud');
        await expect(page.getByRole('dialog')).toHaveCount(0);
      });
      await expect(objective(page)).toHaveText('Bring Maris and Nova in close to the little white star.');
      await page.waitForTimeout(1500);
      await shot('5-far');
      await fits();
      await carry(page, 'Maris', 0.02, phone);
      await carry(page, 'Nova', 0.02, phone);

      const done = page.getByRole('dialog', { name: 'Life carries on.' });
      await expect(done).toBeVisible({ timeout: 9000 });
      await page.waitForTimeout(4500);
      await shot('6-complete');
      await fits();
      await done.getByRole('button', { name: 'Violet' }).click();
      await expect(done.getByRole('button', { name: 'Violet' })).toHaveAttribute('aria-pressed', 'true');
      await done.getByRole('button', { name: 'Continue in Free Play' }).click();
      await page.waitForTimeout(2500);
      await shot('7-free');
      await fits();

      // Everything is still there after closing the game: the star, the sky, and everyone alive.
      await page.reload();
      const kept = await page.evaluate(() => JSON.parse(localStorage.getItem('little-cosmos:save:autosave')!));
      expect(kept.universe.star.type).toBe('white-dwarf');
      expect(kept.universe.sky).toEqual({ tint: 'violet', cloud: true });
      for (const p of kept.universe.planets) if (p.id !== 'ember') { expect(p.life).toBe(1); expect(p.distance).toBeCloseTo(0.48, 2); }
      expect(kept.missions.completed).toContain('red-giant');
      clean();
    });
  });
}

test('with the keyboard alone, skipping ahead; and the system can be put back as it was', async ({ page }) => {
  test.setTimeout(90_000);
  const clean = watchErrors(page);
  const press = async (name: string | RegExp) => { await mission(page).getByRole('button', { name }).focus(); await page.keyboard.press('Enter'); };
  const skip = async () => {
    await expect(hud(page)).toHaveAttribute('inert', '');
    await page.waitForTimeout(1500);
    await page.keyboard.press('Escape'); // too soon to count
    await page.waitForTimeout(300);
    await expect(hud(page)).toHaveAttribute('inert', '');
    await page.waitForTimeout(4200);
    await page.keyboard.press('Escape');
    await expect(hud(page)).not.toHaveAttribute('inert', '');
  };
  await open(page, saved('discovery', [ember]));
  await press('Begin mission');
  await press('Find one'); // nobody is alive yet
  await expect(objective(page)).toHaveText('Let the star grow old.');
  for (const [age, after] of [['Let it grow old', 'The star isn’t finished. Let it swell again.'], ['Let it swell', 'Everyone is safe. Let the star breathe out.']] as const) {
    await press(age);
    await skip();
    await press('Carry Kiri');
    await expect(objective(page)).toHaveText(after);
  }
  await press('Let it breathe out');
  await skip();
  await press('Carry Kiri');
  const done = page.getByRole('dialog', { name: 'Life carries on.' });
  await expect(done).toBeVisible({ timeout: 9000 });
  await page.waitForTimeout(500);
  await page.keyboard.press('Escape');
  await expect(done).toHaveCount(0);

  await page.getByRole('button', { name: 'Load' }).click();
  await page.getByRole('button', { name: 'Restore' }).last().click();
  await page.keyboard.press('Escape');
  await page.waitForTimeout(1500);
  const now = await page.evaluate(() => JSON.parse(localStorage.getItem('little-cosmos:save:autosave')!));
  expect(now.universe.star.type).toBe('yellow');
  expect(now.universe.sky.cloud).toBe(false);
  expect(now.missions.completed).toContain('red-giant');
  // The colours of the sky are still theirs to choose.
  await page.getByRole('button', { name: /^Select the star/ }).click();
  await page.getByRole('region', { name: 'Night sky' }).getByRole('button', { name: 'Emerald' }).click();
  await page.waitForTimeout(1500);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/rg-star-panel.png` });
  await noOverflow(page);
  clean();
});

test('a different star is swapped for one like our Sun first, and nobody feels it', async ({ page }) => {
  const clean = watchErrors(page);
  await open(page, saved('discovery', [ember, { ...maris, distance: 0.45 }], EARLIER, { star: { type: 'white-dwarf', size: 0.01 } }));
  await mission(page).getByRole('button', { name: 'Begin mission' }).click();
  await expect(objective(page)).toHaveText('Begin with a star like our Sun.');
  await mission(page).getByRole('button', { name: 'Change the star' }).click();
  await expect(objective(page)).toHaveText('Let the star grow old.');
  await page.waitForTimeout(1500);
  const now = await page.evaluate(() => JSON.parse(localStorage.getItem('little-cosmos:save:autosave')!));
  expect(now.universe.star.type).toBe('yellow');
  expect(now.universe.planets.find((p: { id: string }) => p.id === 'maris').distance).toBeCloseTo(1.125, 2);
  clean();
});

test.describe('with reduced motion, in Light mode', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } });
  test('the cloud still comes, without rushing past', async ({ page }) => {
    test.setTimeout(90_000);
    const clean = watchErrors(page);
    await page.addInitScript(() => localStorage.setItem('little-cosmos:settings', JSON.stringify({ state: { quality: 'low' }, version: 0 })));
    const old = JSON.parse(saved('discovery', [{ ...maris, distance: 26 }, { ...nova, distance: 28 }], EARLIER, { star: { type: 'red-giant', size: 90 } }));
    old.missions.progress = { missionId: 'red-giant', status: 'active', planetId: null, flags: ['kept', 'ready', 'amber', 'out', 'red', 'further'] };
    await open(page, JSON.stringify(old));
    await grow(page, 'Let it breathe out', 26, async () => {
      for (const at of [8, 13, 17]) { await page.waitForTimeout(at === 8 ? 8000 : at === 13 ? 5000 : 4000); if (SHOTS) await page.screenshot({ path: `${SHOTS}/rg-calm-${at}.png` }); }
    });
    await expect(objective(page)).toContainText('little white star');
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/rg-calm-after.png` });
    clean();
  });
});
