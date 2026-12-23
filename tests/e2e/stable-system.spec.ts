import { expect, test, type Page } from '@playwright/test';
import { noOverflow, smallControls, watchErrors } from './helpers';

const SHOTS = process.env.SHOTS;

const world = (id: string, name: string, type: string, distance: number, phase: number, more: object = {}) =>
  ({ id, name, type, radius: 0.8, distance, color: '#dcbf95', moons: 0, seed: 238, phase, ...more });
const maris = world('maris', 'Maris', 'ocean', 1.22, 0.75, { color: '#8a9a5e', atmosphere: 0.45, water: 0.7, waterTarget: 0.7, moons: 1 });
const EARLIER = ['first-life', 'frozen-frontier', 'ring-maker', 'ocean-of-life', 'two-moons'];
/** A save from a player who has finished these missions, as older versions wrote it. */
const saved = (mode: 'free' | 'discovery', planets: object[], completed = EARLIER) => JSON.stringify({
  format: 'little-cosmos', version: 1,
  universe: { name: 'The Daydream System', mode, planets },
  missions: {
    progress: { missionId: completed.at(-1), status: 'complete', planetId: null, flags: [] },
    completed, unlocked: ['bloom', 'aurora', 'pearl', 'lantern', 'comets'], discoveries: [...completed, 'world-maker', 'moonrise'],
  },
});
const open = async (page: Page, save: string) => {
  await page.addInitScript((s) => {
    if (!localStorage.getItem('little-cosmos:save:autosave')) localStorage.setItem('little-cosmos:save:autosave', s);
  }, save);
  await page.goto('/');
  await page.getByRole('button', { name: /^Return to/ }).click();
};
const distance = (page: Page) => page.getByRole('slider', { name: 'Orbital distance' });

/** Takes the distance slider by its handle and brings it to the gold bracket, and only roughly. */
async function bringIntoTime(page: Page, touch: boolean) {
  await distance(page).scrollIntoViewIfNeeded();
  await page.waitForTimeout(500);
  const box = (await distance(page).boundingBox())!;
  const gold = (await page.locator('.guide span[aria-hidden=true]').boundingBox())!;
  const share = await distance(page).evaluate((el: HTMLInputElement) => (Number(el.value) - Number(el.min)) / (Number(el.max) - Number(el.min)));
  const y = box.y + box.height / 2;
  const from = box.x + 11 + share * (box.width - 22);
  const to = gold.x + gold.width / 2 + 3;
  const cdp = touch ? await page.context().newCDPSession(page) : null;
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', x?: number) =>
    cdp!.send('Input.dispatchTouchEvent', { type, touchPoints: x === undefined ? [] : [{ x, y }] });
  if (cdp) await send('touchStart', from);
  else { await page.mouse.move(from, y); await page.mouse.down(); }
  // More slowly at the end: the world has arrived, and the finger is still moving.
  for (let i = 1; i <= 14; i++) {
    const x = from + ((to - from) * i) / 14;
    if (cdp) await send('touchMove', x);
    else await page.mouse.move(x, y);
    await page.waitForTimeout(i < 11 ? 25 : 90);
  }
  if (cdp) await send('touchEnd');
  else await page.mouse.up();
}

/** From the first thread to the last, with nothing in the way. Fails if the show is cut short. */
async function watchHearts(page: Page, during?: () => Promise<void>) {
  const hud = page.locator('[data-layout]');
  await expect(hud).toHaveAttribute('inert', '', { timeout: 8000 });
  await page.waitForTimeout(11_000);
  await expect(hud).toHaveAttribute('inert', '');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await during?.();
  const done = page.getByRole('dialog', { name: 'Right on time.' });
  await expect(done).toBeVisible({ timeout: 16_000 });
  return done;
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

    test('A Stable Solar System, start to finish', async ({ page }) => {
      test.setTimeout(80_000);
      const clean = watchErrors(page);
      const shot = async (name: string) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/ss-${label}-${name}.png`, scale: 'css' }); };
      const mission = page.getByRole('region', { name: 'Mission' });
      const objective = page.getByTestId('objective');

      await open(page, saved('discovery', [maris]));
      await expect(mission).toContainText('A Stable Solar System');
      await mission.getByRole('button', { name: 'Begin mission' }).click();
      await mission.getByRole('button', { name: 'Find them' }).click();
      await expect(objective).toHaveText('Turn on the music.');
      await page.waitForTimeout(1200);
      await mission.getByRole('button', { name: 'Play the music' }).click();
      await expect(objective).toHaveText('Move Lyra until Pip goes round twice while Lyra goes round once.');
      await shot('1-music');
      await noOverflow(page);
      expect(await smallControls(page)).toEqual([]);

      await mission.getByRole('button', { name: 'Move Lyra' }).click();
      await page.waitForTimeout(1500);
      await shot('2-lyra');
      await noOverflow(page);
      expect(await smallControls(page)).toEqual([]);
      await bringIntoTime(page, phone);
      await expect(objective).toHaveText('Move Bo until Lyra goes round twice while Bo goes round once.');
      await expect(page.getByText('In step with Pip.')).toBeVisible();

      await mission.getByRole('button', { name: 'Move Bo' }).click();
      await page.waitForTimeout(1500);
      await bringIntoTime(page, phone);

      const done = await watchHearts(page, () => shot('3-hearts'));
      await expect(done).toContainText('Crystal world unlocked');
      await page.waitForTimeout(3500);
      await shot('4-complete');
      await noOverflow(page);
      expect(await smallControls(page)).toEqual([]);

      await done.getByRole('button', { name: 'Create a Crystal world' }).click();
      await expect(done).toHaveCount(0);
      await expect(page.getByText('One gem, all the way through.')).toBeVisible({ timeout: 8000 });
      await page.waitForTimeout(2600);
      await shot('5-crystal');
      await noOverflow(page);

      // Everything is still there after closing the game, and the three are still in step.
      await page.waitForTimeout(1200);
      await page.reload();
      const kept = await page.evaluate(() => JSON.parse(localStorage.getItem('little-cosmos:save:autosave')!));
      const at = (id: string) => kept.universe.planets.find((p: { id: string }) => p.id === id).distance;
      expect(at('lyra') / at('pip')).toBeCloseTo(2 ** (2 / 3), 4);
      expect(at('bo') / at('lyra')).toBeCloseTo(2 ** (2 / 3), 4);
      expect(kept.missions.unlocked).toContain('crystal');
      expect(kept.universe.planets.some((p: { type: string }) => p.type === 'crystal')).toBe(true);
      clean();
    });
  });
}

test('the mission can be finished with the keyboard alone, and the show skipped once it is under way', async ({ page }) => {
  const clean = watchErrors(page);
  const mission = page.getByRole('region', { name: 'Mission' });
  const objective = page.getByTestId('objective');
  await open(page, saved('discovery', [maris]));
  for (const name of ['Begin mission', 'Find them', 'Play the music', 'Move Lyra']) {
    await mission.getByRole('button', { name }).focus();
    await page.keyboard.press('Enter');
    await page.waitForTimeout(400);
  }
  await distance(page).focus();
  for (let i = 0; i < 60 && !(await objective.textContent())!.startsWith('Move Bo'); i++) await page.keyboard.press('ArrowRight');
  await expect(objective).toContainText('Move Bo');
  await mission.getByRole('button', { name: 'Move Bo' }).focus();
  await page.keyboard.press('Enter');
  await page.waitForTimeout(400);
  await distance(page).focus();
  const hud = page.locator('[data-layout]');
  for (let i = 0; i < 60 && !(await objective.textContent())!.startsWith('Watch'); i++) await page.keyboard.press('ArrowLeft');
  await expect(hud).toHaveAttribute('inert', '', { timeout: 8000 });
  await page.waitForTimeout(1500);
  await page.keyboard.press('Escape'); // too soon: a stray key does not cost anyone the show
  await page.waitForTimeout(500);
  await expect(hud).toHaveAttribute('inert', '');
  await page.waitForTimeout(4000);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Right on time.' })).toBeVisible({ timeout: 4000 });
  clean();
});

test.describe('with reduced motion, in Light mode', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } });
  test('the hearts are drawn just the same', async ({ page }) => {
    const clean = watchErrors(page);
    const mission = page.getByRole('region', { name: 'Mission' });
    await open(page, saved('discovery', [maris]));
    await page.getByRole('button', { name: 'Settings' }).click();
    await page.getByRole('radio', { name: 'Light' }).click();
    await page.keyboard.press('Escape');
    for (const name of ['Begin mission', 'Find them', 'Play the music', 'Move Lyra']) await mission.getByRole('button', { name }).click();
    await page.waitForTimeout(400);
    await bringIntoTime(page, false);
    await mission.getByRole('button', { name: 'Move Bo' }).click();
    await page.waitForTimeout(400);
    await bringIntoTime(page, false);
    await watchHearts(page, async () => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/ss-calm-light.png` }); });
    clean();
  });
});

test('in Free Play the music has its own switch, and two worlds in step draw a heart', async ({ page }) => {
  const clean = watchErrors(page);
  const button = page.getByRole('button', { name: 'Music of the orbits' });
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, saved('free', [
    world('one', 'One', 'rocky', 0.7, 1), world('two', 'Two', 'ocean', 0.7 * 2 ** (2 / 3), 2),
  ]));
  await expect(button).toHaveAttribute('aria-pressed', 'false'); // never by surprise
  await page.keyboard.press('m');
  await expect(button).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: /^Select Two,/ }).click();
  await expect(page.getByText('In step with One. The light between them draws a heart.')).toBeVisible();
  await page.getByRole('radio', { name: '8×' }).click();
  await expect(page.getByText('One and Two drew a heart')).toBeVisible({ timeout: 25_000 });
  await button.click();
  await expect(button).toHaveAttribute('aria-pressed', 'false');
  await button.click();
  await page.reload();
  await page.getByRole('button', { name: /^Return to/ }).click();
  await expect(button).toHaveAttribute('aria-pressed', 'true');
  clean();
});
