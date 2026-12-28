import { expect, test, type Page } from '@playwright/test';
import { noOverflow, pick as choose, smallControls, watchErrors } from './helpers';

const SHOTS = process.env.SHOTS;

const world = (id: string, name: string, type: string, distance: number, phase: number, more: object = {}) =>
  ({ id, name, type, radius: 0.9, distance, color: '#dcbf95', moons: 0, seed: 238, phase, ...more });
const alive = { atmosphere: 0.45, water: 0.55, waterTarget: 0.55, life: 1, lifeSeeded: true, lights: 0.8, stability: 1 };
const families = [{ kind: 'grazer', place: [0.6, 0.2, 0.77], stage: 'home' }, { kind: 'whale', place: [-0.6, 0.2, 0.77], stage: 'home' }];
const maris = world('maris', 'Maris', 'ocean', 1.08, 0.75, { ...alive, color: '#8a9a5e', nests: families });
const petal = world('petal', 'Petal', 'bloom', 1.12, 2.6, { ...alive, seed: 77, color: '#d9a0c4', nests: families });
const cinder = world('cinder', 'Pebble', 'rocky', 0.6, 4.2, { atmosphere: 0, water: 0 });
const EARLIER = ['first-life', 'frozen-frontier', 'ring-maker', 'ocean-of-life', 'two-moons', 'stable-system', 'red-giant', 'vanishing-star', 'first-footprints'];
const saved = (planets: object[], completed = EARLIER, discoveries: string[] = []) => JSON.stringify({
  format: 'little-cosmos', version: 1,
  universe: { name: 'The Daydream System', mode: 'free', planets },
  missions: {
    progress: { missionId: completed.at(-1), status: 'complete', planetId: null, flags: [] },
    completed, unlocked: ['bloom', 'aurora', 'pearl', 'lantern', 'crystal'], discoveries: [...completed, 'world-maker', 'moonrise', 'first-light', 'not-alone', 'rings', ...discoveries],
  },
});
const open = async (page: Page, save: string) => {
  await page.addInitScript((s) => {
    if (!localStorage.getItem('little-cosmos:save:autosave')) localStorage.setItem('little-cosmos:save:autosave', s);
  }, save);
  await page.goto('/');
  await page.getByRole('button', { name: /^Return to/ }).click();
};
/** On a phone the panel is in front of the other worlds. */
const pick = async (page: Page, name: string) => {
  const close = page.getByRole('button', { name: 'Close inspector' });
  if (await close.isVisible()) await close.click();
  await choose(page, name);
};
const ground = (page: Page, name: string) => page.getByRole('region', { name: `On ${name}` });
const here = (page: Page) => page.getByRole('switch', { name: 'Creatures here' });
const residents = (page: Page) => page.getByTestId('residents');
const kept = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('little-cosmos:save:autosave')!));
const keptWorld = async (page: Page, id: string) => (await kept(page)).universe.planets.find((p: { id: string }) => p.id === id);

for (const [label, viewport] of [['desktop', { width: 1280, height: 800 }], ['phone', { width: 390, height: 844 }]] as const) {
  const phone = label === 'phone';
  test.describe(label, () => {
    test.use({ viewport, hasTouch: phone, isMobile: phone });

    test('one world can be quiet while its neighbour is full of life, and nobody is lost', async ({ page }) => {
      const clean = watchErrors(page);
      const shot = async (name: string) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/qw-${label}-${name}.png` }); };
      await open(page, saved([maris, petal, cinder]));
      await pick(page, 'Maris');
      await expect(residents(page)).toHaveText('Living here: a herd and a pod.');
      await expect(here(page)).toBeChecked();
      await here(page).click();
      await expect(here(page)).not.toBeChecked();
      await expect(residents(page)).toContainText('Nobody lives here, because you asked for quiet.');
      await expect(page.getByRole('group', { name: 'Egg basket' })).toHaveCount(0);
      await shot('panel');
      await noOverflow(page);

      // Down there it is only the player and the place: nothing greyed out.
      await page.getByRole('button', { name: 'Go down' }).click();
      const bar = ground(page, 'Maris').getByRole('toolbar');
      await page.waitForTimeout(3000);
      await shot('ground');
      for (const name of ['Find', 'Hello', 'Tap egg', 'Follow', 'Basket']) await expect(bar.getByRole('button', { name, exact: true })).toHaveCount(0);
      await expect(bar.getByRole('button', { disabled: true })).toHaveCount(0);
      expect(await smallControls(page)).toEqual([]);
      await bar.getByRole('button', { name: 'Go up' }).click();

      // The one next door is as busy as ever.
      await pick(page, 'Petal');
      await expect(residents(page)).toHaveText('Living here: a herd and a pod.');
      await expect(here(page)).toBeChecked();
      // A bare rock has nobody to put away.
      await pick(page, 'Pebble');
      await expect(page.getByTestId('env-state')).toBeVisible();
      await expect(here(page)).toHaveCount(0);

      // It is still quiet after a break, and everybody is still there.
      await page.waitForTimeout(1500);
      expect(await keptWorld(page, 'maris')).toMatchObject({ quiet: true, nests: families.map(({ kind, stage }) => ({ kind, stage })) });
      await page.reload();
      await page.getByRole('button', { name: /^Return to/ }).click();
      await pick(page, 'Maris');
      await expect(here(page)).not.toBeChecked();
      await here(page).click();
      await expect(residents(page)).toHaveText('Living here: a herd and a pod.');
      await page.waitForTimeout(1500);
      const now = await keptWorld(page, 'maris');
      expect(now.quiet).toBeUndefined();
      expect(now.nests).toHaveLength(2);
      clean();
    });
  });
}

test('nobody comes back without being asked', async ({ page }) => {
  test.setTimeout(90_000);
  const clean = watchErrors(page);
  await open(page, saved([{ ...maris, quiet: true }, petal], EARLIER, ['met-lanternhorn']));
  // From the field guide.
  await page.getByRole('button', { name: 'Discoveries' }).click();
  const book = page.getByRole('dialog', { name: 'Discoveries' });
  await book.getByRole('region', { name: 'Field guide' }).getByRole('button', { name: 'Lanternhorn' }).click();
  await book.getByRole('button', { name: 'Visit Maris' }).click();
  const question = page.getByRole('dialog', { name: 'Maris is a quiet world' });
  await expect(question).toContainText('Wake its families?');
  await question.getByRole('button', { name: 'Keep it quiet' }).click();
  await expect(question).toHaveCount(0);
  await expect(ground(page, 'Maris')).toHaveCount(0);
  await pick(page, 'Maris');
  await expect(here(page)).not.toBeChecked();

  // The switch for every world at once still works, and has the last word.
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('switch', { name: 'Animals on living worlds' }).click();
  await page.keyboard.press('Escape');
  await pick(page, 'Petal');
  await expect(here(page)).not.toBeChecked();
  await here(page).click();
  const everywhere = page.getByRole('dialog', { name: 'The animals are put away' });
  await everywhere.getByRole('button', { name: 'Not now' }).click();
  await expect(here(page)).not.toBeChecked();

  // A mission about somebody asks first, and doesn't begin without them.
  await page.getByRole('button', { name: 'Discoveries' }).click();
  await book.getByRole('button', { name: 'Play The Deep Sky' }).click();
  await everywhere.getByRole('button', { name: 'Not now' }).click();
  await expect(page.getByRole('region', { name: 'Mission' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Discoveries' }).click();
  await book.getByRole('button', { name: 'Play The Deep Sky' }).click();
  await everywhere.getByRole('button', { name: 'Bring them back' }).click();
  await expect(page.getByRole('region', { name: 'Mission' }).getByRole('button', { name: 'Find Aria' })).toBeVisible();
  // Everybody is back, except on the world that was asked to be quiet.
  await pick(page, 'Petal');
  await expect(here(page)).toBeChecked();
  await pick(page, 'Maris');
  await expect(here(page)).not.toBeChecked();
  clean();
});

test('a quiet world lays no eggs, however long somebody stays', async ({ page }) => {
  const clean = watchErrors(page);
  await open(page, saved([{ ...maris, nests: undefined }]));
  await pick(page, 'Maris');
  await here(page).click(); // before the first eggs are due
  await page.waitForTimeout(6000);
  await page.getByRole('button', { name: 'Go down' }).click();
  await page.waitForTimeout(3000);
  await ground(page, 'Maris').getByRole('button', { name: 'Go up' }).click();
  await page.waitForTimeout(1500);
  expect((await keptWorld(page, 'maris')).nests).toBeUndefined();
  await here(page).click();
  await expect(residents(page)).toContainText('eggs', { timeout: 15_000 });
  clean();
});
