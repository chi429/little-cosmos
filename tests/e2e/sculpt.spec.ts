import { expect, test, type Page } from '@playwright/test';
import { enter, noOverflow, pick, smallControls, watchErrors } from './helpers';

const SHOTS = process.env.SHOTS;
type Spot = { x: number; y: number };

/** How bright the scene is in a small square, before the interface is drawn over it. */
async function patch(page: Page, { x, y }: Spot, half = 14): Promise<number[]> {
  const png = (await page.screenshot({ clip: { x: x - half, y: y - half, width: half * 2, height: half * 2 }, scale: 'css' })).toString('base64');
  return page.evaluate(async (data) => {
    const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
    const c = new OffscreenCanvas(image.width, image.height).getContext('2d')!;
    c.drawImage(image, 0, 0);
    const d = c.getImageData(0, 0, image.width, image.height).data;
    return Array.from({ length: d.length / 4 }, (_, i) => d[i * 4]! + d[i * 4 + 1]! + d[i * 4 + 2]!);
  }, png);
}
/** Waits for the view to come to rest, as it glides on a little after a drag. */
async function still(page: Page, at: Spot) {
  let last: number[] = [];
  await expect.poll(async () => {
    const now = await patch(page, at);
    const moved = last.length ? difference(last, now) : 99;
    last = now;
    return moved;
  }, { intervals: [250], timeout: 9000 }).toBeLessThan(0.6);
}
const difference = (a: number[], b: number[]) => a.reduce((s, v, i) => s + Math.abs(v - b[i]!), 0) / a.length / 3;

for (const [label, viewport] of [['desktop', { width: 1280, height: 800 }], ['phone', { width: 390, height: 844 }]] as const)
  test.describe(label, () => {
    const phone = label === 'phone';
    test.use({ viewport, hasTouch: phone, isMobile: phone, deviceScaleFactor: SHOTS ? 2 : 1 });
    const shot = async (page: Page, name: string, wait = 1100) => {
      if (!SHOTS) return;
      await page.waitForTimeout(wait);
      await page.screenshot({ path: `${SHOTS}/sc-${label}-${name}.png`, scale: 'css' });
    };
    const tools = (page: Page) => page.getByRole('region', { name: 'Sculpting' });
    const said = (page: Page) => tools(page).getByRole('status');
    /** The middle of the world, which fills the space between the title and the tools. */
    const middle = async (page: Page): Promise<Spot & { reach: number }> => {
      const top = (await tools(page).getByTestId('sculpt-note').boundingBox())!;
      const box = (await tools(page).getByRole('group', { name: 'Tools' }).boundingBox())!;
      const high = box.y - top.y - top.height;
      return { x: viewport.width / 2, y: top.y + top.height + high / 2, reach: Math.min(viewport.width, high) * 0.36 };
    };
    const open = async (page: Page, world: string) => {
      await pick(page, world);
      if (phone) await page.getByRole('button', { name: /inspector/ }).first().focus();
      await page.getByRole('button', { name: 'Shape it by hand' }).click();
      await expect(tools(page)).toBeVisible();
      await page.waitForTimeout(2300); // the camera moves in
    };
    const finger = async (page: Page, path: Spot[], also?: Spot[]) => {
      const cdp = await page.context().newCDPSession(page);
      const at = (i: number) => [path[i]!, ...(also ? [also[i]!] : [])].map((p, id) => ({ ...p, id }));
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(0).slice(0, 1) });
      if (also) await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(0) });
      for (let i = 1; i < path.length; i++) { await page.waitForTimeout(30); await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(i) }); }
      await page.waitForTimeout(60);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    };
    const draw = async (page: Page, path: Spot[]) => {
      if (phone) return finger(page, path);
      await page.mouse.move(path[0]!.x, path[0]!.y);
      await page.mouse.down();
      for (const p of path.slice(1)) { await page.waitForTimeout(30); await page.mouse.move(p.x, p.y); }
      await page.waitForTimeout(60);
      await page.mouse.up();
    };
    const line = (a: Spot, b: Spot, n = 14) => Array.from({ length: n + 1 }, (_, i) => ({ x: a.x + ((b.x - a.x) * i) / n, y: a.y + ((b.y - a.y) * i) / n }));
    const tool = (page: Page, name: string) => tools(page).getByRole('button', { name, exact: true }).click();

    test('every tool shapes the land where it is touched, and it is still there after a reload', async ({ page }) => {
      const clean = watchErrors(page);
      await enter(page, 'free');
      await open(page, 'Maris');
      const m = await middle(page);
      await shot(page, '1-ready', 0);
      await expect(said(page)).toHaveText('The land is as it formed.');
      expect(await smallControls(page)).toEqual([]);
      await noOverflow(page);

      await draw(page, line({ x: m.x - m.reach * 0.7, y: m.y - m.reach * 0.45 }, { x: m.x + m.reach * 0.5, y: m.y - m.reach * 0.6 }));
      await expect(said(page)).toHaveText('Mountains raised. 1 so far.'); // one stroke, however many places it went
      await shot(page, '2-mountains');
      await tool(page, 'Volcano');
      await draw(page, [{ x: m.x + m.reach * 0.55, y: m.y + m.reach * 0.1 }]);
      await expect(said(page)).toHaveText('Volcano raised. 2 so far.');
      await tool(page, 'Crater');
      await draw(page, [{ x: m.x - m.reach * 0.45, y: m.y + m.reach * 0.3 }]);
      await tool(page, 'Dig');
      await draw(page, line({ x: m.x - m.reach * 0.1, y: m.y + m.reach * 0.75 }, { x: m.x + m.reach * 0.5, y: m.y + m.reach * 0.65 }));
      await expect(said(page)).toHaveText('Ground dug out. 4 so far.');
      await shot(page, '3-all');
      await tool(page, 'Smooth');
      await tool(page, 'Large');
      await draw(page, [{ x: m.x, y: m.y - m.reach * 0.5 }]);
      await expect(said(page)).toHaveText('Land smoothed. 5 so far.');
      await shot(page, '4-smoothed');
      await tool(page, 'Undo');
      await expect(said(page)).toHaveText('Ground dug out. 4 so far.');

      await tool(page, 'Done');
      await expect(tools(page)).toHaveCount(0);
      await expect(page.getByRole('region', { name: 'Landscape' })).toBeVisible();
      await shot(page, '5-done', 2600);
      await page.waitForTimeout(1300); // autosave
      await page.reload();
      await page.getByRole('button', { name: /^Return to/ }).click();
      await open(page, 'Maris');
      await expect(said(page)).toHaveText('Ground dug out. 4 so far.');
      await shot(page, '6-kept');
      await tool(page, 'Done');

      // Taking it all away asks first.
      await page.getByRole('button', { name: 'Remove what I shaped' }).click();
      await page.getByRole('button', { name: 'Keep', exact: true }).click();
      await page.getByRole('button', { name: 'Remove what I shaped' }).click();
      await page.getByRole('button', { name: 'Remove', exact: true }).click();
      await expect(page.getByRole('button', { name: 'Remove what I shaped' })).toHaveCount(0);
      clean();
    });

    test('land changes under the finger, from every side', async ({ page }) => {
      const clean = watchErrors(page);
      await enter(page, 'free');
      await page.getByRole('button', { name: 'Pause time' }).click();
      await open(page, 'Ember');
      const m = await middle(page);
      await tool(page, 'Crater');
      const sky = { x: m.x - (phone ? 150 : 420), y: phone ? m.y - m.reach * 1.36 : m.y };
      for (let side = 0; side < 4; side++) {
        const spot = { x: m.x + m.reach * 0.35, y: m.y - m.reach * 0.3 };
        const far = { x: m.x - m.reach * 0.5, y: m.y + m.reach * 0.5 };
        await still(page, spot);
        const before = [await patch(page, spot), await patch(page, far)];
        await draw(page, [spot]);
        if (!phone) await page.mouse.move(5, 5); // takes the ring that shows the tool's reach away
        await page.waitForTimeout(1000);
        const after = [await patch(page, spot), await patch(page, far)];
        await shot(page, `side-${side}`, 0);
        expect(difference(before[0]!, after[0]!), `side ${side}, where it was touched`).toBeGreaterThan(6);
        expect(difference(before[1]!, after[1]!), `side ${side}, elsewhere`).toBeLessThan(3);
        // Dragging the sky turns the view and leaves no mark.
        await draw(page, line(sky, { x: sky.x + (phone ? 290 : 300), y: sky.y }));
        await expect(said(page)).toHaveText(`Crater made. ${side + 1} so far.`);
      }
      if (phone) {
        // Two fingers move in and out instead of drawing.
        await still(page, m);
        const wide = await patch(page, m, 60);
        await finger(page, line({ x: m.x - 20, y: m.y }, { x: m.x - 90, y: m.y }), line({ x: m.x + 20, y: m.y }, { x: m.x + 90, y: m.y }));
        await page.waitForTimeout(900);
        await expect(said(page)).toHaveText('Crater made. 4 so far.');
        expect(difference(wide, await patch(page, m, 60))).toBeGreaterThan(4);
        await shot(page, 'pinched', 0);
      }
      clean();
    });
  });

test('quick taps count, and undoing half-way through a stroke takes only that stroke', async ({ page }) => {
  const clean = watchErrors(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  await enter(page, 'free');
  await pick(page, 'Ember');
  await page.getByRole('button', { name: 'Shape it by hand' }).click();
  const said = page.getByRole('region', { name: 'Sculpting' }).getByRole('status');
  await page.waitForTimeout(2300);
  const m = { x: 640, y: 385 };
  // Down and up again before the next frame is drawn.
  for (let i = 1; i <= 3; i++) {
    await page.mouse.click(m.x - 120 + i * 60, m.y);
    await expect(said).toHaveText(`Mountains raised. ${i} so far.`);
  }
  await page.mouse.move(m.x - 60, m.y + 80);
  await page.mouse.down();
  await page.mouse.move(m.x, m.y + 80, { steps: 6 });
  await expect(said).toHaveText('Mountains raised. 4 so far.');
  await page.keyboard.press('Control+z');
  await expect(said).toHaveText('Mountains raised. 3 so far.');
  await page.mouse.move(m.x + 90, m.y + 80, { steps: 12 });
  await page.waitForTimeout(200);
  await expect(said).toHaveText('Mountains raised. 3 so far.');
  await page.mouse.up();
  await page.mouse.click(m.x, m.y - 90);
  await expect(said).toHaveText('Mountains raised. 4 so far.');
  clean();
});

test('a world can be shaped with the keyboard alone', async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await enter(page, 'free');
  await pick(page, 'Ember');
  await page.getByRole('button', { name: 'Shape it by hand' }).press('Enter');
  const tools = page.getByRole('region', { name: 'Sculpting' });
  await expect(tools.getByRole('button', { name: 'Mountain' })).toBeFocused();
  await page.waitForTimeout(1800);
  await tools.getByRole('button', { name: 'Volcano' }).press('Enter');
  await tools.getByRole('button', { name: 'Place in the middle' }).press('Enter');
  await expect(tools.getByRole('status')).toHaveText('Volcano raised. 1 so far.');
  if (SHOTS) { await page.waitForTimeout(1000); await page.screenshot({ path: `${SHOTS}/sc-sideways.png` }); }
  await noOverflow(page);
  await page.keyboard.press('Control+z');
  await expect(tools.getByRole('status')).toHaveText('The land is as it formed.');
  await page.keyboard.press('Escape');
  await expect(tools).toHaveCount(0);
});
