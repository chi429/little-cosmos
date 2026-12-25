import { expect, test, type Page } from '@playwright/test';
import { noOverflow, smallControls, watchErrors } from './helpers';

const SHOTS = process.env.SHOTS;
const land = { kind: 'natural', height: 1, detail: 1, shuffle: 0 };
const world = (id: string, type: string, more: object = {}) => {
  const p = { id, name: id[0]!.toUpperCase() + id.slice(1), type, radius: 1, distance: 1.1, moons: 0, phase: 4.2, rings: false, quiet: true, seed: 238, atmosphere: 0.4, water: 0, life: 0, lights: 0, color: '#9c7b5c', land, ...more };
  return { ...p, waterTarget: p.water, lifeSeeded: false };
};
/** Goes in by the buttons that a player has. */
const goIn = async (page: Page, planet: ReturnType<typeof world>) => {
  await page.addInitScript((s) => localStorage.setItem('little-cosmos:save:autosave', s), JSON.stringify({
    format: 'little-cosmos', version: 1, universe: { name: 'T', mode: 'free', planets: [planet] },
    missions: { progress: null, completed: ['first-life'], unlocked: [], discoveries: ['first-life'] },
  }));
  await page.goto('/');
  await page.getByRole('button', { name: /^Return to/ }).click();
  await page.getByRole('button', { name: new RegExp(`^Select ${planet.name},`) }).click();
  await page.getByRole('button', { name: 'Look inside', exact: true }).click();
  await into(page).click();
  await expect(inside(page, planet.name)).toBeVisible();
};
const into = (page: Page) => page.getByRole('button', { name: 'Go in', exact: true });
const inside = (page: Page, name: string) => page.getByRole('region', { name: `Inside ${name}` });
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const card = (page: Page) => page.getByTestId('ride-card');
const name = (page: Page) => page.getByRole('region', { name: /^Inside / }).getByRole('status');
/** Kilometres down, as it says on screen. */
const km = async (page: Page) => { const t = await page.getByTestId('ride-depth').textContent(); return Number(/([\d,]+) km/.exec(t ?? '')?.[1]?.replace(/,/g, '') ?? 0); };
/** It glides to a stop in 2.7 seconds, or in 54 pictures where they come slowly, since no picture counts for more than a twentieth of a second. */
const atRest = (page: Page) => page.evaluate(() => new Promise<void>((done) => {
  const from = performance.now();
  let seen = 0;
  const look = () => (++seen > 60 && performance.now() - from > 3000 ? done() : requestAnimationFrame(look));
  requestAnimationFrame(look);
}));
const weight = async (page: Page) => Number((await page.getByTestId('ride-weight').textContent())!.replace('%', ''));

for (const [label, viewport] of [
  ['desktop', { width: 1440, height: 900 }],
  ['phone-390', { width: 390, height: 844 }],
  ['phone-320', { width: 320, height: 568 }],
  ['phone-side', { width: 844, height: 390 }],
] as const) {
  const phone = label.startsWith('phone');
  test.describe(label, () => {
    test.use({ viewport, hasTouch: phone, isMobile: phone, deviceScaleFactor: 1 });

    test('hold to go down, let go to stop, look about, and come back out', async ({ page }) => {
      const clean = watchErrors(page);
      await goIn(page, world('terra', 'rocky', { water: 0.6 }));
      await expect(name(page)).toHaveText('Sea');
      await expect(page.getByTestId('ride-depth')).toHaveText('Right at the top');
      expect(await weight(page)).toBe(100);
      // Nothing of what is outside is in the way, or can be pressed by accident.
      await expect(page.locator('[data-layout]')).toHaveAttribute('inert');
      expect(await page.evaluate(() => document.elementFromPoint(innerWidth / 2, innerHeight / 2)?.getAttribute('data-testid'))).toBe('ride-window');

      const box = (await button(page, 'Down').boundingBox())!;
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      // Off the edge of the button is still holding it.
      await page.mouse.move(box.x + box.width / 2, box.y - 60);
      await expect(name(page)).toHaveText('Crust', { timeout: 20_000 });
      await expect(card(page)).toHaveCount(0);
      await page.mouse.up();
      await atRest(page);
      const deep = await km(page);
      expect(deep).toBeGreaterThan(20);
      await page.waitForTimeout(1000);
      expect(await km(page)).toBe(deep);

      await button(page, 'Tell me').click();
      await expect(card(page).getByRole('heading')).toHaveText('Crust');
      await noOverflow(page);
      expect(await smallControls(page)).toEqual([]);
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/in-${label}.png` });
      await button(page, 'Close this card').click();
      await expect(card(page)).toHaveCount(0);

      // Dragging looks about. It doesn't go anywhere.
      const view = page.getByTestId('ride-window');
      await view.hover({ position: { x: viewport.width / 2, y: viewport.height / 2 } });
      await page.mouse.down();
      await page.mouse.move(viewport.width / 2 + 80, viewport.height / 2 - 40, { steps: 4 });
      await page.mouse.up();
      expect(await km(page)).toBe(deep);

      await button(page, 'Go out').click();
      await expect(inside(page, 'Terra')).toHaveCount(0);
      // Back where it began, with the world still open and the layer picked out that the ship got to.
      await expect(into(page)).toBeFocused();
      await expect(page.getByRole('list', { name: 'Inside Terra' }).locator('[aria-expanded=true]')).toHaveText(['Crust']);
      await expect(page.locator('[data-layout]')).not.toHaveAttribute('inert');
      clean();
    });
  });
}

test.describe('for whoever would rather not see it rush by', () => {
  test.use({ viewport: { width: 390, height: 844 }, contextOptions: { reducedMotion: 'reduce' } });
  for (const [planet, layers, record] of [
    [world('terra', 'rocky', { water: 0.6 }), ['Sea', 'Crust', 'Hot rock', 'Sea of melted iron', 'Iron heart'], 'Nobody has ever reached deeper than this'],
    [world('brine', 'gas', { radius: 1.8, distance: 5.2 }), ['Clouds', 'Gas that turns to liquid', 'Rain of helium', 'Hydrogen like metal', 'A heart with no edge'], 'Nothing has ever sent word from deeper than this'],
  ] as const) {
    test(`${planet.name}: one layer at a time, down to where everything floats`, async ({ page }) => {
      const clean = watchErrors(page);
      await goIn(page, planet);
      const met: string[] = [];
      let deep = 0;
      let flagged = false;
      for (const _ of layers) {
        await button(page, 'Down').click();
        await expect.poll(() => km(page)).toBeGreaterThan(deep);
        deep = await km(page);
        met.push((await name(page).textContent())!);
        flagged ||= (await card(page).getByRole('heading', { name: record }).count()) > 0;
        if (SHOTS) await page.screenshot({ path: `${SHOTS}/in-${planet.id}-${met.length}.png` });
        await page.waitForTimeout(500);
        flagged ||= (await card(page).getByRole('heading', { name: record }).count()) > 0;
      }
      expect(met).toEqual(layers);
      expect(flagged).toBe(true);
      await button(page, 'Down').click();
      await expect(name(page)).toHaveText('The middle');
      await expect.poll(() => weight(page)).toBe(0);
      await expect(button(page, 'Down')).toHaveAttribute('aria-disabled', 'true');
      await expect(card(page).getByRole('heading')).toHaveText('The middle', { timeout: 8000 });
      await button(page, 'About the ship').click();
      await expect(card(page)).toContainText('Make-believe');
      await noOverflow(page);
      expect(await smallControls(page)).toEqual([]);
      await button(page, 'Up').click();
      await expect(name(page)).toHaveText(layers.at(-1)!);
      expect(await weight(page)).toBeGreaterThan(5);
      await button(page, 'Go out').click();
      await expect(into(page)).toBeFocused();
      clean();
    });
  }
});

test('with only a keyboard', async ({ page }) => {
  const clean = watchErrors(page);
  await goIn(page, world('terra', 'rocky', { water: 0.6 }));
  await expect(button(page, 'Go out')).toBeFocused();
  // Space goes down as well, and no longer stops the clock.
  await page.keyboard.down(' ');
  await page.waitForTimeout(1500);
  await page.keyboard.up(' ');
  await expect(inside(page, 'Terra')).toBeVisible();
  expect(await km(page)).toBeGreaterThan(1);
  await page.waitForTimeout(1500);
  const deep = await km(page);
  await page.keyboard.down('ArrowUp');
  await expect(page.getByTestId('ride-depth')).toHaveText('Right at the top', { timeout: 15_000 });
  await page.keyboard.up('ArrowUp');
  expect(deep).toBeGreaterThan(1);
  await page.keyboard.press('Escape');
  await expect(inside(page, 'Terra')).toHaveCount(0);
  await expect(button(page, 'Pause time')).toBeVisible();
  clean();
});
