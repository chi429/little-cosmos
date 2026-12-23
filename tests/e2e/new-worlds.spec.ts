import { expect, test, type Page } from '@playwright/test';
import { MOON_SCALE } from '../../src/simulation/planetFactory';
import { enter, noOverflow, slide, watchErrors } from './helpers';

const SHOTS = process.env.SHOTS;
const settle = (page: Page) => page.waitForTimeout(SHOTS ? 3500 : 300);
const shot = async (page: Page, name: string) => {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/nw-${name}.png`, scale: 'css' });
};
const add = async (page: Page, kind: string) => {
  await page.getByRole('button', { name: 'Add a planet' }).click();
  await page.getByRole('dialog').getByRole('button', { name: new RegExp(`^${kind}`) }).click();
  await expect(page.getByRole('combobox', { name: 'Planet type' }).locator('option:checked')).toHaveText(kind);
};

test.describe('desktop', () => {
  test.use({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: SHOTS ? 2 : 1 });
  for (const [kind, state] of [
    ['Dwarf planet', 'Too cold'], ['Hot Jupiter', 'Too hot'], ['Super Saturn', 'Too cold'], ['Ice giant', 'Too cold'],
  ] as const)
    test(`${kind} is ready to create from the start`, async ({ page }) => {
      const clean = watchErrors(page);
      await enter(page, 'free');
      await add(page, kind);
      await expect(page.getByTestId('env-state')).toHaveText(state);
      await expect(page.getByRole('button', { name: 'Seed life' })).toHaveCount(kind === 'Dwarf planet' ? 1 : 0);
      await settle(page);
      await shot(page, kind.toLowerCase().replace(' ', '-'));
      clean();
    });
});

for (const [label, viewport] of [['desktop', { width: 1280, height: 800 }], ['phone', { width: 390, height: 844 }]] as const) {
  test.describe(label, () => {
    const phone = label === 'phone';
    test.use({ viewport, hasTouch: phone, isMobile: phone, deviceScaleFactor: SHOTS ? 2 : 1 });

    test('each moon can have its own size and colour', async ({ page }) => {
      const clean = watchErrors(page);
      await enter(page, 'free');
      await add(page, 'Super Saturn'); // arrives with two moons
      await page.getByRole('button', { name: 'Moon 2', exact: true }).click();
      await slide(page, 'Moon 2 size', MOON_SCALE.steps);
      const blue = page.getByRole('button', { name: 'Moon colour #6fb1d8' });
      await blue.click();
      await expect(blue).toHaveAttribute('aria-pressed', 'true');
      await settle(page);
      await noOverflow(page);
      await shot(page, `${label}-moon`);
      await page.getByRole('button', { name: 'Moon 1', exact: true }).click();
      await expect(blue).toHaveAttribute('aria-pressed', 'false');

      // A moon that is removed and added again keeps its look.
      await page.getByRole('button', { name: 'Remove a moon' }).click();
      await page.getByRole('button', { name: 'Add a moon' }).click();
      await page.getByRole('button', { name: 'Moon 2', exact: true }).click();
      await expect(page.getByRole('slider', { name: 'Moon 2 size' })).toHaveValue(String(MOON_SCALE.steps));
      await page.getByRole('button', { name: 'Close inspector' }).click();
      await page.getByRole('button', { name: 'Add a planet' }).click();
      await settle(page);
      await noOverflow(page);
      await shot(page, `${label}-add`);
      clean();
    });
  });
}
