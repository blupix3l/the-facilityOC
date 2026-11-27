// Focused visual validation of door alignment (closed vs open) at three doorways.
import puppeteer from 'puppeteer-core';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PORT = process.env.PORT || 5179;
const exe = [
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe'
].find(p => fs.existsSync(p));

const browser = await puppeteer.launch({
  executablePath: exe, headless: 'new',
  args: ['--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader', '--window-size=1280,800', '--no-first-run']
});
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 800 });
await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle2' });
await page.waitForFunction('window.__facilityGame !== undefined');
await page.click('#btn-new');
await page.waitForFunction('window.__facilityReady === true');

const snap = (name) => page.screenshot({ path: path.join(HERE, name) });
const door = (a, b) => page.evaluate((pid) => {
  const g = window.__facilityGame;
  const d = g.layout.doors.find(d => (d.a === pid[0] && d.b === pid[1]) || (d.a === pid[1] && d.b === pid[0]));
  return d.id;
}, [a, b].map(s => s));

const setDoor = async (a, b, open) => {
  await page.evaluate((ab, o) => {
    const g = window.__facilityGame;
    const d = g.layout.doors.find(d => (d.a === ab[0] && d.b === ab[1]) || (d.a === ab[1] && d.b === ab[0]));
    const obj = g.world.doorById(d.id);
    obj.door.open = o; obj.openT = o ? 1 : 0;
    obj.update(1);
  }, [a, b], open);
};
const goto = async (x, z, yaw) => page.evaluate((p) => {
  const g = window.__facilityGame;
  g.player.spawn(p[0], p[1], p[2]);
  g.player.stamina = 100; g.player.hunger = 68;
  g.player.flashOn = true; g.player.battery = 100;
}, [x, z, yaw]);

// records<->northhall (h-wall branch door), from the northhall side
await goto(22, 30.7, 0);
await setDoor('records', 'northhall', false);
await snap('shot_door_closed.png');
await setDoor('records', 'northhall', true);
await snap('shot_door_open.png');
await setDoor('records', 'northhall', false);

// dormA<->northhall branch door, from the northhall side looking +z
await goto(64, 30.4, Math.PI);
await snap('shot_door_c.png');

// lounge<->mainhall (v-wall door), from the lounge side looking +x
await goto(46.6, 64, -Math.PI / 2);
await snap('shot_door_v.png');

await browser.close();
console.log('done');
