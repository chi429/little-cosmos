import { expect, test, type Page } from '@playwright/test';
import { STAR_INFO, createStar } from '../../src/simulation/stars';
import { noOverflow, pick, smallControls, watchErrors } from './helpers';

const SHOTS = process.env.SHOTS;

const saved = (star: object) => JSON.stringify({
  format: 'little-cosmos', version: 1,
  universe: {
    name: 'The Daydream System', mode: 'free', star,
    planets: [
      { id: 'ember', name: 'Ember', type: 'rocky', radius: 0.55, distance: 0.62, color: '#d9795a', seed: 12, phase: 2.2 },
      { id: 'lumi', name: 'Lumi', type: 'ice', radius: 0.7, distance: 3.4, color: '#bfe3ee', seed: 77, phase: 4 },
    ],
  },
  missions: { completed: [], unlocked: [], discoveries: [] },
});

/** How much of the sky glows gold just now. Nothing but hot gas is that bright where no star shines. The panels are left out: they have little gold stars of their own. */
const glowing = async (page: Page) => {
  const png = await page.screenshot({ scale: 'css', style: 'body * { visibility: hidden !important } canvas[data-engine] { visibility: visible !important }' });
  return page.evaluate(async (data) => {
    const image = new Image();
    image.src = `data:image/png;base64,${data}`;
    await image.decode();
    const c = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height }).getContext('2d')!;
    c.drawImage(image, 0, 0);
    const { data: px } = c.getImageData(0, 0, image.width, image.height);
    let gold = 0;
    for (let i = 0; i < px.length; i += 4) if (px[i]! > 225 && px[i + 1]! > 120 && px[i + 2]! < px[i + 1]! * 0.9) gold++;
    return gold / (px.length / 4);
  }, png.toString('base64'));
};

// A phone draws it the lighter way, with nothing bent behind it, so both ways are looked at.
for (const [label, viewport] of [['desktop', { width: 1280, height: 800 }], ['phone', { width: 390, height: 844 }]] as const)
  test.describe(label, () => {
    const phone = label === 'phone';
    test.use({ viewport, hasTouch: phone, isMobile: phone, deviceScaleFactor: SHOTS ? 2 : 1 });
    const shot = async (page: Page, name: string, wait = 600) => {
      if (!SHOTS) return;
      await page.waitForTimeout(wait);
      await page.screenshot({ path: `${SHOTS}/hole-${label}-${name}.png`, scale: 'css' });
    };

    const open = async (page: Page, star: object) => {
      await page.addInitScript((s) => {
        if (!localStorage.getItem('little-cosmos:save:autosave')) localStorage.setItem('little-cosmos:save:autosave', s);
      }, saved(star));
      await page.goto('/');
      await page.getByRole('button', { name: /^Return to/ }).click();
      await expect(page.getByRole('navigation', { name: 'Planets' })).toBeVisible();
    };
    const toStar = (page: Page) => page.getByRole('navigation', { name: 'Planets' }).getByRole('button', { name: /^Select the star,/ }).click();

    test('a new black hole glows from the start, until its ring is turned off', async ({ page }) => {
      const clean = watchErrors(page);
      await open(page, createStar('yellow'));
      await toStar(page);
      await page.getByRole('region', { name: 'Kind of star' }).getByRole('button', { name: 'Black hole' }).click();
      const ring = page.getByRole('switch', { name: /^Glowing ring/ });
      await expect(ring).toBeChecked();
      await expect(page.getByTestId('no-warm-zone')).toContainText('The glowing gas lights the worlds');
      await noOverflow(page);
      expect(await smallControls(page)).toEqual([]);
      await expect.poll(() => glowing(page), { timeout: 12_000 }).toBeGreaterThan(0.002);
      await page.waitForTimeout(3000);
      expect(await glowing(page)).toBeLessThan(0.3); // and has not washed out the whole view
      await shot(page, 'new-1-glowing');

      await ring.click();
      await expect(ring).not.toBeChecked();
      await expect.poll(() => glowing(page), { timeout: 12_000 }).toBeLessThan(0.0005);
      await shot(page, 'new-2-off');

      // Turned on again, it is still there after closing the game and coming back.
      await ring.click();
      await page.waitForTimeout(1500);
      await page.reload();
      await page.getByRole('button', { name: /^Return to/ }).click();
      await toStar(page);
      await expect(ring).toBeChecked();

      // With a star for company it keeps its ring, and the star shines too.
      await page.getByRole('button', { name: 'Give it a partner' }).click();
      await expect(page.getByRole('region', { name: 'Stars in this system' }).getByText('2 of 3')).toBeVisible();
      await shot(page, 'new-3-partner', 5000);
      clean();
    });

    test('one with no gas is dark until it is given a world, and then the world shines', async ({ page }) => {
      test.setTimeout(120_000);
      const clean = watchErrors(page);
      await open(page, { type: 'black-hole', size: STAR_INFO['black-hole'].size[1] });
      const nav = page.getByRole('navigation', { name: 'Planets' });

      // By itself there is nothing to see it by, and nowhere near it is warm.
      await nav.getByRole('button', { name: /^Select the star, Black hole/ }).click();
      await expect(page.getByTestId('no-warm-zone')).toContainText('no light and no warmth');
      await expect(page.getByRole('region', { name: 'About black holes' }).getByRole('button')).toHaveCount(8);
      await noOverflow(page);
      expect(await smallControls(page)).toEqual([]);
      await page.waitForTimeout(3500); // until the view has gone in close
      const dark = await glowing(page);
      expect(dark).toBeLessThan(0.0005);
      await shot(page, '1-dark');

      // A world moved too close comes apart, as it would round any star.
      if (phone) await page.getByRole('button', { name: 'Close inspector' }).click();
      await pick(page, 'Ember');
      await page.getByRole('button', { name: 'So close that the star pulls it apart' }).click();
      await expect(page.getByText('The black hole has hold of Ember')).toBeVisible();
      if (phone) await page.getByRole('button', { name: 'Close inspector' }).click(); // the speed is under it
      for (let i = 0; i < 2; i++) await page.getByRole('button', { name: /Change speed$/ }).click();
      await expect(page.getByText('Ember is a ring of dust now')).toBeVisible({ timeout: 40_000 });

      // What is left of it glows, right round the dark middle.
      await nav.getByRole('button', { name: /^Select the star, Black hole/ }).click();
      await expect(page.getByRole('region', { name: 'Dust ring' }).getByTestId('dust-note')).toContainText('Made from Ember');
      await page.waitForTimeout(4000);
      const lit = await glowing(page);
      expect(lit).toBeGreaterThan(dark + 0.002);
      expect(lit).toBeLessThan(0.3); // and has not washed out the whole view
      await noOverflow(page);
      await shot(page, '2-shining');
      clean();
    });
  });
