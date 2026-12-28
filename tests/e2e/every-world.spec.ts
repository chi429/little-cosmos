import { expect, test, type Page } from '@playwright/test';
import { NOISE } from '../../src/shaders/noise';
import { REEF, coralHue, garden } from '../../src/shaders/reef';
import { noOverflow, smallControls, watchErrors } from './helpers';

const SHOTS = process.env.SHOTS;

const EARLIER = ['first-life', 'frozen-frontier', 'ring-maker', 'ocean-of-life', 'two-moons', 'stable-system', 'red-giant', 'vanishing-star', 'first-footprints', 'deep-sky', 'fallen-star'];
const world = (id: string, name: string, type: string, distance: number, phase: number, more: object = {}) =>
  ({ id, name, type, radius: 0.9, distance, color: '#dcbf95', moons: 0, seed: 238, phase, ...more });
const alive = { atmosphere: 0.45, water: 0.55, waterTarget: 0.55, life: 1, lifeSeeded: true, lights: 0.8, stability: 1, habitability: 96 };
const maris = world('maris', 'Maris', 'ocean', 1.35, 0.75, { ...alive, color: '#8a9a5e' });
const saved = (planets: object[]) => JSON.stringify({
  format: 'little-cosmos', version: 1,
  universe: { name: 'The Daydream System', mode: 'free', planets },
  missions: { completed: EARLIER, unlocked: ['bloom', 'aurora', 'pearl', 'lantern', 'crystal', 'reef'], discoveries: [...EARLIER, 'world-maker', 'moonrise', 'first-light', 'not-alone', 'rings', 'hello-world'] },
});
const open = async (page: Page, planets: object[]) => {
  await page.addInitScript((s) => {
    if (!localStorage.getItem('little-cosmos:save:autosave')) localStorage.setItem('little-cosmos:save:autosave', s);
  }, saved(planets));
  // Pictures at their best, however busy the computer is.
  if (SHOTS) await page.addInitScript(() => localStorage.setItem('little-cosmos:settings', JSON.stringify({ state: { quality: 'high' }, version: 0 })));
  await page.goto('/');
  await page.getByRole('button', { name: /^Return to/ }).click();
};
const kept = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('little-cosmos:save:autosave')!));
/** The sorts of animal that have a page in the field guide by now. */
const met = async (page: Page): Promise<string[]> => (await kept(page)).missions.discoveries.filter((d: string) => d.startsWith('met-')).map((d: string) => d.slice(4));
const residents = (page: Page) => page.getByTestId('residents');
const down = (page: Page, name: string) => page.getByRole('region', { name: `On ${name}` });
const select = (page: Page, name: string) => page.getByRole('button', { name: new RegExp(`^Select ${name},`) }).click();
/** Opens the nearest egg on the world that somebody has gone down to, and says hello to whoever was in it. */
async function hatch(page: Page, name: string) {
  const here = down(page, name);
  const bar = here.getByRole('toolbar');
  const tap = bar.getByRole('button', { name: 'Tap egg' });
  await tap.click();
  await page.waitForTimeout(800);
  await tap.click();
  await page.waitForTimeout(6500);
  if (await here.getAttribute('inert') !== null) await page.keyboard.press('Escape'); // the first on each world is a show: seen enough
  await bar.getByRole('button', { name: 'Hello' }).click({ timeout: 20_000 });
}

for (const [label, viewport] of [['desktop', { width: 1440, height: 900 }], ['phone', { width: 390, height: 844 }]] as const) {
  const phone = label === 'phone';
  test.describe(label, () => {
    test.use({ viewport, hasTouch: phone, isMobile: phone, deviceScaleFactor: SHOTS ? 2 : 1 });

    test('a Reef world is full of life from the start', async ({ page }) => {
      const clean = watchErrors(page);
      const shot = async (name: string) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/ew-${label}-${name}.png`, scale: 'css' }); };
      await open(page, [maris]);
      await page.getByRole('button', { name: 'Add a planet' }).click();
      await page.getByRole('dialog').getByRole('button', { name: /^Reef world/ }).click();
      await expect(page.getByRole('combobox', { name: 'Planet type' }).locator('option:checked')).toHaveText('Reef world');
      await expect(page.getByTestId('env-state')).toHaveText('Thriving ecosystem');
      await expect(residents(page)).toHaveText('Living here: 4 eggs.', { timeout: 20_000 });
      await shot('reef');
      await page.waitForTimeout(1500);
      const reef = (await kept(page)).universe.planets.at(-1);
      expect(reef.nests.map((n: { kind: string }) => n.kind)).toEqual(['grazer', 'whale', 'flyer', 'ray']);
      await page.getByRole('button', { name: 'Go down' }).click();
      const bar = down(page, reef.name).getByRole('toolbar');
      await expect(bar.getByRole('button', { name: 'Tap egg' })).toBeEnabled({ timeout: 10_000 });
      await page.waitForTimeout(SHOTS ? 8000 : 3000);
      await noOverflow(page);
      expect(await smallControls(page)).toEqual([]);
      await shot('lagoon');
      await bar.getByRole('button', { name: 'Night' }).click();
      await page.waitForTimeout(SHOTS ? 5000 : 1200);
      await shot('lagoon-night');
      await bar.getByRole('button', { name: 'Go up' }).click();
      await expect(down(page, reef.name)).toHaveCount(0);
      clean();
    });
  });
}

test('who hatches depends on the world', async ({ page }) => {
  test.setTimeout(180_000);
  const clean = watchErrors(page);
  // Two worlds alike, but for one thing each.
  await open(page, [
    world('snow', 'Snow', 'ocean', 1.36, 0.75, { ...alive }),
    world('tiny', 'Tiny', 'ocean', 1.2, 2.8, { ...alive, radius: 0.42, atmosphere: 0.5 }),
  ]);
  for (const [name, sort] of [['Snow', 'humfluff'], ['Tiny', 'moonhopper']] as const) {
    await select(page, name);
    await expect(residents(page)).toHaveText('Living here: 3 eggs.', { timeout: 20_000 });
    await page.getByRole('button', { name: 'Go down' }).click();
    const bar = down(page, name).getByRole('toolbar');
    await expect(bar.getByRole('button', { name: 'Tap egg' })).toBeEnabled({ timeout: 10_000 });
    await page.waitForTimeout(2500);
    // The nearest egg may be a whale's or a bird's, so go on until it has been the herd's.
    for (let i = 0; i < 3 && !(await met(page)).includes(sort); i++) {
      // Birds that have flown a little way off are found again first, so it can take another go to get to an egg.
      if (i) await expect(async () => {
        await bar.getByRole('button', { name: 'Find' }).click();
        await page.waitForTimeout(4000);
        await expect(bar.getByRole('button', { name: 'Tap egg' })).toBeVisible({ timeout: 500 });
      }).toPass({ timeout: 40_000 });
      await hatch(page, name);
      await page.waitForTimeout(4000); // to climb out, answer, and be written down
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/ew-${name.toLowerCase()}-${i}.png` });
    }
    expect(await met(page)).toContain(sort);
    await page.keyboard.press('g');
    await expect(down(page, name)).toHaveCount(0);
  }
  await page.getByRole('button', { name: 'Discoveries' }).click();
  const guide = page.getByRole('dialog', { name: 'Discoveries' }).getByRole('region', { name: 'Field guide' });
  for (const sort of ['Humfluff', 'Moonhopper']) await expect(guide.getByRole('button', { name: sort })).toBeVisible();
  await expect(guide.getByRole('button', { name: 'Lanternhorn' })).toHaveCount(0);
  if (SHOTS) {
    await page.setViewportSize({ width: 1440, height: 900 });
    await guide.evaluate((el) => el.scrollIntoView());
    await page.waitForTimeout(3000); // for their portraits
    await page.screenshot({ path: `${SHOTS}/ew-guide.png` });
  }
  clean();
});

test('somebody lives inside a crystal, and comes out for whoever plays it', async ({ page }) => {
  const clean = watchErrors(page);
  await open(page, [world('gem', 'Gem', 'crystal', 0.7, 0.8, { radius: 0.8, color: '#a88cf0', atmosphere: 0 })]);
  await select(page, 'Gem');
  await page.waitForTimeout(2500);
  await expect(residents(page)).toHaveCount(0);
  const at = await page.locator('[data-planet-label="Gem"]').evaluate((el) => ({ x: Number(el.dataset.x), y: Number(el.dataset.y) }));
  // Far enough apart to be different faces, however it has turned.
  for (const [x, y] of [[0, 0], [150, 0], [-150, 0], [0, 150], [0, -150], [110, -110], [-110, 110], [110, 110], [-110, -110]]) {
    await page.mouse.click(at.x + x!, at.y + y!);
    await page.waitForTimeout(260);
  }
  await expect(residents(page)).toHaveText('Living here: an egg.', { timeout: 20_000 });
  await page.waitForTimeout(1500);
  expect((await kept(page)).universe.planets[0].nests.map((n: { kind: string }) => n.kind)).toEqual(['beetle']);
  clean();
});

test('coral is drawn where the animals think it is', async ({ page }) => {
  // The rules are written twice: for the graphics card, and for everybody who has to steer round it.
  const [SIDE, LIFE, SEED, OWN] = [64, 0.8, 238, 0.3];
  const [cover, colours] = await page.evaluate(({ SIDE, LIFE, SEED, rules, bodies }) => {
    const g = Object.assign(document.createElement('canvas'), { width: SIDE, height: SIDE }).getContext('webgl2')!;
    g.getExtension('EXT_color_buffer_float');
    const compile = (type: number, source: string) => {
      const shader = g.createShader(type)!;
      g.shaderSource(shader, `#version 300 es\n${source}`);
      g.compileShader(shader);
      if (!g.getShaderParameter(shader, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(shader)!);
      return shader;
    };
    return bodies.map((body) => {
      const program = g.createProgram();
      g.attachShader(program, compile(g.VERTEX_SHADER, 'void main(){gl_Position=vec4(vec2(gl_VertexID&1,gl_VertexID>>1)*4.-1.,0.,1.);}'));
      g.attachShader(program, compile(g.FRAGMENT_SHADER, `precision highp float;precision highp int;out vec4 o;uniform float uLife,uSeed;${rules}
        void main(){vec2 p=gl_FragCoord.xy/${SIDE}.;float y=p.y*1.8-.9,a=p.x*6.2831853;vec3 d=vec3(sqrt(1.-y*y)*cos(a),y,sqrt(1.-y*y)*sin(a));${body}}`));
      g.linkProgram(program);
      g.useProgram(program);
      const picture = g.createTexture();
      g.bindTexture(g.TEXTURE_2D, picture);
      g.texStorage2D(g.TEXTURE_2D, 1, g.RGBA32F, SIDE, SIDE);
      g.bindFramebuffer(g.FRAMEBUFFER, g.createFramebuffer());
      g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, picture, 0);
      g.viewport(0, 0, SIDE, SIDE);
      g.uniform1f(g.getUniformLocation(program, 'uLife'), LIFE);
      g.uniform1f(g.getUniformLocation(program, 'uSeed'), SEED);
      g.drawArrays(g.TRIANGLE_STRIP, 0, 4);
      const out = new Float32Array(SIDE * SIDE * 4);
      g.readPixels(0, 0, SIDE, SIDE, g.RGBA, g.FLOAT, out);
      return [...out];
    });
  }, { SIDE, LIFE, SEED, rules: NOISE + REEF, bodies: ['o=vec4(garden(d,.35,.03),garden(d,.5,.03),garden(d,.65,.09),1.);', `o=vec4(coralHue(d,${OWN}),1.);`] });
  let worst = 0;
  let grown = 0;
  for (let j = 0; j < SIDE; j++) for (let i = 0; i < SIDE; i++) {
    const y = ((j + 0.5) / SIDE) * 1.8 - 0.9;
    const turn = ((i + 0.5) / SIDE) * 6.2831853;
    const out = Math.sqrt(1 - y * y);
    const d = { x: out * Math.cos(turn), y, z: out * Math.sin(turn) };
    const at = (j * SIDE + i) * 4;
    const here = [garden(d, 0.35, 0.03, LIFE, SEED), garden(d, 0.5, 0.03, LIFE, SEED), garden(d, 0.65, 0.09, LIFE, SEED)];
    here.forEach((v, k) => { worst = Math.max(worst, Math.abs(v - cover![at + k]!)); });
    coralHue(d, OWN, SEED).forEach((v, k) => { worst = Math.max(worst, Math.abs(v - colours![at + k]!)); });
    if (here[1]! > 0.5) grown++;
  }
  expect(grown / SIDE ** 2).toBeGreaterThan(0.3); // or there would be nothing to compare
  expect(worst).toBeLessThan(0.01);
});
