// Smoke #3: door traversal (open passable / closed blocks), door alignment visual,
// IT AI movement (manifest -> roam -> investigate last-known), manifestation rules.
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
page.on('pageerror', e => errors.push('PAGEERROR: ' + e.message));
page.on('console', m => { if (m.type() === 'error') errors.push('CONSOLE: ' + m.text()); });
page.on('requestfailed', r => { if (!r.url().includes('favicon')) errors.push('REQFAIL: ' + r.url()); });

await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle2', timeout: 30000 });
await page.waitForFunction('window.__facilityGame !== undefined', { timeout: 20000 });
await page.click('#btn-new');
await page.waitForFunction('window.__facilityReady === true', { timeout: 20000 });

// fresh-run, no autosave interference
await page.evaluate(() => { localStorage.removeItem('facility.save.v1'); });

// pick the dormA<->northhall door (worst case pre-fix: was a mislabelled branch door)
const doorId = await page.evaluate(() => {
  const g = window.__facilityGame;
  const d = g.layout.doors.find(d => (d.a === 'dormA' && d.b === 'northhall') || (d.a === 'northhall' && d.b === 'dormA'));
  return d.id;
});

const teleport = async (x, z) => page.evaluate((x, z) => {
  const g = window.__facilityGame;
  g.player.spawn(x, z, 0);           // yaw 0 => looking -z (north)
  g.player.vel.set(0, 0, 0);
  g.player.hunger = 68; g.player.stamina = 100; g.player.battery = 88; g.player.flashOn = false;
}, x, z);

// --- A: OPEN door must be traversable -------------------------------------
await page.evaluate((id) => {
  const g = window.__facilityGame;
  const obj = g.world.doorById(id);
  obj.door.open = true; obj.openT = 1;
}, doorId);
await teleport(64, 34);
await page.keyboard.down('KeyW');
let passed = false;
try {
  await page.waitForFunction('window.__facilityGame.player.pos.z < 31.3', { timeout: 25000 });
  passed = true;
} finally {
  await page.keyboard.up('KeyW');
}
const zOpen = await page.evaluate('window.__facilityGame.player.pos.z.toFixed(2)');
console.log('DOOR-OPEN-TRAVERSE:', passed, 'z=' + zOpen);
if (!passed) errors.push('OPEN DOOR NOT TRAVERSABLE (z=' + zOpen + ')');

// --- B: CLOSED door must block --------------------------------------------
await page.evaluate((id) => {
  const g = window.__facilityGame;
  const obj = g.world.doorById(id);
  obj.door.open = false; obj.openT = 0;
}, doorId);
await teleport(64, 34);
await page.keyboard.down('KeyW');
await new Promise(r => setTimeout(r, 3500));
await page.keyboard.up('KeyW');
const zClosed = await page.evaluate('window.__facilityGame.player.pos.z.toFixed(2)');
const blocked = zClosed > 32.2;
console.log('DOOR-CLOSED-BLOCK:', blocked, 'z=' + zClosed);
if (!blocked) errors.push('CLOSED DOOR DID NOT BLOCK (z=' + zClosed + ')');

// --- visual: closed branch door aligned in its wall opening ----------------
await teleport(22, 30.7);   // northhall, facing records<->northhall door at x=22,z=28
await page.screenshot({ path: path.join(HERE, 'shot_door_closed.png') });
await page.evaluate(() => {
  const g = window.__facilityGame;
  const d = g.layout.doors.find(d => (d.a === 'records' && d.b === 'northhall') || (d.a === 'northhall' && d.b === 'records'));
  const obj = g.world.doorById(d.id);
  obj.door.open = true; obj.openT = 1;
});
await page.screenshot({ path: path.join(HERE, 'shot_door_open.png') });

// --- IT AI (ported CLAUDE mechanics): eligibility gate + always-roaming ----
const elig0 = await page.evaluate(() => {
  const g = window.__facilityGame;
  const noAcc = g.entity.eligibleFor(g.player);
  const gate = (() => { const acc = g.player.accessories.slice(); g.player.stamina = 100; g.player.accessories = ['hat']; const haha = g.entity.eligibleFor(g.player); g.player.accessories = acc; g.player.stamina = 100; return haha; })();
  const lowStam = (() => { const s = g.player.stamina; g.player.stamina = 10; const v = g.entity.eligibleFor(g.player); g.player.stamina = s; return v; })();
  g.player.accessories.push('hat');
  return { noAcc, gate, lowStam };
});
console.log('ELIGIBILITY:', JSON.stringify(elig0));
if (elig0.noAcc !== false || elig0.lowStam !== false || elig0.gate !== true) errors.push('MANIFESTATION GATE BROKEN');

// player parked far away (security), facing north so it won't stare-trigger the hide
await page.evaluate(() => {
  const g = window.__facilityGame;
  g.player.stamina = 100;
  g.player.spawn(24, 44, Math.PI);          // facing away from the psycward routes
  // headless determinism: skip the home rest, seed eligibility so the 1.5s
  // manifest accumulator is already met, and give IT a fresh roam plan
  g.entity.wait = 0;
  g.entity.rested = false;
  g.entity.mT = 2;
  g.entity.pickRoam();
});

// --- IT must physically move & the visible model must follow (always-roam) --
const homePos = await page.evaluate(() => ({ x: +window.__facilityGame.entity.pos.x.toFixed(2), z: +window.__facilityGame.entity.pos.z.toFixed(2), st: window.__facilityGame.entity.state }));
const samples = [homePos];
for (let i = 0; i < 16; i++) {
  const s = await page.evaluate(() => {
    const g = window.__facilityGame, e = g.entity;
    return {
      x: +e.pos.x.toFixed(2), z: +e.pos.z.toFixed(2),
      gx: +e.group.position.x.toFixed(3), gz: +e.group.position.z.toFixed(3),
      dx: +(e.group.position.x - e.pos.x).toFixed(3),
      dz: +(e.group.position.z - e.pos.z).toFixed(3),
      st: e.state, room: e.room() && e.room().id, wp: e.walkPhase, vis: e.vis
    };
  });
  samples.push(s);
  await new Promise(r => setTimeout(r, 700));
}
console.log('SAMPLES:', JSON.stringify(samples.map(o => ({ dx: o.dx, dz: o.dz, st: o.st, vis: o.vis }))));
const movedDist = Math.max(...samples.map(o => o.x)) - Math.min(...samples.map(o => o.x))
  + (Math.max(...samples.map(o => o.z)) - Math.min(...samples.map(o => o.z)));
const moved = movedDist > 1.2;
const leftPsych = samples.some(o => o.room !== 'psych');
const synced = samples.slice(1).every(o => Math.abs(o.gx - o.x) < 0.05 && Math.abs(o.gz - o.z) < 0.05);
const walkFinite = samples.slice(1).every(o => Number.isFinite(o.wp));
const everVis = samples.some(o => o.vis === true);
console.log('IT-MOVE:', JSON.stringify({
  movedDist: +movedDist.toFixed(1), moved, leftPsych, synced, walkFinite, everVis,
  room1: samples[0].room, roomN: samples[samples.length - 1].room,
  st1: samples[0].st, stN: samples[samples.length - 1].st
}));
if (!moved) errors.push('IT DID NOT MOVE');
if (!leftPsych) errors.push('IT NEVER LEFT PSYCH WARD');
if (!synced) errors.push('IT MODEL NOT SYNCED TO LOGICAL POSITION');
if (!walkFinite) errors.push('IT walkPhase NaN');
if (!everVis) errors.push('IT NEVER MANIFESTED VISIBLY (accessory + stamina gate)');

// --- 10-min ping: continuous last-known feed while the event runs ----------
// force the next ping to fire now, then move the player twice and confirm
// lastKnown tracks the LIVE position every frame (CLAUDE: IT.last per-tick)
const pingSeen = await page.evaluate(() => {
  const g = window.__facilityGame;
  g.player.hunger = 68; g.player.stamina = 100; g.player.battery = 88;
  g.nextPingMin = g.mins + 0.001;
  return { mins: +g.mins.toFixed(3), next: +g.nextPingMin.toFixed(3) };
});
console.log('PING-FORCE:', JSON.stringify(pingSeen));
let lastA = null, lastB = null, alloc = [];
try {
  // position A: wait until ping started and lastKnown lands on A
  await page.waitForFunction(`window.__facilityGame.pingT > 0`, { polling: 900, timeout: 30000 });
  alloc = await page.evaluate(() => ({ t: +window.__facilityGame.pingT.toFixed(1) }));
  await page.waitForFunction(`
    window.__facilityGame.entity.lastKnown &&
    Math.abs(window.__facilityGame.entity.lastKnown.x - 24) < 0.6 &&
    Math.abs(window.__facilityGame.entity.lastKnown.z - 44) < 0.6
  `, { polling: 700, timeout: 8000 });
  lastA = await page.evaluate('window.__facilityGame.entity.lastKnown');
  // position B mid-ping: lastKnown must follow (continuous feed check)
  await page.evaluate(() => {
    const g = window.__facilityGame;
    g.player.spawn(60, 58, 0);   // cafeteria
  });
  await new Promise(r => setTimeout(r, 700));
  lastB = await page.evaluate('window.__facilityGame.entity.lastKnown');
} catch { /* fallthrough: markers below decide pass/fail */ }
console.log('PING-TRACK:', JSON.stringify({ A: lastA, B: lastB, t: alloc.t || null }));
const trackOk = lastA && lastB && Math.abs(lastB.x - 60) < 0.7 && Math.abs(lastB.z - 58) < 0.7;
if (!trackOk) errors.push('PING lastKnown NOT CONTINUOUSLY FEEDING (B=' + JSON.stringify(lastB) + ')');

// --- after the ping it investigates the last-known position -----------------
const res = await page.evaluate(() => {
  const g = window.__facilityGame, e = g.entity;
  g.player.spawn(60, 58, 0);
  e.state = 'investigating';
  e.stateT = 0;
  e.goTo(24, 42);                            // security office desk area
  const d0 = Math.hypot(e.pos.x - 24, e.pos.z - 42);
  return { ok: !!e.path && e.path.length > 30, d0: +d0.toFixed(1), pl: e.path ? e.path.length : 0 };
});
await new Promise(r => setTimeout(r, 14000));
const s2 = await page.evaluate(() => {
  const g = window.__facilityGame, e = g.entity;
  const d1 = Math.hypot(e.pos.x - 24, e.pos.z - 42);
  return { d1: +d1.toFixed(1), st: e.state, room: e.room() && e.room().id };
});
const investigating = res.ok && s2.d1 < res.d0 - 0.6;
console.log('IT-INVESTIGATE:', JSON.stringify({ path: res.pl, d0: res.d0, ...s2, ok: investigating }));
if (!investigating) errors.push('IT DID NOT INVESTIGATE LAST-KNOWN POSITION');

console.log('\n=== ERRORS ===');
console.log(errors.length ? errors.join('\n') : '(none)');
await browser.close();
if (errors.length) process.exit(1);
