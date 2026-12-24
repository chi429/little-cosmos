import { expect, test, type Page } from '@playwright/test';
import { noOverflow, smallControls, watchErrors } from './helpers';

const SHOTS = process.env.SHOTS;

const alive = { atmosphere: 0.45, water: 0.6, waterTarget: 0.6, life: 1, lifeSeeded: true, lights: 0.8, stability: 1, moons: 1 };
const saved = (star: object | null, distance = 1.35) => JSON.stringify({
  format: 'little-cosmos', version: 1,
  universe: {
    name: 'The Daydream System', mode: 'free', ...(star && { star }),
    planets: [
      { id: 'ember', name: 'Ember', type: 'rocky', radius: 0.55, distance: 0.62, color: '#d9795a', seed: 12, phase: 2.2 },
      { id: 'maris', name: 'Maris', type: 'ocean', radius: 0.95, distance, color: '#4f9cc4', seed: 238, phase: 0.75, ...alive },
      { id: 'solace', name: 'Solace', type: 'super-saturn', radius: 1.6, distance: 3.4, color: '#e0b98a', seed: 40, phase: 4 },
    ],
  },
  missions: { completed: [], unlocked: [], discoveries: [] },
});
const open = async (page: Page, star: object | null = null, distance?: number) => {
  await page.addInitScript((s) => {
    if (!localStorage.getItem('little-cosmos:save:autosave')) localStorage.setItem('little-cosmos:save:autosave', s);
  }, saved(star, distance));
  await page.goto('/');
  await page.getByRole('button', { name: /^Return to/ }).click();
  await expect(page.getByRole('navigation', { name: 'Planets' })).toBeVisible();
};
const three = { type: 'yellow', size: 1, others: [{ type: 'orange', size: 0.75 }, { type: 'red-dwarf', size: 0.35 }] };

for (const [label, viewport] of [['desktop', { width: 1280, height: 800 }], ['phone', { width: 390, height: 844 }]] as const) {
  const phone = label === 'phone';
  test.describe(label, () => {
    test.use({ viewport, hasTouch: phone, isMobile: phone, deviceScaleFactor: SHOTS ? 2 : 1 });
    const shot = async (page: Page, name: string, wait = 2600) => {
      if (!SHOTS) return;
      await page.waitForTimeout(wait);
      await page.screenshot({ path: `${SHOTS}/suns-${label}-${name}.png`, scale: 'css' });
    };

    test('give a star company, choose what each one is, and let one go', async ({ page }) => {
      const clean = watchErrors(page);
      await open(page);
      const nav = page.getByRole('navigation', { name: 'Planets' });
      await nav.getByRole('button', { name: /^Select the star,/ }).click();
      const stars = page.getByRole('region', { name: 'Stars in this system' });
      const zone = page.getByRole('slider', { name: 'Warm zone' });
      const before = await zone.getAttribute('aria-valuetext');
      await expect(stars.getByText('1 of 3')).toBeVisible();
      await stars.getByRole('button', { name: 'Add a star' }).click();
      await expect(stars.getByText('2 of 3')).toBeVisible();
      await expect(stars.getByRole('button', { name: 'Star 2, Orange star' })).toHaveAttribute('aria-pressed', 'true');
      expect(await zone.getAttribute('aria-valuetext')).not.toBe(before);
      await shot(page, 'two', 5200);
      await stars.getByRole('button', { name: 'Add a star' }).click();
      await expect(stars.getByText('3 of 3')).toBeVisible();
      await expect(stars.getByRole('button', { name: 'Add a star' })).toHaveCount(0);
      await noOverflow(page);
      expect(await smallControls(page)).toEqual([]);
      await shot(page, 'three', 5200);

      // Only the chosen one changes.
      await stars.getByRole('button', { name: 'Star 2, Orange star' }).click();
      await page.getByRole('region', { name: 'Kind of star' }).getByRole('button', { name: 'Blue giant' }).click();
      for (const name of ['Select star 1, Yellow star', 'Select star 2, Blue giant', 'Select star 3, Red dwarf'])
        await expect(page.getByRole('button', { name, includeHidden: true })).toHaveCount(1);
      await shot(page, 'mixed', 4000);

      // They are all still there after a reload.
      await page.waitForTimeout(1500);
      await page.reload();
      await page.getByRole('button', { name: /^Return to/ }).click();
      await nav.getByRole('button', { name: 'Select star 2, Blue giant' }).click();
      await stars.getByRole('button', { name: 'Remove this star' }).click();
      await expect(stars.getByText('2 of 3')).toBeVisible();
      await stars.getByRole('button', { name: 'Remove this star' }).click();
      await expect(stars.getByText('1 of 3')).toBeVisible();
      await expect(stars.getByRole('button', { name: 'Remove this star' })).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Select the star, Red dwarf', includeHidden: true })).toHaveCount(1);
      clean();
    });

    test('three suns over a system, over the sea, and side by side with its worlds', async ({ page }) => {
      const clean = watchErrors(page);
      await open(page, three, 1.6);
      await shot(page, 'system', 5000);
      await page.getByRole('button', { name: 'Add a planet' }).click();
      const more = page.getByRole('dialog').getByRole('button', { name: /^Another star/ });
      await expect(more).toBeDisabled();
      await expect(more).toContainText('3 is the limit');
      await more.scrollIntoViewIfNeeded();
      await shot(page, 'add', 800);
      await page.keyboard.press('Escape');
      await page.getByRole('button', { name: /^Select Maris,/ }).click();
      await shot(page, 'world', 3200);
      await page.getByRole('button', { name: 'Go down' }).click();
      const bar = page.getByRole('region', { name: 'On Maris' }).getByRole('toolbar');
      await expect(bar.getByRole('button', { name: 'Go up' })).toBeEnabled();
      await shot(page, 'ground', 5000);
      if (SHOTS) {
        await bar.getByRole('button', { name: 'Night' }).click();
        for (const k of [1, 2, 3]) await shot(page, `dusk-${k}`, 1500);
        await bar.getByRole('button', { name: /^(Day|Morning|Sunrise|Night)/ }).click();
        for (const k of [1, 2, 3, 4]) await shot(page, `dawn-${k}`, 1300);
      }
      await bar.getByRole('button', { name: 'Go up' }).click();
      await page.getByRole('button', { name: 'Close inspector' }).click();
      await page.keyboard.press('s');
      await page.getByRole('button', { name: 'Select star 1, Yellow star' }).click();
      await expect(page.getByTestId('size-fact')).toContainText('The yellow star is');
      await shot(page, 'sizes', 4200);
      // The others take its place beside the worlds when they are chosen.
      await page.getByRole('region', { name: 'Stars in this system' }).getByRole('button', { name: 'Star 3, Red dwarf' }).click();
      await expect(page.getByTestId('size-fact')).toContainText('The red dwarf is');
      await shot(page, 'sizes-dwarf', 2000);
      await page.getByRole('radio', { name: 'In orbit' }).click();
      await shot(page, 'real', 5200);
      clean();
    });
  });
}
