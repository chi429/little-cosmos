import { expect, test, type Page } from '@playwright/test';
import { LIKENESSES, REAL } from '../../src/simulation/likeness';
import { enter, locate, noOverflow, pick, slide, smallControls, watchErrors } from './helpers';

const SHOTS = process.env.SHOTS;

for (const [label, viewport] of [['desktop', { width: 1280, height: 800 }], ['phone', { width: 390, height: 844 }]] as const)
  test.describe(label, () => {
    const phone = label === 'phone';
    test.use({ viewport, hasTouch: phone, isMobile: phone, deviceScaleFactor: SHOTS ? 2 : 1 });
    const shot = async (page: Page, name: string, wait = 600) => {
      if (!SHOTS) return;
      await page.waitForTimeout(wait);
      await page.screenshot({ path: `${SHOTS}/pull-${label}-${name}.png`, scale: 'css' });
    };

    test('a star pulls a world apart, and every bit of it can come back', async ({ page }) => {
      const clean = watchErrors(page);
      await enter(page, 'free');
      await pick(page, 'Ember');
      const pull = page.getByRole('region', { name: 'The star’s pull' });
      const size = page.getByRole('slider', { name: 'Size', exact: true });
      const whole = (await size.getAttribute('aria-valuetext'))!;
      const tooClose = page.getByRole('button', { name: 'So close that the star pulls it apart' });
      await tooClose.click();
      await expect(page.getByText('The star has hold of Ember')).toBeVisible();
      await expect(pull).toContainText('The star is pulling it apart');
      await expect(page.getByRole('button', { name: 'See whole system' })).toBeVisible(); // the camera has gone in to see
      await noOverflow(page);
      expect(await smallControls(page)).toEqual([]);
      await shot(page, '1-pulling', 2500);

      // Saved in time, it is a smaller world, until it is mended.
      await page.waitForTimeout(3000);
      await pull.getByRole('button', { name: 'Move it to safety' }).click();
      await expect(pull).toContainText(/The star took \d+% of it/);
      await expect(size).not.toHaveAttribute('aria-valuetext', whole);
      await pull.getByRole('button', { name: 'Put it back together' }).click();
      await expect(pull).toHaveCount(0);
      await expect(size).toHaveAttribute('aria-valuetext', whole);

      // Left alone, there is soon nothing but dust.
      await tooClose.click();
      await expect(pull).toBeVisible();
      if (phone) await page.getByRole('button', { name: 'Close inspector' }).click(); // the speed is under it
      for (let i = 0; i < 2; i++) await page.getByRole('button', { name: /Change speed$/ }).click();
      await expect(page.getByText('Ember is a ring of dust now')).toBeVisible({ timeout: 30_000 });
      await expect(page.getByRole('button', { name: /^Select Ember,/ })).toHaveCount(0);
      const ring = page.getByRole('region', { name: 'Dust ring' });
      if (phone) await page.getByRole('button', { name: /^Select the star,/ }).click();
      await expect(ring.getByTestId('dust-note')).toContainText('Made from Ember');
      await noOverflow(page);
      expect(await smallControls(page)).toEqual([]);
      await shot(page, '2-ring', 3500);

      // It is all still there after closing the game and coming back.
      await page.waitForTimeout(1500);
      await page.reload();
      await page.getByRole('button', { name: /^Return to/ }).click();
      await page.getByRole('button', { name: /^Select the star,/ }).click();
      await ring.getByRole('button', { name: 'Sweep the dust away' }).click();
      await expect(ring).toContainText('Ember can’t come back after that.');
      await ring.getByRole('button', { name: 'Keep' }).click();
      await ring.getByRole('button', { name: 'Bring it back' }).click();
      await expect(page.getByRole('textbox', { name: 'Planet name' })).toHaveValue('Ember');
      await expect(size).toHaveAttribute('aria-valuetext', whole);
      await expect(pull).toHaveCount(0);
      clean();
    });

    test('a world can go on for ever, and the warm zone after it', async ({ page }) => {
      const clean = watchErrors(page);
      await enter(page, 'free');
      await pick(page, 'Maris');
      const note = page.getByTestId('distance-note');
      await page.getByRole('button', { name: 'As far as Andromeda' }).click();
      await expect(note).toContainText('Andromeda');
      await page.getByRole('button', { name: 'Infinitely far' }).click();
      await expect(note).toContainText('No end to it.');
      await expect(page.getByTestId('env-state')).toHaveText(/Too cold|Frozen/);
      await noOverflow(page);
      await page.waitForTimeout(3500);
      const at = await locate(page, 'Maris');
      expect(at.x).toBeGreaterThan(0);
      expect(at.x).toBeLessThan(viewport.width);
      await shot(page, '3-infinite');
      await page.getByRole('button', { name: 'As far as Earth' }).click();
      await expect(note).toHaveText('Where Earth is in our solar system.');
      await page.getByRole('button', { name: 'Close inspector' }).click();

      await page.getByRole('button', { name: /^Select the star,/ }).click();
      const zone = page.getByRole('slider', { name: 'Warm zone' });
      // The slider grows longer each time its end is reached, so it is never the end.
      const reached: string[] = [];
      for (let i = 0; i < 3; i++) {
        await slide(page, 'Warm zone', Number(await zone.getAttribute('max')));
        reached.push((await zone.getAttribute('aria-valuetext'))!);
      }
      expect(new Set(reached).size).toBe(3);
      await noOverflow(page);
      await page.getByRole('button', { name: 'Back to its own heat' }).click();
      clean();
    });

    test('land like a real world, and water of any colour', async ({ page }) => {
      const clean = watchErrors(page);
      await enter(page, 'free');
      await pick(page, 'Maris');
      const rose = page.getByRole('button', { name: 'Water colour #e0709a' });
      const natural = page.getByRole('button', { name: 'Natural water colour' });
      await expect(natural).toHaveAttribute('aria-pressed', 'true');
      await rose.click();
      await expect(rose).toHaveAttribute('aria-pressed', 'true');
      await shot(page, '4-rose', 2500);
      await natural.click();
      await expect(natural).toHaveAttribute('aria-pressed', 'true');

      const real = page.getByRole('group', { name: 'Like a real world' });
      for (const like of LIKENESSES) {
        const button = real.getByRole('button', { name: REAL[like].label, exact: true });
        await button.click();
        await expect(button).toHaveAttribute('aria-pressed', 'true');
        await expect(page.getByText(REAL[like].blurb)).toBeVisible();
      }
      await noOverflow(page);
      expect(await smallControls(page)).toEqual([]);
      // It can still be shaped by hand, and moons still have names.
      await expect(page.getByRole('button', { name: 'Shape it by hand' })).toBeEnabled();
      await page.getByRole('button', { name: 'Moon 1', exact: true }).click();
      await page.getByRole('textbox', { name: 'Moon 1 name' }).fill('Button');
      await expect(page.getByRole('slider', { name: 'Button size' })).toBeVisible();
      await page.getByRole('region', { name: 'Landscape' }).getByRole('button', { name: 'Craters' }).click();
      await expect(real.getByRole('button', { name: 'Pluto' })).toHaveAttribute('aria-pressed', 'false');
      clean();
    });
  });
