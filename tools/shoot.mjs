// Takes the three screenshots from a real run's output: node tools/shoot.mjs [out-dir]
// Needs Playwright with Chromium (not part of the entry; main.ts only copies the images).
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
const require = createRequire(import.meta.url);
let pw;
try { pw = require('playwright'); } catch { pw = require(execSync('npm root -g').toString().trim() + '/playwright'); }
const { chromium } = pw;
import { resolve } from 'node:path';
import { mkdirSync, readFileSync } from 'node:fs';

const out = resolve(process.argv[2] ?? 'out');
const page0 = `file://${out}/dashboard/index.html`;
// Shot 2 is the plan that pays most per hour (else the one nearest break-even); shot 3 lists every plan that pays by a 15% drop.
const rows = JSON.parse(readFileSync(`${out}/board.json`, 'utf8')).rows;
const live = rows.filter((r) => !/exit rule already met/.test(r.farm_steps.at(-1)));
const best = live.filter((r) => r.farm_verdict !== 'SKIP').sort((a, b) => b.farm_net_per_hour_usd - a.farm_net_per_hour_usd)[0]
  ?? live.sort((a, b) => a.farm_breakeven_drop_share - b.farm_breakeven_drop_share)[0];
const shots = [
  ['1-board.jpg', '#x=veda'],
  ['2-detail.jpg', `#p=${best.slug}`],
  ['3-filtered.jpg', `#v=near&sort=need&x=${best.slug}`],
];
mkdirSync('screenshots', { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1440 }, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
for (const [name, hash] of shots) {
  await page.goto(page0 + hash);
  await page.reload();
  await page.waitForTimeout(400);
  await page.screenshot({ path: `screenshots/${name}`, type: 'jpeg', quality: 84 });
}
await browser.close();
if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
console.log('shot', shots.map((s) => s[0]).join(', '));
