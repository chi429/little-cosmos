import { expect, test, type Page } from '@playwright/test';
import { locate, noOverflow, pick, slideDistance, smallControls, watchErrors } from './helpers';

const world = (name: string, type: string, distance: number, phase: number) =>
  ({ id: name.toLowerCase(), name, type, distance, phase, eccentricity: 0, seed: 7 });
/** The planets round our own Sun, all in a line to one side of it. */
const OURS = [
  world('Mercury', 'rocky', 0.39, 0), world('Venus', 'rocky', 0.72, 0), world('Earth', 'ocean', 1, 0), world('Mars', 'rocky', 1.52, 0),
  world('Jupiter', 'gas', 5.2, 0), world('Saturn', 'super-saturn', 9.58, 0), world('Uranus', 'ice-giant', 19.2, 0), world('Neptune', 'ice-giant', 30.1, 0),
];

async function open(page: Page, planets: object[]) {
  const save = JSON.stringify({
    format: 'little-cosmos', version: 1, clock: 0,
    universe: { name: 'Ours', mode: 'free', paused: true, planets },
    missions: { completed: ['first-life', 'frozen-frontier', 'ring-maker'], unlocked: [], discoveries: ['world-maker', 'garden-pair', 'moonrise', 'full-sky'] },
  });
  await page.addInitScript((s) => { if (!localStorage.getItem('little-cosmos:save:autosave')) localStorage.setItem('little-cosmos:save:autosave', s); }, save);
  await page.goto('/');
  await page.getByRole('button', { name: /^Return to/ }).click();
}

/** Where a world is, once the camera has come to rest. */
async function settled(page: Page, name: string) {
  let last = { x: NaN, y: NaN };
  await expect.poll(async () => {
    const now = await locate(page, name);
    const still = Math.hypot(now.x - last.x, now.y - last.y) < 1;
    last = now;
    return still;
  }, { intervals: [300], timeout: 15_000 }).toBe(true);
  return last;
}
const apart = async (page: Page, a: string, b: string) => {
  const to = await settled(page, b);
  const from = await locate(page, a);
  return Math.hypot(to.x - from.x, to.y - from.y);
};

for (const [label, viewport] of [['desktop', { width: 1280, height: 800 }], ['phone', { width: 390, height: 844 }]] as const)
  test.describe(label, () => {
    const phone = label === 'phone';
    test.use({ viewport, hasTouch: phone, isMobile: phone });

    test('our own solar system is drawn to scale, and can be seen near and far', async ({ page }) => {
      const clean = watchErrors(page);
      await open(page, OURS);
      const near = page.getByRole('button', { name: 'Inner worlds' });
      const all = page.getByRole('button', { name: 'Whole system' });
      await expect(all).toHaveAttribute('aria-pressed', 'true');

      // Everything fits, and Neptune is about three times as far out as Saturn.
      const neptune = await settled(page, 'Neptune');
      expect(neptune.x).toBeGreaterThan(0);
      expect(neptune.x).toBeLessThan(viewport.width);
      const wide = await apart(page, 'Venus', 'Neptune');
      expect(wide / (await apart(page, 'Venus', 'Saturn'))).toBeGreaterThan(2.7);
      await noOverflow(page);
      expect(await smallControls(page)).toEqual([]);

      // Too close to the star to make out from there, Mars is plain to see from nearer in.
      const before = await apart(page, 'Venus', 'Mars');
      await near.click();
      await expect(near).toHaveAttribute('aria-pressed', 'true');
      await expect.poll(() => apart(page, 'Venus', 'Mars')).toBeGreaterThan(before * 5);
      const mars = await settled(page, 'Mars');
      expect(mars.x).toBeGreaterThan(0);
      expect(mars.x).toBeLessThan(viewport.width);

      await all.click();
      await expect.poll(() => apart(page, 'Venus', 'Neptune')).toBeGreaterThan(wide * 0.95);
      expect(await apart(page, 'Venus', 'Neptune')).toBeLessThan(wide * 1.05);
      clean();
    });

    test('moving a world shows its own orbit, and says where that would be', async ({ page }) => {
      const clean = watchErrors(page);
      await open(page, OURS);
      await pick(page, 'Mars');
      const note = page.getByTestId('distance-note');
      await expect(note).toHaveText('Where Mars is in our solar system.');
      await slideDistance(page, 2.6);
      await expect(note).toHaveText('Between Mars and Jupiter in our solar system.');
      // Neither lost among the furthest orbits nor off the screen.
      await expect.poll(() => apart(page, 'Venus', 'Mars')).toBeGreaterThan(50);
      const mars = await settled(page, 'Mars');
      expect(mars.x).toBeGreaterThan(0);
      expect(mars.x).toBeLessThan(viewport.width);
      await slideDistance(page, 100_000);
      await expect(note).toContainText('The edge of the star’s pull.');
      await page.getByRole('button', { name: 'Move in close' }).click();
      await expect(page.getByRole('button', { name: 'See whole system' })).toBeVisible();
      clean();
    });
  });

test('there is room for thirty worlds, and no more', async ({ page }) => {
  const clean = watchErrors(page);
  const types = ['rocky', 'ocean', 'ice', 'dwarf', 'gas'];
  await open(page, Array.from({ length: 29 }, (_, i) => world(`Number ${i + 1}`, types[i % types.length]!, 0.42 * 1.17 ** i, i * 2.4)));
  const nav = page.getByRole('navigation', { name: 'Planets' });
  const worlds = nav.getByRole('button', { name: /^Select (?!the star)/i });
  await expect(worlds).toHaveCount(29);
  await expect(page.getByRole('button', { name: 'Inner worlds' })).toBeVisible();

  const add = async () => {
    await nav.getByRole('button', { name: /^Add/ }).click();
    return page.getByRole('dialog');
  };
  await (await add()).getByRole('button', { name: /^Rocky world/ }).click();
  await expect(worlds).toHaveCount(30);
  await expect(await add()).toContainText('This system has all 30 of its worlds.');
  clean();
});

test('a small system has no need of two views', async ({ page }) => {
  await open(page, OURS.slice(0, 4));
  await settled(page, 'Mars');
  await expect(page.getByRole('button', { name: 'Whole system' })).toHaveCount(0);
});
