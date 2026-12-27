import { expect, test } from '@playwright/test';
import { DISTANCE_SCALE, beltScale } from '../../src/simulation/planetFactory';
import { formatAu } from '../../src/utils/math';
import { enter, locate, noOverflow, pick, slide, slideDistance, watchErrors } from './helpers';

const SHOTS = process.env.SHOTS;

for (const [label, viewport] of [['desktop', { width: 1280, height: 800 }], ['phone', { width: 390, height: 844 }]] as const)
  test.describe(label, () => {
    const phone = label === 'phone';
    test.use({ viewport, hasTouch: phone, isMobile: phone, deviceScaleFactor: SHOTS ? 2 : 1 });

    test('add, shape, rename and delete an asteroid belt', async ({ page }) => {
      const clean = watchErrors(page);
      const shot = async (name: string) => {
        if (!SHOTS) return;
        await page.waitForTimeout(4000);
        await page.screenshot({ path: `${SHOTS}/belt-${label}-${name}.png`, scale: 'css' });
      };
      await enter(page, 'free');
      await page.getByRole('button', { name: 'Add a planet or belt' }).click();
      await shot('add');
      await page.getByRole('dialog').getByRole('button', { name: /^Asteroid belt/ }).click();
      const name = page.getByRole('textbox', { name: 'Belt name' });
      await name.fill('Gravel Road');
      await name.press('Enter');
      const chip = page.getByRole('button', { name: 'Select Gravel Road, asteroid belt', includeHidden: true });
      await expect(chip).toHaveAttribute('aria-pressed', 'true');
      await shot('new');
      await slide(page, 'Rocks', 1);
      await slide(page, 'Belt distance', beltScale(7).toStep(7));
      await slide(page, 'Belt width', 0.4);
      await expect(page.getByText(/^5\.\d\d to 8\.\d\d AU$/)).toBeVisible();
      await page.getByRole('button', { name: 'Rock colour #a9c3cc' }).click();
      await noOverflow(page);
      await shot('shaped');

      // Choosing a world lets go of the belt, and back again.
      await page.getByRole('button', { name: 'Close inspector' }).click();
      await pick(page, 'Maris');
      await expect(name).toHaveCount(0);
      await page.getByRole('button', { name: 'Close inspector' }).click();
      await chip.click();
      await expect(page.getByRole('textbox', { name: 'Planet name' })).toHaveCount(0);
      await page.getByRole('button', { name: 'Delete belt' }).click();
      await page.getByRole('button', { name: 'Delete', exact: true }).click();
      await expect(chip).toHaveCount(0);
      clean();
    });

    test('tilt a world, fill its sky with moons and send it far out', async ({ page }) => {
      const clean = watchErrors(page);
      await enter(page, 'free');
      await pick(page, 'Solace');
      await slide(page, 'Tilt', 97);
      await expect(page.getByText('97°', { exact: true })).toBeVisible();
      if (SHOTS) {
        await page.waitForTimeout(1200);
        await page.screenshot({ path: `${SHOTS}/tilt-${label}.png`, scale: 'css' });
      }
      while (await page.getByRole('button', { name: 'Add a moon' }).isEnabled()) await page.getByRole('button', { name: 'Add a moon' }).click();
      await expect(page.getByTestId('moon-count')).toHaveText('10');
      await page.getByRole('button', { name: 'Moon 10', exact: true }).click();
      await expect(page.getByRole('slider', { name: 'Moon 10 size' })).toBeVisible();
      await noOverflow(page);
      if (SHOTS) {
        await page.waitForTimeout(4000);
        await page.screenshot({ path: `${SHOTS}/moons-${label}.png`, scale: 'css' });
      }
      await slideDistance(page, 30);
      const stop = DISTANCE_SCALE.fromStep(DISTANCE_SCALE.toStep(30)); // the slider's nearest to it
      expect(Math.abs(stop - 30)).toBeLessThan(0.5);
      await expect(page.getByText(`${formatAu(stop)} AU`, { exact: true })).toBeVisible();
      if (SHOTS) {
        await page.waitForTimeout(5000);
        await page.screenshot({ path: `${SHOTS}/far-${label}.png`, scale: 'css' });
      }
      clean();
    });
  });

test('a click in the scene picks the belt, or the world inside it', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await enter(page, 'free');
  await page.getByRole('button', { name: 'Pause time' }).click();
  await page.getByRole('button', { name: 'Add a planet or belt' }).click();
  await page.getByRole('dialog').getByRole('button', { name: /^Asteroid belt/ }).click();
  const belt = page.getByRole('textbox', { name: 'Belt name' });
  await slide(page, 'Belt distance', beltScale(3.75).toStep(3.75)); // right across Lumi's orbit
  await slide(page, 'Belt width', 0.6);
  await page.getByRole('button', { name: 'Close inspector' }).click();
  await expect(belt).toHaveCount(0);
  await page.waitForTimeout(3000);
  const lumi = await locate(page, 'Lumi');
  await page.mouse.click(lumi.x, lumi.y);
  await expect(page.getByRole('textbox', { name: 'Planet name' })).toHaveValue('Lumi');
  await page.getByRole('button', { name: 'Close inspector' }).click();
  await page.waitForTimeout(3000);
  // The same distance from the star on screen, mirrored to where there is no world.
  const at = await locate(page, 'Lumi');
  await page.mouse.click(1280 - at.x, at.y);
  await expect(belt).toBeVisible();
});
