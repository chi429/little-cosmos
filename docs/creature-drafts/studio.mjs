// node studio.mjs out name=query ...
import { chromium } from '@playwright/test';
import { createServer } from 'vite';
const [out, ...jobs] = process.argv.slice(2);
const server = await createServer({ server: { port: 4900 + Math.floor(Math.random() * 90) }, logLevel: 'error' }); await server.listen();
const url = server.resolvedUrls.local[0];
const kill = setTimeout(() => { console.log('GAVE UP'); process.exit(1); }, 50_000);
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=metal'] });
await Promise.all(jobs.map(async (j) => {
  const i = j.indexOf('='); const name = j.slice(0, i), query = j.slice(i + 1);
  const page = await browser.newPage({ viewport: { width: 1200, height: 620 }, deviceScaleFactor: 2 });
  page.on('pageerror', (e) => console.log(name, 'ERR', e.message.slice(0, 400))); page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log(name, m.text().slice(0, 900)); });
  await page.goto(`${url}studio.html?${query}`);
  try { await page.waitForFunction(() => window.done, null, { timeout: 25_000 }); console.log(name, JSON.stringify(await page.evaluate(() => window.done))); } catch { console.log(name, 'never finished'); }
  await page.screenshot({ path: `${out}/${name}.png`, scale: 'css' });
}));
clearTimeout(kill); await browser.close(); await server.close(); process.exit(0);
