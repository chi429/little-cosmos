import { expect, test, type Page } from '@playwright/test';
import { noOverflow, slideDistance, smallControls, watchErrors } from './helpers';

const SHOTS = process.env.SHOTS;

const world = (id: string, name: string, type: string, distance: number, phase: number, more: object = {}) =>
  ({ id, name, type, radius: 0.9, distance, color: '#dcbf95', moons: 0, seed: 238, phase, ...more });
const alive = { atmosphere: 0.45, water: 0.55, waterTarget: 0.55, life: 1, lifeSeeded: true, lights: 0.8, stability: 1, habitability: 96 };
const maris = world('maris', 'Maris', 'ocean', 1.08, 0.75, { ...alive, color: '#8a9a5e' });
const petal = world('petal', 'Petal', 'bloom', 1.12, 0.6, { ...alive, seed: 77, color: '#d9a0c4' });
const lumi = world('lumi', 'Lumi', 'super-saturn', 5.4, 2.8, { radius: 2 });
const EARLIER = ['first-life', 'frozen-frontier', 'ring-maker', 'ocean-of-life', 'two-moons', 'stable-system', 'red-giant', 'vanishing-star'];
/** A save from a player who has finished every mission before this one, as older versions wrote it. */
const saved = (mode: 'free' | 'discovery', planets: object[], completed = EARLIER) => JSON.stringify({
  format: 'little-cosmos', version: 1,
  universe: { name: 'The Daydream System', mode, planets },
  missions: {
    progress: { missionId: completed.at(-1), status: 'complete', planetId: null, flags: [] },
    completed, unlocked: ['bloom', 'aurora', 'pearl', 'lantern', 'crystal'], discoveries: [...completed, 'world-maker', 'moonrise', 'first-light', 'not-alone', 'rings'],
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
const ground = (page: Page, name: string) => page.getByRole('region', { name: `On ${name}` });
const hud = (page: Page) => page.locator('[data-layout]');
const kept = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('little-cosmos:save:autosave')!));
const nests = async (page: Page, name: string) => ((await kept(page)).universe.planets.find((p: { name: string }) => p.name === name).nests ?? []) as { kind: string; stage: string }[];

for (const [label, viewport] of [
  ['desktop', { width: 1440, height: 900 }],
  ['tablet', { width: 1024, height: 768 }],
  ['phone-390', { width: 390, height: 844 }],
  ['phone-320', { width: 320, height: 568 }],
] as const) {
  const phone = label.startsWith('phone');
  test.describe(label, () => {
    test.use({ viewport, hasTouch: phone, isMobile: phone, deviceScaleFactor: SHOTS ? 2 : 1 });

    test('First Footprints, start to finish', async ({ page }) => {
      test.setTimeout(150_000);
      const clean = watchErrors(page);
      const shot = async (name: string) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/ff-${label}-${name}.png`, scale: 'css' }); };
      const fits = async () => { await noOverflow(page); expect(await smallControls(page)).toEqual([]); };
      const down = ground(page, 'Tansy');
      const objective = down.getByTestId('objective');

      await open(page, saved('discovery', [maris, lumi]));
      await expect(mission(page)).toContainText('First Footprints');
      await mission(page).getByRole('button', { name: 'Begin mission' }).click();
      await mission(page).getByRole('button', { name: 'Find Tansy' }).click();
      await expect(mission(page).getByTestId('objective')).toHaveText('Go down to Tansy.');
      await mission(page).getByRole('button', { name: 'Go down' }).click();

      // The panels are out of the way, and there is an egg. It is too cold for it.
      await expect(objective).toContainText('An egg!', { timeout: 15_000 });
      await expect(hud(page)).toHaveAttribute('inert', '');
      await page.waitForTimeout(2500);
      await shot('1-egg');
      await fits();
      await down.getByRole('button', { name: 'Adjust orbit' }).click();
      await expect(hud(page)).not.toHaveAttribute('inert', '');
      await slideDistance(page, 1.27);
      await expect(mission(page).getByTestId('objective')).toHaveText('It’s warm enough. Tap the egg, and tap it again.');
      await shot('2-warm');

      // Once to wake it, and once more to see it hatch, which takes the whole screen.
      await mission(page).getByRole('button', { name: 'Tap the egg' }).click();
      await expect(objective).toBeVisible();
      await page.waitForTimeout(5000); // to read what to do: it waits for them
      await down.getByRole('toolbar').getByRole('button', { name: 'Tap egg' }).click();
      await expect(down).toHaveAttribute('inert', '', { timeout: 6000 });
      await page.waitForTimeout(7000);
      await shot('3-dawn');
      await expect(objective).toHaveText('Somebody is here! Tap them to say hello.', { timeout: 20_000 });
      await expect(down).not.toHaveAttribute('inert', '', { timeout: 15_000 });
      await page.waitForTimeout(700);
      await shot('4-hatched');
      await fits();
      await down.getByRole('button', { name: 'Say hello' }).click();
      await expect(objective).toHaveText('It knows where its herd is sleeping. Follow it home.');

      const done = page.getByRole('dialog', { name: 'They’re all awake.' });
      await expect(done).toBeVisible({ timeout: 60_000 });
      await page.waitForTimeout(1500);
      await shot('5-complete');
      await fits();
      await done.getByRole('button', { name: 'Continue in Free Play' }).click();
      await expect(done).toHaveCount(0);

      // The basket is theirs, and one egg out of it goes down where they are.
      await expect(down.getByTestId('ground-note')).toBeVisible();
      await down.getByRole('button', { name: 'Basket' }).click();
      await down.getByRole('button', { name: 'Bird egg' }).click();
      await fits();
      await shot('6-basket');
      await down.getByRole('button', { name: 'Put it here' }).click();
      await expect(down.getByRole('group', { name: 'Egg basket' })).toHaveCount(0);
      await down.getByRole('button', { name: 'Go up' }).click();
      await expect(hud(page)).not.toHaveAttribute('inert', '');
      await expect(page.getByTestId('residents')).toContainText('a herd');
      await page.waitForTimeout(1500);
      await shot('7-above');
      await fits();

      // Everybody is still there after closing the game.
      await page.reload();
      expect((await nests(page, 'Tansy')).map((n) => `${n.kind} ${n.stage}`)).toEqual(['grazer home', 'flyer egg']);
      expect((await kept(page)).missions.completed).toContain('first-footprints');
      clean();
    });
  });
}

test('eggs come by themselves to a world that is all alive, and one can be hatched with the keyboard alone', async ({ page }) => {
  test.setTimeout(90_000);
  const clean = watchErrors(page);
  await open(page, saved('free', [petal, lumi]));
  await page.getByRole('button', { name: /^Select Petal,/ }).click();
  await expect(page.getByTestId('residents')).toContainText('eggs', { timeout: 20_000 });
  await page.waitForTimeout(1500);
  await page.getByRole('button', { name: 'Go down' }).focus();
  await page.keyboard.press('Enter');
  const down = ground(page, 'Petal');
  const bar = down.getByRole('toolbar');
  await expect(bar.getByRole('button', { name: 'Go up' })).toBeFocused();
  await page.waitForTimeout(3500);
  // There to be walked round, with nobody at the wheel but the arrow keys.
  await page.keyboard.down('ArrowUp');
  await page.waitForTimeout(500);
  await page.keyboard.up('ArrowUp');
  const press = async (name: string) => { await bar.getByRole('button', { name }).focus(); await page.keyboard.press('Enter'); };
  await press('Find');
  await page.waitForTimeout(3500);
  await press('Tap egg');
  await page.waitForTimeout(800);
  await press('Tap egg');
  await expect(down).toHaveAttribute('inert', '', { timeout: 6000 });
  await page.waitForTimeout(6000);
  await page.keyboard.press('Escape'); // seen enough
  await expect(down).not.toHaveAttribute('inert', '', { timeout: 12_000 });
  await page.waitForTimeout(500);
  await page.keyboard.press('g');
  await expect(down).toHaveCount(0);
  await expect(hud(page)).not.toHaveAttribute('inert', '');
  await page.waitForTimeout(1500);
  const now = await nests(page, 'Petal');
  expect(now.map((n) => n.kind).sort()).toEqual(['grazer', 'petal', 'whale']); // birds on a Bloom world have wings like petals
  expect(now.filter((n) => n.stage !== 'egg')).toHaveLength(1);
  clean();
});

test('animals can be turned off, stay out of a picture, and lose nothing when their world goes', async ({ page }) => {
  test.setTimeout(60_000);
  const clean = watchErrors(page);
  const settled = { ...petal, nests: [{ kind: 'grazer', place: [0.6, 0.2, 0.77], stage: 'home' }, { kind: 'whale', place: [-0.6, 0.2, 0.77], stage: 'home' }] };
  await open(page, saved('free', [settled, maris], [...EARLIER, 'first-footprints']));
  await page.getByRole('button', { name: /^Select Petal,/ }).click();
  await expect(page.getByTestId('residents')).toHaveText('Living here: a herd and a pod.');
  await expect(page.getByRole('group', { name: 'Egg basket' })).toBeVisible();
  await page.getByRole('button', { name: 'Take a picture' }).first().click();
  const animals = page.getByRole('region', { name: 'Camera' }).getByRole('button', { name: 'Animals' });
  await expect(animals).toHaveAttribute('aria-pressed', 'true');
  await animals.click();
  await expect(animals).toHaveAttribute('aria-pressed', 'false');
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('switch', { name: 'Animals on living worlds' }).click();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('residents')).toHaveCount(0);
  await page.waitForTimeout(1500);
  expect(await nests(page, 'Petal')).toHaveLength(2);
  clean();
});

test.describe('with reduced motion, in Light mode', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } });
  test('going down, hatching and coming home all still happen', async ({ page }) => {
    test.setTimeout(120_000);
    const clean = watchErrors(page);
    await page.addInitScript(() => localStorage.setItem('little-cosmos:settings', JSON.stringify({ state: { quality: 'low' }, version: 0 })));
    await open(page, saved('free', [petal, lumi]));
    await page.getByRole('button', { name: /^Select Petal,/ }).click();
    await expect(page.getByTestId('residents')).toContainText('eggs', { timeout: 20_000 });
    await page.getByRole('button', { name: 'Go down' }).click();
    const down = ground(page, 'Petal');
    await page.waitForTimeout(2000);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/ff-calm-down.png` });
    const tap = down.getByRole('toolbar').getByRole('button', { name: 'Tap egg' });
    await tap.click();
    await page.waitForTimeout(800);
    await tap.click();
    await expect(down).toHaveAttribute('inert', '', { timeout: 6000 });
    await expect(down).not.toHaveAttribute('inert', '', { timeout: 25_000 });
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/ff-calm-hatched.png` });
    await expect.poll(async () => (await nests(page, 'Petal')).some((n) => n.stage === 'home'), { timeout: 60_000 }).toBe(true);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/ff-calm-home.png` });
    clean();
  });
});
