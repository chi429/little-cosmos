import { expect, test } from '@playwright/test';
import { enter, noOverflow, smallControls, watchErrors } from './helpers';

const SHOTS = process.env.SHOTS;

test('it can be kept on a home screen', async ({ request }) => {
  const manifest = await (await request.get('/manifest.webmanifest')).json();
  expect(manifest.display).toBe('fullscreen');
  for (const icon of manifest.icons) {
    const got = await request.get(new URL(icon.src, 'http://x/').pathname);
    expect(got.headers()['content-type'], icon.src).toBe('image/png');
  }
});

test('a computer is not offered full screen', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Mute sound' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Full screen' })).toHaveCount(0);
});

for (const [width, height] of [[320, 568], [390, 844], [844, 390]] as const)
  test.describe(`${width}×${height}`, () => {
    test.use({ viewport: { width, height }, hasTouch: true, isMobile: true });

    test('the menu fills the screen and gives it back', async ({ page }) => {
      const clean = watchErrors(page);
      const filled = () => page.evaluate(() => !!document.fullscreenElement);
      await page.goto('/');
      await expect(page.getByRole('button', { name: 'Full screen' })).toBeVisible();
      if (SHOTS) { await page.waitForTimeout(2500); await page.screenshot({ path: `${SHOTS}/full-intro-${width}.png` }); }
      await enter(page, 'free');
      await page.getByRole('button', { name: 'Menu' }).tap();
      await noOverflow(page);
      if (SHOTS) { await page.waitForTimeout(500); await page.screenshot({ path: `${SHOTS}/full-menu-${width}.png` }); }
      await page.getByRole('button', { name: 'Full screen' }).tap();
      await expect.poll(filled).toBe(true);
      await page.getByRole('button', { name: 'Menu' }).tap();
      await page.getByRole('button', { name: 'Leave full screen' }).tap();
      await expect.poll(filled).toBe(false);
      clean();
    });

    test('a phone that can’t do that is shown the home screen instead', async ({ page }) => {
      const clean = watchErrors(page);
      await page.addInitScript(() => Object.defineProperty(Document.prototype, 'fullscreenEnabled', { get: () => false }));
      await page.goto('/');
      await expect(page.getByRole('button', { name: 'Mute sound' })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Full screen' })).toHaveCount(0);
      await enter(page, 'free');
      await page.getByRole('button', { name: 'Menu' }).tap();
      await page.getByRole('button', { name: 'Full screen' }).tap();
      await expect(page.getByRole('dialog', { name: 'Fill the whole screen' })).toBeVisible();
      await noOverflow(page);
      expect(await smallControls(page)).toEqual([]);
      if (SHOTS) { await page.waitForTimeout(500); await page.screenshot({ path: `${SHOTS}/full-help-${width}.png` }); }
      clean();
    });
  });

for (const [width, height] of [[320, 568], [430, 932], [480, 800], [667, 375], [768, 1024], [844, 390]] as const)
  test(`the ways in stay on one line each, ${width}×${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const oneLine = async () => {
      await noOverflow(page);
      for (const b of await page.locator('main button').all()) expect((await b.boundingBox())!.height).toBeLessThan(50);
      const title = (await page.getByRole('heading', { name: 'Little Cosmos' }).boundingBox())!;
      expect(title.y).toBeGreaterThan(0);
    };
    await page.goto('/');
    await expect(page.getByRole('button', { name: 'Free Play' })).toBeVisible();
    await oneLine();
    if (SHOTS) { await page.waitForTimeout(2000); await page.screenshot({ path: `${SHOTS}/ways-${width}.png` }); }
    await enter(page, 'free');
    // As long as a name can be.
    await page.getByRole('textbox', { name: 'Universe name' }).fill('The Wonderful Wandering Worlds of Bebe B');
    await page.getByRole('textbox', { name: 'Universe name' }).blur();
    await expect.poll(() => page.evaluate(() => localStorage.getItem('little-cosmos:save:autosave')?.includes('Wandering')), { timeout: 20_000 }).toBe(true);
    await page.reload();
    await expect(page.getByRole('button', { name: /^Return to/ })).toBeVisible();
    await oneLine();
    if (SHOTS) { await page.waitForTimeout(2000); await page.screenshot({ path: `${SHOTS}/ways-back-${width}.png` }); }
  });
