// Room furniture & prop placement. All furniture is instanced boxes/cylinders
// for a low-poly PS3-era look with very few draw calls.
import * as THREE from 'three';
import { mulberry32 } from './map.js';

const BOX = new THREE.BoxGeometry(1, 1, 1);

export function buildFurniture(scene, layout, mats, world) {
  const rng = mulberry32(2163 ^ 0);
  const colliders = [];
  const beds = [];
  const hatSpots = [];
  const foodSpots = [];
  const batterySpots = [];

  const insts = new Map(); // mat -> array of Matrix4
  function pushBox(mat, cx, cy, cz, sx, sy, sz, ry = 0, opts = {}) {
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0));
    m.compose(new THREE.Vector3(cx, cy, cz), q, new THREE.Vector3(sx, sy, sz));
    if (!insts.has(mat)) insts.set(mat, []);
    insts.get(mat).push(m);
    if (opts.collide !== false) {
      // AABB of the rotated box
      const ex = Math.abs(Math.cos(ry)) * sx + Math.abs(Math.sin(ry)) * sz;
      const ez = Math.abs(Math.cos(ry)) * sz + Math.abs(Math.sin(ry)) * sx;
      colliders.push({
        x1: cx - ex / 2, x2: cx + ex / 2, z1: cz - ez / 2, z2: cz + ez / 2,
        solid: true, opaque: !!opts.opaque
      });
    }
  }
  function barrel(cx, cz, r = 0.45, h = 0.95, opts = {}) {
    pushBox(mats.metal, cx, h / 2, cz, r * 2, h, r * 2, 0, opts);
  }

  function bed(x, z, ry, opts = {}) {
    const w = 0.95, l = 2.0;
    pushBox(mats.metal, x, 0.28, z, w + 0.06, 0.25, l, ry, opts);       // frame
    pushBox(mats.fabric, x, 0.48, z, w, 0.16, l - 0.08, ry, opts);      // mattress
    const fov = [Math.cos(ry), Math.sin(ry)];
    pushBox(mats.fabric, x - fov[0] * 0.78, 0.58, z - fov[1] * 0.78, w - 0.2, 0.09, 0.42, ry, { collide: false });
    beds.push({ x, z, ry });
  }

  function shelf(x, z, sx, sz, h = 2.15) {
    pushBox(mats.metal, x, h / 4, z, sx, h / 2, sz);
    pushBox(mats.metal, x, h * 0.75, z, sx, h / 2, sz, 0, { collide: false });
    pushBox(mats.wood, x, h * 0.5, z, sx, 0.06, sz, 0, { collide: false });
  }

  function desk(x, z, sx, sz, ry = 0) {
    pushBox(mats.wood, x, 0.38, z, sx, 0.75, sz, ry);
    pushBox(mats.metal, x + Math.sin(ry) * 0.28, 0.9, z - Math.cos(ry) * 0.28, 0.7, 0.5, 0.12, ry, { collide: false }); // monitor
  }

  function chair(x, z, ry = 0) {
    pushBox(mats.wood, x, 0.42, z, 0.42, 0.08, 0.42, ry, { collide: false });
    pushBox(mats.wood, x - Math.sin(ry) * 0.2, 0.21, z - Math.cos(ry) * 0.2, 0.36, 0.42, 0.06, ry, { collide: false });
  }

  function locker(x, z, ry = 0) {
    pushBox(mats.metal, x, 0.95, z, 0.45, 1.9, 0.55, ry, { opaque: true });
  }

  function cabinet(x, z, ry = 0) {
    pushBox(mats.metal, x, 0.55, z, 1.1, 1.1, 0.5, ry, { opaque: true });
  }

  function coatRack(x, z) {
    pushBox(mats.wood, x, 0.9, z, 0.09, 1.8, 0.09);
    pushBox(mats.wood, x, 1.0, z, 0.5, 0.06, 0.5, 0, { collide: false });
  }

  function sofa(x, z, ry, len = 2.6) {
    pushBox(mats.cushion, x, 0.35, z, len, 0.55, 0.85, ry);
    pushBox(mats.cushion, x - Math.sin(ry) * 0.32, 0.72, z - Math.cos(ry) * 0.32, len, 0.75, 0.22, ry, { collide: false });
  }

  function table(x, z, sx, sz) {
    pushBox(mats.wood, x, 0.4, z, sx, 0.07, sz);
    pushBox(mats.metal, x - sx / 2 + 0.12, 0.2, z - sz / 2 + 0.12, 0.1, 0.4, 0.1, 0, { collide: false });
    pushBox(mats.metal, x + sx / 2 - 0.12, 0.2, z - sz / 2 + 0.12, 0.1, 0.4, 0.1, 0, { collide: false });
    pushBox(mats.metal, x - sx / 2 + 0.12, 0.2, z + sz / 2 - 0.12, 0.1, 0.4, 0.1, 0, { collide: false });
    pushBox(mats.metal, x + sx / 2 - 0.12, 0.2, z + sz / 2 - 0.12, 0.1, 0.4, 0.1, 0, { collide: false });
  }

  function crate(x, z, s = 0.6, sy = 0.5, ry = 0) {
    pushBox(mats.wood, x, sy / 2, z, s, sy, s, ry);
  }

  function debris(x, z, ry = 0) {
    pushBox(mats.wood, x, 0.12, z, 0.7, 0.24, 0.55, ry);
  }

  const R = id => layout.rooms.find(r => r.id === id);

  // ------------------------------------------------------------- STORAGE
  {
    for (const z of [4.6, 7.6, 10.6, 13.6, 16.6, 19.6]) shelf(4.3, z, 3.4, 1.1);
    for (const z of [6.0, 9.0, 12.0]) crate(7.6, z, 0.65, 0.55 + rng() * 0.2, rng() * 0.4);
    crate(7.2, 20, 0.7, 0.7); crate(7.2, 20.8, 0.6, 0.6, 0.5); crate(7.2, 20.4, 0.55, 0.55, 0.2);
    batterySpots.push({ x: 4.3, y: 1.2, z: 13.6 });
    batterySpots.push({ x: 7.2, y: 0.78, z: 20.6 });
  }

  // ------------------------------------------------------------- WASHROOM
  {
    for (let i = 0; i < 4; i++) pushBox(mats.metal, 2.9, 0.45, 29.5 + i * 1.6, 0.6, 0.9, 0.5);
    for (let i = 0; i < 4; i++) pushBox(mats.dark, 2.6, 1.55, 29.5 + i * 1.6, 0.06, 1.1, 0.44, 0, { collide: false });
    for (let i = 0; i < 3; i++) pushBox(mats.metal, 9.35, 1.1, 30.5 + i * 3.4, 1.9, 2.2, 0.1, 0, { opaque: true, collide: false });
    for (let i = 0; i < 3; i++) pushBox(mats.metal, 9.0, 0.55, 30.5 + i * 3.4 + 1.0, 1.2, 1.1, 0.5, 0, { opaque: false });
    batterySpots.push({ x: 2.9, y: 0.98, z: 31.9 });
  }

  // ------------------------------------------------------------- UTILITY
  {
    barrel(5.4, 54.4); barrel(4.4, 56.0); barrel(7.5, 61.0, 0.5, 1.1);
    crate(3.6, 71.5, 0.8, 0.9); crate(4.6, 72.0, 0.7, 0.8, 0.3);
    batterySpots.push({ x: 5.4, y: 0.99, z: 54.4 });
  }

  // ------------------------------------------------------------- WEST HALL
  {
    debris(11.2, 22, 0.4); crate(12.8, 47.0, 0.6, 0.55, 0.2); chair(11.0, 68, 2.2);
    debris(12.6, 71.4, 1.1);
  }

  // ------------------------------------------------------------- RECORDS
  {
    for (const z of [3.9, 6.3, 8.7, 11.1]) shelf(23, z, 14, 1.2);
    for (const z of [14.2, 16.6, 19.0, 21.4]) shelf(23, z, 14, 1.2);
    shelf(23, 24.4, 14, 1.2, 1.8);
    cabinet(16.2, 26.8);
    batterySpots.push({ x: 23, y: 1.1, z: 16.6 });
  }

  // ------------------------------------------------------------- OFFICES
  {
    desk(35, 5.2, 1.7, 0.9); desk(38.2, 5.2, 1.7, 0.9); chair(35, 6.4); chair(38.2, 6.4);
    desk(44.5, 5.2, 1.7, 0.9); chair(44.5, 6.4);
    desk(35, 10.2, 1.7, 0.9); chair(35, 11.4); desk(38.2, 10.2, 1.7, 0.9);
    desk(44.5, 10.2, 1.7, 0.9); chair(44.5, 11.4);
    cabinet(46.6, 18.0); cabinet(46.6, 19.3); locker(46.6, 21.0);
    coatRack(33.2, 25.0);
    batterySpots.push({ x: 38.2, y: 0.78, z: 5.2 });
    batterySpots.push({ x: 46.6, y: 1.2, z: 18.0 });
  }

  // ------------------------------------------------------------- SECURITY
  {
    desk(21.5, 40.0, 1.9, 0.95); chair(21.5, 41.5);
    desk(24.8, 40.0, 1.9, 0.95); chair(24.8, 41.5);
    // monitor wall + console bench (the CCTV feeds are viewed here)
    pushBox(mats.dark, 18.5, 1.9, 32.9, 3.2, 1.3, 0.18, 0, { collide: false });
    pushBox(mats.dark, 18.5, 0.42, 33.15, 2.6, 0.84, 0.55, 0, { collide: true });   // console bench
    chair(20.4, 34.3, Math.PI); chair(17.0, 34.3, Math.PI);
    const screenMat = new THREE.MeshBasicMaterial({ color: 0x0c1216 });
    const dotMat = new THREE.MeshBasicMaterial({ color: 0x932222 });
    for (let i = 0; i < 8; i++) {
      const cx = 17.35 + (i % 4) * 0.78, cy = i < 4 ? 2.14 : 1.62;
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 0.44), screenMat);
      scr.position.set(cx, cy, 32.995 + (i < 4 ? 0.004 : 0));
      scene.add(scr);
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 4), dotMat);
      dot.position.set(cx + 0.26, cy + 0.16, 33.0 + (i < 4 ? 0.004 : 0));
      scene.add(dot);
    }
    cabinet(32.6, 34.4); cabinet(32.6, 35.7);
    coatRack(16.2, 33.2);
    batterySpots.push({ x: 23.2, y: 0.78, z: 40.0 });
    hatSpots.push({ x: 16.2, y: 1.68, z: 33.2, kind: 'rack' });
    foodSpots.push({ x: 22.0, y: 0.78, z: 40.0 });
  }

  // ------------------------------------------------------------- MEETING
  {
    table(40.5, 42.0, 6.4, 1.5);
    chair(38.5, 41.2, 0); chair(40.5, 41.2, 0); chair(42.5, 41.2, 0);
    chair(38.5, 42.8, Math.PI); chair(40.5, 42.8, Math.PI); chair(42.5, 42.8, Math.PI);
    chair(37.2, 42.0, Math.PI / 2); chair(43.8, 42.0, -Math.PI / 2);
    cabinet(46.6, 34.6);
    batterySpots.push({ x: 40.5, y: 0.78, z: 42.0 });
  }

  // ------------------------------------------------------------- RECEPTION
  {
    pushBox(mats.wood, 20.0, 0.55, 57.6, 6.0, 1.1, 0.85);           // reception desk
    pushBox(mats.dark, 20.0, 1.18, 57.2, 4.6, 0.4, 0.1, 0, { collide: false });
    chair(17.4, 58.6); chair(22.6, 58.6);
    coatRack(15.4, 58.0);
    hatSpots.push({ x: 20.0, y: 1.22, z: 57.4, kind: 'desk' });
    sofa(30.0, 62.0, -Math.PI / 2); sofa(30.0, 66.5, -Math.PI / 2);
    table(28.4, 64.2, 1.0, 1.6);
    crate(15.0, 71.0, 0.7, 0.65, 0.2); crate(16.0, 71.6, 0.6, 0.6);
    foodSpots.push({ x: 20.6, y: 1.22, z: 57.8 });
    batterySpots.push({ x: 15.4, y: 1.68, z: 58.0 });
  }

  // ------------------------------------------------------------- LOUNGE
  {
    sofa(36.6, 61.5, Math.PI / 2); sofa(43.0, 61.5, -Math.PI / 2);
    table(39.8, 62.0, 1.6, 1.0);
    pushBox(mats.wood, 44.0, 0.25, 72.6, 1.9, 0.5, 0.6);           // TV stand
    pushBox(mats.dark, 44.0, 0.82, 72.75, 1.5, 0.9, 0.16, 0, { collide: false }); // dead TV
    pushBox(mats.metal, 46.3, 0.95, 57.4, 1.0, 1.9, 0.7, 0, { opaque: true });   // vending
    debris(35.4, 70.6, 0.6);
    coatRack(47.0, 72.6);
    foodSpots.push({ x: 39.8, y: 0.48, z: 62.0 });
    batterySpots.push({ x: 44.0, y: 0.58, z: 72.6 });
    hatSpots.push({ x: 47.0, y: 1.68, z: 72.6, kind: 'rack' });
  }

  // ------------------------------------------------------------- MAIN HALL
  {
    chair(51.2, 8.0, 1.2); debris(52.8, 5.0, 0.9); crate(53.0, 70.5, 0.6, 0.6);
    debris(49.6, 34.0, 0.3); chair(54.6, 46.0, -1.4);
  }

  // ------------------------------------------------------------- CROSS HALLS
  {
    debris(17.0, 31.4, 0.5); debris(60.5, 28.7, 1.2); chair(75.0, 31.3, 2.6);
    debris(20.0, 55.3, 0.8); debris(55.0, 52.8, 0.2); chair(69.0, 55.2, 1.9);
    crate(91.2, 6.0, 0.55, 0.5, 0.4); chair(92.6, 55.0, -0.9); debris(91.4, 68.0, 0.4);
  }

  // ------------------------------------------------------------- MEDICAL BAY
  {
    bed(60.5, 23.0, 0); bed(70.5, 23.0, 0);
    cabinet(72.8, 8.0); cabinet(72.8, 9.4);
    desk(58.0, 4.0, 1.8, 0.9); chair(58.0, 5.2);
    pushBox(mats.metal, 66.0, 0.75, 14.0, 2.0, 0.85, 0.75);        // gurney
    pushBox(mats.metal, 62.0, 0.85, 14.0, 0.95, 1.7, 0.95, 0, { opaque: true }); // screen
    batterySpots.push({ x: 72.8, y: 1.2, z: 8.0 });
    foodSpots.push({ x: 58.6, y: 0.78, z: 4.0 });
  }

  // ------------------------------------------------------------- EXAMINATION
  {
    table(82.0, 16.0, 2.2, 1.1);
    chair(83.6, 16.0, -Math.PI / 2);
    cabinet(78.0, 4.0); cabinet(79.6, 4.0);
    pushBox(mats.metal, 75.2, 0.75, 24.5, 1.9, 1.5, 0.4, 0, { opaque: true });
    batterySpots.push({ x: 78.0, y: 1.2, z: 4.0 });
  }

  // ------------------------------------------------------------- DORMITORY A
  {
    bed(58.5, 34.6, Math.PI); bed(62.0, 34.6, Math.PI); bed(69.0, 34.6, Math.PI);
    bed(58.5, 44.6, 0); bed(62.0, 44.6, 0); bed(65.5, 44.6, 0); bed(69.0, 44.6, 0);
    locker(56.9, 42.8); locker(56.9, 44.1); locker(56.9, 45.4);
    table(64.2, 39.5, 1.2, 2.4);
    pushBox(mats.metal, 70.6, 0.3, 39.5, 0.4, 0.6, 2.6);           // bench
    hatSpots.push({ x: 62.0, y: 0.62, z: 34.6, kind: 'bed' });
    foodSpots.push({ x: 64.2, y: 0.48, z: 40.6 });
    batterySpots.push({ x: 56.9, y: 2.0, z: 42.8 });
  }

  // ------------------------------------------------------------- DORMITORY B
  {
    bed(74.5, 34.6, Math.PI); bed(78.0, 34.6, Math.PI); bed(81.5, 34.6, Math.PI); bed(85.0, 34.6, Math.PI);
    bed(74.5, 44.6, 0); bed(78.0, 44.6, 0); bed(81.5, 44.6, 0); bed(85.0, 44.6, 0);
    locker(89.1, 34.8); locker(89.1, 36.1);
    pushBox(mats.metal, 81.0, 0.3, 39.5, 0.4, 0.6, 2.4);
    hatSpots.push({ x: 78.0, y: 0.62, z: 34.6, kind: 'bed' });
    hatSpots.push({ x: 89.1, y: 2.0, z: 34.8, kind: 'locker' });
    foodSpots.push({ x: 74.5, y: 0.62, z: 44.6 });
  }

  // ------------------------------------------------------------- CAFETERIA
  {
    for (const tx of [61.5, 68.0]) {
      table(tx, 60.8, 5.4, 1.15);
      table(tx, 66.4, 5.4, 1.15);
      for (const dx of [-1.6, 0, 1.6]) { chair(tx + dx, 59.9); chair(tx + dx, 67.3, Math.PI); }
    }
    pushBox(mats.metal, 59.9, 0.5, 69.0, 0.9, 1.0, 5.6);          // serving counter
    pushBox(mats.metal, 57.6, 0.95, 58.6, 0.8, 1.9, 0.9, 0, { opaque: true });  // fridge
    shelf(74.6, 70.0, 0.8, 3.4, 1.9);                            // tray shelf
    debris(63.0, 72.4, 0.7);
    for (let i = 0; i < 3; i++) foodSpots.push({ x: 59.9 + (i - 1) * 1.4, y: 1.08, z: 69.0 + (i % 2) * 1.6, caf: true });
    for (let i = 0; i < 2; i++) foodSpots.push({ x: 61.5 + i * 6.5, y: 0.48, z: 60.8, caf: true });
    foodSpots.push({ x: 68.0, y: 0.48, z: 66.4, caf: true });
    batterySpots.push({ x: 74.6, y: 1.0, z: 70.8 });
  }

  // ------------------------------------------------------------- PSYCH WARD
  {
    bed(77.8, 57.7, Math.PI); bed(80.0, 57.7, Math.PI);
    bed(86.8, 57.7, Math.PI); bed(88.6, 57.7, Math.PI);
    for (const bx of [79.0, 87.7]) {
      pushBox(mats.metal, bx, 0.85, 58.6, 0.12, 1.7, 2.4, 0, { collide: false });  // partitions
    }
    desk(88.2, 61.5, 1.7, 0.85, -Math.PI / 2); chair(87.2, 61.5, -Math.PI / 2);
    pushBox(mats.metal, 77.0, 1.15, 68.0, 1.7, 2.3, 0.6, 0, { opaque: true }); // med cabinet
    debris(84.5, 71.5, 1.1); chair(80.5, 70.0, 2.3);
    hatSpots.push({ x: 80.0, y: 0.62, z: 57.7, kind: 'bed' });
    hatSpots.push({ x: 88.2, y: 0.85, z: 61.2, kind: 'desk' });
    batterySpots.push({ x: 77.0, y: 1.4, z: 68.0 });
  }

  // ------------------------------------------------------------- SUPPLY
  {
    for (const z of [5.0, 8.5, 12.0, 15.5, 19.0]) shelf(99.2, z, 4.6, 1.4);
    crate(95.8, 23.5, 0.75, 0.7); crate(97.0, 23.9, 0.65, 0.6, 0.4);
    batterySpots.push({ x: 99.2, y: 1.15, z: 12.0 });
  }

  // ------------------------------------------------------------- ARCHIVE
  {
    for (const z of [27.8, 30.2, 32.6, 35.0, 41.2, 43.6, 46.0]) shelf(98.0, z, 5.0, 1.1);
    for (const z of [38.2]) shelf(98.0, z, 5.0, 1.1, 2.4);
    crate(101.0, 48.6, 0.6, 0.6);
    batterySpots.push({ x: 98.0, y: 1.1, z: 30.2 });
  }

  // ------------------------------------------------------------- MAINTENANCE
  {
    pushBox(mats.wood, 98.0, 0.45, 51.3, 5.0, 0.9, 0.8);          // workbench
    barrel(100.4, 71.8); barrel(99.2, 73.0, 0.5, 1.05);
    shelf(94.9, 66.0, 1.3, 3.4, 2.0);
    crate(96.4, 57.0, 0.7, 0.6, 0.3);
    batterySpots.push({ x: 98.0, y: 0.92, z: 51.3 });
  }

  // --------------------------------------------------------- build instances
  for (const [mat, list] of insts) {
    const im = new THREE.InstancedMesh(BOX, mat, list.length);
    for (let i = 0; i < list.length; i++) im.setMatrixAt(i, list[i]);
    im.castShadow = true;
    im.receiveShadow = true;
    im.instanceMatrix.needsUpdate = true;
    scene.add(im);
  }

  layout.beds = beds;

  return { colliders, beds, hatSpots, foodSpots, batterySpots };
}
