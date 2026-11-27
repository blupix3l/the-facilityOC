
import puppeteer from 'puppeteer-core';
import fs from 'fs';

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
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push('PAGEERROR: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('CONSOLE: ' + m.text()); });
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle2', timeout: 30000 });
  await page.waitForFunction('window.__facilityGame !== undefined', { timeout: 20000 });
  await page.click('#btn-new');
  await page.waitForFunction('window.__facilityReady === true', { timeout: 20000 });
  await page.evaluate(() => { localStorage.removeItem('facility.save.v1'); });

  // --- 1: pickup-look freeze fix: stand at the nearest battery, no crash ----
  const look = await page.evaluate(() => {
    const g = window.__facilityGame;
    const pk = g.pickups.find(p => p.kind === 'battery' && !p.used);
    if (!pk) return null;
    const p = pk.pos();
    // stand 1.0 m due south of it, then face north (-z) toward it
    g.player.spawn(p.x, p.z + 1.0, 0);
    g.player.battery = 40;
  });
  await new Promise(r => setTimeout(r, 1800));
  const look1 = await page.evaluate(() => {
    const g = window.__facilityGame;
    return {
      min0: +g.gameMin().toFixed(3),
      prompt: document.getElementById('hud-prompt').textContent,
      battery: g.player.battery
    };
  });
  await page.keyboard.press('KeyE');               // pick the battery up
  await new Promise(r => setTimeout(r, 900));
  const look2 = await page.evaluate(() => {
    const g = window.__facilityGame;
    return { min1: +g.gameMin().toFixed(3), battery: g.player.battery, err: window.__facilityError || null };
  });
  const minAdvanced = look2.min1 > look1.min0;
  const batteryUp = look2.battery > 60;
  console.log('LOOK:', JSON.stringify({ minAdvanced, batteryUp, prompt: look1.prompt, err: look2.err }));
  if (!minAdvanced) errors.push('GAME FROZE WHILE LOOKING AT PICKUP');
  if (!batteryUp) errors.push('BATTERY PICKUP NOT USABLE VIA E (battery=' + look2.battery + ')');
  if (look2.err) errors.push('PAGE ERROR: ' + look2.err);

  // --- 2: CCTV console -------------------------------------------------------
  const cams = await page.evaluate(() => {
    const g = window.__facilityGame;
    return { feeds: (g.world.cctv || []).length, point: !!g.world.cctvPoint };
  });
  console.log('CCTV-RIGS:', JSON.stringify(cams));
  if (cams.feeds < 8) errors.push('CCTV FEEDS MISSING: ' + cams.feeds);
  if (!cams.point) errors.push('CCTV console point missing');

  await page.evaluate(() => {
    const g = window.__facilityGame;
    g.player.spawn(18.5, 35.1, 0);    // in front of the console, facing south -z
    g.player.vel.set(0, 0, 0);
  });
  const camPrompt0 = await page.evaluate(() => window.__facilityGame.tick(0.0001) || window.__facilityGame.hud.prompt ? window.__facilityGame.hud.prompt.textContent : '');
  void camPrompt0;
  const prompt1 = await page.evaluate(() => document.getElementById('hud-prompt').textContent);
  await page.keyboard.press('KeyE');
  await new Promise(r => setTimeout(r, 900));
  const cam1 = await page.evaluate(() => {
    const g = window.__facilityGame;
    return { active: g.cctvActive, idx: g.cctvIdx, prompt: document.getElementById('hud-prompt').textContent };
  });
  await page.keyboard.press('KeyD');
  await new Promise(r => setTimeout(r, 700));
  const cam2 = await page.evaluate(() => {
    const g = window.__facilityGame;
    return { idx: g.cctvIdx, prompt: document.getElementById('hud-prompt').textContent };
  });
  await page.keyboard.press('KeyE');
  await new Promise(r => setTimeout(r, 700));
  const cam3 = await page.evaluate(() => window.__facilityGame.cctvActive);
  console.log('CCTV:', JSON.stringify({ enterPrompt: prompt1, cam1, cam2, exited: !cam3 }));
  if (!cam1.active) errors.push('CCTV DID NOT ENTER');
  if (cam2.idx !== 1 || !cam2.prompt.includes('CAM-02')) errors.push('CCTV SWEEP BROKEN');
  if (cam3) errors.push('CCTV DID NOT EXIT');

  // --- 3: cafeteria food guaranteed ------------------------------------------
  const caf = await page.evaluate(() => {
    const g = window.__facilityGame;
    let n = 0;
    for (const p of g.pickups) {
      if (p.kind !== 'food' || p.used) continue;
      const q = p.pos();
      if (q.x > 55 && q.x < 77 && q.z > 55 && q.z < 75) n++;
    }
    const total = g.pickups.filter(p => p.kind === 'food' && !p.used).length;
    return { inCaf: n, total };
  });
  console.log('CAF-FOOD:', JSON.stringify(caf));
  if (caf.inCaf < 3) errors.push('CAFETERIA NOT STOCKED: ' + caf.inCaf);

  console.log('\n=== ERRORS ===');
  console.log(errors.length ? errors.join('\n') : '(none)');
  process.exitCode = errors.length ? 1 : 0;
} finally {
  await browser.close();
}
