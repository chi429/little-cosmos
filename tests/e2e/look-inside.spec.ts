import { expect, test, type Page } from '@playwright/test';
import { locate, noOverflow, smallControls, watchErrors } from './helpers';

const SHOTS = process.env.SHOTS;
const land = { kind: 'natural', height: 1, detail: 1, shuffle: 0 };
const world = (id: string, type: string, distance: number, more: object = {}) => {
  const p = { id, name: id[0]!.toUpperCase() + id.slice(1), type, radius: 1, distance, moons: 0, phase: 4.2, rings: false, quiet: true, seed: 238, atmosphere: 0.4, water: 0, life: 0, lights: 0, color: '#9c7b5c', land, ...more } as Record<string, unknown>;
  return { ...p, waterTarget: p.water, lifeSeeded: false };
};
const open = async (page: Page, ...planets: object[]) => {
  await page.addInitScript((s) => localStorage.setItem('little-cosmos:save:autosave', s), JSON.stringify({
    format: 'little-cosmos', version: 1, universe: { name: 'T', mode: 'free', planets },
    missions: { progress: null, completed: ['first-life'], unlocked: [], discoveries: ['first-life'] },
  }));
  await page.goto('/');
  await page.getByRole('button', { name: /^Return to/ }).click();
};
const select = async (page: Page, name: string) => {
  const close = page.getByRole('button', { name: 'Close inspector' });
  if (await close.isVisible()) await close.click();
  await page.getByRole('button', { name: new RegExp(`^Select ${name},`) }).click();
  await page.waitForTimeout(1500);
};
const layers = (page: Page, name: string) => page.getByRole('list', { name: `Inside ${name}` });
const look = (page: Page) => page.getByRole('button', { name: 'Look inside', exact: true });
const shut = (page: Page) => page.getByRole('button', { name: 'Close it', exact: true });

for (const [label, viewport] of [
  ['desktop', { width: 1440, height: 900 }],
  ['tablet', { width: 1024, height: 768 }],
  ['phone-390', { width: 390, height: 844 }],
  ['phone-320', { width: 320, height: 568 }],
] as const) {
  const phone = label.startsWith('phone');
  test.describe(label, () => {
    test.use({ viewport, hasTouch: phone, isMobile: phone, deviceScaleFactor: 1 });

    test('open a world, meet what is in it, and close it again', async ({ page }) => {
      const clean = watchErrors(page);
      const shot = async (name: string) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/li-${label}-${name}.png` }); };
      await open(page, world('maris', 'ocean', 1.1, { water: 0.6 }), world('brine', 'gas', 5.2, { radius: 1.8, color: '#d9b27c' }));
      await select(page, 'Maris');
      await look(page).click();
      const list = layers(page, 'Maris');
      await expect(list.getByRole('button')).toHaveText(['Deep sea', 'Hot ice', 'Crust', 'Hot rock', 'Sea of melted iron', 'Iron heart']);
      await page.waitForTimeout(1800);
      await shot('open');

      // Every one of them has a card, and only one card is out at a time.
      for (const name of ['Sea of melted iron', 'Iron heart', 'Deep sea']) {
        await list.getByRole('button', { name }).click();
        await expect(list.locator('[aria-expanded=true]')).toHaveText([name]);
        await expect(list.getByText(/km down|right at the top/)).toHaveCount(1);
        await noOverflow(page);
        expect(await smallControls(page)).toEqual([]);
      }
      await shot('card');
      await page.getByRole('button', { name: 'Knock', exact: true }).click();
      await page.waitForTimeout(900);
      await shot('knock');
      await shut(page).click();
      await expect(list).toBeHidden();
      await expect(look(page)).toBeVisible();

      // A giant has no ground, and can be opened all the same.
      await select(page, 'Brine');
      await look(page).click();
      await expect(layers(page, 'Brine').getByRole('button').last()).toHaveText('A heart with no edge');
      // Whoever goes elsewhere leaves it shut.
      await select(page, 'Maris');
      await select(page, 'Brine');
      await expect(layers(page, 'Brine')).toBeHidden();
      clean();
    });
  });
}

test.describe('in the hand', () => {
  test.use({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });

  test('tap a layer to pick it out', async ({ page }) => {
    const clean = watchErrors(page);
    await open(page, world('cinder', 'rocky', 1.1));
    await select(page, 'Cinder');
    await look(page).click();
    await page.waitForTimeout(2600);
    const { x, y } = await locate(page, 'Cinder');
    const out = layers(page, 'Cinder').locator('[aria-expanded=true]');
    // The hole faces whoever opened it, so the heart is right in the middle.
    await page.mouse.click(x, y);
    await expect(out).toHaveText(['Iron heart']);
    // A drag is for looking round, and picks nothing out.
    await page.mouse.move(x - 90, y);
    await page.mouse.down();
    await page.mouse.move(x - 60, y, { steps: 4 });
    await page.mouse.up();
    await expect(out).toHaveText(['Iron heart']);
    clean();
  });

  test('every kind of world opens, and closes by itself on the way down', async ({ page }) => {
    test.setTimeout(100_000);
    const clean = watchErrors(page);
    const kinds = ['ice', 'dwarf', 'bloom', 'aurora', 'lantern', 'reef', 'hot-jupiter', 'super-saturn', 'ice-giant', 'pearl', 'crystal'];
    await open(page, ...kinds.map((type, i) => world(type.replace('-', ''), type, 0.6 * 1.45 ** i, { water: 0.3, radius: 0.9 })));
    for (const kind of kinds) {
      const name = kind[0]!.toUpperCase() + kind.replace('-', '').slice(1);
      await select(page, name);
      await look(page).click();
      await expect(layers(page, name)).toBeVisible();
      await page.waitForTimeout(700);
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/li-kind-${kind}.png` });
      if (kind !== 'bloom') continue;
      await page.getByRole('button', { name: 'Go down', exact: true }).click();
      await expect(layers(page, name)).toBeHidden();
      await page.getByRole('button', { name: 'Go up' }).click();
      await expect(look(page)).toBeVisible({ timeout: 15_000 });
    }
    clean();
  });
});
