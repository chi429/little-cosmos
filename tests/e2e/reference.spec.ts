import { test, type Page } from '@playwright/test';

/**
 * The same views, every time, for comparing how the game looks before and after a change:
 * SHOTS=some/folder npx playwright test reference
 * Nothing is checked, so without SHOTS it doesn't run.
 */
const SHOTS = process.env.SHOTS;

const world = (id: string, type: string, distance: number, phase: number, more: object) =>
  ({ id: id.toLowerCase(), name: id, type, distance, phase, eccentricity: 0.03, ...more });
const alive = { life: 1, lifeSeeded: true, stability: 1 };
/** Paused, with every seed and place fixed. */
const fixed = JSON.stringify({
  format: 'little-cosmos', version: 1, clock: 100,
  universe: {
    name: 'Reference', mode: 'free', paused: true,
    planets: [
      world('Ember', 'rocky', 0.46, 2.2, { radius: 0.62, color: '#c2602f', atmosphere: 0.08, seed: 77 }),
      world('Maris', 'ocean', 1.22, 0.75, { radius: 0.98, color: '#8a9a5e', moons: 1, seed: 238, ...alive }),
      world('Petal', 'bloom', 1.36, 3.6, { seed: 512, ...alive }),
      world('Solace', 'gas', 2.45, 5.35, { radius: 1.95, color: '#dcb57e', moons: 2, seed: 19 }),
      world('Lumi', 'ice', 3.75, 3.4, { radius: 0.84, color: '#cfe6ee', seed: 91 }),
      world('Veil', 'aurora', 1.55, 5, { seed: 655, ...alive }),
    ],
  },
  // Everything these worlds would earn has been earned already, so no message covers the view or gets in the way of a drag.
  missions: { completed: ['first-life', 'frozen-frontier', 'ring-maker'], unlocked: ['bloom', 'aurora', 'pearl'], discoveries: ['world-maker', 'garden-pair', 'moonrise'] },
});

/** Turns the view round to the dark side of the world on show. */
async function toNight(page: Page, width: number, height: number) {
  for (let i = 0; i < 2; i++) {
    await page.mouse.move(width * 0.5, height * 0.3);
    await page.mouse.down();
    await page.mouse.move(width * 0.5 - height * 0.42, height * 0.3, { steps: 10 });
    await page.mouse.up();
  }
  await page.waitForTimeout(1500);
}

for (const [label, width, height] of [['desktop', 1440, 900], ['phone', 390, 844]] as const) {
  const phone = label === 'phone';
  test.describe(label, () => {
    test.use({ viewport: { width, height }, isMobile: phone, hasTouch: phone, deviceScaleFactor: 2 });
    test.skip(!SHOTS, 'only makes pictures');
    test('reference views', async ({ page }) => {
      test.setTimeout(120_000);
      const shot = async (name: string, wait = 4200) => {
        await page.waitForTimeout(wait);
        await page.screenshot({ path: `${SHOTS}/ref-${label}-${name}.png`, scale: 'css' });
      };
      const visit = async (name: string) => {
        // The list of worlds is behind the open panel on a phone.
        const close = page.getByRole('button', { name: 'Close inspector' });
        if (phone && await close.isVisible()) await close.click();
        await page.getByRole('button', { name: new RegExp(`^Select (the )?${name},`) }).evaluate((b) => (b as HTMLElement).click());
      };
      await page.addInitScript((save) => localStorage.setItem('little-cosmos:save:autosave', save), fixed);
      await page.goto('/');
      await page.getByRole('button', { name: /^Return to/ }).click();
      await shot('1-system', 6000);
      await visit('Maris');
      await shot('2-living-day');
      await toNight(page, width, height);
      await shot('3-living-night', 0);
      for (const [i, name] of ['Petal', 'Veil', 'Solace', 'Lumi', 'Ember', 'star'].entries()) {
        await visit(name);
        await shot(`${i + 4}-${name.toLowerCase()}`);
      }
    });
  });
}
