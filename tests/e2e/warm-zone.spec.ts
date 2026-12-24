import { expect, test, type Page } from '@playwright/test';
import { WARMTH_SCALE } from '../../src/simulation/stars';
import { enter, locate, noOverflow, pick, slide, slideDistance, smallControls, watchErrors } from './helpers';

const SHOTS = process.env.SHOTS;

/** Where the handle is, once the camera has come to rest. */
async function grip(page: Page) {
  const handle = page.locator('[data-zone-handle]');
  const read = () => handle.evaluate((el) => ({ x: Number(el.dataset.x), y: Number(el.dataset.y), shown: getComputedStyle(el).visibility === 'visible' }));
  let last = { x: -1, y: -1, shown: false };
  await expect.poll(async () => {
    const now = await read();
    const still = now.shown && Math.hypot(now.x - last.x, now.y - last.y) < 1.5;
    last = now;
    return still;
  }, { intervals: [250], timeout: 15_000 }).toBe(true);
  return last;
}

for (const [label, viewport] of [['desktop', { width: 1280, height: 800 }], ['phone', { width: 390, height: 844 }]] as const)
  test.describe(label, () => {
    const phone = label === 'phone';
    test.use({ viewport, hasTouch: phone, isMobile: phone, deviceScaleFactor: SHOTS ? 2 : 1 });
    const shot = async (page: Page, name: string, wait = 2200) => {
      if (!SHOTS) return;
      await page.waitForTimeout(wait);
      await page.screenshot({ path: `${SHOTS}/wz-${label}-${name}.png`, scale: 'css' });
    };
    const outer = async (page: Page) => {
      const text = (await page.getByRole('slider', { name: 'Warm zone' }).getAttribute('aria-valuetext'))!;
      return Number(text.match(/to ([\d.,]+) AU/)![1]!.replaceAll(',', ''));
    };
    /** Drags the handle away from the star, or towards it, with a finger or the mouse. */
    const drag = async (page: Page, share: number) => {
      const from = await grip(page);
      const star = await page.evaluate(() => {
        const at = [...document.querySelectorAll<HTMLElement>('[data-planet-label]')].map((el) => [Number(el.dataset.x), Number(el.dataset.y)] as const);
        return { x: at.reduce((s, a) => s + a[0], 0) / at.length, y: at.reduce((s, a) => s + a[1], 0) / at.length };
      });
      const to = { x: star.x + (from.x - star.x) * share, y: star.y + (from.y - star.y) * share };
      const steps = Array.from({ length: 12 }, (_, i) => ({ x: from.x + ((to.x - from.x) * (i + 1)) / 12, y: from.y + ((to.y - from.y) * (i + 1)) / 12 }));
      if (phone) {
        const cdp = await page.context().newCDPSession(page);
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [from] });
        for (const p of steps) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [p] }); await page.waitForTimeout(25); }
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      } else {
        await page.mouse.move(from.x, from.y);
        await page.mouse.down();
        for (const p of steps) { await page.mouse.move(p.x, p.y); await page.waitForTimeout(25); }
        // While it is held, it stays under the finger.
        const at = await page.locator('[data-zone-handle]').evaluate((el) => ({ x: Number(el.dataset.x), y: Number(el.dataset.y) }));
        expect(Math.hypot(at.x - to.x, at.y - to.y)).toBeLessThan(8);
        await page.mouse.up();
      }
    };

    test('the warm zone can be dragged, and worlds feel it', async ({ page }) => {
      const clean = watchErrors(page);
      await enter(page, 'free');
      await pick(page, 'Maris');
      const state = page.getByTestId('env-state');
      const mild = await state.textContent();
      await page.getByRole('button', { name: 'Close inspector' }).click();
      await expect(page.locator('[data-zone-handle]')).toHaveCount(0);
      await page.getByRole('button', { name: 'Show habitable zone' }).click();
      await shot(page, '1-shown');
      await drag(page, phone ? 1.7 : 2.1);
      await shot(page, '2-dragged-out');
      await pick(page, 'Maris');
      await expect(state).toHaveText('Too hot'); // the zone has left it behind
      expect(mild).not.toBe('Too hot');
      await page.getByRole('button', { name: 'Close inspector' }).click();

      // The star's own panel agrees, and can put it all back.
      await page.getByRole('button', { name: /^Select the star,/ }).click();
      expect(await outer(page)).toBeGreaterThan(1.8);
      await expect(page.getByTestId('warm-zone')).toContainText('Sun');
      await page.getByRole('button', { name: 'Back to its own heat' }).click();
      expect(await outer(page)).toBeCloseTo(1.47, 1);
      await expect(page.getByRole('button', { name: 'Back to its own heat' })).toHaveCount(0);
      clean();
    });

    test('the warm zone reaches the edge with a world in it, and stays there', async ({ page }) => {
      const clean = watchErrors(page);
      await enter(page, 'free');
      await page.getByRole('button', { name: /^Select the star,/ }).click();
      await slide(page, 'Warm zone', WARMTH_SCALE.steps);
      expect(await outer(page)).toBeGreaterThan(80_000);
      await expect(page.getByTestId('warm-zone')).toContainText('the light of 3.6 billion Suns');
      await noOverflow(page);
      expect(await smallControls(page)).toEqual([]);
      const far = await grip(page); // the camera has come back far enough to show it
      expect(far.x).toBeGreaterThan(0);
      expect(far.x).toBeLessThan(viewport.width);
      await shot(page, '3-star-at-edge');
      await page.getByRole('button', { name: 'Close inspector' }).click();

      await pick(page, 'Maris');
      await slideDistance(page, 70_000);
      await expect(page.getByTestId('distance-note')).toContainText('Out where comets sleep.');
      await expect(page.getByTestId('env-state')).not.toHaveText(/Too|Frozen/);
      await noOverflow(page);
      await shot(page, '4-world-at-edge', 3500);
      await slideDistance(page, 100_000);
      await expect(page.getByTestId('distance-note')).toContainText('The edge of the star’s pull.');
      await page.waitForTimeout(2600);
      const at = await locate(page, 'Maris');
      expect(at.x).toBeGreaterThan(0);
      expect(at.x).toBeLessThan(viewport.width);
      await shot(page, '5-edge');

      await page.waitForTimeout(1500);
      await page.reload();
      await page.getByRole('button', { name: /^Return to/ }).click();
      await page.getByRole('button', { name: /^Select the star,/ }).click();
      expect(await outer(page)).toBeGreaterThan(80_000);
      clean();
    });

    test('a mission can still be finished with the warm zone far away', async ({ page }) => {
      const clean = watchErrors(page);
      await enter(page, 'discovery');
      await page.getByRole('button', { name: /^Select the star,/ }).click();
      await slide(page, 'Warm zone', WARMTH_SCALE.toStep(5000));
      await page.getByRole('button', { name: 'Close inspector' }).click();
      await page.getByRole('button', { name: 'Begin mission' }).click();
      await page.getByRole('button', { name: 'Create Nova' }).click();
      await pick(page, 'Nova');
      const distance = page.getByRole('slider', { name: 'Orbital distance' });
      await expect(page.getByTestId('env-state')).toHaveText('Too hot');
      // One step at a time, the way a finger would find it: every step moves the world, and mild orbits are easy to hit.
      const steps = Number(await distance.getAttribute('max'));
      let mild = 0;
      for (let i = 0; i <= steps; i += 5) {
        await distance.fill(String(i));
        if (!/Too|Frozen/.test((await page.getByTestId('env-state').textContent())!)) mild++;
      }
      expect(mild / (steps / 5)).toBeGreaterThan(0.1); // a tenth of the slider, where the usual scale would leave a thirtieth
      await distance.fill(String(Math.round((Math.log(1.15 / 0.4) / Math.log(6 / 0.4)) * steps)));
      await expect(page.getByTestId('env-state')).toHaveText('Potentially habitable');
      await expect(page.getByRole('button', { name: 'Add water' }).first()).toBeEnabled();
      await shot(page, '6-mission');
      clean();
    });
  });
