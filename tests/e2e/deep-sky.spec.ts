import { expect, test, type Locator, type Page } from '@playwright/test';
import { noOverflow, smallControls, watchErrors } from './helpers';

const SHOTS = process.env.SHOTS;

const world = (id: string, name: string, type: string, distance: number, phase: number, more: object = {}) =>
  ({ id, name, type, radius: 0.9, distance, color: '#dcbf95', moons: 0, seed: 238, phase, ...more });
const alive = { atmosphere: 0.45, water: 0.55, waterTarget: 0.55, life: 1, lifeSeeded: true, lights: 0.8, stability: 1, habitability: 96 };
const maris = world('maris', 'Maris', 'ocean', 1.08, 0.75, { ...alive, color: '#8a9a5e' });
const lumi = world('lumi', 'Lumi', 'super-saturn', 5.4, 2.8, { radius: 2 });
const aria = world('aria', 'Aria', 'gas', 3.4, 4, { radius: 2.1, color: '#dfae78', rings: true, moons: 2, seed: 418 });
const EARLIER = ['first-life', 'frozen-frontier', 'ring-maker', 'ocean-of-life', 'two-moons', 'stable-system', 'red-giant', 'vanishing-star', 'first-footprints'];
const saved = ({ mode = 'discovery', planets = [maris, lumi], completed = EARLIER, progress = { missionId: 'first-footprints', status: 'complete', planetId: null as string | null, flags: [] as string[] }, met = [] as string[] } = {}) => JSON.stringify({
  format: 'little-cosmos', version: 1,
  universe: { name: 'The Daydream System', mode, planets },
  missions: { progress, completed, unlocked: ['bloom', 'aurora', 'pearl', 'lantern', 'crystal'], discoveries: [...completed, 'world-maker', 'moonrise', 'first-light', 'not-alone', 'rings', 'hello-world', ...met] },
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
const SOMEWHERE_BELOW = 'They’re somewhere below you. Sing back!';
/** Presses the button until the song has been followed all the way. */
async function followIt(down: Locator) {
  const objective = down.getByTestId('objective');
  await expect(objective).toHaveText('Somebody is singing! Follow the light in the clouds.', { timeout: 15_000 });
  await expect(async () => {
    if (await objective.textContent() !== SOMEWHERE_BELOW) await down.getByRole('button', { name: 'Follow it' }).click({ timeout: 1000 });
    await expect(objective).toHaveText(SOMEWHERE_BELOW, { timeout: 2500 });
  }).toPass({ timeout: 25_000 });
}
/** Sings three times, waiting for an answer to each. */
async function singBack(down: Locator, press: (name: string) => Promise<void>) {
  const objective = down.getByTestId('objective');
  for (const next of ['It’s coming closer. Sing again!', 'It’s right underneath you. Once more!', 'Listen.']) {
    await press('Sing back');
    await expect(objective).toHaveText(next, { timeout: 8000 });
  }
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

    test('The Deep Sky, start to finish', async ({ page }) => {
      test.setTimeout(120_000);
      const clean = watchErrors(page);
      const shot = async (name: string) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/ds-${label}-${name}.png`, scale: 'css' }); };
      const fits = async () => { await noOverflow(page); expect(await smallControls(page)).toEqual([]); };
      const down = ground(page, 'Aria');
      const objective = down.getByTestId('objective');
      const bar = down.getByRole('toolbar');

      await open(page, saved());
      await expect(mission(page)).toContainText('The Deep Sky');
      await mission(page).getByRole('button', { name: 'Begin mission' }).click();
      await mission(page).getByRole('button', { name: 'Find Aria' }).click();
      await expect(mission(page).getByTestId('objective')).toHaveText('Go down to Aria, and listen.');
      await mission(page).getByRole('button', { name: 'Go down' }).click();

      // Nobody can be seen, and nothing gives them away.
      await expect(objective).toHaveText('Somebody is singing! Follow the light in the clouds.', { timeout: 15_000 });
      await expect(hud(page)).toHaveAttribute('inert', '');
      for (const name of ['Find', 'Hello', 'Follow']) await expect(bar.getByRole('button', { name, exact: true })).toHaveCount(0);
      await page.waitForTimeout(2500);
      await shot('1-listen');
      await fits();
      await followIt(down);
      await shot('2-found');

      await singBack(down, async (name) => { await down.getByRole('button', { name }).click(); });
      await shot('3-listen');
      await fits();

      // Whoever it is comes up by themselves, and takes the whole screen.
      await expect(down).toHaveAttribute('inert', '', { timeout: 10_000 });
      await page.waitForTimeout(6700);
      await shot('4-rising');
      await expect(objective).toHaveText('So that’s who it was! Tap one to say hello.', { timeout: 20_000 });
      await expect(down).not.toHaveAttribute('inert', '');
      await page.waitForTimeout(700);
      await shot('5-risen');
      await fits();
      await down.getByRole('button', { name: 'Say hello' }).click();
      await expect(objective).toHaveText('Listen! It’s singing to you.');
      await expect(down.getByText('You’ve met a sky whale')).toBeVisible();

      const done = page.getByRole('dialog', { name: 'Nobody had ever sung back.' });
      await expect(done).toBeVisible({ timeout: 20_000 });
      await page.waitForTimeout(2500);
      await shot('6-complete');
      await fits();
      await done.getByRole('button', { name: 'Continue in Free Play' }).click();
      await expect(done).toHaveCount(0);

      // They are there to be found from now on, and there is a new sort of world to make.
      await expect(bar.getByRole('button', { name: 'Find' })).toBeEnabled();
      await down.getByRole('button', { name: 'Go up' }).click();
      await expect(hud(page)).not.toHaveAttribute('inert', '');
      await expect(page.getByTestId('residents')).toHaveText('Living here: a choir of sky whales.');
      await page.waitForTimeout(1500);
      await shot('7-above');
      await fits();
      const { missions } = await kept(page);
      expect(missions.completed).toContain('deep-sky');
      expect(missions.unlocked).toContain('reef');
      expect(missions.discoveries).toContain('met-sky-whale');
      clean();
    });
  });
}

test('can be played with the keyboard, put down halfway, and cut short', async ({ page }) => {
  test.setTimeout(100_000);
  const clean = watchErrors(page);
  await open(page, saved({ planets: [maris, aria], progress: { missionId: 'deep-sky', status: 'active', planetId: 'aria', flags: ['create'] } }));
  const down = ground(page, 'Aria');
  const objective = down.getByTestId('objective');
  const press = async (name: string) => { await down.getByRole('button', { name, exact: true }).focus(); await page.keyboard.press('Enter'); };
  await mission(page).getByRole('button', { name: 'Go down' }).focus();
  await page.keyboard.press('Enter');
  await followIt(down);
  await press('Sing back');
  await expect(objective).toHaveText('It’s coming closer. Sing again!', { timeout: 8000 });
  await page.waitForTimeout(1500); // long enough to be written down

  // Whoever comes back later finds them where they were, still in hiding.
  await page.reload();
  await page.getByRole('button', { name: /^Return to/ }).click();
  await expect(mission(page).getByTestId('objective')).toHaveText('It’s coming closer. Sing again!');
  await mission(page).getByRole('button', { name: 'Sing back' }).focus();
  await page.keyboard.press('Enter');
  await expect(objective).toHaveText('It’s coming closer. Sing again!', { timeout: 10_000 });
  await expect(down.getByRole('toolbar').getByRole('button', { name: 'Hello' })).toHaveCount(0); // nothing gives them away
  await page.waitForTimeout(2500);
  await press('Sing back');
  await expect(objective).toHaveText('It’s right underneath you. Once more!', { timeout: 8000 });
  await press('Sing back');
  await expect(down).toHaveAttribute('inert', '', { timeout: 12_000 });
  // Nobody can miss it by accident. After that they can have seen enough.
  await page.waitForTimeout(2000);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(500);
  await expect(down).toHaveAttribute('inert', '');
  await page.waitForTimeout(7400);
  await page.keyboard.press('Escape');
  await expect(down).not.toHaveAttribute('inert', '', { timeout: 2000 });
  await press('Say hello');
  await expect(page.getByRole('dialog', { name: 'Nobody had ever sung back.' })).toBeVisible({ timeout: 20_000 });
  clean();
});

test('afterwards there is somebody on every giant, and a page about them', async ({ page }) => {
  test.setTimeout(60_000);
  const clean = watchErrors(page);
  await open(page, saved({ mode: 'free', completed: [...EARLIER, 'deep-sky'], met: ['met-sky-whale'] }));
  await page.getByRole('button', { name: /^Select Lumi,/ }).click();
  await expect(page.getByText('Somebody is singing on Lumi')).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId('residents')).toHaveText('Living here: a choir of sky whales.');

  await page.getByRole('button', { name: 'Discoveries' }).click();
  const book = page.getByRole('dialog', { name: 'Discoveries' });
  const guide = book.getByRole('region', { name: 'Field guide' });
  await expect(guide).toContainText('1 of 17 met');
  await expect(guide.getByRole('button')).toHaveCount(17);
  await guide.getByRole('button', { name: 'Not met yet. Somewhere cold. It hums.' }).click();
  await expect(book.getByRole('article', { name: 'Not met yet' })).toContainText('Could you be the first?');
  await noOverflow(page);
  await page.keyboard.press('ArrowLeft');
  await expect(book).toContainText('Somewhere big. Count the legs.');
  await book.getByRole('button', { name: 'Field guide' }).click();
  await guide.getByRole('button', { name: 'Sky whale' }).click();
  const about = book.getByRole('article', { name: 'Sky whale' });
  await about.getByRole('button', { name: 'Hear a sky whale' }).click();
  if (SHOTS) { await page.waitForTimeout(1500); await page.screenshot({ path: `${SHOTS}/ds-guide.png` }); }
  await about.getByRole('button', { name: 'Visit Lumi' }).click();
  await expect(book).toHaveCount(0);
  const down = ground(page, 'Lumi');
  await expect(down.getByRole('toolbar').getByRole('button', { name: 'Hello' })).toBeEnabled({ timeout: 15_000 });
  await page.waitForTimeout(2500);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/ds-lumi.png` });
  await down.getByRole('toolbar').getByRole('button', { name: 'Hello' }).click();
  await page.waitForTimeout(1000);
  clean();
});

test.describe('with reduced motion, in Light mode', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } });
  test('they still come up to see who it was', async ({ page }) => {
    test.setTimeout(90_000);
    const clean = watchErrors(page);
    await page.addInitScript(() => localStorage.setItem('little-cosmos:settings', JSON.stringify({ state: { quality: 'low' }, version: 0 })));
    await open(page, saved({ planets: [maris, aria], progress: { missionId: 'deep-sky', status: 'active', planetId: 'aria', flags: ['create', 'down', 'found', 'follow', 'sung-1', 'sung-2'] } }));
    await mission(page).getByRole('button', { name: 'Sing back' }).click();
    const down = ground(page, 'Aria');
    await expect(down.getByTestId('objective')).toHaveText('It’s right underneath you. Once more!', { timeout: 15_000 });
    await page.waitForTimeout(2500);
    await down.getByRole('button', { name: 'Sing back' }).click();
    await expect(down).toHaveAttribute('inert', '', { timeout: 12_000 });
    await page.waitForTimeout(7000);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/ds-calm.png` });
    await expect(down).not.toHaveAttribute('inert', '', { timeout: 15_000 });
    await down.getByRole('button', { name: 'Say hello' }).click();
    await expect(page.getByRole('dialog', { name: 'Nobody had ever sung back.' })).toBeVisible({ timeout: 20_000 });
    clean();
  });
});
