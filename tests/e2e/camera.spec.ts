import { expect, test } from '@playwright/test';
import { enter, noOverflow, pick, watchErrors } from './helpers';

const album = 'Album';

test('the camera clears the view, keeps a picture, and the album can save and delete it', async ({ page }) => {
  const clean = watchErrors(page);
  await enter(page, 'free');
  await pick(page, 'Maris');
  await page.waitForTimeout(2200);
  await page.getByRole('button', { name: 'Take a picture' }).click();
  const hud = page.locator('[data-layout]');
  await expect(hud).toHaveAttribute('inert', '');
  await expect(page.getByTestId('caption')).toHaveText('Maris');

  // The view still turns under the frame.
  await page.mouse.move(400, 420);
  await page.mouse.down();
  await page.mouse.move(560, 430, { steps: 8 });
  await page.mouse.up();

  let download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Take the picture' }).click();
  const file = await (await download).path();
  // A real picture, rather than an empty frame: many different brightnesses.
  const shades = await page.evaluate(async (bytes) => {
    const image = await createImageBitmap(new Blob([new Uint8Array(bytes)]));
    const c = new OffscreenCanvas(64, 48).getContext('2d')!;
    c.drawImage(image, 0, 0, 64, 48);
    const { data } = c.getImageData(0, 0, 64, 48);
    const seen = new Set<number>();
    for (let i = 0; i < data.length; i += 4) seen.add(data[i + 1]! >> 2);
    return seen.size;
  }, [...(await import('node:fs')).readFileSync(file)]);
  expect(shades).toBeGreaterThan(20);

  await page.keyboard.press('Escape');
  await expect(hud).not.toHaveAttribute('inert', '');
  await page.getByRole('button', { name: 'Discoveries' }).click();
  const shelf = page.getByRole('region', { name: album });
  await expect(shelf.getByText('A living world')).toBeVisible(); // still an empty frame
  await shelf.getByRole('button', { name: 'Open Maris' }).click();
  download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Save a copy' }).click();
  expect((await download).suggestedFilename()).toMatch(/\.jpg$/);
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(page.getByText('Delete this picture?')).toBeVisible();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(shelf.getByRole('button', { name: 'Open Maris' })).toHaveCount(0);
  await noOverflow(page);
  clean();
});

test('a comet comes by itself, and can be followed and left', async ({ page }) => {
  const clean = watchErrors(page);
  await enter(page, 'free');
  // Waiting goes by three times as fast at full speed, so the first one is due in under twenty seconds.
  await page.getByRole('radio', { name: '8×' }).click();
  const glint = page.getByRole('button', { name: 'Follow the comet' });
  await expect(glint).toBeVisible({ timeout: 26_000 });
  await noOverflow(page);
  await glint.click({ force: true }); // it never holds still
  const banner = page.getByRole('region', { name: 'A comet' });
  await expect(banner).toContainText('blue tail');
  await expect(glint).toHaveCount(0);
  await page.waitForTimeout(2500);
  await page.keyboard.press('c');
  await expect(page.getByTestId('caption')).toHaveText('A comet, passing by');
  await page.keyboard.press('Escape');
  await banner.getByRole('button', { name: 'Back' }).click();
  await expect(banner).toHaveCount(0);
  await expect(glint).toBeVisible({ timeout: 6000 });
  clean();
});

test('comets of your own are locked until the mission is done', async ({ page }) => {
  await enter(page, 'free');
  await page.getByRole('button', { name: /^Add/ }).last().click();
  await expect(page.getByRole('button', { name: /^Comet/ })).toBeDisabled();
  await expect(page.getByRole('button', { name: /^Comet/ })).toContainText('A World with Two Moons');
});
