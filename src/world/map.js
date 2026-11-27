// THE FACILITY - facility layout data & deterministic generation.
// Pure module (no DOM / three.js imports) so it can run in node tests.

export const WALL_T = 0.35;
export const WALL_H = 3.8;
export const DOOR_HALF = 0.75;   // doorway half-width (1.5m opening)
export const DOOR_H = 2.25;
export const CELL = 0.5;        // nav grid cell size

export const BOUNDS = { x1: 2, z1: 2, x2: 102, z2: 74 };

// ---------------------------------------------------------------------------
// Rooms. Rects tile the interior precisely so every pair-side is defined.
// ---------------------------------------------------------------------------
export const ROOMS = [
  // west outer column
  { id: 'storage',   name: 'Storage Room',     short: 'STOR', x1: 2,  z1: 2,  x2: 10,  z2: 26 },
  { id: 'washroom',  name: 'Washroom',         short: 'WASH', x1: 2,  z1: 26, x2: 10,  z2: 50 },
  { id: 'utility',   name: 'Utility Room',     short: 'UTIL', x1: 2,  z1: 50, x2: 10,  z2: 74 },
  // west hall
  { id: 'westhall',  name: 'West Hall',        short: 'W HALL', x1: 10, z1: 2,  x2: 14, z2: 74, corridor: true },
  // west inner column, north
  { id: 'records',   name: 'Records Room',     short: 'RCRD', x1: 14, z1: 2,  x2: 32,  z2: 28 },
  { id: 'offices',   name: 'Offices',          short: 'OFFC', x1: 32, z1: 2,  x2: 48,  z2: 28 },
  // west inner column, middle
  { id: 'security',  name: 'Security Office',  short: 'SECU', x1: 14, z1: 32, x2: 34,  z2: 52 },
  { id: 'meeting',   name: 'Meeting Room',     short: 'MTNG', x1: 34, z1: 32, x2: 48,  z2: 52 },
  // west inner column, south
  { id: 'reception', name: 'Reception',        short: 'RCPT', x1: 14, z1: 56, x2: 34,  z2: 74 },
  { id: 'lounge',    name: 'Lounge',           short: 'LNGE', x1: 34, z1: 56, x2: 48,  z2: 74 },
  // cross corridors
  { id: 'northhall', name: 'North Hall',       short: 'N HALL', x1: 14, z1: 28, x2: 90, z2: 32, corridor: true },
  { id: 'southhall', name: 'South Hall',       short: 'S HALL', x1: 14, z1: 52, x2: 90, z2: 56, corridor: true },
  // main corridor
  { id: 'mainhall',  name: 'Main Hallway',     short: 'M HALL', x1: 48, z1: 2,  x2: 56, z2: 74, corridor: true },
  // east inner column, north
  { id: 'medical',   name: 'Medical Bay',      short: 'MEDB', x1: 56, z1: 2,  x2: 74,  z2: 28 },
  { id: 'exam',      name: 'Examination Room', short: 'EXMN', x1: 74, z1: 2,  x2: 90,  z2: 28 },
  // east inner column, middle
  { id: 'dormA',     name: 'Dormitory A',      short: 'DORM A', x1: 56, z1: 32, x2: 72,  z2: 52 },
  { id: 'dormB',     name: 'Dormitory B',      short: 'DORM B', x1: 72, z1: 32, x2: 90,  z2: 52 },
  // east inner column, south
  { id: 'cafeteria', name: 'Cafeteria',        short: 'CAFE', x1: 56, z1: 56, x2: 76,  z2: 74 },
  { id: 'psych',     name: 'Psych Ward',       short: 'PSYC', x1: 76, z1: 56, x2: 90,  z2: 74 },
  // east hall
  { id: 'easthall',  name: 'East Hall',        short: 'E HALL', x1: 90, z1: 2,  x2: 94, z2: 74, corridor: true },
  // east outer column
  { id: 'supply',    name: 'Supply Room',      short: 'SUPP', x1: 94, z1: 2,  x2: 102, z2: 26 },
  { id: 'archive',   name: 'Archive Room',     short: 'ARCH', x1: 94, z1: 26, x2: 102, z2: 50 },
  { id: 'maintenance', name: 'Maintenance Room', short: 'MAINT', x1: 94, z1: 50, x2: 102, z2: 74 }
];

// ---------------------------------------------------------------------------
// Door connections. (a,b) room ids, (x,z) centre on the shared wall line,
// wall runs along z when x is the constant ('v') or along x when z is ('h').
// ---------------------------------------------------------------------------
export const DOOR_DEFS = [
  { a: 'storage',   b: 'westhall',  x: 10, z: 12 },
  { a: 'washroom',  b: 'westhall',  x: 10, z: 38 },
  { a: 'utility',   b: 'westhall',  x: 10, z: 62 },
  { a: 'records',   b: 'westhall',  x: 14, z: 12 },
  { a: 'records',   b: 'offices',   x: 32, z: 12 },
  { a: 'offices',   b: 'mainhall',  x: 48, z: 12 },
  { a: 'records',   b: 'northhall', x: 22, z: 28 },
  { a: 'offices',   b: 'northhall', x: 40, z: 28 },
  { a: 'security',  b: 'northhall', x: 24, z: 32 },
  { a: 'security',  b: 'westhall',  x: 14, z: 40 },
  { a: 'security',  b: 'meeting',   x: 34, z: 40 },
  { a: 'security',  b: 'southhall', x: 24, z: 52 },
  { a: 'meeting',   b: 'southhall', x: 40, z: 52 },
  { a: 'meeting',   b: 'mainhall',  x: 48, z: 40 },
  { a: 'reception', b: 'westhall',  x: 14, z: 64 },
  { a: 'reception', b: 'lounge',    x: 34, z: 64 },
  { a: 'reception', b: 'southhall', x: 24, z: 56 },
  { a: 'lounge',    b: 'southhall', x: 40, z: 56 },
  { a: 'lounge',    b: 'mainhall',  x: 48, z: 64 },
  { a: 'medical',   b: 'mainhall',  x: 56, z: 12 },
  { a: 'medical',   b: 'northhall', x: 64, z: 28 },
  { a: 'medical',   b: 'exam',      x: 74, z: 12 },
  { a: 'exam',      b: 'northhall', x: 82, z: 28 },
  { a: 'exam',      b: 'easthall',  x: 90, z: 12 },
  { a: 'dormA',     b: 'mainhall',  x: 56, z: 40 },
  { a: 'dormA',     b: 'northhall', x: 64, z: 32 },
  { a: 'dormA',     b: 'dormB',     x: 72, z: 40 },
  { a: 'dormA',     b: 'southhall', x: 64, z: 52 },
  { a: 'dormB',     b: 'southhall', x: 80, z: 52 },
  { a: 'dormB',     b: 'easthall',  x: 90, z: 40 },
  { a: 'cafeteria', b: 'southhall', x: 64, z: 56 },
  { a: 'cafeteria', b: 'mainhall',  x: 56, z: 64 },
  { a: 'cafeteria', b: 'psych',     x: 76, z: 64 },
  { a: 'psych',     b: 'southhall', x: 84, z: 56 },
  { a: 'psych',     b: 'easthall',  x: 90, z: 64 },
  { a: 'supply',    b: 'easthall',  x: 94, z: 12 },
  { a: 'archive',   b: 'easthall',  x: 94, z: 38 },
  { a: 'maintenance', b: 'easthall', x: 94, z: 62 }
];

// An exterior wall opening with glass: {x1,z1,x2,z2} span on the wall line
// (walls run along z when the x range is degenerate, and along x otherwise).
export const WINDOW_DEFS = [
  { x1: 2,  z1: 6,  x2: 2,  z2: 9 },    // storage west
  { x1: 2,  z1: 16, x2: 2,  z2: 19 },  // storage west
  { x1: 2,  z1: 30, x2: 2,  z2: 33 },  // washroom west
  { x1: 2,  z1: 54, x2: 2,  z2: 57 },  // utility west
  { x1: 2,  z1: 66, x2: 2,  z2: 69 },  // utility west
  { x1: 18, z1: 2,  x2: 21, z2: 2 },   // records north
  { x1: 36, z1: 2,  x2: 39, z2: 2 },   // offices north
  { x1: 18, z1: 74, x2: 21, z2: 74 },  // reception south
  { x1: 28, z1: 74, x2: 31, z2: 74 },  // reception south
  { x1: 38, z1: 74, x2: 41, z2: 74 },  // lounge south
  { x1: 44, z1: 74, x2: 47, z2: 74 },  // lounge south
  { x1: 60, z1: 2,  x2: 63, z2: 2 },   // medical north
  { x1: 68, z1: 2,  x2: 71, z2: 2 },   // medical north
  { x1: 78, z1: 2,  x2: 81, z2: 2 },   // exam north
  { x1: 60, z1: 74, x2: 63, z2: 74 },  // cafeteria south
  { x1: 70, z1: 74, x2: 73, z2: 74 },  // cafeteria south
  { x1: 80, z1: 74, x2: 83, z2: 74 },  // psych south
  { x1: 86, z1: 74, x2: 89, z2: 74 },  // psych south
  { x1: 102, z1: 8,  x2: 102, z2: 11 }, // supply east
  { x1: 102, z1: 18, x2: 102, z2: 21 }, // supply east
  { x1: 102, z1: 30, x2: 102, z2: 33 }, // archive east
  { x1: 102, z1: 42, x2: 102, z2: 45 }, // archive east
  { x1: 102, z1: 54, x2: 102, z2: 57 }, // maintenance east
  { x1: 102, z1: 66, x2: 102, z2: 69 }, // maintenance east
  { x1: 51, z1: 2,  x2: 53, z2: 2 },   // main hall north end
  { x1: 11, z1: 2,  x2: 13, z2: 2 },   // west hall north end
  { x1: 11, z1: 74, x2: 13, z2: 74 },  // west hall south end
  { x1: 91, z1: 2,  x2: 93, z2: 2 },   // east hall north end
  { x1: 91, z1: 74, x2: 93, z2: 74 }   // east hall south end
];

// Missing roof sections - moonlight shafts.
export const ROOF_HOLES = [
  { x: 52, z: 10, r: 2.2, shadow: true },  // main hallway
  { x: 30, z: 30, r: 1.9 },                // north hall
  { x: 83, z: 63, r: 2.6, shadow: true },  // psych ward
  { x: 66, z: 66, r: 2.4 },                // cafeteria
  { x: 66, z: 9,  r: 2.0 },                // medical bay
  { x: 82, z: 10, r: 2.0 },                // examination room
  { x: 98, z: 62, r: 2.0 },                // maintenance
  { x: 81, z: 42, r: 2.0 },                // dormitory B
  { x: 41, z: 64, r: 1.8 }                 // lounge
];

// Where IT rests when dormant / its preferred roaming ground.
export const IT_HOME = { x: 83, z: 65 };
export const PLAYER_SPAWN = { x: 24, z: 42, yaw: Math.PI }; // security office, facing west

// Doors eligible to carry the embedded cane.
const CANE_DOOR_CANDIDATES = [
  { a: 'dormA', b: 'dormB' },
  { a: 'psych', b: 'southhall' },
  { a: 'exam',  b: 'northhall' },
  { a: 'security', b: 'meeting' },
  { a: 'maintenance', b: 'easthall' },
  { a: 'records', b: 'westhall' }
];

// ---------------------------------------------------------------------------
// Seeded RNG
// ---------------------------------------------------------------------------
export function hashString(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------------------
// Wall generation by edge sampling.
// ---------------------------------------------------------------------------
const STEP = 0.2;
const OFF = 0.28;
const TOL = 0.03;

function classify(x, z) {
  for (let i = 0; i < ROOMS.length; i++) {
    const r = ROOMS[i];
    if (x > r.x1 - TOL && x < r.x2 + TOL && z > r.z1 - TOL && z < r.z2 + TOL) {
      return r.corridor ? 2 /* corridor */ : 1 /* room */;
    }
  }
  return 0; // void / exterior
}

function doorFor(aId, bId) {
  for (const d of DOOR_DEFS) {
    if ((d.a === aId && d.b === bId) || (d.a === bId && d.b === aId)) return d;
  }
  return null;
}

function windowAt(px, pz) {
  for (const w of WINDOW_DEFS) {
    const alongZ = w.x1 === w.x2;
    const line = alongZ ? w.x1 : w.z1;
    if (alongZ) {
      if (Math.abs(px - line) < TOL && pz > w.z1 + TOL && pz < w.z2 - TOL) return w;
    } else {
      if (Math.abs(pz - line) < TOL && px > w.x1 + TOL && px < w.x2 - TOL) return w;
    }
  }
  return null;
}

function buildWallRuns() {
  // runs: {dir, coord, u1, u2, type:'wall'|'doorway'|'window'|'open', door?, win?}
  const runs = [];
  for (const r of ROOMS) {
    const edges = [
      { dir: 'h', coord: r.z1, ua: r.x1, ub: r.x2, dx: 0, dz: -1 },
      { dir: 'h', coord: r.z2, ua: r.x1, ub: r.x2, dx: 0, dz: 1 },
      { dir: 'v', coord: r.x1, ua: r.z1, ub: r.z2, dx: -1, dz: 0 },
      { dir: 'v', coord: r.x2, ua: r.z1, ub: r.z2, dx: 1, dz: 0 }
    ];
    for (const e of edges) {
      const samples = [];
      const n = Math.max(1, Math.ceil((e.ub - e.ua) / STEP));
      for (let i = 0; i <= n; i++) {
        const u = e.ua + (e.ub - e.ua) * (i / n);
        const px = e.dir === 'h' ? u : e.coord;
        const pz = e.dir === 'h' ? e.coord : u;
        const qx = px + e.dx * OFF, qz = pz + e.dz * OFF;
        const cls = classify(qx, qz);
        let type = 'wall', door = null, win = null;
        if (cls === 0) { // exterior
          const w = windowAt(px, pz);
          if (w) { type = 'window'; win = w; }
        } else if (cls === 2) { // corridor on other side
          if (r.corridor) type = 'open';
          else {
            const d = doorFor(r.id, corridorRoomAt(qx, qz).id);
            if (d) {
              const inSpan = e.dir === 'h'
                ? Math.abs(px - d.x) < DOOR_HALF
                : Math.abs(pz - d.z) < DOOR_HALF;
              type = inSpan ? 'doorway' : 'wall';
              door = inSpan ? d : null;
            } else type = 'wall';
          }
        } else { // room on other side
          if (r.corridor) type = 'skip'; // the room generates its own side
          else {
            const other = roomAt(qx, qz);
            if (!other) type = 'wall';
            else if (other.id < r.id) type = 'skip'; // the other room generates this shared wall
            else {
              const d = doorFor(r.id, other.id);
              if (d) {
                const inSpan = e.dir === 'h'
                  ? Math.abs(px - d.x) < DOOR_HALF
                  : Math.abs(pz - d.z) < DOOR_HALF;
                type = inSpan ? 'doorway' : 'wall';
                door = inSpan ? d : null;
              } else type = 'wall';
            }
          }
        }
        samples.push({ u, type, door, win });
      }
      // merge sample sequence into runs
      const edgeRuns = [];
      for (let i = 0; i < samples.length; i++) {
        const s = samples[i];
        const key = (d) => (d ? d.a + '|' + d.b + '|' + d.x + ',' + d.z : '');
        let u1 = s.u, u2 = s.u, type = s.type, door = s.door, win = s.win;
        while (i + 1 < samples.length && samples[i + 1].type === type && key(samples[i + 1].door) === key(door) && samples[i + 1].win === win) {
          i++;
          u2 = samples[i].u;
        }
        if (type !== 'skip' && type !== 'open' && u2 > u1) {
          // Snap doorway/window runs to their exact def span so wall caps,
          // door frames and door colliders share one boundary everywhere.
          if (type === 'doorway' && door) {
            const c = e.dir === 'h' ? door.x : door.z;
            u1 = c - DOOR_HALF; u2 = c + DOOR_HALF;
          } else if (type === 'window' && win) {
            if (e.dir === 'h') { u1 = win.x1; u2 = win.x2; }
            else { u1 = win.z1; u2 = win.z2; }
          }
          edgeRuns.push({ dir: e.dir, coord: e.coord, u1, u2, type, door, win });
        }
      }
      // Seal: wall runs hug the snapped opening bounds (no slivers beside jambs)
      for (let i = 0; i < edgeRuns.length; i++) {
        const r = edgeRuns[i];
        if (r.type !== 'doorway' && r.type !== 'window') continue;
        if (i > 0 && edgeRuns[i - 1].type === 'wall') edgeRuns[i - 1].u2 = r.u1;
        if (i + 1 < edgeRuns.length && edgeRuns[i + 1].type === 'wall') edgeRuns[i + 1].u1 = r.u2;
      }
      for (const r of edgeRuns) runs.push(r);
    }
  }
  return runs;
}

function corridorRoomAt(x, z) {
  for (const r of ROOMS) {
    if (r.corridor && x > r.x1 - TOL && x < r.x2 + TOL && z > r.z1 - TOL && z < r.z2 + TOL) return r;
  }
  return null;
}

const ROOM_BY_ID = new Map(ROOMS.map(r => [r.id, r]));
function roomById(id) { return ROOM_BY_ID.get(id); }

export function roomAt(x, z) {
  let best = null, bestArea = Infinity;
  for (const r of ROOMS) {
    if (x > r.x1 - TOL && x < r.x2 + TOL && z > r.z1 - TOL && z < r.z2 + TOL) {
      const a = (r.x2 - r.x1) * (r.z2 - r.z1);
      if (a < bestArea) { bestArea = a; best = r; }
    }
  }
  return best;
}

function runsToBoxes(runs) {
  const boxes = [];
  for (const run of runs) {
    if (run.type !== 'wall') continue;
    if (run.dir === 'h') {
      boxes.push({ x1: run.u1, x2: run.u2, z1: run.coord - WALL_T / 2, z2: run.coord + WALL_T / 2 });
    } else {
      boxes.push({ x1: run.coord - WALL_T / 2, x2: run.coord + WALL_T / 2, z1: run.u1, z2: run.u2 });
    }
  }
  return boxes;
}

// ---------------------------------------------------------------------------
// Layout assembly
// ---------------------------------------------------------------------------
export function buildLayout(seed) {
  const rng = mulberry32(hashString('fac:' + seed));

  const doors = DOOR_DEFS.map((def, i) => {
    // Orientation from the two connected rooms: if their z-ranges overlap the
    // shared wall runs along z ('v'); if only x-ranges overlap, along x ('h').
    // (roomAt() probes cannot tell: boundary points land inside several rects.)
    const ra = roomById(def.a), rb = roomById(def.b);
    const zOv = Math.min(ra.z2, rb.z2) - Math.max(ra.z1, rb.z1);
    const occl = zOv > 0 ? 'v' : 'h';
    return {
      id: 'door' + i,
      a: def.a, b: def.b,
      x: def.x, z: def.z,
      orient: occl,            // wall line direction: 'v' => runs along z
      portal: false,
      open: false,
      angle: 0,
      southSide: rng() < 0.5   // cosmetic hinge side
    };
  });

  // 20% portal chance, decided once at facility generation.
  for (const d of doors) d.portal = rng() < 0.20;

  // The embedded cane: one candidate door per seed.
  const caneDoor = CANE_DOOR_CANDIDATES[coin(rng, CANE_DOOR_CANDIDATES.length)];
  const caneDoorRef = doors.find(d => d.a === caneDoor.a && d.b === caneDoor.b) || null;

  const runs = buildWallRuns();
  const wallBoxes = runsToBoxes(runs);

  const windows = WINDOW_DEFS.map((w, i) => ({
    id: 'win' + i,
    x1: w.x1, z1: w.z1, x2: w.x2, z2: w.z2,
    cx: (w.x1 + w.x2) / 2, cz: (w.z1 + w.z2) / 2,
    len: (w.x1 === w.x2) ? (w.z2 - w.z1) : (w.x2 - w.x1),
    orient: (w.x1 === w.x2) ? 'v' : 'h'
  }));

  return {
    seed,
    rooms: ROOMS,
    doors,
    caneDoor: caneDoorRef,
    wallRuns: runs,
    wallBoxes,
    windows,
    roofHoles: ROOF_HOLES.slice(),
    itHome: { ...IT_HOME },
    playerSpawn: { ...PLAYER_SPAWN },
    beds: []       // furniture builder registers bed positions here
  };
}

function coin(rng, n) {
  return Math.floor(rng() * n) % n;
}

// Signage text above each doorway (interior face of each room).
export function doorSignInfo(layout) {
  const list = [];
  for (const d of layout.doors) {
    const ra = ROOMS.find(r => r.id === d.a);
    const rb = ROOMS.find(r => r.id === d.b);
    if (!ra || !rb) continue;
    // normal axis
    const nx = d.orient === 'v' ? [-1, 1] : [0, 0];
    const nz = d.orient === 'v' ? [0, 0] : [-1, 1];
    list.push({ door: d, room: ra, name: ra.name, nx: nx[0], nz: nz[0] });
    list.push({ door: d, room: rb, name: rb.name, nx: nx[1], nz: nz[1] });
  }
  return list;
}
