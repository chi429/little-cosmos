import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { enter, locate, pick, slide, watchErrors } from './helpers';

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
  await page.waitForTimeout(2200);
  const before = await locate(page, 'Lumi');
  const box = (await page.getByRole('slider', { name: 'Size' }).boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.4, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.6, box.y + box.height / 2, { steps: 6 });
  await page.mouse.up();
  const after = await locate(page, 'Lumi');
  expect(Math.hypot(after.x - before.x, after.y - before.y)).toBeLessThan(6);
});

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
  await slide(page, 'Size', 1.2);
  await slide(page, 'Eccentricity', 0.4);
  await page.getByText('Rings', { exact: true }).click();
  await expect(page.getByRole('switch', { name: 'Rings' })).not.toBeChecked();
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Add a moon' }).click();
  await expect(page.getByTestId('moon-count')).toHaveText('3');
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
  expect(download.suggestedFilename()).toBe('kept-sky.json');
  const json = await readFile(await download.path(), 'utf8');

  await page.getByRole('button', { name: 'Load', exact: true }).click();
  await page.getByRole('button', { name: 'Empty sky' }).click();
  await expect(page.getByRole('button', { name: /^Select / })).toHaveCount(0);

  await page.getByRole('button', { name: 'Load', exact: true }).click();
  const input = page.getByLabel('Save file');
  await input.setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"hello":1}') });
  await expect(page.getByRole('alert')).toContainText("doesn't look like a Little Cosmos save");
  await input.setInputFiles({ name: 'kept.json', mimeType: 'application/json', buffer: Buffer.from(json) });
  await expect(page.getByRole('textbox', { name: 'Universe name' })).toHaveValue('Kept Sky');
  await expect(page.getByRole('button', { name: /^Select / })).toHaveCount(4);
  await pick(page, 'Maris');
  await expect(page.getByTestId('moon-count')).toHaveText('2');
  clean();
});

test('autosave brings the universe back after a reload', async ({ page }) => {
  await enter(page, 'free');
  await page.getByRole('textbox', { name: 'Universe name' }).fill('Second Visit');
  await page.getByRole('textbox', { name: 'Universe name' }).press('Enter');
  await page.reload();
  await page.getByRole('button', { name: 'Return to Second Visit' }).click();
  await expect(page.getByRole('textbox', { name: 'Universe name' })).toHaveValue('Second Visit');
});
