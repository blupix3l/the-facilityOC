// Scene construction: merged geometry with per-face UVs, doors, windows,
// moon shafts, signage, lights. Returns a world API used by the game loop.
import * as THREE from 'three';
import { WALL_H, WALL_T, DOOR_HALF, doorSignInfo, roomAt } from './map.js';
import { getTexture, signTexture, glowTexture, poolTexture, disposeTextures } from './textures.js';

const UV_WALL = 2.6;   // metres per wall texture tile
const UV_FLOOR = 2.2;
const UV_CEIL = 3.0;

// ---------------------------------------------------------------------------
// Merged box geometry with world-scaled UVs
// ---------------------------------------------------------------------------
class BoxBuf {
  constructor() {
    this.pos = []; this.nrm = []; this.uv = []; this.idx = []; this.vcount = 0;
  }
  // returns arrays after doneBuffer()
  box(x1, y1, z1, x2, y2, z2, uvScale = UV_WALL) {
    const P = this.pos, N = this.nrm, U = this.uv, I = this.idx;
    const vc = this.vcount;
    const dx = x2 - x1, dy = y2 - y1, dz = z2 - z1;
    const u = (a) => Math.max(0.001, a / uvScale);
    // faces: [normal, corner, rightVec, upVec, w, h]
    const faces = [
      { n: [0, 0, 1], o: [x1, y1, z2], r: [dx, 0, 0], up: [0, dy, 0] },
      { n: [0, 0, -1], o: [x2, y1, z1], r: [-dx, 0, 0], up: [0, dy, 0] },
      { n: [1, 0, 0], o: [x2, y1, z2], r: [0, 0, -dz], up: [0, dy, 0] },
      { n: [-1, 0, 0], o: [x1, y1, z1], r: [0, 0, dz], up: [0, dy, 0] },
      { n: [0, 1, 0], o: [x1, y2, z1], r: [dx, 0, 0], up: [0, 0, dz] },
      { n: [0, -1, 0], o: [x1, y1, z2], r: [dx, 0, 0], up: [0, 0, -dz] }
    ];
    for (const f of faces) {
      const rw = Math.hypot(f.r[0], f.r[1], f.r[2]);
      const rh = Math.hypot(f.up[0], f.up[1], f.up[2]);
      const base = this.vcount;
      const corners = [
        [f.o[0], f.o[1], f.o[2]],
        [f.o[0] + f.r[0], f.o[1] + f.r[1], f.o[2] + f.r[2]],
        [f.o[0] + f.r[0] + f.up[0], f.o[1] + f.r[1] + f.up[1], f.o[2] + f.r[2] + f.up[2]],
        [f.o[0] + f.up[0], f.o[1] + f.up[1], f.o[2] + f.up[2]]
      ];
      const uvs = [[0, 0], [u(rw), 0], [u(rw), u(rh)], [0, u(rh)]];
      for (let i = 0; i < 4; i++) {
        P.push(corners[i][0], corners[i][1], corners[i][2]);
        N.push(f.n[0], f.n[1], f.n[2]);
        U.push(uvs[i][0], uvs[i][1]);
      }
      I.push(base, base + 1, base + 2, base, base + 2, base + 3);
      this.vcount += 4;
    }
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nrm, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setIndex(this.idx);
    return g;
  }
}

const FLOOR_WARD = new Set(['psych', 'dormA', 'dormB', 'washroom']);

export function buildWorld(scene, layout, quality) {
  const root = new THREE.Group();
  scene.add(root);

  const mats = {
    wall: new THREE.MeshStandardMaterial({ map: getTexture('wall'), roughness: 0.92, metalness: 0.0 }),
    floor: new THREE.MeshStandardMaterial({ map: getTexture('floor'), roughness: 0.85, metalness: 0.02 }),
    floorWard: new THREE.MeshStandardMaterial({ map: getTexture('floorWard'), roughness: 0.9 }),
    ceil: new THREE.MeshStandardMaterial({ map: getTexture('ceil'), roughness: 0.95 }),
    door: new THREE.MeshStandardMaterial({ map: getTexture('door'), roughness: 0.8 }),
    metal: new THREE.MeshStandardMaterial({ map: getTexture('metal'), roughness: 0.55, metalness: 0.25 }),
    wood: new THREE.MeshStandardMaterial({ map: getTexture('wood'), roughness: 0.85 }),
    fabric: new THREE.MeshStandardMaterial({ map: getTexture('fabric'), roughness: 1 }),
    cushion: new THREE.MeshStandardMaterial({ map: getTexture('cushion'), roughness: 1 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x12141a, roughness: 0.95 })
  };
  const skyMat = new THREE.MeshBasicMaterial({ color: 0x232c40, side: THREE.BackSide, fog: false });
  const glassMat = new THREE.MeshBasicMaterial({ color: 0x232c40, side: THREE.DoubleSide, fog: false });
  const extraColliders = [];

  // ------------------------------------------------------------- sky + lights
  const sky = new THREE.Mesh(new THREE.SphereGeometry(90, 24, 12), skyMat);
  sky.position.set(52, 0, 38);
  root.add(sky);

  const hemi = new THREE.HemisphereLight(0x62708f, 0x181a1e, 0.22);
  root.add(hemi);

  const moon = new THREE.DirectionalLight(0xb7c6ff, 1.9);
  moon.position.set(18, 62, -6);
  moon.target.position.set(55, 0, 42);
  const shadows = quality !== 'low';
  if (shadows) {
    moon.castShadow = true;
    moon.shadow.mapSize.set(2048, 2048);
    moon.shadow.camera.left = -62; moon.shadow.camera.right = 62;
    moon.shadow.camera.top = 48; moon.shadow.camera.bottom = -48;
    moon.shadow.camera.near = 10; moon.shadow.camera.far = 140;
    moon.shadow.bias = -0.0006;
    moon.shadow.normalBias = 0.5;
  }
  scene.add(moon);
  scene.add(moon.target);

  // ------------------------------------------------------------- struct walls
  const wallBuf = new BoxBuf();
  const bufFloor = new BoxBuf();
  const bufWard = new BoxBuf();
  const bufCeil = new BoxBuf();

  for (const b of layout.wallBoxes) {
    wallBuf.box(b.x1, 0, b.z1, b.x2, WALL_H, b.z2);
  }

  // rectangles left after cutting roof holes out of ceilings/floors (naive band split)
  function rectsMinusHoles(x1, z1, x2, z2, yPad = 0.8) {
    const holes = layout.roofHoles.filter(h =>
      h.x + h.r > x1 && h.x - h.r < x2 && h.z + h.r > z1 && h.z - h.r < z2);
    let rects = [[x1, z1, x2, z2]];
    for (const h of holes) {
      const hx1 = h.x - h.r - 0.2, hx2 = h.x + h.r + 0.2;
      const hz1 = h.z - h.r - 0.2, hz2 = h.z + h.r + 0.2;
      const next = [];
      for (const [ax, az, bx, bz] of rects) {
        if (hx2 <= ax || hx1 >= bx || hz2 <= az || hz1 >= bz) { next.push([ax, az, bx, bz]); continue; }
        if (hx1 > ax) next.push([ax, az, hx1, bz]);
        if (hx2 < bx) next.push([hx2, az, bx, bz]);
        const mx1 = Math.max(ax, hx1), mx2 = Math.min(bx, hx2);
        if (hz1 > az) next.push([mx1, az, mx2, hz1]);
        if (hz2 < bz) next.push([mx1, hz2, mx2, bz]);
      }
      rects = next;
    }
    return rects;
  }

  for (const r of layout.rooms) {
    const fMat = FLOOR_WARD.has(r.id) ? bufWard : bufFloor;
    fMat.box(r.x1, -0.06, r.z1, r.x2, 0, r.z2, UV_FLOOR);
    // ceiling with holes
    for (const [ax, az, bx, bz] of rectsMinusHoles(r.x1, r.z1, r.x2, r.z2)) {
      bufCeil.box(ax, WALL_H, az, bx, WALL_H + 0.12, bz, UV_CEIL);
    }
  }

  const poolMats = [];
  function makePool(wd, dp, r) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(wd, dp), poolMaterial());
    m.rotation.x = -Math.PI / 2;
    m.renderOrder = 2;
    return m;
  }
  function poolMaterial() {
    const pm = new THREE.MeshBasicMaterial({
      map: poolTexture(), transparent: true, opacity: 0.5,
      blending: THREE.AdditiveBlending, depthWrite: false, fog: false
    });
    pm.userData.base = 0.5;
    poolMats.push(pm);
    return pm;
  }

  // ---------------------------------------------------------------- windows
  const windowMeshes = [];
  for (const w of layout.windows) {
    const y0 = 1.05, y1 = 2.55;
    if (w.orient === 'v') {
      wallBuf.box(w.x1 - WALL_T / 2, 0, w.z1, w.x2 + WALL_T / 2, y0, w.z2);          // sill
      wallBuf.box(w.x1 - WALL_T / 2, y1, w.z1, w.x2 + WALL_T / 2, WALL_H, w.z2);     // header
      const pane = new THREE.Mesh(new THREE.PlaneGeometry(w.z2 - w.z1, y1 - y0, 1, 1), glassMat);
      pane.position.set(w.cx, (y0 + y1) / 2, w.cz);
      pane.rotation.y = Math.PI / 2;
      root.add(pane); windowMeshes.push(pane);
      // interior light spill
      const dirX = w.cx > 52 ? -1 : 1;
      const spill = makePool(Math.abs(dirX) * 1.6, 1.8, 1.9);
      spill.position.set(w.cx + dirX * 1.9, 0.05, w.cz);
      root.add(spill);
    } else {
      const pane = new THREE.Mesh(new THREE.PlaneGeometry(w.x2 - w.x1, y1 - y0, 1, 1), glassMat);
      pane.position.set(w.cx, (y0 + y1) / 2, w.cz);
      root.add(pane); windowMeshes.push(pane);
      // sill/header boxes
      wallBuf.box(w.x1 - WALL_T / 2, 0, w.z1, w.x2 + WALL_T / 2, y0, w.z2);
      wallBuf.box(w.x1 - WALL_T / 2, y1, w.z1, w.x2 + WALL_T / 2, WALL_H, w.z2);
      const dirZ = w.cz > 38 ? -1 : 1;
      const spill = makePool(1.8, Math.abs(dirZ) * 1.6, 1.9);
      spill.position.set(w.cx, 0.05, w.cz + dirZ * 1.9);
      root.add(spill);
    }
  }

  const structGeo = wallBuf.geometry();
  const struct = new THREE.Mesh(structGeo, mats.wall);
  struct.castShadow = true; struct.receiveShadow = true;
  root.add(struct);

  const floorGeo = bufFloor.geometry();
  const floorMesh = new THREE.Mesh(floorGeo, mats.floor);
  floorMesh.receiveShadow = true;
  root.add(floorMesh);
  const wardGeo = bufWard.geometry();
  if (wardGeo.attributes.position.count) {
    const wardMesh = new THREE.Mesh(wardGeo, mats.floorWard);
    wardMesh.receiveShadow = true;
    root.add(wardMesh);
  }
  const ceilMesh = new THREE.Mesh(bufCeil.geometry(), mats.ceil);
  ceilMesh.receiveShadow = true;
  root.add(ceilMesh);

  // ------------------------------------------------------------- moon shafts
  const shafts = [];
  for (const h of layout.roofHoles) {
    // cone of moonlight
    const coneH = WALL_H + 2;
    const coneMat = new THREE.MeshBasicMaterial({
      map: glowTexture(), transparent: true, opacity: 0.045,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false
    });
    const cone = new THREE.Mesh(new THREE.ConeGeometry(h.r, coneH, 12, 1, true), coneMat);
    cone.position.set(h.x, coneH / 2 - 0.4, h.z);
    root.add(cone);
    // pool on floor
    const pool = makePool(h.r * 2.4, h.r * 2.4, h.r);
    pool.position.set(h.x, 0.05, h.z);
    root.add(pool);
    poolMats.push(coneMat); poolMats.push(pool.material);
    coneMat.userData.base = 0.045;

    let spot = null;
    if (quality !== 'low' && (h.shadow || shafts.filter(s => s.spot).length < 4)) {
      spot = new THREE.SpotLight(0xbfd0ff, 55, 22, 0.62, 0.55, 1.2);
      spot.position.set(h.x + 2.0, WALL_H + 6.5, h.z - 2.0);
      spot.target.position.set(h.x, 0.2, h.z);
      scene.add(spot); scene.add(spot.target);
      if (shadows && h.shadow) {
        spot.castShadow = true;
        spot.shadow.mapSize.set(1024, 1024);
      }
      shafts.push({ h, spot });
    } else {
      shafts.push({ h, spot: null });
    }
  }

  // ------------------------------------------------------------ doors + signs
  const doors = [];
  for (const d of layout.doors) {
    const obj = new DoorObj(d, mats, extraColliders, root);
    doors.push(obj);
    if (obj.leaf) obj.leaf.castShadow = true;
  }

  for (const s of doorSignInfo(layout)) {
    const tex = signTexture(s.room.name);
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: false });
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(1.35, 0.34), mat);
    const px = (s.door.orient === 'v') ? s.door.x + s.nx * (WALL_T / 2 + 0.02) : s.door.x;
    const pz = (s.door.orient === 'v') ? s.door.z : s.door.z + s.nz * (WALL_T / 2 + 0.02);
    plane.position.set(px, 2.55, pz);
    plane.rotation.y = Math.atan2(s.nx, s.nz);
    root.add(plane);
  }

  // --------------------------------------------------------------- dead lamps
  const lampGeo = new THREE.BoxGeometry(1.5, 0.09, 0.25);
  for (const r of layout.rooms) {
    const lamp = new THREE.Mesh(lampGeo, mats.metal);
    lamp.position.set((r.x1 + r.x2) / 2, WALL_H - 0.12, (r.z1 + r.z2) / 2);
    root.add(lamp);
  }

  // --------------------------------------------------------------- CCTV rigs
  // Static dome/body cam in each feed's room corner + a live PerspectiveCamera
  // the security console looks through. Deterministic per layout.
  const CCTV_ROOMS = ['mainhall', 'storage', 'psych', 'dormA', 'cafeteria', 'medical', 'lounge', 'archive'];
  const cctv = [];
  for (const rid of CCTV_ROOMS) {
    const r = layout.rooms.find(x => x.id === rid);
    if (!r) continue;
    const cx = (r.x1 + r.x2) / 2, cz = (r.z1 + r.z2) / 2;
    const px = r.x1 + 0.9, py = 2.62, pz = r.z1 + 0.9;
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.14, 0.34), mats.dark);
    body.position.set(px, py, pz);
    body.lookAt(cx, 1.0, cz);
    root.add(body);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), mats.metal);
    eye.position.set(-0.16, -0.02, 0.1);
    body.add(eye);
    const cam = new THREE.PerspectiveCamera(64, 1, 0.05, 70);
    cam.position.set(px, py, pz);
    cam.lookAt(cx, 0.85, cz);
    cctv.push({ cam, room: r });
  }
  const secuRoom = layout.rooms.find(x => x.id === 'security');
  const cctvPoint = secuRoom ? { x: 18.5, z: 33.7 } : null;

  const world = {
    root, mats, extraColliders, doors, shafts, poolMats, skyMat, glassMat,
    hemi, moon, struct, floorMesh, ceilMesh,
    cctv, cctvPoint,
    doorById: (id) => doors.find(o => o.door.id === id) || null
  };

  // called every frame by main with t: 0..1 night progress
  const SKY_N = new THREE.Color(0x0d1420);
  const SKY_M = new THREE.Color(0x22304a);
  const SKY_D = new THREE.Color(0x8a7058);
  const FOG_N = new THREE.Color(0x05070b);
  const FOG_M = new THREE.Color(0x0a0f18);
  const FOG_D = new THREE.Color(0x2e2b28);
  const C1 = new THREE.Color(), C2 = new THREE.Color(), C3 = new THREE.Color();
  world.setNight = (t, fog) => {
    if (t < 0.78) C1.copy(SKY_N).lerp(SKY_M, t / 0.78);
    else C1.copy(SKY_M).lerp(SKY_D, (t - 0.78) / 0.22);
    skyMat.color.copy(C1);
    glassMat.color.copy(C1);
    if (t < 0.78) C2.copy(FOG_N).lerp(FOG_M, t / 0.78);
    else C2.copy(FOG_M).lerp(FOG_D, (t - 0.78) / 0.22);
    fog.color.copy(C2);
    const moonI = t < 0.85 ? 1.9 : THREE.MathUtils.lerp(1.9, 0.25, (t - 0.85) / 0.15);
    moon.intensity = moonI * (moon.castShadow ? 1 : 0); // dir light only with shadows
    const moonC = C3.set(0xb7c6ff).lerp(new THREE.Color(0xffd9a8), Math.max(0, (t - 0.85) / 0.15));
    moon.color.copy(moonC);
    hemi.intensity = t < 0.8 ? 0.22 : THREE.MathUtils.lerp(0.22, 0.62, (t - 0.8) / 0.2);
    const fade = t < 0.86 ? 1 : THREE.MathUtils.lerp(1, 0.06, (t - 0.86) / 0.14);
    for (const pm of poolMats) pm.opacity = pm.userData.base * fade;
    for (const sh of shafts) {
      if (sh.spot) sh.spot.intensity = 55 * moonI / 1.9 * fade;
    }
  };

  return world;
}

// ---------------------------------------------------------------------------
// Doors
// ---------------------------------------------------------------------------
class DoorObj {
  constructor(d, mats, extraColliders, root) {
    this.door = d;
    this.openT = d.open ? 1 : 0;
    this.jammed = false;
    const g = new THREE.Group();
    const along = d.orient === 'v';   // wall runs along z
    const side = d.southSide ? 1 : -1;
    let hingeX = d.x, hingeZ = d.z, leafDX = 0, leafDZ = 0, sx = 0.09, sz = 1.44;
    // hinge sits on one edge of the opening; leaf extends from the hinge
    // toward the opening centre whatever the styling side is
    if (along) { hingeZ = d.z - 0.72 * side; leafDZ = 0.72 * side; }
    else { hingeX = d.x - 0.72 * side; leafDX = 0.72 * side; sx = 1.44; sz = 0.09; }
    g.position.set(hingeX, 0, hingeZ);
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(sx, 2.2, sz), mats.door);
    leaf.position.set(leafDX, 1.1, leafDZ);
    leaf.receiveShadow = true;
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), mats.metal);
    const kx = along ? leafDX : (leafDX - 0.6 * side);
    const kz = along ? (leafDZ - 0.6 * side) : leafDZ;
    knob.position.set(kx, 1.0, kz);
    knob.position.x += along ? 0.08 : 0;
    knob.position.z += along ? 0 : 0.08;
    leaf.add(knob);
    g.add(leaf);
    root.add(g);   // the swinging group holds only the leaf
    this.group = g;
    this.leaf = leaf;
    this.swing = side * (along ? 1 : -1);
    // static frame: header + jambs live on root, never rotate with the leaf
    if (along) {
      const hd = new THREE.Mesh(new THREE.BoxGeometry(WALL_T, WALL_H - 2.25, 1.56), mats.wall);
      hd.position.set(d.x, (WALL_H + 2.25) / 2, d.z);
      root.add(hd);
      const j1 = new THREE.Mesh(new THREE.BoxGeometry(WALL_T, 2.25, 0.12), mats.wall);
      j1.position.set(d.x, 1.125, d.z + 0.78);
      const j2 = j1.clone(); j2.position.z = d.z - 0.78;
      root.add(j1); root.add(j2);
    } else {
      const hd = new THREE.Mesh(new THREE.BoxGeometry(1.56, WALL_H - 2.25, WALL_T), mats.wall);
      hd.position.set(d.x, (WALL_H + 2.25) / 2, d.z);
      root.add(hd);
      const j1 = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.25, WALL_T), mats.wall);
      j1.position.set(d.x + 0.78, 1.125, d.z);
      const j2 = j1.clone(); j2.position.x = d.x - 0.78;
      root.add(j1); root.add(j2);
    }
    this.staticColliders = [];
    this.collider = along
      ? { x1: d.x - 0.09, x2: d.x + 0.09, z1: d.z - 0.75, z2: d.z + 0.75, solid: true }
      : { x1: d.x - 0.75, x2: d.x + 0.75, z1: d.z - 0.09, z2: d.z + 0.09, solid: true };
  }

  isOpen() { return this.openT > 0.25; }
  get colliderActive() { return !(this.door.open || this.openT > 0.05); }

  openBy(src) {
    if (this.jammed) return false;
    this.door.open = true;
    return true;
  }
  close() { this.door.open = false; }

  use() {
    if (this.jammed) return { jammed: true };
    this.door.open = !this.door.open;
    return { open: this.door.open };
  }

  update(dt) {
    const target = this.door.open ? 1 : 0;
    const speed = 2.6;
    if (this.openT !== target) {
      const dir = Math.sign(target - this.openT);
      this.openT = Math.max(0, Math.min(1, this.openT + dir * dt * speed));
      const e = this.openT * this.openT * (3 - 2 * this.openT);
      this.group.rotation.y = this.swing * e * 1.5;   // ~86°: clears frame, never clips the wall
    }
  }

  label() {
    if (this.jammed) return 'Pull the cane out';
    return this.door.open ? 'Close door' : 'Open door';
  }
  pos() {
    return new THREE.Vector3(this.door.x, 1.15, this.door.z);
  }
}

export function disposeWorld(world) {
  world.root.traverse(o => {
    if (o.geometry) o.geometry.dispose();
  });
  for (const k of Object.keys(world.mats)) world.mats[k].dispose();
  world.skyMat.dispose();
  world.glassMat.dispose();
  disposeTextures();
}
