// Layout sanity tests. Run: npm test
import { buildLayout, ROOMS, roomAt, PLAYER_SPAWN, IT_HOME, WALL_T, DOOR_HALF } from '../src/world/map.js';
import { NavGrid } from '../src/nav.js';

const layout = buildLayout('test-seed-1');
let failures = 0;
function check(name, cond, info = '') {
  if (cond) console.log('  ok  ' + name);
  else { console.log('  FAIL ' + name + ' ' + info); failures++; }
}

check('rooms count 23', ROOMS.length === 23, ROOMS.length);
check('doors count 38', layout.doors.length === 38, layout.doors.length);

const portals = layout.doors.filter(d => d.portal);
check('portals within 20% band (loose)', portals.length >= 4 && portals.length <= 14, portals.length);

// roomAt sanity
check('roomAt security', roomAt(PLAYER_SPAWN.x, PLAYER_SPAWN.z)?.id === 'security', roomAt(24, 42)?.id);
check('roomAt psych', roomAt(IT_HOME.x, IT_HOME.z)?.id === 'psych', roomAt(83, 65)?.id);
check('roomAt mainhall', roomAt(52, 20)?.id === 'mainhall', roomAt(52, 20)?.id);
check('roomAt northhall overlap', ['northhall', 'mainhall'].includes(roomAt(52, 30)?.id), roomAt(52, 30)?.id);

// wall boxes generated, no wall cutting through spawn
check('wall boxes > 80', layout.wallBoxes.length > 80, layout.wallBoxes.length);
const spawnOpen = !layout.wallBoxes.some(b =>
  PLAYER_SPAWN.x > b.x1 - 0.4 && PLAYER_SPAWN.x < b.x2 + 0.4 &&
  PLAYER_SPAWN.z > b.z1 - 0.4 && PLAYER_SPAWN.z < b.z2 + 0.4);
check('spawn cell not inside a wall', spawnOpen);

// door-graph connectivity: every door connects two real rooms; every room reachable
const adj = new Map();
for (const d of layout.doors) {
  if (d.orient !== 'v' && d.orient !== 'h') { check('door orient valid:' + d.id, false); continue; }
  for (const [a, b] of [[d.a, d.b], [d.b, d.a]]) {
    if (!adj.has(a)) adj.set(a, new Set());
    adj.get(a).add(b);
  }
}
const seen = new Set();
const stack = ['security'];
while (stack.length) {
  const r = stack.pop();
  if (seen.has(r)) continue;
  seen.add(r);
  for (const n of (adj.get(r) || [])) if (!seen.has(n)) stack.push(n);
}
check('all rooms reachable via doors', ROOMS.every(r => seen.has(r.id)),
  ROOMS.filter(r => !seen.has(r.id)).map(r => r.id).join(','));

// nav grid + A* across the whole facility (doors passable)
const grid = new NavGrid(layout.wallBoxes, []);
for (const d of layout.doors) grid.registerDoorCells(d, d.id);

const pairs = [
  ['security', 'cafeteria'], ['security', 'maintenance'], ['psych', 'storage'],
  ['reception', 'supply'], ['mainhall', 'archive'], ['medical', 'utility']
];
for (const [a, b] of pairs) {
  const ra = ROOMS.find(r => r.id === a), rb = ROOMS.find(r => r.id === b);
  const len = grid.pathLength(
    (ra.x1 + ra.x2) / 2, (ra.z1 + ra.z2) / 2,
    (rb.x1 + rb.x2) / 2, (rb.z1 + rb.z2) / 2);
  check(`path ${a} -> ${b}`, Number.isFinite(len), 'len=' + len);
}

// long full-corridor path
const len2 = grid.pathLength(11, 3, 52, 73);
check('long corridor-ish path', Number.isFinite(len2), String(len2));

// LOS basics: across the facility core should be blocked by walls somewhere
const los1 = grid.los(12, 12, 80, 64, null);
const los2 = grid.los(50, 30, 51, 31, null);
check('LOS blocked across building', los1 === false, String(los1));
check('LOS free inside main hall', los2 === true, String(los2));

// deterministic generation
const b2 = buildLayout('test-seed-1');
check('deterministic portals', JSON.stringify(b2.doors.map(d => d.portal)) === JSON.stringify(layout.doors.map(d => d.portal)));
const b3 = buildLayout('other-seed');
check('seed changes portals', JSON.stringify(b3.doors.map(d => d.portal)) !== JSON.stringify(layout.doors.map(d => d.portal)));

// cane door resolved
check('cane door assigned', layout.caneDoor && layout.doors.includes(layout.caneDoor));

// -------------------------------------------------------------------------
// Door alignment suite (root-cause guards)
// -------------------------------------------------------------------------
const roomsById = new Map(ROOMS.map(r => [r.id, r]));

// every door orientation must match room adjacency (z-ranges overlap => 'v')
let orientBad = [];
for (const d of layout.doors) {
  const ra = roomsById.get(d.a), rb = roomsById.get(d.b);
  const zOv = Math.min(ra.z2, rb.z2) - Math.max(ra.z1, rb.z1);
  const want = zOv > 0 ? 'v' : 'h';
  if (d.orient !== want) orientBad.push(d.id + ':' + d.orient + '/want ' + want);
}
check('door orientation matches room adjacency (38)', orientBad.length === 0, orientBad.join(','));

const branch = layout.doors.filter(d => (d.a + d.b).includes('northhall') || (d.a + d.b).includes('southhall'));
check(branch.length + ' branch/N,S-hall doors all h-oriented', branch.every(d => d.orient === 'h'));

// exactly one doorway run per door, snapped to the exact opening span
let runBad = [];
for (const d of layout.doors) {
  const rs = layout.wallRuns.filter(r => r.type === 'doorway' && r.door && r.door.a === d.a && r.door.b === d.b);
  if (rs.length !== 1) { runBad.push(d.id + ' count=' + rs.length); continue; }
  const r = rs[0];
  const c = r.dir === 'h' ? d.x : d.z;     // span coordinate along the wall line
  const line = r.dir === 'h' ? d.z : d.x;  // fixed coordinate of the wall line
  if (Math.abs(r.u1 - (c - DOOR_HALF)) > 1e-6) runBad.push(d.id + ' u1');
  if (Math.abs(r.u2 - (c + DOOR_HALF)) > 1e-6) runBad.push(d.id + ' u2');
  if (Math.abs(line - r.coord) > 1e-6) runBad.push(d.id + ' line');
  if (r.dir !== d.orient) runBad.push(d.id + ' dir ' + r.dir + '/' + d.orient);
}
check('doorway runs exact, aligned, one per door', runBad.length === 0, runBad.join(','));

// no wall box may bleed into any doorway notch (collision plane == visible plane)
const eps = 1e-4;
let bleed = [];
for (const d of layout.doors) {
  const nx1 = d.orient === 'v' ? d.x - WALL_T / 2 : d.x - DOOR_HALF;
  const nx2 = d.orient === 'v' ? d.x + WALL_T / 2 : d.x + DOOR_HALF;
  const nz1 = d.orient === 'v' ? d.z - DOOR_HALF : d.z - WALL_T / 2;
  const nz2 = d.orient === 'v' ? d.z + DOOR_HALF : d.z + WALL_T / 2;
  for (const b of layout.wallBoxes) {
    const ox = Math.min(nx2, b.x2) - Math.max(nx1, b.x1);
    const oz = Math.min(nz2, b.z2) - Math.max(nz1, b.z1);
    if (ox > eps && oz > eps) { bleed.push(d.id); break; }
  }
}
check('wall boxes never inside doorways', bleed.length === 0, bleed.join(','));

// window openings fully cleared of wall boxes as well
let wbleed = [];
for (const w of layout.windows) {
  const nx1 = w.orient === 'v' ? w.x1 - WALL_T / 2 : w.x1;
  const nx2 = w.orient === 'v' ? w.x1 + WALL_T / 2 : w.x2;
  const nz1 = w.orient === 'v' ? w.z1 : w.z1 - WALL_T / 2;
  const nz2 = w.orient === 'v' ? w.z2 : w.z1 + WALL_T / 2;
  for (const b of layout.wallBoxes) {
    const ox = Math.min(nx2, b.x2) - Math.max(nx1, b.x1);
    const oz = Math.min(nz2, b.z2) - Math.max(nz1, b.z1);
    if (ox > eps && oz > eps) { wbleed.push(w.id); break; }
  }
}
check('wall boxes never inside window openings', wbleed.length === 0, wbleed.join(','));

// IT home + spawn live on open cells
check('IT home open after snapping', grid.isOpenCell(IT_HOME.x, IT_HOME.z));
check('spawn open after snapping', grid.isOpenCell(PLAYER_SPAWN.x, PLAYER_SPAWN.z));

console.log(failures ? `\n${failures} FAILURES` : '\nALL TESTS PASSED');
process.exit(failures ? 1 : 0);
