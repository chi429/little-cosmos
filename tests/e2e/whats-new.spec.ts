import { expect, test, type Page } from '@playwright/test';
import { RELEASES } from '../../src/releases';
import { enter, noOverflow, watchErrors } from './helpers';

const note = (page: Page) => page.getByRole('dialog', { name: 'What’s new' });
const back = (page: Page) => page.getByRole('button', { name: /^Return to/ });

for (const [width, height] of [[320, 568], [390, 844], [1280, 800], [1600, 900]] as const)
  test(`what is new opens once after a publish, ${width}×${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const clean = watchErrors(page);
    await page.goto('/');
    await page.evaluate(() => localStorage.clear());
    // Somebody new has nothing to catch up on.
    await enter(page, 'free');
    await expect(note(page)).toHaveCount(0);
    await expect.poll(() => page.evaluate(() => !!localStorage.getItem('little-cosmos:save:autosave')), { timeout: 20_000 }).toBe(true);

    // Two publishes later.
    await page.evaluate((id) => localStorage.setItem('little-cosmos:news', id), RELEASES[2]!.id);
    await page.reload();
    await back(page).click();
    await expect(note(page)).toBeVisible();
    await expect(note(page).getByText('New', { exact: true })).toHaveCount(2);
    await noOverflow(page);
    if (process.env.SHOTS) { await page.waitForTimeout(2500); await page.screenshot({ path: `${process.env.SHOTS}/news-${width}.png` }); }
    await note(page).getByRole('button', { name: 'Close' }).click();

    await page.reload();
    await back(page).click();
    await expect(page.getByRole('navigation', { name: 'Planets' })).toBeVisible();
    await expect(note(page)).toHaveCount(0);

    // It can always be read again.
    if (width < 1000) await page.getByRole('button', { name: 'Menu' }).click();
    await noOverflow(page);
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/menu-${width}.png` });
    await page.getByRole('button', { name: 'What’s new' }).click();
    await expect(note(page).getByText('New', { exact: true })).toHaveCount(0);
    clean();
  });
