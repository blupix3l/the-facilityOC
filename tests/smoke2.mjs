// Smoke #2: minimap-forced-on during ping while "off", hunger blackout ending, second-run reset.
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
if (!fs.existsSync(path.join(HERE, '..', 'vendor'))) { console.error('run from tests dir'); process.exit(1); }

const browser = await puppeteer.launch({
  executablePath: exe,
  headless: 'new',
  args: ['--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader', '--window-size=1280,800', '--no-first-run']
});
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 800 });
const errors = [];
page.on('pageerror', e => errors.push('PAGEERROR: ' + e.message));
page.on('console', m => { if (m.type() === 'error') errors.push('CONSOLE: ' + m.text()); });
page.on('requestfailed', r => { if (!r.url().includes('favicon')) errors.push('REQFAIL: ' + r.url()); });

await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle2', timeout: 30000 });
await page.waitForFunction('window.__facilityGame !== undefined', { timeout: 20000 });
await page.click('#btn-new');
await page.waitForFunction('window.__facilityReady === true', { timeout: 20000 });

// --- setup: fresh save state ---
await page.evaluate(() => { localStorage.removeItem('facility.save.v1'); window.__facilityGame.ui.settings.minimap = 'off'; });

// --- test 1: minimap hidden while off, no ping ---
let vis0 = 'visible';
for (let i = 0; i < 12 && vis0 !== 'hidden'; i++) {
  vis0 = await page.evaluate(() => document.getElementById('minimap').style.visibility);
  if (vis0 !== 'hidden') await new Promise(r => setTimeout(r, 500));
}

// --- test 2: force ping, map must force on (even with setting off) ---
await page.evaluate(() => { const g = window.__facilityGame; g.mins = g.nextPingMin - 0.05; });
let pingVisible = false, sawPing = false, endedPing = false;
for (let i = 0; i < 60; i++) {
  const s = await page.evaluate(() => {
    const g = window.__facilityGame;
    return { t: +g.pingT.toFixed(2), vis: document.getElementById('minimap').style.visibility };
  });
  if (s.t > 0) {
    sawPing = true;
    if (s.vis === 'visible') pingVisible = true;
  } else if (sawPing) { endedPing = true; break; }
  await new Promise(r => setTimeout(r, 400));
}
const visBack = await page.evaluate(() => document.getElementById('minimap').style.visibility);
console.log('MINIMAP:', JSON.stringify({ vis0, pingVisible, sawPing, endedPing, visBack }));

// --- test 2b: ping countdown reaches zero cleanly (pin next ping far away so no retrigger) ---
await page.evaluate(() => { const g = window.__facilityGame; g.mins = g.nextPingMin - 0.05; });
await page.waitForFunction('window.__facilityGame.pingT > 0', { timeout: 60000 });
await page.evaluate(() => { const g = window.__facilityGame; g.nextPingMin = 9999; g.pingT = 0.2; });
await new Promise(r => setTimeout(r, 6000));
const pingEnd = await page.evaluate(() => {
  const g = window.__facilityGame;
  return { t: +g.pingT.toFixed(2), st: g.entity.state };
});
console.log('PING-END:', JSON.stringify(pingEnd));
if (pingEnd.t !== 0) errors.push('PING DID NOT COMPLETE: pingT=' + pingEnd.t);
else if (!['investigating', 'searching', 'returning', 'roaming', 'pursuing'].includes(pingEnd.st)) errors.push('ENTITY STATE INVALID AFTER PING END: ' + pingEnd.st);

// --- test 3: hunger blackout ending (slow headless fps => generous budget) ---
await page.evaluate(() => { const g = window.__facilityGame; g.player.hunger = 0; });
let ended = false, kind = '';
let final = null;
for (let i = 0; i < 150; i++) {
  const s = await page.evaluate(() => {
    const g = window.__facilityGame;
    const scr = document.getElementById('screen-ending');
    return {
      state: g.state, kind: g.endingKind || '',
      show: scr && !scr.classList.contains('hidden'),
      black: +g.post.u.uBlack.value.toFixed(2),
      save: !!localStorage.getItem('facility.save.v1')
    };
  });
  if (s.state === 'ended') {
    ended = true; kind = s.kind; final = s;
    await page.screenshot({ path: path.join(HERE, 'shot_blackout.png') });
    break;
  }
  await new Promise(r => setTimeout(r, 1000));
}
const endText = await page.evaluate(() => document.getElementById('end-stats').textContent.trim());
console.log('BLACKOUT:', JSON.stringify({ ended, kind, show: final && final.show, black: final && final.black, saveAfter: final && final.save }));
console.log('ENDTEXT:', endText);
if (ended && final && final.save) { errors.push('SAVE NOT CLEARED AFTER ENDING'); }

// --- test 4: second run resets ending flags (regression for double-ending bug) ---
await page.click('#btn-end');
await new Promise(r => setTimeout(r, 600));
await page.click('#btn-new');
await page.waitForFunction('window.__facilityReady === true', { timeout: 20000 });
const flags = await page.evaluate(() => {
  const g = window.__facilityGame;
  return { endShown: g.endShown, kind: g.endingKind, state: g.state };
});
console.log('RERUN-FLAGS:', JSON.stringify(flags));

console.log('\n=== ERRORS ===');
console.log(errors.length ? errors.join('\n') : '(none)');
await browser.close();
if (errors.length || !pingVisible || !ended || flags.endShown !== false) process.exit(1);
