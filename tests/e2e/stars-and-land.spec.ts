import { expect, test, type Page } from '@playwright/test';
import { LAND_INFO } from '../../src/simulation/planetFactory';
import { STAR_INFO } from '../../src/simulation/stars';
import { enter, noOverflow, pick, slide, slideDistance, watchErrors } from './helpers';

const SHOTS = process.env.SHOTS;

for (const [label, viewport] of [['desktop', { width: 1280, height: 800 }], ['phone', { width: 390, height: 844 }]] as const)
  test.describe(label, () => {
    const phone = label === 'phone';
    test.use({ viewport, hasTouch: phone, isMobile: phone, deviceScaleFactor: SHOTS ? 2 : 1 });
    const shot = async (page: Page, name: string, wait = 2600) => {
      if (!SHOTS) return;
      await page.waitForTimeout(wait);
      await page.screenshot({ path: `${SHOTS}/${label}-${name}.png`, scale: 'css' });
    };
    const chooseStar = (page: Page) => page.getByRole('button', { name: /^Select the star,/ }).click();

    test('try every star, and feel the climate change', async ({ page }) => {
      const clean = watchErrors(page);
      await enter(page, 'free');
      await chooseStar(page);
      const zone = page.getByRole('slider', { name: 'Warm zone' });
      const before = await zone.getAttribute('aria-valuetext');
      for (const { label: kind } of Object.values(STAR_INFO)) {
        const button = page.getByRole('region', { name: 'Kind of star' }).getByRole('button', { name: kind });
        await button.click();
        await expect(button).toHaveAttribute('aria-pressed', 'true');
        await expect(page.getByRole('button', { name: `Select the star, ${kind}`, includeHidden: true })).toHaveCount(1);
        await noOverflow(page);
        await shot(page, `star-${kind.toLowerCase().replace(' ', '-')}`);
      }
      await expect(page.getByRole('slider', { name: 'Star size' })).toHaveCount(0); // pulsars are all alike
      await page.getByRole('region', { name: 'Kind of star' }).getByRole('button', { name: 'Red giant' }).click();
      await slide(page, 'Star size', 200);
      await expect(page.getByText('it would swallow Mars')).toBeVisible();
      expect(await zone.getAttribute('aria-valuetext')).not.toBe(before);
      await shot(page, 'star-red-giant-largest');
      await page.getByRole('button', { name: 'Close inspector' }).click();
      await shot(page, 'red-giant-system', 4000);
      await pick(page, 'Maris');
      await expect(page.getByTestId('env-state')).toHaveText('Too hot');
      clean();
    });

    test('shape the land in every way', async ({ page }) => {
      const clean = watchErrors(page);
      await enter(page, 'free');
      await pick(page, 'Maris');
      const land = page.getByRole('region', { name: 'Landscape' });
      for (const { label: kind } of Object.values(LAND_INFO)) {
        const button = land.getByRole('button', { name: kind });
        await button.click();
        await expect(button).toHaveAttribute('aria-pressed', 'true');
        await shot(page, `land-${kind.toLowerCase()}`);
      }
      await slide(page, 'Land height', 0);
      await expect(land.getByText('Flat', { exact: true })).toBeVisible();
      await slide(page, 'Land height', 2);
      await slide(page, 'Land detail', 2);
      await expect(land.getByText('Fine', { exact: true })).toBeVisible();
      await land.getByRole('button', { name: 'Shuffle' }).click();
      await noOverflow(page);
      await shot(page, 'land-tall');
      // Giants have no land to shape.
      await page.getByRole('button', { name: 'Close inspector' }).click();
      await pick(page, 'Solace');
      await expect(land).toHaveCount(0);
      clean();
    });

    test('squash a world, match real sizes and send one to the edge', async ({ page }) => {
      const clean = watchErrors(page);
      await enter(page, 'free');
      await pick(page, 'Solace');
      await slide(page, 'Flattening', 0.4);
      await expect(page.getByText('40%', { exact: true })).toBeVisible();
      await shot(page, 'flat-giant');
      const saturn = page.getByRole('button', { name: 'As big as Saturn' });
      await saturn.click();
      await expect(saturn).toHaveAttribute('aria-pressed', 'true');
      await expect(page.getByTestId('size-note')).toHaveText('About as big as Saturn.');
      await page.getByRole('button', { name: 'Close inspector' }).click();
      await pick(page, 'Lumi');
      await slide(page, 'Flattening', 0.6);
      await shot(page, 'flat-ice');
      await page.getByRole('button', { name: 'As big as Pluto' }).click();
      await expect(page.getByTestId('size-note')).toHaveText('About as big as Pluto.');
      await slideDistance(page, 100_000);
      await expect(page.getByText('100,000 AU', { exact: true })).toBeVisible();
      await noOverflow(page);
      await shot(page, 'far', 5000);

      // It all comes back after a reload.
      await page.waitForTimeout(1500);
      await page.reload();
      await page.getByRole('button', { name: /^Return to/ }).click();
      await pick(page, 'Lumi');
      await expect(page.getByText('100,000 AU', { exact: true })).toBeVisible();
      await expect(page.getByText('60%', { exact: true })).toBeVisible();
      clean();
    });
  });
