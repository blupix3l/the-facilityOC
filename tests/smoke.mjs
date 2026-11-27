// Automated smoke test: boots the game headless, starts a run, captures errors + screenshots.
import puppeteer from 'puppeteer-core';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PORT = process.env.PORT || 5179;
const EXE_CANDIDATES = [
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe'
];
const exe = EXE_CANDIDATES.find(p => { try { return fs.existsSync(p); } catch { return false; } });
if (!exe) { console.error('no browser found'); process.exit(1); }

const browser = await puppeteer.launch({
  executablePath: exe,
  headless: 'new',
  args: ['--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader', '--window-size=1280,800', '--no-first-run']
});
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 800 });

const errors = [];
page.on('pageerror', e => errors.push('PAGEERROR: ' + e.message + '\n' + (e.stack || '').split('\n').slice(1, 4).join('\n')));
page.on('console', m => { if (m.type() === 'error') errors.push('CONSOLE: ' + m.text()); });
page.on('requestfailed', r => { if (!r.url().includes('favicon')) errors.push('REQFAIL: ' + r.url()); });

await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle2', timeout: 30000 });
await page.waitForFunction('window.__facilityGame !== undefined', { timeout: 20000 });

// click NEW GAME like a real user
await page.click('#btn-new');
try {
  await page.waitForFunction('window.__facilityReady === true', { timeout: 20000 });
} catch {
  const err = await page.evaluate('window.__facilityError || "no __facilityReady flag"');
  errors.push('START FAILED: ' + err);
}

if (window_ready(await page.evaluate('window.__facilityReady === true'))) {
  await new Promise(r => setTimeout(r, 3000));
  await page.screenshot({ path: path.join(HERE, 'shot_start.png') });

  // walk + look
  await page.keyboard.down('KeyW');
  await new Promise(r => setTimeout(r, 1600));
  await page.keyboard.up('KeyW');
  await page.screenshot({ path: path.join(HERE, 'shot_walk.png') });

  const state = await page.evaluate(() => {
    const g = window.__facilityGame, p = g.player;
    return JSON.stringify({
      pos: [p.pos.x.toFixed(1), p.pos.z.toFixed(1)],
      room: p.room() && p.room().id,
      hunger: p.hunger.toFixed(1), stamina: p.stamina.toFixed(1), battery: p.battery.toFixed(1),
      entity: g.entity.state,
      doors: g.world.doors.length,
      pickups: g.pickups.length,
      beds: g.layout.beds.length,
      portals: g.layout.doors.filter(d => d.portal).length
    });
  });
  console.log('STATE:', state);

  // simulate the 10-minute ping
  await page.evaluate(() => { window.__facilityGame.mins = 9.95; });
  await new Promise(r => setTimeout(r, 3500));
  const ping = await page.evaluate(() => {
    const g = window.__facilityGame;
    return JSON.stringify({ pingT: +g.pingT.toFixed(2), entity: g.entity.state, lk: !!g.entity.lastKnown });
  });
  console.log('PING:', ping);
  await page.screenshot({ path: path.join(HERE, 'shot_ping.png') });
}

function window_ready(v) { return v; }

console.log('\n=== ERRORS ===');
for (const e of errors.slice(0, 40)) console.log(e);
if (!errors.length) console.log('(none)');
await browser.close();
