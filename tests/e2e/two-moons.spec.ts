import { expect, test, type Page } from '@playwright/test';
import { locate, noOverflow, smallControls, watchErrors } from './helpers';

const SHOTS = process.env.SHOTS;

const maris = { id: 'maris', name: 'Maris', type: 'ocean', radius: 0.98, distance: 1.22, color: '#8a9a5e', atmosphere: 0.45, water: 0.7, waterTarget: 0.7, moons: 1, seed: 238, phase: 0.75 };
const mira = { id: 'mira', name: 'Mira', type: 'rocky', radius: 1, distance: 1.9, color: '#dcbf95', atmosphere: 0.24, moons: 2, tilt: 9, seed: 862, phase: 2.6 };
const EARLIER = ['first-life', 'frozen-frontier', 'ring-maker', 'ocean-of-life'];
/** A save from a player who has finished these missions, as older versions wrote it. */
const saved = (mode: 'free' | 'discovery', completed: string[], planets: object[]) => JSON.stringify({
  format: 'little-cosmos', version: 1,
  universe: { name: 'The Daydream System', mode, planets },
  missions: {
    progress: { missionId: completed.at(-1), status: 'complete', planetId: null, flags: [] },
    completed, unlocked: ['bloom', 'aurora', 'pearl', 'lantern'], discoveries: [...completed, 'world-maker', 'moonrise'],
  },
});
const open = async (page: Page, save: string) => {
  await page.addInitScript((s) => {
    if (!localStorage.getItem('little-cosmos:save:autosave')) localStorage.setItem('little-cosmos:save:autosave', s);
  }, save);
  await page.goto('/');
  await page.getByRole('button', { name: /^Return to/ }).click();
};

/** Every moon in the clear part of the scene, found the way a mouse would: the cursor turns into a hand over one. */
const findMoons = (page: Page) =>
  page.evaluate(() => {
    const canvas = document.querySelector('canvas')!;
    const found: { x: number; y: number }[] = [];
    const hover = (x: number, y: number) => {
      if (document.elementFromPoint(x, y) !== canvas) return false; // behind a panel
      canvas.dispatchEvent(new PointerEvent('pointermove', { clientX: x, clientY: y, pointerType: 'mouse', bubbles: true }));
      return canvas.style.cursor === 'grab';
    };
    for (let y = 60; y < innerHeight; y += 8)
      for (let x = 6; x < innerWidth; x += 8) {
        if (found.some((f) => Math.hypot(f.x - x, f.y - y) < 44) || !hover(x, y)) continue;
        let right = x;
        while (hover(right + 3, y)) right += 3;
        const mid = (x + right) / 2;
        let low = y;
        while (hover(mid, low + 3)) low += 3;
        found.push({ x: mid, y: (y + low) / 2 });
      }
    return found;
  });

async function dragTo(page: Page, from: { x: number; y: number }, to: { x: number; y: number }, phone: boolean) {
  const cdp = phone ? await page.context().newCDPSession(page) : null;
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', at?: { x: number; y: number }) =>
    cdp!.send('Input.dispatchTouchEvent', { type, touchPoints: at ? [at] : [] });
  if (cdp) await touch('touchStart', from);
  else { await page.mouse.move(from.x, from.y); await page.mouse.down(); }
  for (let i = 1; i <= 14; i++) {
    const at = { x: from.x + ((to.x - from.x) * i) / 14, y: from.y + ((to.y - from.y) * i) / 14 };
    if (cdp) await touch('touchMove', at);
    else await page.mouse.move(at.x, at.y);
    await page.waitForTimeout(25);
  }
  if (cdp) await touch('touchEnd');
  else await page.mouse.up();
}

const album = (page: Page) => page.getByRole('region', { name: 'Album' });

for (const [label, viewport, reach] of [
  ['desktop', { width: 1440, height: 900 }, 200],
  ['tablet', { width: 1024, height: 768 }, 160],
  ['phone-390', { width: 390, height: 844 }, 105],
  ['phone-320', { width: 320, height: 568 }, 72],
] as const) {
  const phone = label.startsWith('phone');
  test.describe(label, () => {
    test.use({ viewport, hasTouch: phone, isMobile: phone, deviceScaleFactor: SHOTS ? 2 : 1 });

    test('A World with Two Moons, start to finish', async ({ page }) => {
      const clean = watchErrors(page);
      const shot = async (name: string) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/tm-${label}-${name}.png`, scale: 'css' }); };
      const mission = page.getByRole('region', { name: 'Mission' });
      const objective = page.getByTestId('objective');
      const hud = page.locator('[data-layout]');

      await open(page, saved('discovery', EARLIER, [maris]));
      await expect(mission).toContainText('A World with Two Moons');
      await mission.getByRole('button', { name: 'Begin mission' }).click();
      await mission.getByRole('button', { name: 'Find Mira' }).click();
      await expect(objective).toHaveText('Select Mira.');
      await mission.getByRole('button', { name: 'Show me Mira' }).click();
      await expect(objective).toHaveText('Give Mira a second moon.');
      await mission.getByRole('button', { name: 'Add a moon' }).click();
      await expect(objective).toHaveText('Drag both moons into the sunbeam.');
      // The panel makes way for the moons.
      await expect(page.getByRole('button', { name: 'Close inspector' })).toHaveCount(0);
      await page.waitForTimeout(2600);
      await shot('1-sunbeam');
      await noOverflow(page);
      expect(await smallControls(page)).toEqual([]);

      // By hand, and only roughly: a moon dropped near the beam finds its own way in.
      const world = await locate(page, 'Mira');
      const beam = { x: world.x - reach, y: world.y + reach * 0.1 };
      const far = (m: { x: number; y: number }) => Math.hypot(m.x - beam.x, m.y - beam.y);
      const both = await findMoons(page);
      expect(both).toHaveLength(2);
      await dragTo(page, both[0]!, beam, phone);
      await page.waitForTimeout(2000);
      await expect(hud).not.toHaveAttribute('inert', '');
      await shot('2-one-shadow');
      const other = (await findMoons(page)).sort((a, b) => far(b) - far(a))[0]!;
      await dragTo(page, other, beam, phone);

      // Two shadows: the panels step aside, and afterwards the camera is ready and waiting.
      await expect(hud).toHaveAttribute('inert', '', { timeout: 8000 });
      await page.waitForTimeout(4000);
      await shot('3-two-shadows');
      const shutter = page.getByRole('button', { name: 'Take the picture' });
      await expect(shutter).toBeVisible({ timeout: 9000 });
      await expect(page.getByTestId('caption')).toHaveText('Two shadows on Mira');
      await noOverflow(page);
      expect(await smallControls(page)).toEqual([]);
      const download = page.waitForEvent('download');
      await shutter.click();
      expect((await download).suggestedFilename()).toMatch(/two-shadows.*\.jpg$/);
      await expect(page.getByRole('figure')).toContainText('Two shadows on Mira');
      await page.waitForTimeout(700);
      await shot('4-postcard');

      const done = page.getByRole('dialog', { name: 'One for the album.' });
      await expect(done).toBeVisible({ timeout: 8000 });
      await expect(done).toContainText('Comets of your own');
      await page.waitForTimeout(3500);
      await shot('5-complete');
      await noOverflow(page);
      await done.getByRole('button', { name: 'Send a comet' }).click();
      const banner = page.getByRole('region', { name: 'Send a comet' });
      await expect(banner).toBeVisible();
      await page.waitForTimeout(2200);
      const at = { x: viewport.width * 0.2, y: viewport.height * 0.36 };
      await dragTo(page, at, { x: at.x + viewport.width * 0.2, y: at.y + 30 }, phone);
      await page.waitForTimeout(900);
      await shot('6-comet');
      await noOverflow(page);
      expect(await smallControls(page)).toEqual([]);
      await banner.getByRole('button', { name: 'Done' }).click();
      await expect(banner).toHaveCount(0);

      // The picture is still in the album after closing the game.
      await page.waitForTimeout(1200);
      await page.reload();
      await page.getByRole('button', { name: /^Return to/ }).click();
      if (label === 'desktop' || label === 'tablet') await page.getByRole('button', { name: 'Discoveries' }).click();
      else { await page.getByRole('button', { name: 'Menu' }).click(); await page.getByRole('menuitem', { name: 'Discoveries' }).or(page.getByRole('button', { name: 'Discoveries' })).first().click(); }
      await album(page).getByRole('button', { name: 'Open Two shadows on Mira' }).click();
      await page.waitForTimeout(400);
      await shot('7-album');
      await noOverflow(page);
      clean();
    });
  });
}

test('the mission can be finished without dragging, and the picture can wait', async ({ page }) => {
  const clean = watchErrors(page);
  const mission = page.getByRole('region', { name: 'Mission' });
  const objective = page.getByTestId('objective');
  const save = JSON.parse(saved('discovery', EARLIER, [maris, mira]));
  save.missions.progress = { missionId: 'two-moons', status: 'active', planetId: 'mira', flags: [] };
  await open(page, JSON.stringify(save));
  await mission.getByRole('button', { name: 'Show me Mira' }).click();
  await expect(objective).toHaveText('Drag both moons into the sunbeam.');
  await page.waitForTimeout(1800);
  await mission.getByRole('button', { name: 'Show me how' }).click();
  await page.waitForTimeout(2500);
  await expect(page.locator('[data-layout]')).not.toHaveAttribute('inert', '');
  await mission.getByRole('button', { name: 'Show me how' }).click();
  await expect(page.getByRole('button', { name: 'Take the picture' })).toBeVisible({ timeout: 14_000 });
  await page.keyboard.press('Escape');
  await expect(objective).toHaveText('Take a picture of both shadows.');
  await mission.getByRole('button', { name: 'Open the camera' }).click();
  await expect(page.getByTestId('caption')).toHaveText('Two shadows on Mira');
  await page.getByRole('button', { name: 'Take the picture' }).click();
  await expect(page.getByRole('dialog', { name: 'One for the album.' })).toBeVisible({ timeout: 8000 });
  clean();
});

test.describe('with reduced motion, in Light mode', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } });
  test('two shadows can be cast without dragging, and the camera does not glide', async ({ page }) => {
    const clean = watchErrors(page);
    const hud = page.locator('[data-layout]');
    await open(page, saved('free', EARLIER, [mira]));
    await page.getByRole('button', { name: 'Settings' }).click();
    await page.getByRole('radio', { name: 'Light' }).click();
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: /^Select Mira,/ }).click();
    await page.getByRole('button', { name: 'Moon 1', exact: true }).click();
    await page.getByRole('button', { name: 'Cast a shadow' }).click();
    await page.waitForTimeout(2500);
    await page.getByRole('button', { name: 'Moon 2', exact: true }).click();
    await page.getByRole('button', { name: 'Cast a shadow' }).click();
    await expect(hud).toHaveAttribute('inert', '', { timeout: 6000 });
    await page.waitForTimeout(500);
    const from = await locate(page, 'Mira');
    await page.waitForTimeout(3000);
    const to = await locate(page, 'Mira');
    expect(Math.hypot(to.x - from.x, to.y - from.y)).toBeLessThan(12);
    // Outside the mission the panels simply come back, with time for a picture.
    await expect(hud).not.toHaveAttribute('inert', '', { timeout: 9000 });
    await page.keyboard.press('c');
    await expect(page.getByTestId('caption')).toHaveText('Two shadows on Mira');
    clean();
  });
});
