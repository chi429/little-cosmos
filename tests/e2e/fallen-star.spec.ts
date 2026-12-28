import { expect, test, type Page } from '@playwright/test';
import { noOverflow, smallControls, watchErrors } from './helpers';

const SHOTS = process.env.SHOTS;

const world = (id: string, name: string, type: string, distance: number, phase: number, more: object = {}) =>
  ({ id, name, type, radius: 0.9, distance, color: '#dcbf95', moons: 0, seed: 238, phase, ...more });
const maris = world('maris', 'Maris', 'ocean', 1.08, 0.75, { atmosphere: 0.45, water: 0.55, waterTarget: 0.55, life: 1, lifeSeeded: true, lights: 0.8, stability: 1, color: '#8a9a5e' });
const cinder = world('cinder', 'Cinder', 'rocky', 1.9, 3.4, { radius: 0.8, atmosphere: 0.05, water: 0, color: '#82766e', seed: 571, land: { height: 1.45, shaped: [] } });
const EARLIER = ['first-life', 'frozen-frontier', 'ring-maker', 'ocean-of-life', 'two-moons', 'stable-system', 'red-giant', 'vanishing-star', 'first-footprints', 'deep-sky'];
type Progress = { missionId: string; status: string; planetId: string | null; flags: string[] };
const saved = ({ mode = 'discovery', planets = [maris] as object[], completed = EARLIER, progress = { missionId: 'deep-sky', status: 'complete', planetId: null, flags: [] } as Progress, found = [] as string[] } = {}) => JSON.stringify({
  format: 'little-cosmos', version: 1,
  universe: { name: 'The Daydream System', mode, planets },
  missions: { progress, completed, unlocked: ['bloom', 'aurora', 'pearl', 'lantern', 'crystal', 'reef'], discoveries: [...completed, 'world-maker', 'moonrise', 'first-light', 'not-alone', 'rings', 'hello-world', ...found] },
});
const playing = (...flags: string[]) => saved({ planets: [maris, cinder], progress: { missionId: 'fallen-star', status: 'active', planetId: 'cinder', flags: ['create', ...flags] } });
const open = async (page: Page, save: string) => {
  await page.addInitScript((s) => {
    if (!localStorage.getItem('little-cosmos:save:autosave')) localStorage.setItem('little-cosmos:save:autosave', s);
  }, save);
  await page.goto('/');
  await page.getByRole('button', { name: /^Return to/ }).click();
};
const mission = (page: Page) => page.getByRole('region', { name: 'Mission' });
const ground = (page: Page, name = 'Cinder') => page.getByRole('region', { name: `On ${name}` });
const inHand = (page: Page, name: string) => page.getByRole('region', { name: `In your hand: ${name}` });
const kept = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('little-cosmos:save:autosave')!));
const pick = async (page: Page, name: string) => {
  const close = page.getByRole('button', { name: 'Close inspector' });
  if (await close.isVisible()) await close.click();
  await page.getByRole('button', { name: new RegExp(`^Select ${name},`) }).click();
};
const FIND = 'It came down just over there. Go and find it!';
const LIFT = 'There it is, and it’s humming. Pick it up!';
/** Presses the button until somebody is standing at the edge of the crater. */
async function goAndSee(page: Page) {
  const objective = ground(page).getByTestId('objective');
  await expect(async () => {
    if (await objective.textContent() === FIND) await ground(page).getByRole('button', { name: 'Go and see' }).click({ timeout: 1000 });
    await expect(objective).toHaveText(LIFT, { timeout: 3500 });
  }).toPass({ timeout: 25_000 });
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

    test('The Fallen Star, start to finish', async ({ page }) => {
      test.setTimeout(100_000);
      const clean = watchErrors(page);
      const shot = async (name: string) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/fs-${label}-${name}.png`, scale: 'css' }); };
      const fits = async () => { await noOverflow(page); expect(await smallControls(page)).toEqual([]); };
      const down = ground(page);
      const objective = down.getByTestId('objective');

      await open(page, saved());
      await expect(mission(page)).toContainText('The Fallen Star');
      await mission(page).getByRole('button', { name: 'Begin mission' }).click();
      await mission(page).getByRole('button', { name: 'Find Cinder' }).click();
      await expect(mission(page).getByTestId('objective')).toHaveText('Go down to Cinder in the dark.');
      await mission(page).getByRole('button', { name: 'Go down' }).click();
      await expect(objective).toHaveText('Look up. Something is coming.', { timeout: 15_000 });
      await fits();
      await down.getByRole('button', { name: 'Look up' }).click();

      // It takes the whole screen, and leaves a crater behind.
      await expect(down).toHaveAttribute('inert', '', { timeout: 12_000 });
      await page.waitForTimeout(4400);
      await shot('1-falling');
      await expect(objective).toHaveText(FIND, { timeout: 20_000 });
      await expect(down).not.toHaveAttribute('inert', '');
      await fits();
      // It is still night, or the glow could not be seen.
      await expect(down.getByRole('button', { name: 'Day', exact: true })).toBeVisible();
      await goAndSee(page);
      await page.waitForTimeout(1500);
      await expect(down.getByRole('button', { name: 'Day', exact: true })).toBeVisible();
      await shot('2-crater');
      await fits();

      await down.getByRole('button', { name: 'Pick it up' }).click();
      const hand = inHand(page, 'Iron stone');
      await expect(hand).toBeVisible();
      await expect(objective).toHaveText('What is it made of? Look closer.');
      await expect(hand.getByRole('button', { name: 'Keep it' })).toHaveCount(0); // not before anyone knows what it is
      await page.waitForTimeout(1200);
      await shot('3-held');
      await fits();
      await hand.getByRole('button', { name: 'Made of' }).click();
      await expect(hand.getByRole('button', { name: 'Iron' })).toBeVisible();
      await expect(hand.getByRole('button', { name: 'Nickel' })).toBeVisible();
      await expect(objective).toHaveText('Iron and nickel! Keep it.');
      await fits();
      await hand.getByRole('button', { name: 'Keep it' }).click();

      const done = page.getByRole('dialog', { name: 'It was the heart of a world.' });
      await expect(done).toBeVisible({ timeout: 15_000 });
      await page.waitForTimeout(1500);
      await shot('4-complete');
      await fits();
      await done.getByRole('button', { name: 'Continue in Free Play' }).click();
      await expect(done).toHaveCount(0);

      // It is in the pocket from now on.
      await down.getByRole('button', { name: 'Pocket' }).click();
      const pocket = down.getByRole('group', { name: 'Your pocket' });
      await shot('5-pocket');
      await fits();
      await pocket.getByRole('button', { name: 'Iron stone' }).click();
      await expect(hand).toBeVisible();
      await hand.getByRole('button', { name: 'Put away' }).click();
      await expect(hand).toHaveCount(0);

      await page.waitForTimeout(1300); // long enough to be written down
      const { missions, universe } = await kept(page);
      expect(missions.completed).toContain('fallen-star');
      expect(missions.discoveries).toEqual(expect.arrayContaining(['stone-iron-stone', 'element-Fe', 'element-Ni']));
      expect(universe.planets.find((p: { name: string }) => p.name === 'Cinder').land.shaped).toHaveLength(1);
      clean();
    });
  });
}

test('can be played with the keyboard, put down halfway, and cut short', async ({ page }) => {
  test.setTimeout(100_000);
  const clean = watchErrors(page);
  await open(page, playing());
  const down = ground(page);
  const objective = down.getByTestId('objective');
  const press = async (name: string) => { await down.getByRole('button', { name, exact: true }).focus(); await page.keyboard.press('Enter'); };
  await mission(page).getByRole('button', { name: 'Go down' }).focus();
  await page.keyboard.press('Enter');
  await expect(objective).toHaveText('Look up. Something is coming.', { timeout: 15_000 });
  await press('Look up');
  await expect(down).toHaveAttribute('inert', '', { timeout: 12_000 });
  // Nobody can miss it by accident. After it has landed they can have seen enough.
  await page.waitForTimeout(2000);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(500);
  await expect(down).toHaveAttribute('inert', '');
  await page.waitForTimeout(5000);
  await expect(async () => {
    await page.keyboard.press('Escape');
    await expect(objective).toHaveText(FIND, { timeout: 400 });
  }).toPass({ timeout: 5500 }); // sooner than it would have been over by itself
  await page.waitForTimeout(1500);

  // Whoever comes back later finds it still glowing, and is put down where they can see that.
  await page.reload();
  await page.getByRole('button', { name: /^Return to/ }).click();
  await expect(mission(page).getByTestId('objective')).toHaveText(FIND);
  await mission(page).getByRole('button', { name: 'Go and see' }).focus();
  await page.keyboard.press('Enter');
  await expect(objective).toHaveText(FIND, { timeout: 15_000 });
  await expect(down.getByRole('button', { name: 'Day', exact: true })).toBeVisible({ timeout: 10_000 });
  await goAndSee(page);
  await press('Pick it up');
  const hand = inHand(page, 'Iron stone');
  await expect(hand).toBeVisible();
  // Putting it back is no mistake. It can be picked up again.
  await page.keyboard.press('Escape');
  await expect(hand).toHaveCount(0);
  await press('Pick it up');
  await hand.getByRole('button', { name: 'Spark' }).focus();
  await page.keyboard.press('Enter');
  await expect(objective).toHaveText('Iron and nickel! Keep it.');
  await hand.getByRole('button', { name: 'Keep it' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog', { name: 'It was the heart of a world.' })).toBeVisible({ timeout: 15_000 });
  clean();
});

test('waits for whoever leaves in the middle of it', async ({ page }) => {
  test.setTimeout(80_000);
  const clean = watchErrors(page);
  await open(page, playing('down', 'fallen', 'found', 'lifted', 'known'));
  await mission(page).getByRole('button', { name: 'Keep it' }).click();
  const down = ground(page);
  await expect(down.getByRole('button', { name: 'Go up' })).toBeVisible({ timeout: 15_000 });
  await page.waitForTimeout(2500);
  // Up again without having kept it, and nothing is lost.
  await down.getByRole('button', { name: 'Go up' }).click();
  await expect(mission(page).getByTestId('objective')).toHaveText('Iron and nickel! Keep it.');
  await mission(page).getByRole('button', { name: 'Keep it' }).click();
  await expect(down.getByRole('button', { name: 'Go up' })).toBeVisible({ timeout: 15_000 });
  await page.waitForTimeout(2500);
  await down.getByRole('button', { name: 'Keep it' }).click();
  await expect(page.getByRole('dialog', { name: 'It was the heart of a world.' })).toBeVisible({ timeout: 15_000 });
  clean();
});

test('stones can be found, looked at and read about on any bare world', async ({ page }) => {
  test.setTimeout(80_000);
  const clean = watchErrors(page);
  await open(page, saved({ mode: 'free', planets: [maris, cinder], completed: EARLIER }));
  await pick(page, 'Cinder');
  await page.getByRole('button', { name: 'Go down', exact: true }).click();
  const down = ground(page);
  const bar = down.getByRole('toolbar', { name: 'On the ground' });
  await expect(bar.getByRole('button', { name: 'Look' })).toBeVisible({ timeout: 15_000 });
  await expect(bar.getByRole('button', { name: 'Pocket' })).toHaveCount(0); // that comes with the story
  await page.waitForTimeout(2000);
  await bar.getByRole('button', { name: 'Look' }).click();
  await expect(down.getByTestId('ground-note')).toContainText('Tap it again, or pick it up.', { timeout: 10_000 });
  await bar.getByRole('button', { name: 'Pick up' }).click();
  const hand = down.getByRole('region', { name: /^In your hand/ });
  await expect(hand).toContainText('New on your shelf');
  for (const look of ['Grains', 'Made of', 'Spark', 'Torch', 'Stone']) {
    await hand.getByRole('button', { name: look, exact: true }).click();
    await expect(hand.getByRole('button', { name: look, exact: true })).toHaveAttribute('aria-pressed', 'true');
    await page.waitForTimeout(250);
  }
  await hand.getByRole('button', { name: 'Put back' }).click();
  await expect(hand).toHaveCount(0);
  await bar.getByRole('button', { name: 'Go up' }).click();

  // And there it is on the shelf, with the ingredients it has.
  await page.getByRole('button', { name: 'Discoveries' }).click();
  const book = page.getByRole('dialog', { name: 'Discoveries' });
  const shelf = book.getByRole('region', { name: 'Stones' });
  await expect(shelf).toContainText('1 of 14 found');
  await noOverflow(page);
  await expect(book.getByRole('region', { name: 'Ingredients' })).not.toContainText('0 of 13 found');
  await shelf.getByRole('button').first().click();
  const stone = book.getByRole('article');
  await stone.getByRole('button', { name: 'Made of' }).click();
  expect(await stone.getByRole('link').count()).toBeGreaterThan(0); // says who found that out
  await book.getByRole('button', { name: 'Stones' }).click();
  await expect(shelf).toBeVisible();
  clean();
});

test.describe('with reduced motion, in Light mode', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } });
  test('it still comes down', async ({ page }) => {
    test.setTimeout(80_000);
    const clean = watchErrors(page);
    await page.addInitScript(() => localStorage.setItem('little-cosmos:settings', JSON.stringify({ state: { quality: 'low' }, version: 0 })));
    await open(page, playing('down'));
    await mission(page).getByRole('button', { name: 'Look up' }).click();
    const down = ground(page);
    // It comes by itself for anyone who only stands and waits.
    await expect(down).toHaveAttribute('inert', '', { timeout: 30_000 });
    await expect(down.getByTestId('objective')).toHaveText(FIND, { timeout: 25_000 });
    await goAndSee(page);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/fs-calm.png` });
    clean();
  });
});
