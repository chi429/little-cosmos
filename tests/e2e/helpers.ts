import { expect, type Page } from '@playwright/test';
import { LIMITS } from '../../src/simulation/planetFactory';
import { toLogStep } from '../../src/utils/math';

/** Fails the test on any page error or console error. */
export function watchErrors(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  return () => expect(errors).toEqual([]);
}

export async function enter(page: Page, mode: 'free' | 'discovery') {
  await page.goto('/');
  await page.getByRole('button', { name: mode === 'free' ? 'Free Play' : 'Bring a world to life' }).click();
  await expect(page.getByRole('navigation', { name: 'Planets' })).toBeVisible();
}

export const pick = (page: Page, name: string) =>
  page.getByRole('button', { name: new RegExp(`^Select ${name},`) }).click();

export const slide = (page: Page, name: string, value: number) =>
  page.getByRole('slider', { name, exact: true }).fill(String(value));

/** Distance sliders are logarithmic, so they move in steps rather than AU. */
export const slideDistance = (page: Page, au: number, name = 'Orbital distance') =>
  slide(page, name, toLogStep(au, LIMITS.distance));

/** Where a world is on screen right now. */
export const locate = (page: Page, name: string) =>
  page.locator(`[data-planet-label="${name}"]`).evaluate((el) => ({ x: Number(el.dataset.x), y: Number(el.dataset.y) }));

export async function noOverflow(page: Page) {
  const over = await page.evaluate(() => ({
    doc: document.documentElement.scrollWidth - innerWidth,
    // Visible controls must sit fully inside the screen, unless their own strip scrolls.
    outside: [...document.querySelectorAll('button, input, select')]
      .filter((el) => !el.closest('ul, [data-sheet="collapsed"]') && (el as HTMLElement).checkVisibility({ visibilityProperty: true }))
      .filter((el) => { const r = el.getBoundingClientRect(); return r.width > 0 && (r.left < -1 || r.right > innerWidth + 1); })
      .map((el) => el.getAttribute('aria-label') ?? el.textContent),
  }));
  expect(over).toEqual({ doc: expect.any(Number), outside: [] });
  expect(over.doc).toBeLessThanOrEqual(0);
}
