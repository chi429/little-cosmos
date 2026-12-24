import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { SIZE_SCALE } from '../../src/simulation/planetFactory';
import { enter, locate, noOverflow, pick, slide, slideDistance, watchErrors } from './helpers';

test.use({ viewport: { width: 1280, height: 800 } });

test('select worlds in the scene and from the list', async ({ page }) => {
  const clean = watchErrors(page);
  await enter(page, 'free');
  await page.getByRole('button', { name: 'Pause time' }).click();
  await page.waitForTimeout(3000);
  for (const name of ['Maris', 'Solace', 'Lumi', 'Ember']) {
    const at = await locate(page, name);
    await page.mouse.click(at.x, at.y);
    await expect(page.getByRole('textbox', { name: 'Planet name' })).toHaveValue(name);
    await page.getByRole('button', { name: 'Close inspector' }).click();
    await page.waitForTimeout(2300);
  }
  await pick(page, 'Lumi');
  await expect(page.getByTestId('env-state')).toHaveText('Frozen');
  clean();
});

test('dragging turns the camera without selecting anything', async ({ page }) => {
  await enter(page, 'free');
  await page.getByRole('button', { name: 'Pause time' }).click();
  await page.waitForTimeout(3000);
  const at = await locate(page, 'Maris');
  await page.mouse.move(at.x, at.y);
  await page.mouse.down();
  await page.mouse.move(at.x - 180, at.y + 30, { steps: 8 });
  await page.mouse.up();
  await page.waitForTimeout(600);
  await expect(page.getByRole('textbox', { name: 'Planet name' })).toHaveCount(0);
  const moved = await locate(page, 'Maris');
  expect(Math.hypot(moved.x - at.x, moved.y - at.y)).toBeGreaterThan(20);
  // Dragging a slider must leave the camera alone.
  await pick(page, 'Maris');
  await page.waitForTimeout(1000);
  // The camera takes longer to arrive on a busy computer, so wait until the view holds still.
  let before = await locate(page, 'Lumi');
  await expect(async () => {
    const last = before;
    await page.waitForTimeout(400);
    before = await locate(page, 'Lumi');
    expect(before).toEqual(last);
  }).toPass({ timeout: 15_000 });
  await page.getByRole('slider', { name: 'Size' }).scrollIntoViewIfNeeded();
  const box = (await page.getByRole('slider', { name: 'Size' }).boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.4, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.6, box.y + box.height / 2, { steps: 6 });
  await page.mouse.up();
  const after = await locate(page, 'Lumi');
  expect(Math.hypot(after.x - before.x, after.y - before.y)).toBeLessThan(6);
});

test('resizing the window keeps the view the player chose, without a bounce', async ({ page }) => {
  await enter(page, 'free');
  await page.getByRole('button', { name: 'Pause time' }).click();
  await page.waitForTimeout(3000);
  const settle = async () => {
    let at = await locate(page, 'Maris');
    await expect(async () => {
      const last = at;
      await page.waitForTimeout(400);
      at = await locate(page, 'Maris');
      expect(at).toEqual(last);
    }).toPass({ timeout: 15_000 });
    return at;
  };
  // Tip the camera up and move in, so the view is no longer the default one.
  await page.mouse.move(640, 200);
  await page.mouse.down();
  await page.mouse.move(640, 260, { steps: 8 });
  await page.mouse.up();
  await page.mouse.wheel(0, -200);
  const before = await settle();
  await page.setViewportSize({ width: 1290, height: 800 });
  for (let i = 0; i < 15; i++) {
    const now = await locate(page, 'Maris');
    expect(Math.hypot(now.x - before.x, now.y - before.y)).toBeLessThan(8); // the middle moves by 5
    await page.waitForTimeout(100);
  }
  // Much narrower and back again ends where it began.
  await page.setViewportSize({ width: 960, height: 800 });
  await settle();
  await page.setViewportSize({ width: 1280, height: 800 });
  const after = await settle();
  expect(Math.hypot(after.x - before.x, after.y - before.y)).toBeLessThan(4);
});

for (const way of [/^Return to/, 'Discovery']) {
  test(`coming in from the title by “${way === 'Discovery' ? way : 'Return'}” does not make the system bounce`, async ({ page }) => {
    await enter(page, 'free');
    await page.getByRole('button', { name: 'Pause time' }).click(); // so that only the camera can move anything
    await page.waitForTimeout(1500); // for the autosave
    await page.reload();
    const button = page.getByRole('main').getByRole('button', { name: way });
    await expect(button).toBeVisible();
    await page.waitForTimeout(3800); // the title has a flight of its own
    // The picture slides to make room for the panels, but tipping it would also change how tall the system looks.
    const heights = await button.evaluate(async (el: HTMLElement) => {
      el.click();
      const seen: number[] = [];
      for (const end = performance.now() + 1800; performance.now() < end;) {
        await new Promise(requestAnimationFrame);
        const ys = [...document.querySelectorAll<HTMLElement>('[data-planet-label]')].map((l) => Number(l.dataset.y)).filter(Number.isFinite);
        if (ys.length > 1) seen.push(Math.max(...ys) - Math.min(...ys));
      }
      return seen;
    });
    expect(heights.length).toBeGreaterThan(10);
    expect(Math.max(...heights) - Math.min(...heights)).toBeLessThan(6);
  });
}

test('create, customise, rename and delete a world', async ({ page }) => {
  const clean = watchErrors(page);
  await enter(page, 'free');
  await page.getByRole('button', { name: 'Add a planet' }).click();
  await expect(page.getByRole('button', { name: /Bloom world/ })).toBeDisabled();
  await page.getByRole('button', { name: /^Gas giant/ }).click();
  const name = page.getByRole('textbox', { name: 'Planet name' });
  await name.fill('Bigsby');
  await name.press('Enter');
  await expect(page.getByRole('button', { name: /^Select Bigsby,/ })).toBeVisible();
  await slide(page, 'Size', SIZE_SCALE.toStep(1.2));
  await slide(page, 'Eccentricity', 0.4);
  await page.getByText('Rings', { exact: true }).click();
  await expect(page.getByRole('switch', { name: 'Rings' })).not.toBeChecked();
  for (let i = 0; i < 10; i++) await page.getByRole('button', { name: 'Add a moon' }).click();
  await expect(page.getByTestId('moon-count')).toHaveText('10');
  await expect(page.getByRole('button', { name: 'Add a moon' })).toBeDisabled();
  await page.getByRole('combobox', { name: 'Planet type' }).selectOption('ocean');
  await expect(page.getByRole('slider', { name: 'Water' })).toBeVisible();
  await page.getByRole('button', { name: 'Delete planet' }).click();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(page.getByRole('button', { name: /^Select Bigsby,/ })).toHaveCount(0);
  clean();
});

test('time pauses and speeds up', async ({ page }) => {
  await enter(page, 'free');
  await page.waitForTimeout(2800);
  await page.getByRole('button', { name: 'Pause time' }).click();
  await page.waitForTimeout(400);
  const a = await locate(page, 'Ember');
  await page.waitForTimeout(700);
  expect(await locate(page, 'Ember')).toEqual(a);
  await page.getByRole('radio', { name: '8×' }).click();
  await page.waitForTimeout(900);
  const b = await locate(page, 'Ember');
  expect(Math.hypot(b.x - a.x, b.y - a.y)).toBeGreaterThan(15);
});

test('export and import keep everything; bad files are refused', async ({ page }) => {
  const clean = watchErrors(page);
  await enter(page, 'free');
  await page.getByRole('textbox', { name: 'Universe name' }).fill('Kept Sky');
  await pick(page, 'Maris');
  await page.getByRole('button', { name: 'Add a moon' }).click();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Export JSON' }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/^kept-sky-[\d-]+\.json$/);
  const json = await readFile(await download.path(), 'utf8');

  await page.getByRole('button', { name: 'Load', exact: true }).click();
  await page.getByRole('button', { name: 'Empty sky' }).click();
  await expect(page.getByRole('button', { name: /^Select (?!the star)/ })).toHaveCount(0);

  await page.getByRole('button', { name: 'Load', exact: true }).click();
  const input = page.getByLabel('Save file');
  await input.setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"hello":1}') });
  await expect(page.getByRole('alert')).toContainText("doesn't look like a Little Cosmos save");
  await input.setInputFiles({ name: 'kept.json', mimeType: 'application/json', buffer: Buffer.from(json) });
  await expect(page.getByRole('textbox', { name: 'Universe name' })).toHaveValue('Kept Sky');
  await expect(page.getByRole('button', { name: /^Select (?!the star)/ })).toHaveCount(4);
  await pick(page, 'Maris');
  await expect(page.getByTestId('moon-count')).toHaveText('2');
  clean();
});

test('Save keeps the universe in the browser and downloads it as a file', async ({ page }) => {
  await enter(page, 'free');
  await page.getByRole('textbox', { name: 'Universe name' }).fill('Two Places');
  await page.getByRole('textbox', { name: 'Universe name' }).press('Enter');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('dialog').getByRole('button', { name: 'Save', exact: true }).click(),
  ]);
  expect(JSON.parse(await readFile(await download.path(), 'utf8')).universe.name).toBe('Two Places');
  await expect(page.getByText('Universe saved')).toBeVisible();
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('little-cosmos:save:manual')!).universe.name);
  expect(stored).toBe('Two Places');
});

test('autosave brings the universe back after a reload', async ({ page }) => {
  await enter(page, 'free');
  await page.getByRole('textbox', { name: 'Universe name' }).fill('Second Visit');
  await page.getByRole('textbox', { name: 'Universe name' }).press('Enter');
  await page.reload();
  await page.getByRole('button', { name: 'Return to Second Visit' }).click();
  await expect(page.getByRole('textbox', { name: 'Universe name' })).toHaveValue('Second Visit');
});

for (const [device, viewport] of [['desktop', { width: 1280, height: 800 }], ['narrow phone', { width: 320, height: 568 }]] as const) {
  test(`${device} › the title screen always offers the mode a game was not left in`, async ({ page }) => {
    await page.setViewportSize(viewport);
    const title = page.getByRole('main');
    const mission = page.getByRole('region', { name: 'Mission' });
    await enter(page, 'free');
    await expect(mission).toHaveCount(0);
    await page.waitForTimeout(1500); // for the autosave
    await page.reload();
    await expect(title.getByRole('button', { name: /^Return to/ })).toBeVisible();
    await expect(title.getByRole('button', { name: 'Free Play' })).toHaveCount(0);
    await noOverflow(page);
    await title.getByRole('button', { name: 'Discovery' }).click();
    await expect(mission.getByRole('button', { name: 'Begin mission' })).toBeVisible();
    await page.waitForTimeout(1500);
    await page.reload();
    await expect(title.getByRole('button', { name: 'Discovery' })).toHaveCount(0);
    await title.getByRole('button', { name: 'Free Play' }).click();
    await expect(page.getByRole('navigation', { name: 'Planets' })).toBeVisible();
    await expect(mission).toHaveCount(0);
  });
}

test('progress survives the browser closing without warning', async ({ page, browser }) => {
  await enter(page, 'discovery');
  const mission = page.getByRole('region', { name: 'Mission' });
  await mission.getByRole('button', { name: 'Begin mission' }).click();
  await mission.getByRole('button', { name: 'Create Nova' }).click();
  await mission.getByRole('button', { name: 'Show me Nova' }).click();
  await slideDistance(page, 1.15);
  await page.waitForTimeout(1500);

  // Storage as it is right now, before any "page is closing" event can help.
  const storageState = await page.context().storageState();
  const next = await browser.newContext({ storageState });
  const again = await next.newPage();
  await again.goto('/');
  await again.getByRole('button', { name: /^Return to/ }).click();
  await expect(again.getByRole('button', { name: /^Select Nova,/ })).toBeVisible();
  await expect(again.getByRole('region', { name: 'Mission' }).getByRole('button', { name: 'Add water' })).toBeVisible();
  await next.close();
});

test('a second tab left on the title screen never overwrites progress', async ({ page, context }) => {
  await enter(page, 'free');
  const idle = await context.newPage();
  await idle.goto('/');
  await expect(idle.getByRole('button', { name: /^(Return to|Bring a world)/ })).toBeVisible();
  await page.bringToFront();
  await page.getByRole('textbox', { name: 'Universe name' }).fill('Newer Sky');
  await page.getByRole('textbox', { name: 'Universe name' }).press('Enter');
  await page.waitForTimeout(1500);
  await idle.close({ runBeforeUnload: true });
  await page.waitForTimeout(300);
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('little-cosmos:save:autosave')!).universe.name);
  expect(saved).toBe('Newer Sky');
});

test('a stylesheet that fails to load is fetched again', async ({ page }) => {
  let failed = 0;
  await page.route('**/*.css*', (route) => (failed++ ? route.continue() : route.abort()));
  await enter(page, 'free');
  expect(failed).toBe(2);
});
