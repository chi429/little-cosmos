import { expect, test, type Page } from '@playwright/test';
import { noOverflow, pick, slide, smallControls, watchErrors } from './helpers';

const SHOTS = process.env.SHOTS;

const world = (name: string, type: string, distance: number, phase: number, more: object = {}) =>
  ({ id: name.toLowerCase(), name, type, distance, phase, eccentricity: 0, seed: 7, ...more });
/** A giant; then a hot world, a mild one and a cold one, for air to thicken on; and a world whose air is already as thick as it gets by itself. */
const WORLDS = [
  world('Jove', 'gas', 5.2, 0.4, { seed: 19, color: '#dcb57e' }),
  world('Vesper', 'rocky', 0.72, 1.3, { seed: 77, color: '#b99b6b' }),
  world('Maris', 'ocean', 1.1, 2.6, { seed: 238, water: 0.72, life: 1, lifeSeeded: true, stability: 1 }),
  world('Tye', 'ice', 9.58, 3.9, { seed: 91 }),
  world('Boreal', 'aurora', 1.5, 5.2, { seed: 44 }),
];

async function open(page: Page, planets: object[] = WORLDS, quality?: 'low' | 'high') {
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
const air = async (page: Page, value: number) => {
  const slider = page.getByRole('slider', { name: 'Atmosphere', exact: true });
  if (!(await slider.isVisible())) await page.locator('summary', { hasText: 'Air and motion' }).click();
  await slider.fill(String(value));
};

for (const [label, viewport] of [['desktop', { width: 1280, height: 800 }], ['phone', { width: 390, height: 844 }]] as const)
  test.describe(label, () => {
    const phone = label === 'phone';
    test.use({ viewport, hasTouch: phone, isMobile: phone, deviceScaleFactor: SHOTS ? 2 : 1 });
    // Taking the pictures means waiting for each one to settle.
    if (SHOTS) test.setTimeout(240_000);
    const shot = async (page: Page, name: string, wait = 2600) => {
      if (!SHOTS) return;
      await page.waitForTimeout(wait);
      await page.screenshot({ path: `${SHOTS}/${label}-${name}.png`, scale: 'css' });
    };

    test('arrange the clouds of a giant', async ({ page }) => {
      const clean = watchErrors(page);
      await open(page);
      await pick(page, 'Jove');
      const clouds = page.getByRole('region', { name: 'Clouds' });
      await expect(clouds).toBeVisible();
      await expect(page.getByRole('region', { name: 'Landscape' })).toHaveCount(0);
      await shot(page, 'giant-as-it-formed', 4000);
      // As it formed, there is nothing to put back.
      await expect(clouds.getByRole('button', { name: 'Put its clouds back' })).toHaveCount(0);

      for (const [name, low, high] of [['Stripes', 'Few', 'Many'], ['Stripe strength', 'None', 'Bold'], ['Swirl', 'Smooth', 'Wild'], ['Storms', 'None', 'Many']] as const) {
        const slider = page.getByRole('slider', { name, exact: true });
        await slider.fill(await slider.getAttribute('min') ?? '0');
        await expect(slider).toHaveAttribute('aria-valuetext', low);
        await shot(page, `giant-${name.toLowerCase().replace(' ', '-')}-least`);
        await slider.fill(await slider.getAttribute('max') ?? '2');
        await expect(slider).toHaveAttribute('aria-valuetext', high);
        await shot(page, `giant-${name.toLowerCase().replace(' ', '-')}-most`);
        await slider.fill('1');
      }
      await slide(page, 'Storms', 0.1);
      await expect(page.getByRole('slider', { name: 'Storms', exact: true })).toHaveAttribute('aria-valuetext', 'One');

      const stripe = clouds.getByRole('button', { name: 'Stripe colour #7c4a30' });
      const storm = clouds.getByRole('button', { name: 'Storm colour #c4502c' });
      await expect(clouds.getByRole('button', { name: 'Natural stripe colour' })).toHaveAttribute('aria-pressed', 'true');
      await stripe.click();
      await storm.click();
      await expect(stripe).toHaveAttribute('aria-pressed', 'true');
      await expect(storm).toHaveAttribute('aria-pressed', 'true');
      await clouds.getByRole('button', { name: 'Shuffle' }).click();
      await noOverflow(page);
      expect(await smallControls(page)).toEqual([]);
      await shot(page, 'giant-own-colours');

      // It is all kept, and is still there after coming back.
      await expect.poll(async () => (await kept(page, 'Jove')).clouds, { timeout: 15_000 }).toMatchObject({ storms: 0.1, belts: '#7c4a30', spots: '#c4502c' });
      // The shuffle may be kept a moment after the colours are.
      await expect.poll(async () => (await kept(page, 'Jove')).clouds.shuffle, { timeout: 15_000 }).toBeGreaterThan(0);
      await page.reload();
      await page.getByRole('button', { name: /^Return to/ }).click();
      await pick(page, 'Jove');
      await expect(stripe).toHaveAttribute('aria-pressed', 'true');
      await expect(page.getByRole('slider', { name: 'Storms', exact: true })).toHaveAttribute('aria-valuetext', 'One');

      // Its clouds can be seen from inside them as well.
      await page.getByRole('button', { name: 'Go down into the clouds' }).click();
      await shot(page, 'giant-own-colours-from-inside', 6000);
      await page.keyboard.press('g');

      await clouds.getByRole('button', { name: 'Put its clouds back' }).click();
      await clouds.getByRole('button', { name: 'Keep' }).click();
      await expect(stripe).toHaveAttribute('aria-pressed', 'true');
      await clouds.getByRole('button', { name: 'Put its clouds back' }).click();
      await clouds.getByRole('button', { name: 'Put back', exact: true }).click();
      await expect(clouds.getByRole('button', { name: 'Natural stripe colour' })).toHaveAttribute('aria-pressed', 'true');
      await expect(page.getByRole('slider', { name: 'Storms', exact: true })).toHaveAttribute('aria-valuetext', 'Several');
      await expect.poll(async () => (await kept(page, 'Jove')).clouds, { timeout: 15_000 }).toBeUndefined();

      // Every kind of giant has clouds to arrange, and nothing else has.
      for (const kind of ['Hot Jupiter', 'Super Saturn', 'Ice giant', 'Pearl giant']) {
        await page.getByRole('combobox', { name: 'Planet type' }).selectOption({ label: kind });
        await expect(clouds).toBeVisible();
        await slide(page, 'Stripe strength', 1.6);
        await clouds.getByRole('button', { name: 'Stripe colour #2f5488' }).click();
        await clouds.getByRole('button', { name: 'Storm colour #f3ecdc' }).click();
        await shot(page, `giant-${kind.toLowerCase().replace(' ', '-')}`, 3500);
      }
      await close(page);
      await pick(page, 'Maris');
      await expect(clouds).toHaveCount(0);
      clean();
    });

    test('thicken the air until it hides the ground', async ({ page }) => {
      const clean = watchErrors(page);
      await open(page);
      const note = page.getByTestId('air-note');

      // No world is hazy until somebody makes it so: not even one whose air is as thick as air gets by itself.
      await pick(page, 'Boreal');
      await air(page, 0.9);
      await expect(note).toHaveCount(0);
      await close(page);

      await pick(page, 'Maris');
      await shot(page, 'mild-clear', 4000);
      await air(page, 0.9);
      await expect(note).toHaveCount(0);
      await air(page, 0.95);
      await expect(note).toHaveText('Air this thick hides the ground, as it does on Venus and on Titan.');
      await shot(page, 'mild-half');
      await air(page, 1);
      await shot(page, 'mild-thick');
      await noOverflow(page);
      // It is only a look: nobody who lives there minds.
      await expect(page.getByTestId('env-state')).toContainText('Thriving');
      await page.getByRole('button', { name: 'Go down' }).click();
      await shot(page, 'mild-thick-from-the-ground', 7000);
      await page.keyboard.press('g');
      await close(page);

      await pick(page, 'Vesper');
      await air(page, 1);
      await expect(note).toContainText('as it does on Venus.');
      await shot(page, 'hot-thick', 4000);
      await close(page);

      await pick(page, 'Tye');
      await air(page, 1);
      await expect(note).toContainText('as it does on Titan');
      await shot(page, 'cold-thick', 4000);
      await close(page);

      await pick(page, 'Jove');
      await air(page, 1);
      await expect(note).toHaveText('Haze this deep hides its stripes. Saturn’s are faint for the same reason.');
      await shot(page, 'giant-thick', 4000);
      await air(page, 0.8);
      await expect(note).toHaveCount(0);
      clean();
    });

    test('the same in the lighter drawing that phones start with', async ({ page }) => {
      test.skip(!SHOTS && !phone, 'only for its pictures');
      const clean = watchErrors(page);
      await open(page, WORLDS, 'low');
      await pick(page, 'Vesper');
      await air(page, 1);
      await shot(page, 'light-hot-thick', 4000);
      await close(page);
      await pick(page, 'Jove');
      await slide(page, 'Stripe strength', 2);
      await slide(page, 'Storms', 2);
      await shot(page, 'light-giant-bold', 4000);
      await air(page, 1);
      await expect(page.getByTestId('air-note')).toBeVisible();
      clean();
    });
  });
