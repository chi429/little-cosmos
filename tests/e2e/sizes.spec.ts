import { expect, test, type Page } from '@playwright/test';
import { SIZE_SCALE } from '../../src/simulation/planetFactory';
import { enter, locate, noOverflow, pick, slide, smallControls, watchErrors } from './helpers';

const SHOTS = process.env.SHOTS;

for (const [label, viewport, phone] of [
  ['desktop', { width: 1280, height: 800 }, false],
  ['phone', { width: 390, height: 844 }, true],
  ['narrow phone', { width: 320, height: 640 }, true],
  ['phone on its side', { width: 844, height: 390 }, true],
] as const) {
  test.describe(label, () => {
    test.use({ viewport, hasTouch: phone, isMobile: phone, deviceScaleFactor: SHOTS ? 2 : 1 });
    const banner = (page: Page) => page.getByRole('region', { name: 'Real sizes' });
    const shot = async (page: Page, name: string) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/sizes-${label}-${name}.png`, scale: 'css' }); };

    test('line worlds up at their real sizes and send them back', async ({ page }) => {
      const clean = watchErrors(page);
      await enter(page, 'free');
      await page.getByRole('button', { name: 'Compare real sizes' }).click();
      await expect(banner(page)).toContainText('Solace is 29 times as wide as Ember.');
      await expect(page.locator('[data-planet-label="Solace"]')).toHaveCSS('opacity', '1');
      await expect(page.locator('[data-planet-label="Solace"]')).toContainText('140,000 km');
      await shot(page, 'lined-up');
      // Every world is on screen at once, when the last of them has flown into line.
      await expect(async () => {
        for (const name of ['Solace', 'Maris', 'Lumi', 'Ember']) {
          const { x, y } = await locate(page, name);
          expect(x).toBeGreaterThan(0);
          expect(x).toBeLessThan(viewport.width);
          expect(y).toBeGreaterThan(50);
          expect(y).toBeLessThan(viewport.height);
        }
      }).toPass({ timeout: 6000 });
      await noOverflow(page);
      expect(await smallControls(page)).toEqual([]);

      // A world can be resized in line with the others.
      await pick(page, 'Maris');
      await expect(banner(page)).toContainText('Solace is 11 times as wide as Maris.');
      await slide(page, 'Size', SIZE_SCALE.steps);
      await expect(banner(page)).toContainText('Maris is 57 times as wide as Ember.');
      await shot(page, 'resized');
      await page.getByRole('button', { name: 'Close inspector' }).click();
      await expect(banner(page)).toBeVisible();

      await banner(page).getByRole('button', { name: 'Back to usual sizes' }).click();
      await expect(banner(page)).toBeHidden();
      await expect(page.locator('[data-planet-label="Solace"]')).toHaveText('Solace');
      clean();
    });

    test('worlds keep going round the star at their real sizes', async ({ page }) => {
      const clean = watchErrors(page);
      await enter(page, 'free');
      await page.getByRole('button', { name: 'Compare real sizes' }).click();
      await page.getByRole('radio', { name: 'In orbit' }).click();
      await expect(banner(page)).toContainText('The star is 285 times as wide as Ember.');
      await expect(page.getByRole('radio', { name: 'In orbit' })).toBeChecked();
      await page.waitForTimeout(3000); // until the star has grown
      const before = await locate(page, 'Ember');
      await shot(page, 'in-orbit');
      await page.waitForTimeout(1500);
      const after = await locate(page, 'Ember');
      expect(Math.hypot(after.x - before.x, after.y - before.y)).toBeGreaterThan(2);
      await noOverflow(page);
      expect(await smallControls(page)).toEqual([]);

      // Visiting a world fills the view with it, however small it is. The ruler stays in reach beside its panel.
      await pick(page, 'Ember');
      await expect(page.getByLabel('Planet inspector')).toBeVisible();
      await page.waitForTimeout(2200);
      await shot(page, 'visiting');
      const ruler = page.getByRole('button', { name: 'Compare real sizes' }).and(page.locator('[aria-pressed="true"]'));
      await expect(ruler).toBeInViewport();
      await noOverflow(page);
      await ruler.click();
      await expect(banner(page)).toBeHidden();
      await expect(page.getByLabel('Planet inspector')).toBeVisible();
      clean();
    });

    test('the ruler can be reached while a panel is open', async ({ page }) => {
      await enter(page, 'free');
      await pick(page, 'Maris');
      await expect(page.getByLabel('Planet inspector')).toBeVisible();
      const ruler = page.locator('button[aria-label="Compare real sizes"]').filter({ visible: true });
      await expect(ruler).toHaveCount(1);
      await expect(ruler).toBeInViewport({ ratio: 1 });
      await noOverflow(page);
      await ruler.click();
      await expect(banner(page)).toBeVisible();
    });
  });
}

test('the S key and reset camera work, and removing every world ends the comparison', async ({ page }) => {
  const clean = watchErrors(page);
  await enter(page, 'free');
  const banner = page.getByRole('region', { name: 'Real sizes' });
  await page.locator('canvas').first().focus().catch(() => undefined);
  await page.keyboard.press('s');
  await expect(banner).toBeVisible();
  await page.getByRole('button', { name: 'Reset camera' }).click();
  await expect(banner).toBeHidden();
  await page.getByRole('button', { name: 'Compare real sizes' }).click();
  for (const name of ['Ember', 'Maris', 'Solace', 'Lumi']) {
    await expect(banner).toBeVisible();
    await pick(page, name);
    await page.getByRole('button', { name: 'Delete planet' }).click();
    await page.getByRole('button', { name: 'Delete', exact: true }).click();
  }
  await expect(banner).toBeHidden();
  await expect(page.getByRole('button', { name: 'Compare real sizes' })).toBeDisabled();
  clean();
});

test.describe('a wide, sharp screen', () => {
  test.use({ viewport: { width: 1720, height: 900 }, deviceScaleFactor: 2 });
  // One broken pixel on the star is enough for bloom to spread a black box over half the view.
  // It comes and goes with the angle, so this looks several times, from nearer and further away.
  test('no black box covers the line-up', async ({ page }) => {
    const clean = watchErrors(page);
    await enter(page, 'free');
    await page.getByRole('button', { name: 'Compare real sizes' }).click();
    await page.waitForTimeout(3000); // until the star has slid in from the side
    const blackShare = async () => {
      const png = await page.screenshot({ scale: 'css' });
      return page.evaluate(async (data) => {
        const image = new Image();
        image.src = `data:image/png;base64,${data}`;
        await image.decode();
        const c = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height }).getContext('2d')!;
        c.drawImage(image, 0, 0);
        const pixels = new Uint32Array(c.getImageData(0, 0, image.width, image.height).data.buffer);
        return pixels.reduce((n, v) => n + (v === 0xff000000 ? 1 : 0), 0) / pixels.length;
      }, png.toString('base64'));
    };
    const shares: number[] = [];
    await page.mouse.move(860, 420);
    for (const turn of [0, 240, 240, 240, -900, -400]) {
      if (turn) await page.mouse.wheel(0, turn);
      for (let i = 0; i < 3; i++) {
        await page.waitForTimeout(200);
        shares.push(await blackShare());
      }
    }
    expect(Math.max(...shares)).toBeLessThan(0.05);
    clean();
  });
});
