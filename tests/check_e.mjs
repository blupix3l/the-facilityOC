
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

  // stand 1.2 m south of the dormA<->northhall door, facing north (-z: yaw 0)
  const setup = await page.evaluate(() => {
    const g = window.__facilityGame;
    localStorage.removeItem('facility.save.v1');
    const d = g.layout.doors.find(d => (d.a === 'dormA' && d.b === 'northhall') || (d.a === 'northhall' && d.b === 'dormA'));
    g.player.spawn(d.x, d.z + 1.2, 0);
    g.player.vel.set(0, 0, 0);
    g.player.hunger = 68; g.player.stamina = 100; g.player.battery = 88;
    const obj = g.world.doorById(d.id);
    return { door: d.id, dir: obj.door, open0: obj.door.open, yaw: g.player.yaw };
  });
  await new Promise(r => setTimeout(r, 500));

  const prompt1 = await page.evaluate(() => document.getElementById('hud-prompt').textContent);
  await page.keyboard.press('KeyE');              // tap: down+up between frames
  await new Promise(r => setTimeout(r, 900));
  const after = await page.evaluate(() => {
    const g = window.__facilityGame, d = g.layout.doors.find(d => (d.a === 'dormA' && d.b === 'northhall') || (d.a === 'northhall' && d.b === 'dormA'));
    const obj = g.world.doorById(d.id);
    return { open1: obj.door.open, prompt: document.getElementById('hud-prompt').textContent };
  });
  await page.keyboard.press('KeyE');              // second tap AFTER first (consumed-revival check)
  await new Promise(r => setTimeout(r, 900));
  const after2 = await page.evaluate(() => {
    const g = window.__facilityGame, d = g.layout.doors.find(d => (d.a === 'dormA' && d.b === 'northhall') || (d.a === 'northhall' && d.b === 'dormA'));
    const obj = g.world.doorById(d.id);
    return { open2: obj.door.open };
  });
  console.log('SETUP:', JSON.stringify(setup), 'PROMPT:', JSON.stringify(prompt1));
  console.log('AFTER E:', JSON.stringify(after), 'AFTER E2:', JSON.stringify(after2));
  // phase 3: Ctrl+Shift+F battery refill (cheat), light state untouched
  await page.evaluate(() => {
    const p = window.__facilityGame.player;
    p.battery = 20; p.flashOn = true;
  });
  await page.keyboard.down('Control');
  await page.keyboard.down('Shift');
  await page.keyboard.press('KeyF');
  await page.keyboard.up('Shift');
  await page.keyboard.up('Control');
  await new Promise(r => setTimeout(r, 700));
  const cheat = await page.evaluate(() => {
    const p = window.__facilityGame.player;
    return { battery: p.battery, flashOn: p.flashOn, log: document.getElementById('log') ? document.getElementById('log').textContent.slice(-60) : '' };
  });
  console.log('CHEAT:', JSON.stringify(cheat));
  const pass = after.open1 === true && after2.open2 === false && after.prompt.includes('[E]') && cheat.battery > 99 && cheat.flashOn === true;
  console.log(pass ? 'PASS' : 'FAIL');
} finally {
  await browser.close();
}
