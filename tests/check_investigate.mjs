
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
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle2', timeout: 30000 });
  await page.waitForFunction('window.__facilityGame !== undefined', { timeout: 20000 });
  await page.click('#btn-new');
  await page.waitForFunction('window.__facilityReady === true', { timeout: 20000 });

  await page.evaluate(() => {
    const g = window.__facilityGame;
    localStorage.removeItem('facility.save.v1');
    const it = g.entity;
    g.player.stamina = 100;
    if (!g.player.accessories.length) g.player.accessories.push('flashlight');
    it.state = 'investigating';
    it.stateT = 5;
    it.goTo(24.0, 42.0);
  });
  await new Promise(r => setTimeout(r, 9000));
  const read = () => page.evaluate(() => {
    const it = window.__facilityGame.entity;
    return {
      d: Math.hypot(it.pos.x - 24, it.pos.z - 42),
      st: it.state,
      walk: it.walkPhase,
      sx: Math.abs(it.pos.x - it.group.position.x),
      sz: Math.abs(it.pos.z - it.group.position.z),
      pos: [it.pos.x, it.pos.z].map(v => +v.toFixed(2)),
      pl: it.path ? it.path.length : null,
      pi: it.pathI,
      tgt: it.target ? [+it.target.x.toFixed(2), +it.target.z.toFixed(2)] : null,
      min: (window.__facilityGame.timeMin ? window.__facilityGame.timeMin() : null)
    };
  });
  const r1 = await read();
  console.log('R1:', JSON.stringify(r1));
  await new Promise(r => setTimeout(r, 10000));
  const r3 = await read();
  console.log('R3:', JSON.stringify(r3));
  const pass = r3.d < r1.d - 0.4 && r3.st === 'investigating' && r1.sx < 0.01 && r1.sz < 0.01 && Number.isFinite(r1.walk) && errors.length === 0;
  console.log(pass ? 'PASS' : 'FAIL');
  process.exitCode = pass ? 0 : 1;
} finally {
  await browser.close();
}
