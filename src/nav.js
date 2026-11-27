// Nav grid, A*, line-of-sight. Pure module - node testable.
import { BOUNDS, CELL } from './world/map.js';

export class NavGrid {
  constructor(wallBoxes, furnitureBoxes) {
    this.ox = BOUNDS.x1;
    this.oz = BOUNDS.z1;
    this.w = Math.ceil((BOUNDS.x2 - BOUNDS.x1) / CELL);
    this.h = Math.ceil((BOUNDS.z2 - BOUNDS.z1) / CELL);
    const n = this.w * this.h;
    this.blocked = new Uint8Array(n);  // cannot walk
    this.opaque = new Uint8Array(n);   // blocks line of sight
    this.doorByCell = new Map();       // cell -> doorId (for LOS via closed doors)
    this.markWalls(wallBoxes);
    if (furnitureBoxes) this.markFurniture(furnitureBoxes);
  }

  idx(ix, iz) { return iz * this.w + ix; }
  cellOf(x, z) {
    return {
      ix: Math.max(0, Math.min(this.w - 1, Math.floor((x - this.ox) / CELL))),
      iz: Math.max(0, Math.min(this.h - 1, Math.floor((z - this.oz) / CELL)))
    };
  }
  centerOf(ix, iz) {
    return { x: this.ox + (ix + 0.5) * CELL, z: this.oz + (iz + 0.5) * CELL };
  }

  markWalls(boxes) {
    for (const b of boxes) {
      // expand slightly so the wall blocks adjacent-cell centres only when close
      const e = 0.08;
      this.markRect(b.x1 - e, b.z1 - e, b.x2 + e, b.z2 + e, this.blocked, 1);
      this.markRect(b.x1 - e, b.z1 - e, b.x2 + e, b.z2 + e, this.opaque, 1);
    }
  }

  markFurniture(list) {
    for (const b of list) {
      if (b.solid) {
        const e = b.expand != null ? b.expand : 0.05;
        this.markRect(b.x1 - e, b.z1 - e, b.x2 + e, b.z2 + e, this.blocked, 1);
      }
      if (b.opaque) {
        const e = b.expand != null ? b.expand : 0.05;
        this.markRect(b.x1 - e, b.z1 - e, b.x2 + e, b.z2 + e, this.opaque, 1);
      }
    }
  }

  markRect(x1, z1, x2, z2, arr, v) {
    const c1 = this.cellOf(x1, z1), c2 = this.cellOf(x2, z2);
    for (let iz = c1.iz; iz <= c2.iz; iz++) {
      for (let ix = c1.ix; ix <= c2.ix; ix++) {
        const cx = this.ox + (ix + 0.5) * CELL, cz = this.oz + (iz + 0.5) * CELL;
        if (cx > x1 && cx < x2 && cz > z1 && cz < z2) arr[this.idx(ix, iz)] = v;
      }
    }
  }

  registerDoorCells(door, doorId) {
    // Cells within 0.25 of the door leaf line across the doorway span.
    const along = door.orient === 'v';
    const c1 = along ? this.cellOf(door.x, door.z - 0.75) : this.cellOf(door.x - 0.75, door.z);
    const c2 = along ? this.cellOf(door.x, door.z + 0.75) : this.cellOf(door.x + 0.75, door.z);
    for (let iz = Math.min(c1.iz, c2.iz); iz <= Math.max(c1.iz, c2.iz); iz++) {
      for (let ix = Math.min(c1.ix, c2.ix); ix <= Math.max(c1.ix, c2.ix); ix++) {
        this.doorByCell.set(this.idx(ix, iz), doorId);
      }
    }
  }

  // ------------------------------------------------------------ line of sight
  los(x1, z1, x2, z2, doorOpen) {
    const dx = x2 - x1, dz = z2 - z1;
    const dist = Math.hypot(dx, dz);
    const steps = Math.max(2, Math.ceil(dist / 0.2));
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const x = x1 + dx * t, z = z1 + dz * t;
      const c = this.cellOf(x, z);
      const id = this.idx(c.ix, c.iz);
      if (this.opaque[id]) return false;
      const did = this.doorByCell.get(id);
      if (did !== undefined && !(doorOpen ? doorOpen(did) : true)) return false;
    }
    return true;
  }

  isOpenCell(cx, cz) {
    const c = this.cellOf(cx, cz);
    return !this.blocked[this.idx(c.ix, c.iz)];
  }

  // ------------------------------------------------------------------- A*
  path(x1, z1, x2, z2) {
    let s = this.cellOf(x1, z1), g = this.cellOf(x2, z2);
    s = this.nearestOpen(s, 8); g = this.nearestOpen(g, 8);
    if (!s || !g) return null;
    const n = this.w * this.h;
    const gCost = new Float32Array(n).fill(Infinity);
    const cameFrom = new Int32Array(n).fill(-1);
    const closed = new Uint8Array(n);
    const open = new MinHeap();
    const si = this.idx(s.ix, s.iz), gi = this.idx(g.ix, g.iz);
    gCost[si] = 0;
    open.push(si, this.heur(s, g));
    let iterations = 0;
    while (open.size && iterations++ < 40000) {
      const cur = open.pop();
      if (cur === gi) break;
      if (closed[cur]) continue;
      closed[cur] = 1;
      const cx = cur % this.w, cz = (cur / this.w) | 0;
      for (let dzi = -1; dzi <= 1; dzi++) {
        for (let dxi = -1; dxi <= 1; dxi++) {
          if (!dxi && !dzi) continue;
          const nx = cx + dxi, nz = cz + dzi;
          if (nx < 0 || nz < 0 || nx >= this.w || nz >= this.h) continue;
          const ni = this.idx(nx, nz);
          if (this.blocked[ni]) continue;
          if (dxi && dzi && (this.blocked[this.idx(cx + dxi, cz)] || this.blocked[this.idx(cx, cz + dzi)])) continue;
          const step = (dxi && dzi) ? 1.4142 : 1;
          const ng = gCost[cur] + step;
          if (ng < gCost[ni]) {
            gCost[ni] = ng;
            cameFrom[ni] = cur;
            open.push(ni, ng + this.heurI(nx, nz, g));
          }
        }
      }
    }
    if (cameFrom[gi] === -1 && gi !== si) return null;
    // rebuild
    const out = [];
    let cur = gi;
    while (cur !== -1) {
      const cx = cur % this.w, cz = (cur / this.w) | 0;
      const p = this.centerOf(cx, cz);
      out.push({ x: p.x, z: p.z, i: cur });
      if (cur === si) break;
      cur = cameFrom[cur];
    }
    out.reverse();
    return out;
  }

  nearestOpen(cell, maxCellR) {
    if (!this.blocked[this.idx(cell.ix, cell.iz)]) return cell;
    for (let r = 1; r <= maxCellR; r++) {
      for (let dzi = -r; dzi <= r; dzi++) {
        for (let dxi = -r; dxi <= r; dxi++) {
          if (Math.abs(dxi) !== r && Math.abs(dzi) !== r) continue;
          const nx = cell.ix + dxi, nz = cell.iz + dzi;
          if (nx < 0 || nz < 0 || nx >= this.w || nz >= this.h) continue;
          if (!this.blocked[this.idx(nx, nz)]) return { ix: nx, iz: nz };
        }
      }
    }
    return null;
  }

  heur(a, b) {
    const dx = Math.abs(a.ix - b.ix), dz = Math.abs(a.iz - b.iz);
    return (dx + dz) + (1.4142 - 2) * Math.min(dx, dz);
  }
  heurI(ix, iz, g) {
    const dx = Math.abs(ix - g.ix), dz = Math.abs(iz - g.iz);
    return (dx + dz) + (1.4142 - 2) * Math.min(dx, dz);
  }

  // Path length in metres between two world points (incl. doors passable)
  pathLength(x1, z1, x2, z2) {
    const p = this.path(x1, z1, x2, z2);
    if (!p) return Infinity;
    let len = 0;
    for (let i = 1; i < p.length; i++) len += Math.hypot(p[i].x - p[i - 1].x, p[i].z - p[i - 1].z);
    return len;
  }

  // Find an open, path-reachable cell in a distance band from (x,z).
  findCellNear(rng, x, z, minD, maxD) {
    const cand = [];
    for (let a = 0; a < 160; a++) {
      const ang = rng() * Math.PI * 2;
      const d = minD + rng() * (maxD - minD);
      const cx = x + Math.cos(ang) * d, cz = z + Math.sin(ang) * d;
      if (cx < this.ox + 1 || cz < this.oz + 1 || cx > this.ox + this.w * CELL - 1 || cz > this.oz + this.h * CELL - 1) continue;
      if (!this.isOpenCell(cx, cz)) continue;
      cand.push({ x: cx, z: cz });
      if (cand.length >= 12) break;
    }
    if (!cand.length) return null;
    // prefer reachable
    for (const c of cand) {
      const p = this.path(x, z, c.x, c.z);
      if (p && p.length > 4) return { x: c.x, z: c.z, path: p };
    }
    return null;
  }
}

class MinHeap {
  constructor() { this.ids = []; this.keys = []; }
  get size() { return this.ids.length; }
  push(id, key) {
    this.ids.push(id); this.keys.push(key);
    let i = this.ids.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.keys[p] <= this.keys[i]) break;
      this.swap(i, p); i = p;
    }
  }
  pop() {
    const top = this.ids[0];
    const lid = this.ids.pop(), lkey = this.keys.pop();
    if (this.ids.length) {
      this.ids[0] = lid; this.keys[0] = lkey;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1, r = l + 1;
        let m = i;
        if (l < this.ids.length && this.keys[l] < this.keys[m]) m = l;
        if (r < this.ids.length && this.keys[r] < this.keys[m]) m = r;
        if (m === i) break;
        this.swap(i, m); i = m;
      }
    }
    return top;
  }
  swap(a, b) {
    const ti = this.ids[a]; this.ids[a] = this.ids[b]; this.ids[b] = ti;
    const tk = this.keys[a]; this.keys[a] = this.keys[b]; this.keys[b] = tk;
  }
}
