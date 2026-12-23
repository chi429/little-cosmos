import { expect, test } from '@playwright/test';
import { enter, locate, noOverflow, pick, smallControls, watchErrors } from './helpers';

const SHOTS = process.env.SHOTS;

for (const [width, height] of [[320, 568], [390, 844], [430, 932], [844, 390], [768, 1024]] as const)
  test.describe(`${width}×${height}`, () => {
    test.use({ viewport: { width, height }, hasTouch: true, isMobile: true, deviceScaleFactor: SHOTS ? 2 : 1 });

    test('fits, and the inspector opens and closes', async ({ page }) => {
      const clean = watchErrors(page);
      const shot = async (name: string) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${width}-${name}.png`, scale: 'css' }); };
      await enter(page, 'discovery');
      await noOverflow(page);
      await page.waitForTimeout(2600);
      await shot('system');
      await page.getByRole('button', { name: 'Menu' }).tap();
      await noOverflow(page);
      await page.waitForTimeout(500);
      await shot('menu');
      for (const item of ['Save', 'Load', 'Settings', 'Help']) await expect(page.getByRole('button', { name: item, exact: true })).toBeVisible();
      await page.getByRole('button', { name: 'Settings', exact: true }).tap();
      await noOverflow(page);
      await page.getByRole('button', { name: 'Close', exact: true }).tap();

      await page.getByRole('button', { name: 'Pause time' }).tap();
      await page.waitForTimeout(500);
      const at = await locate(page, 'Maris');
      await page.touchscreen.tap(at.x, at.y);
      await expect(page.getByRole('textbox', { name: 'Planet name' })).toHaveValue('Maris');
      await page.waitForTimeout(2300);
      await noOverflow(page);
      await shot('inspector');

      expect(await smallControls(page)).toEqual([]);

      if (width < height) {
        const sheet = page.getByRole('region', { name: 'Planet inspector' });
        await expect(sheet).toHaveAttribute('data-sheet', 'half');
        const handle = page.getByRole('button', { name: /(Expand|Shrink) inspector/ });
        await handle.tap();
        await expect(sheet).toHaveAttribute('data-sheet', 'full');
        await page.waitForTimeout(450);
        await noOverflow(page);
        await shot('inspector-full');
        const box = (await sheet.boundingBox())!;
        expect(box.y).toBeGreaterThan(70); // the sky stays visible
        await page.mouse.move(width / 2, box.y + 12);
        await page.mouse.down();
        await page.mouse.move(width / 2, height - 80, { steps: 8 });
        await page.mouse.up();
        await expect(sheet).toHaveAttribute('data-sheet', 'collapsed');
        await page.waitForTimeout(450);
        await shot('inspector-peek');
        await pick(page, 'Solace');
        await expect(sheet).toHaveAttribute('data-sheet', 'half');
      }
      await page.getByRole('button', { name: 'Close inspector' }).tap();
      await expect(page.getByRole('textbox', { name: 'Planet name' })).toHaveCount(0);
      clean();
    });

    test('the star and giants fit too, with controls big enough to tap', async ({ page }) => {
      const clean = watchErrors(page);
      await enter(page, 'free');
      const close = page.getByRole('button', { name: 'Close inspector' });
      await page.getByRole('button', { name: /^Select the star,/ }).click();
      await expect(page.getByTestId('warm-zone')).toBeVisible();
      await noOverflow(page);
      expect(await smallControls(page)).toEqual([]);
      await page.waitForTimeout(SHOTS ? 2300 : 0);
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/${width}-star.png`, scale: 'css' });
      await close.click();
      await pick(page, 'Solace');
      await expect(page.getByRole('button', { name: 'As big as Jupiter' })).toBeVisible();
      await noOverflow(page);
      expect(await smallControls(page)).toEqual([]);
      clean();
    });
  });
