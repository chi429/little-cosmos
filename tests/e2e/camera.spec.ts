import { expect, test } from '@playwright/test';
import { enter, locate, noOverflow, pick, smallControls, watchErrors } from './helpers';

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

for (const [label, viewport, small] of [['computer', { width: 1280, height: 800 }, false], ['phone', { width: 390, height: 844 }, true]] as const) {
  test.describe(`wallpapers on a ${label}`, () => {
    test.use({ viewport, screen: viewport, isMobile: small, hasTouch: small, deviceScaleFactor: 2 });
    test('are drawn at full size for the chosen screen, and leave the view as it was', async ({ page }) => {
      const clean = watchErrors(page);
      await enter(page, 'free');
      await page.getByRole('button', { name: 'Take a picture' }).click();
      await page.getByRole('radio', { name: 'Wallpaper' }).click();
      const scene = page.locator('canvas[data-engine]');
      // Its sharpness may change by itself on a busy computer, but not its shape.
      const proportions = () => scene.evaluate((c: HTMLCanvasElement) => c.width / c.height);
      const most = small ? [3266, 1837] : [3840, 2160];
      for (const [shape, size] of [['This screen', [viewport.width * 2, viewport.height * 2]], ['Phone', [1440, 3120]], ['Computer', most]] as const) {
        await page.getByRole('radio', { name: shape }).click();
        await expect(page.getByTestId('paper-size')).toHaveText(`${size[0]} × ${size[1]}`);
        await page.waitForTimeout(700);
        await noOverflow(page);
        expect(await smallControls(page)).toEqual([]);
        const download = page.waitForEvent('download');
        await page.getByRole('button', { name: 'Make the wallpaper' }).click();
        const file = await download;
        expect(file.suggestedFilename()).toMatch(/^little-cosmos-wallpaper-.*\.jpg$/);
        const bytes = [...(await import('node:fs')).readFileSync(await file.path())];
        const made = await page.evaluate(async (b) => {
          const image = await createImageBitmap(new Blob([new Uint8Array(b)]));
          // The star is in the middle, so that is where it has to be bright.
          const c = new OffscreenCanvas(1, 1).getContext('2d')!;
          c.drawImage(image, image.width / 2 - 8, image.height / 2 - 8, 16, 16, 0, 0, 1, 1);
          return { size: [image.width, image.height], middle: c.getImageData(0, 0, 1, 1).data[0]! };
        }, bytes);
        expect(made.size).toEqual(size);
        expect(made.middle).toBeGreaterThan(200);
        expect(await proportions()).toBeCloseTo(viewport.width / viewport.height, 1);
      }
      await page.getByRole('radio', { name: 'Picture', exact: true }).click();
      await expect(page.getByTestId('frame')).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Take the picture' })).toBeVisible();
      clean();
    });
  });
}

test.describe('on a phone, under an old star’s cloud', () => {
  test.use({ viewport: { width: 390, height: 844 }, screen: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  test('a wallpaper can be made at once, and the view goes back to how it was', async ({ page }) => {
    const clean = watchErrors(page);
    const alive = { type: 'ocean', radius: 0.9, moons: 1, seed: 238, atmosphere: 0.45, water: 0.6, waterTarget: 0.6, life: 1, lifeSeeded: true, lights: 0.8, stability: 1 };
    await page.addInitScript((save) => localStorage.setItem('little-cosmos:save:autosave', JSON.stringify(save)), {
      format: 'little-cosmos', version: 1, missions: {},
      universe: { name: 'After', mode: 'free', star: { type: 'white-dwarf', size: 0.01 }, sky: { tint: 'rose', cloud: true }, planets: [{ id: 'a', name: 'Ada', distance: 0.024, phase: 0.7, ...alive }] },
    });
    await page.goto('/');
    await page.getByRole('button', { name: /^Return to/ }).click();
    await page.waitForTimeout(2500);
    await page.getByRole('button', { name: 'Take a picture' }).click();
    await page.getByRole('radio', { name: 'Wallpaper' }).click();
    // Without waiting for anything to be ready.
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Make the wallpaper' }).click();
    const bytes = [...(await import('node:fs')).readFileSync(await (await download).path())];
    const made = await page.evaluate(async (b) => {
      const image = await createImageBitmap(new Blob([new Uint8Array(b)]));
      const c = new OffscreenCanvas(40, 80).getContext('2d')!;
      c.drawImage(image, 0, 0, 40, 80);
      const { data } = c.getImageData(0, 0, 40, 80);
      let red = 0;
      let green = 0;
      for (let i = 0; i < data.length; i += 4) { red += data[i]!; green += data[i + 1]!; }
      return { size: [image.width, image.height], rosy: red / green };
    }, bytes);
    expect(made.size).toEqual([780, 1688]);
    expect(made.rosy).toBeGreaterThan(1.1);
    await page.getByRole('button', { name: 'Done' }).click();
    await page.waitForTimeout(600);
    await expect(page.getByRole('button', { name: 'Take a picture' })).toBeVisible();
    clean();
  });
});

test('the size line-up fits into a wallpaper, and spreads out again afterwards', async ({ page }) => {
  await enter(page, 'free');
  await page.getByRole('button', { name: 'Pause time' }).click();
  await page.getByRole('button', { name: 'Compare real sizes' }).click();
  await page.waitForTimeout(3500);
  const before = await locate(page, 'Solace');
  await page.getByRole('button', { name: 'Take a picture' }).click();
  await page.getByRole('radio', { name: 'Wallpaper' }).click();
  await page.getByRole('radio', { name: 'Phone' }).click();
  const frame = (await page.getByTestId('frame').boundingBox())!;
  await expect(async () => {
    for (const name of ['Ember', 'Maris', 'Solace', 'Lumi']) {
      const { x } = await locate(page, name);
      expect(x).toBeGreaterThan(frame.x);
      expect(x).toBeLessThan(frame.x + frame.width);
    }
  }).toPass({ timeout: 6000 });
  await page.waitForTimeout(1200);
  await page.getByRole('button', { name: 'Done' }).click();
  await expect(async () => {
    const { x, y } = await locate(page, 'Solace');
    expect(Math.hypot(x - before.x, y - before.y)).toBeLessThan(8);
  }).toPass({ timeout: 6000 });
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
