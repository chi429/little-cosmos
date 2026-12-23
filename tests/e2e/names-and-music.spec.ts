import { expect, test, type Page } from '@playwright/test';
import { enter, noOverflow, pick, slideDistance, smallControls, watchErrors } from './helpers';

const SHOTS = process.env.SHOTS;
const shot = async (page: Page, name: string) => {
  if (!SHOTS) return;
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `${SHOTS}/nm-${name}.png`, scale: 'css' });
};
/** The tune as drawn on the pad, from 1 at the bottom to 7 at the top. */
const tune = (page: Page) =>
  page.getByRole('group', { name: 'Tune' }).getByRole('slider').evaluateAll((els) => els.map((e) => Number(e.getAttribute('aria-valuenow'))));
const openMusic = async (page: Page) => {
  await page.locator('summary', { hasText: 'Music' }).click();
  await page.getByRole('group', { name: 'Tune' }).scrollIntoViewIfNeeded();
};
const instrument = (page: Page, name: string) => page.getByRole('group', { name: 'Instrument' }).getByRole('button', { name });
/** Notes played since the last time of asking. */
const countNotes = (page: Page) =>
  page.addInitScript(() => {
    const w = window as unknown as { played: number };
    w.played = 0;
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...a) { if (!this.loop) w.played++; return start.apply(this, a); };
  });
const played = (page: Page) => page.evaluate(() => { const w = window as unknown as { played: number }; const n = w.played; w.played = 0; return n; });

for (const [label, viewport] of [['desktop', { width: 1280, height: 800 }], ['phone', { width: 390, height: 844 }]] as const) {
  test.describe(label, () => {
    const phone = label === 'phone';
    test.use({ viewport, hasTouch: phone, isMobile: phone, deviceScaleFactor: SHOTS ? 2 : 1 });

    test('a moon can be named, and its name goes round with it', async ({ page }) => {
      const clean = watchErrors(page);
      await enter(page, 'free');
      await pick(page, 'Solace'); // two moons
      await page.getByRole('button', { name: 'Moon 1', exact: true }).click();
      await page.getByRole('textbox', { name: 'Moon 1 name' }).fill('Pip');
      const label_ = page.locator('[data-moon-label="Pip"]');
      const spot = () => label_.evaluate((e) => { const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y] as const; });
      await expect.poll(async () => { const [x, y] = await spot(); return x > 0 && x < viewport.width && y > 0 && y < viewport.height; }).toBe(true);
      await expect(page.getByRole('slider', { name: 'Pip size' })).toBeVisible();
      const from = await spot();
      await expect.poll(async () => { const to = await spot(); return Math.hypot(to[0] - from[0], to[1] - from[1]); }).toBeGreaterThan(8);
      await noOverflow(page);
      await shot(page, `${label}-moon`);

      // Only up close: from far away moons are too small to tell apart.
      await page.getByRole('button', { name: /^See whole system$/ }).click();
      await expect(label_).toHaveCount(0);

      // Still there tomorrow.
      await page.waitForTimeout(2500);
      await page.reload();
      await page.getByRole('button', { name: /^Return to/ }).click();
      await pick(page, 'Solace');
      await page.getByRole('button', { name: 'Pip', exact: true }).click();
      await expect(page.getByRole('textbox', { name: 'Moon 1 name' })).toHaveValue('Pip');

      // Its rings remember it.
      await page.getByRole('button', { name: 'Pull it in' }).click();
      await expect(page.getByTestId('moon-count')).toHaveText('1', { timeout: 20_000 });
      await expect(page.getByTestId('ring-note')).toHaveText('Made from Pip', { timeout: 20_000 });
      await expect(page.getByRole('button', { name: 'Pip', exact: true })).toHaveCount(0);

      // An emptied name goes back to a number.
      await page.getByRole('button', { name: 'Moon 1', exact: true }).click();
      await page.getByRole('textbox', { name: 'Moon 1 name' }).fill('Coco');
      await page.getByRole('textbox', { name: 'Moon 1 name' }).fill('');
      await expect(page.getByRole('button', { name: 'Moon 1', exact: true })).toBeVisible();
      clean();
    });

    test('each world can be given an instrument and a tune', async ({ page }) => {
      const clean = watchErrors(page);
      await countNotes(page);
      await enter(page, 'free');
      await pick(page, 'Maris');
      await openMusic(page);
      await expect(instrument(page, 'Bell')).toHaveAttribute('aria-pressed', 'true');
      const own = await tune(page);

      // Choosing an instrument plays the tune on it straight away.
      await played(page);
      await instrument(page, 'Harp').click();
      await expect(instrument(page, 'Harp')).toHaveAttribute('aria-pressed', 'true');
      await expect.poll(() => played(page).then((n) => n > 0)).toBe(true);
      expect(await tune(page)).toEqual(own);
      await page.waitForTimeout(2800);

      // A tune is drawn in one stroke, and nothing scrolls away under the finger.
      const pad = page.getByRole('group', { name: 'Tune' });
      await pad.scrollIntoViewIfNeeded();
      const box = (await pad.boundingBox())!;
      const at = (beat: number, note: number) => ({ x: box.x + ((beat + 0.5) / 8) * box.width, y: box.y + ((7 - note + 0.5) / 7) * box.height });
      const path = [1, 2, 3, 4, 5, 6, 7, 6].map((note, beat) => at(beat, note));
      if (phone) {
        const cdp = await page.context().newCDPSession(page);
        const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', points: { x: number; y: number }[]) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points });
        await touch('touchStart', [path[0]!]);
        for (const p of path.slice(1)) await touch('touchMove', [p]);
        await touch('touchEnd', []);
      } else {
        await page.mouse.move(path[0]!.x, path[0]!.y);
        await page.mouse.down();
        for (const p of path.slice(1)) await page.mouse.move(p.x, p.y);
        await page.mouse.up();
      }
      await expect.poll(() => tune(page)).toEqual([1, 2, 3, 4, 5, 6, 7, 6]);
      expect((await pad.boundingBox())!.y).toBeCloseTo(box.y, 0);
      expect(await played(page)).toBeGreaterThanOrEqual(6);

      // Or one note at a time, by keyboard.
      const first = page.getByRole('slider', { name: 'Note 1', exact: true });
      await first.focus();
      await page.keyboard.press('ArrowUp');
      await page.keyboard.press('ArrowUp');
      await page.keyboard.press('ArrowDown');
      expect((await tune(page))[0]).toBe(2);
      await page.keyboard.press('End');
      await page.keyboard.press('ArrowUp');
      expect((await tune(page))[0]).toBe(7);
      const mine = await tune(page);
      await noOverflow(page);
      expect(await smallControls(page)).toEqual([]);
      await shot(page, `${label}-music`);

      // The next world has its own, and the section is still open for it.
      const visit = async (name: string) => {
        // On a phone the panel covers the list of worlds.
        if (phone) await page.getByRole('button', { name: 'Close inspector' }).click();
        await pick(page, name);
      };
      await visit('Ember');
      await expect(instrument(page, 'Wood')).toHaveAttribute('aria-pressed', 'true');
      await page.getByRole('button', { name: 'Shuffle' }).last().click();
      const shuffled = await tune(page);
      await visit('Maris');
      expect(await tune(page)).toEqual(mine);
      expect(shuffled).not.toEqual(mine);

      await page.waitForTimeout(2500);
      await page.reload();
      await page.getByRole('button', { name: /^Return to/ }).click();
      await pick(page, 'Maris');
      await openMusic(page);
      await expect(instrument(page, 'Harp')).toHaveAttribute('aria-pressed', 'true');
      expect(await tune(page)).toEqual(mine);
      await page.getByRole('button', { name: 'Reset', exact: true }).click();
      await expect(instrument(page, 'Bell')).toHaveAttribute('aria-pressed', 'true');
      expect(await tune(page)).toEqual(own);
      clean();
    });

    test('a distant world hums until it is given something to play', async ({ page }) => {
      const clean = watchErrors(page);
      await enter(page, 'free');
      await pick(page, 'Lumi');
      await slideDistance(page, 60);
      const music = page.locator('summary', { hasText: 'Music' });
      await expect(music).toContainText('Low hum');
      await openMusic(page);
      await expect(page.getByRole('group', { name: 'Instrument' }).locator('[aria-pressed=true]')).toHaveCount(0);
      await instrument(page, 'Glass').click();
      await expect(music).toContainText('Glass');
      await expect(page.getByText('one note at a time')).toBeVisible();
      await page.getByRole('button', { name: 'Play all the worlds' }).click();
      await expect(page.getByRole('button', { name: 'Play all the worlds' })).toHaveCount(0);
      await shot(page, `${label}-far`);
      clean();
    });
  });
}
