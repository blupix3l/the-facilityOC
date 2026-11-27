// Numbered verification: for every door, closed leaf must centre on the
// doorway; open leaf must clear the passage zone. Both orientations/sides.
import puppeteer from 'puppeteer-core';
import fs from 'fs';

const PORT = 5179;
const exe = ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe'].find(p => fs.existsSync(p));
const browser = await puppeteer.launch({
  executablePath: exe, headless: 'new',
  args: ['--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader', '--window-size=1280,800', '--no-first-run']
});
const page = await browser.newPage();
await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle2', timeout: 30000 });
await page.waitForFunction('window.__facilityGame !== undefined', { timeout: 20000 });
await page.click('#btn-new');
await page.waitForFunction('window.__facilityReady === true', { timeout: 20000 });

const out = await page.evaluate(() => {
  const g = window.__facilityGame;
  const THREE_OK = !!g.entity && !!g.player;
  const rep = { total: g.world.doors.length, closedBad: [], openBad: [] };
  const tmp = new (Object.getPrototypeOf(g.camera.position).constructor)(); // THREE.Vector3
  for (const obj of g.world.doors) {
    const d = obj.door;
    // closed pose
    d.open = false; obj.openT = 0; obj.update(1);
    obj.group.updateMatrixWorld(true);
    obj.leaf.getWorldPosition(tmp);
    const closedC = d.orient === 'v' ? Math.abs(tmp.z - d.z) : Math.abs(tmp.x - d.x);
    if (closedC > 0.03) rep.closedBad.push(d.id + ':' + closedC.toFixed(3));
    // open pose
    d.open = true; obj.openT = 0; obj.update(10);
    obj.group.updateMatrixWorld(true);
    obj.leaf.getWorldPosition(tmp);
    const oc = d.orient === 'v' ? tmp.z : tmp.x;      // along the wall
    const on = d.orient === 'v' ? tmp.x : tmp.z;      // across the wall
    const alongOff = Math.abs(oc - (d.orient === 'v' ? d.z : d.x));
    const normOff = Math.abs(on - (d.orient === 'v' ? d.x : d.z));
    if (alongOff < 0.55 || normOff < 0.5) rep.openBad.push(d.id + ':along ' + alongOff.toFixed(3) + ' norm ' + normOff.toFixed(3));
  }
  rep.t3ok = THREE_OK;
  return rep;
});
console.log('LEAF-CHECK:', JSON.stringify(out));
await browser.close();
process.exit(out.closedBad.length || out.openBad.length ? 1 : 0);
