import { expect, test, type Page } from '@playwright/test';
import { noOverflow, pick, slide, smallControls, watchErrors } from './helpers';

const SHOTS = process.env.SHOTS;

const world = (name: string, type: string, distance: number, phase: number, more: object = {}) =>
  ({ id: name.toLowerCase(), name, type, distance, phase, eccentricity: 0, seed: 7, ...more });
const WORLDS = [
  world('Jove', 'gas', 5.2, 0.4, { seed: 19, color: '#dcb57e', moons: 1 }),
  world('Earth', 'ocean', 1, 2.6, { seed: 238, radius: 1, atmosphere: 0.45, water: 0.72, life: 1, lifeSeeded: true, stability: 1 }),
  world('Rook', 'rocky', 1.6, 1.3, { seed: 77 }),
  world('Facet', 'crystal', 0.68, 4.4, { seed: 31 }),
];

async function open(page: Page, quality?: 'low' | 'high', planets: object[] = WORLDS) {
  const save = JSON.stringify({
    format: 'little-cosmos', version: 1, clock: 0,
    universe: { name: 'Skies', mode: 'free', paused: true, planets },
    missions: { completed: ['first-life', 'frozen-frontier', 'ring-maker'], unlocked: ['aurora', 'pearl'], discoveries: [] },
  });
  await page.addInitScript((s) => { if (!localStorage.getItem('little-cosmos:save:autosave')) localStorage.setItem('little-cosmos:save:autosave', s); }, save);
  if (quality) await page.addInitScript((q) => localStorage.setItem('little-cosmos:settings', JSON.stringify({ state: { quality: q }, version: 0 })), quality);
  await page.goto('/');
  await page.getByRole('button', { name: /^Return to/ }).click();
}
const kept = (page: Page, name: string) =>
  page.evaluate((id) => JSON.parse(localStorage.getItem('little-cosmos:save:autosave')!).universe.planets.find((p: { id: string }) => p.id === id), name.toLowerCase());
const close = (page: Page) => page.getByRole('button', { name: 'Close inspector' }).click();
const GIANTS = ['Jupiter', 'Saturn', 'Uranus', 'Neptune', 'HD 189733 b', 'TrES-2 b'];

for (const [label, viewport, quality] of [['desktop', { width: 1280, height: 800 }, 'high'], ['phone', { width: 390, height: 844 }, 'low']] as const)
  test.describe(label, () => {
    const phone = label === 'phone';
    test.use({ viewport, hasTouch: phone, isMobile: phone, deviceScaleFactor: SHOTS ? 2 : 1 });
    if (SHOTS) test.setTimeout(240_000);
    const shot = async (page: Page, name: string, wait = 3000) => {
      if (!SHOTS) return;
      await page.waitForTimeout(wait);
      await page.screenshot({ path: `${SHOTS}/${label}-${name}.png`, scale: 'css' });
    };

    test('make a giant like a real one', async ({ page }) => {
      const clean = watchErrors(page);
      await open(page, quality);
      await pick(page, 'Jove');
      const clouds = page.getByRole('region', { name: 'Clouds', exact: true });
      const button = (name: string) => clouds.getByRole('button', { name, exact: true });
      for (const name of GIANTS) {
        await button(name).click();
        await expect(button(name)).toHaveAttribute('aria-pressed', 'true');
        await expect(clouds.locator('[aria-label="Like a real giant"] [aria-pressed="true"]')).toHaveCount(1);
        await shot(page, `giant-${name}`, 4500);
      }
      await button('Neptune').click();
      await noOverflow(page);
      expect(await smallControls(page)).toEqual([]);
      await expect.poll(async () => (await kept(page, 'Jove')).clouds?.like, { timeout: 15_000 }).toBe('neptune');
      // It is still itself: only its looks have changed.
      expect(await kept(page, 'Jove')).toMatchObject({ name: 'Jove', distance: 5.2, moons: 1, type: 'ice-giant' });
      await slide(page, 'Stripes', 2);
      await expect(button('Neptune')).toHaveAttribute('aria-pressed', 'false');
      clean();
    });

    test('change a sky', async ({ page }) => {
      const clean = watchErrors(page);
      await open(page, quality);
      const sky = page.getByRole('region', { name: 'Sky', exact: true });
      await pick(page, 'Earth');
      await expect(page.getByRole('slider', { name: 'Magnetic field', exact: true })).toHaveAttribute('aria-valuetext', 'Like Earth’s');
      await shot(page, 'earth-natural', 4500);
      await slide(page, 'Floating clouds', 1);
      await shot(page, 'earth-cloudy');
      await slide(page, 'Floating clouds', 0);
      await slide(page, 'Auroras', 1);
      await page.getByRole('button', { name: 'See its night side' }).click();
      await shot(page, 'earth-night-aurora', 4500);
      await sky.getByRole('switch', { name: 'See its magnetic field' }).click({ force: true });
      await shot(page, 'earth-field', 4500);
      await noOverflow(page);
      await expect.poll(async () => (await kept(page, 'Earth')).sky, { timeout: 15_000 }).toEqual({ clouds: 0, aurora: 1, lines: true });
      await slide(page, 'Magnetic field', 0);
      await expect(page.getByTestId('sky-note')).toContainText('no magnetic field');
      await sky.getByRole('button', { name: 'Back to its natural sky' }).click();
      await expect(page.getByRole('slider', { name: 'Magnetic field', exact: true })).toHaveAttribute('aria-valuetext', 'Like Earth’s');
      await sky.getByRole('switch', { name: 'See its magnetic field' }).click({ force: true });
      await slide(page, 'Floating clouds', 0.7);
      await page.getByRole('button', { name: 'Go down', exact: true }).click();
      await shot(page, 'earth-from-the-ground', 7000);
      await page.keyboard.press('g');
      await close(page);
      for (const name of ['Rook', 'Facet', 'Jove']) {
        await pick(page, name);
        await expect(sky).toBeVisible();
        await slide(page, 'Floating clouds', 0.7);
        await slide(page, 'Auroras', 1);
        await shot(page, `sky-${name}`, 4500);
        await sky.getByRole('switch', { name: 'See its magnetic field' }).click({ force: true });
        await shot(page, `field-${name}`, 4500);
        await close(page);
      }
      clean();
    });

    test('see the star as small as it looks from a world at its real size', async ({ page }) => {
      const clean = watchErrors(page);
      await open(page, quality);
      await page.getByRole('button', { name: 'Compare real sizes' }).first().click();
      await page.getByRole('radio', { name: 'In orbit' }).click();
      const banner = page.getByRole('region', { name: 'Real sizes' });
      await expect(banner).toContainText('The star is 176 times as wide as Rook.');
      await shot(page, 'sun-overview', 4000);
      await pick(page, 'Earth');
      if (!phone) await expect(banner).toContainText('From Earth, the star looks as wide as our Sun does from Earth.');
      await shot(page, 'sun-beside-earth', 4500);
      await page.getByRole('button', { name: 'See its night side' }).click();
      await shot(page, 'sun-behind-earth', 4500);
      await page.getByRole('button', { name: 'Go down', exact: true }).click();
      await shot(page, 'sun-from-the-ground', 7000);
      clean();
    });
  });
