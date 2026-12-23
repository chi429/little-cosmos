import { expect, test, type Page } from '@playwright/test';
import { locate, noOverflow, smallControls, watchErrors } from './helpers';

const SHOTS = process.env.SHOTS;

/** A save from a player who has finished both earlier missions, as older versions wrote it. */
const afterFrontier = JSON.stringify({
  format: 'little-cosmos', version: 1,
  universe: {
    name: 'The Daydream System', mode: 'discovery',
    planets: [{ id: 'maris', name: 'Maris', type: 'ocean', radius: 0.98, distance: 1.22, color: '#8a9a5e', atmosphere: 0.45, water: 0.7, waterTarget: 0.7, moons: 1, seed: 238, phase: 0.75 }],
  },
  missions: {
    progress: { missionId: 'frozen-frontier', status: 'complete', planetId: null, flags: [] },
    completed: ['first-life', 'frozen-frontier'], unlocked: ['bloom', 'aurora'],
    discoveries: ['first-life', 'frozen-frontier', 'world-maker', 'moonrise'],
  },
});

/** Sweeps the clear part of the scene for a moon, the way a mouse would: the cursor turns into a hand over one. */
const findMoon = (page: Page) =>
  page.evaluate(() => {
    const canvas = document.querySelector('canvas')!;
    const hover = (x: number, y: number) => {
      if (document.elementFromPoint(x, y) !== canvas) return false; // behind a panel
      canvas.dispatchEvent(new PointerEvent('pointermove', { clientX: x, clientY: y, pointerType: 'mouse', bubbles: true }));
      return canvas.style.cursor === 'grab';
    };
    for (let y = 60; y < innerHeight; y += 10)
      for (let x = 6; x < innerWidth; x += 10)
        if (hover(x, y)) {
          // The middle of the moon, rather than the first edge met.
          let right = x;
          while (hover(right + 3, y)) right += 3;
          const mid = (x + right) / 2;
          let low = y;
          while (hover(mid, low + 3)) low += 3;
          return { x: mid, y: (y + low) / 2 };
        }
    return null;
  });

for (const [label, viewport] of [
  ['desktop', { width: 1440, height: 900 }],
  ['phone-390', { width: 390, height: 844 }],
  ['phone-320', { width: 320, height: 568 }],
] as const) {
  const phone = label !== 'desktop';
  test.describe(label, () => {
    test.use({ viewport, hasTouch: phone, isMobile: phone, deviceScaleFactor: SHOTS ? 2 : 1 });

    test('The Ring Maker, start to finish', async ({ page }) => {
      const clean = watchErrors(page);
      const shot = async (name: string) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/rm-${label}-${name}.png`, scale: 'css' }); };
      const mission = page.getByRole('region', { name: 'Mission' });
      const objective = page.getByTestId('objective');
      const hud = page.locator('[data-layout]');

      await page.addInitScript((save) => {
        if (!localStorage.getItem('little-cosmos:save:autosave')) localStorage.setItem('little-cosmos:save:autosave', save);
      }, afterFrontier);
      await page.goto('/');
      await page.getByRole('button', { name: /^Return to/ }).click();
      await expect(mission).toContainText('The Ring Maker');
      await mission.getByRole('button', { name: 'Begin mission' }).click();
      await mission.getByRole('button', { name: 'Find Oona' }).click();
      await expect(objective).toHaveText('Select Oona.');
      await mission.getByRole('button', { name: 'Show me Oona' }).click();
      await expect(objective).toHaveText('Drag a moon towards Oona until it breaks.');
      await mission.getByRole('button', { name: 'Show the moons' }).click();
      await page.keyboard.press('Space'); // moons answer to a hand even while time is paused
      await page.waitForTimeout(1900);
      await shot('1-moons');
      await noOverflow(page);
      expect(await smallControls(page)).toEqual([]);

      // By hand: hold a moon against its world until it gives way.
      const moon = await findMoon(page);
      expect(moon).not.toBeNull();
      const oona = await locate(page, 'Oona');
      const steps = Array.from({ length: 14 }, (_, i) => ({
        x: moon!.x + ((oona.x - moon!.x) * (i + 1)) / 14, y: moon!.y + ((oona.y - moon!.y) * (i + 1)) / 14,
      }));
      const cdp = phone ? await page.context().newCDPSession(page) : null;
      const touch = (type: string, at?: { x: number; y: number }) =>
        cdp!.send('Input.dispatchTouchEvent', { type: type as 'touchStart', touchPoints: at ? [at] : [] });
      if (cdp) await touch('touchStart', moon!);
      else { await page.mouse.move(moon!.x, moon!.y); await page.mouse.down(); }
      for (const at of steps) {
        if (cdp) await touch('touchMove', at);
        else await page.mouse.move(at.x, at.y);
        await page.waitForTimeout(30);
      }
      await page.waitForTimeout(500);
      await shot('2-strain');
      await expect(hud).toHaveAttribute('inert', '', { timeout: 6000 });
      if (cdp) await touch('touchEnd');
      else await page.mouse.up();
      await page.waitForTimeout(700);
      await shot('3-burst');
      await page.waitForTimeout(2600);
      await shot('4-winding');
      // Nothing is announced until the moment has passed.
      await expect(page.getByText('Moonfall')).toHaveCount(0);
      await expect(hud).not.toHaveAttribute('inert', '', { timeout: 9000 });
      await expect(objective).toHaveText('Break a moon of another colour.');
      await expect(page.getByText('Moonfall')).toBeVisible();
      await expect(page.getByTestId('moon-count')).toHaveText('2');
      await expect(page.getByTestId('ring-note')).toHaveText('Made from a moon');
      await page.waitForTimeout(1800);
      await shot('5-one-band');
      await noOverflow(page);

      // With the button: change your mind once, then let it happen.
      await page.getByRole('button', { name: 'Moon 1', exact: true }).click();
      await page.getByRole('button', { name: 'Pull it in' }).click();
      await page.getByRole('button', { name: 'Let it go' }).click();
      await expect(page.getByRole('button', { name: 'Pull it in' })).toBeVisible();
      expect(await smallControls(page)).toEqual([]);
      await page.getByRole('button', { name: 'Pull it in' }).click();
      await expect(hud).toHaveAttribute('inert', '', { timeout: 9000 });
      await page.waitForTimeout(3000);
      await page.keyboard.press('Escape'); // seen it already

      const done = page.getByRole('dialog', { name: 'Two moons, one crown.' });
      await expect(done).toBeVisible({ timeout: 4000 });
      await page.waitForTimeout(3600);
      await noOverflow(page);
      await shot('6-complete');
      await done.getByRole('button', { name: 'Create a Pearl giant' }).click();
      await expect(page.getByRole('combobox', { name: 'Planet type' })).toHaveValue('pearl');
      await expect(page.getByTestId('ring-note')).toHaveText('Made from 3 moons');
      if (SHOTS) await page.waitForTimeout(2600);
      await shot('7-pearl');
      await noOverflow(page);

      // The rings are still there next time.
      await page.waitForTimeout(1500);
      await page.reload();
      await page.getByRole('button', { name: /^Return to/ }).click();
      await page.getByRole('button', { name: /^Select Oona,/ }).click();
      await expect(page.getByTestId('ring-note')).toHaveText('Made from 2 moons');
      clean();
    });
  });
}

test('dragging empty space or a planet still turns the view, and a tap on a moon picks it', async ({ page }) => {
  const clean = watchErrors(page);
  await page.addInitScript((save) => localStorage.setItem('little-cosmos:save:autosave', save), afterFrontier);
  await page.goto('/');
  await page.getByRole('button', { name: /^Return to/ }).click();
  await page.keyboard.press('Space');
  await page.getByRole('button', { name: /^Select Maris,/ }).click();
  await page.waitForTimeout(2200);
  await page.getByRole('button', { name: 'Moon 1', exact: true }).click();
  await page.waitForTimeout(1800);
  await page.getByRole('button', { name: 'Moon 1', exact: true }).click(); // put it away again
  await expect(page.getByRole('button', { name: 'Pull it in' })).toHaveCount(0);
  await page.waitForTimeout(400);
  await page.locator('canvas').first().evaluate((c) => c.dispatchEvent(new WheelEvent('wheel', { deltaY: 600, bubbles: true, cancelable: true })));
  await page.waitForTimeout(1600);

  const before = (await findMoon(page))!;
  expect(before).not.toBeNull();
  const maris = await locate(page, 'Maris');
  await page.mouse.move(maris.x, maris.y);
  await page.mouse.down();
  await page.mouse.move(maris.x + 90, maris.y, { steps: 6 });
  await page.mouse.up();
  await page.waitForTimeout(900);
  const after = (await findMoon(page))!;
  expect(Math.hypot(after.x - before.x, after.y - before.y)).toBeGreaterThan(15);

  await page.mouse.click(after.x, after.y);
  await expect(page.getByRole('button', { name: 'Pull it in' })).toBeVisible();
  await expect(page.getByTestId('moon-count')).toHaveText('1');
  clean();
});
