// Interactable pickups: batteries, food rations, top hats, the embedded cane.
import * as THREE from 'three';
import { mulberry32, hashString } from './map.js';

const HAT_GEO_CROWN = new THREE.CylinderGeometry(0.115, 0.125, 0.24, 10, 1);
const HAT_GEO_BRIM = new THREE.CylinderGeometry(0.19, 0.19, 0.02, 12, 1);
const BATT_GEO = new THREE.BoxGeometry(0.09, 0.18, 0.13);
const STRIPE_GEO = new THREE.BoxGeometry(0.095, 0.03, 0.135);
const FOOD_GEO = new THREE.BoxGeometry(0.22, 0.1, 0.15);
const CANE_GEO = new THREE.CylinderGeometry(0.028, 0.034, 1.05, 8);
const CANE_HEAD = new THREE.SphereGeometry(0.05, 8, 6);

class Pickup {
  constructor(kind, id, mesh, pos, label, fn) {
    this.kind = kind; this.id = id; this.mesh = mesh;
    this._pos = pos; this.label = label; this.fn = fn;
    this.used = false;
    this.r = 2.3;
  }
  pos() { return this.mesh ? this.mesh.getWorldPosition(new THREE.Vector3()) : this._pos.clone(); }
  use(player, game) {
    if (this.used) return false;
    this.used = true;
    if (this.mesh) this.mesh.visible = false;
    this.fn(player, game);
    return true;
  }
}

export function spawnPickups(scene, layout, world, furn, seed, found) {
  const rng = mulberry32(hashString('pick:' + seed));
  const set = new Set(found);
  const list = [];
  const mats = {
    hat: new THREE.MeshStandardMaterial({ color: 0x141418, roughness: 0.55, metalness: 0.05 }),
    batt: new THREE.MeshStandardMaterial({ color: 0x24262c, roughness: 0.4, metalness: 0.3 }),
    stripe: new THREE.MeshStandardMaterial({ color: 0x3d6b66, roughness: 0.4, metalness: 0.3 }),
    food: new THREE.MeshStandardMaterial({ color: 0x8a7d5a, roughness: 0.8 }),
    cane: new THREE.MeshStandardMaterial({ color: 0x17131a, roughness: 0.4, metalness: 0.15 })
  };

  const pick = arr => arr[Math.floor(rng() * arr.length)];

  // ---- batteries: choose 9 of the registered spots
  const batSpots = shuffle(rng, furn.batterySpots.slice());
  batSpots.slice(0, 9).forEach((s, i) => {
    const id = 'bat' + i;
    if (set.has(id)) return;
    const g = new THREE.Group();
    const b = new THREE.Mesh(BATT_GEO, mats.batt);
    const st = new THREE.Mesh(STRIPE_GEO, mats.stripe);
    st.position.y = 0.03;
    g.add(b); g.add(st);
    g.position.set(s.x + (rng() - 0.5) * 0.15, s.y + 0.1, s.z + (rng() - 0.5) * 0.15);
    g.rotation.y = rng() * Math.PI;
    scene.add(g);
    list.push(new Pickup('battery', id, g, g.position, 'Take battery',
      (p, game) => {
        game.player.battery = Math.min(100, game.player.battery + 45);
        game.log('Battery acquired. Something hums, but not here.');
      }));
  });

  // ---- food: cafeteria serving line is always stocked; 5 more elsewhere
  const cafSpots = furn.foodSpots.filter(s => s.caf);
  const otherFood = shuffle(rng, furn.foodSpots.filter(s => !s.caf));
  cafSpots.concat(otherFood.slice(0, 5)).forEach((s, i) => {
    const id = 'food' + i;
    if (set.has(id)) return;
    const m = new THREE.Mesh(FOOD_GEO, mats.food);
    m.position.set(s.x + (rng() - 0.5) * 0.2, s.y + 0.05, s.z + (rng() - 0.5) * 0.2);
    m.rotation.y = rng() * Math.PI;
    scene.add(m);
    list.push(new Pickup('food', id, m, m.position, 'Eat ration', (p, game) => {
      const dv = game.diff.foodValue;
      game.player.hunger = Math.min(100, game.player.hunger + dv);
      game.log('You eat. It settles your stomach.');
    }));
  });

  // ---- top hats: choose 2 of the registered spots
  const hatSpots = shuffle(rng, furn.hatSpots.slice());
  hatSpots.slice(0, 2).forEach((s, i) => {
    const id = 'hat' + i;
    if (set.has(id)) return;
    const g = new THREE.Group();
    const crown = new THREE.Mesh(HAT_GEO_CROWN, mats.hat);
    const brim = new THREE.Mesh(HAT_GEO_BRIM, mats.hat);
    crown.position.y = 0.13;
    g.add(crown); g.add(brim);
    g.position.set(s.x, s.y, s.z);
    let tilt = 0;
    if (s.kind === 'bed') { tilt = 1.35 }
    if (s.kind === 'desk') { tilt = 0.25 }
    g.rotation.z = tilt;
    g.rotation.y = rng() * Math.PI;
    scene.add(g);
    list.push(new Pickup('hat', id, g, g.position, 'Take the top hat', (p, game) => {
      if (!p.accessories.includes('hat')) p.accessories.push('hat');
      game.log('The hat still holds a shape. IT turns toward you.');
      game.onAccessory();
    }));
  });

  // ---- the cane, embedded in its door
  const caneDoor = world.doors.find(d => d.door === layout.caneDoor);
  if (caneDoor && !set.has('cane')) {
    const g = new THREE.Group();
    const stick = new THREE.Mesh(CANE_GEO, mats.cane);
    const head = new THREE.Mesh(CANE_HEAD, mats.cane);
    head.position.y = 0.53;
    stick.position.y = 0;
    g.add(stick); g.add(head);
    // embedded across the leaf face, slightly diagonal
    const ink = caneDoor.swing > 0 ? 1 : -1;
    g.position.y = 1.45;
    const along = caneDoor.door.orient === 'v';
    if (along) { g.position.x = 0.06 + ink * 0.02; g.rotation.z = 0.22 * ink; }
    else { g.position.z = 0.06 + ink * 0.02; g.rotation.x = 0.22 * ink; }
    g.rotation.z += along ? 0 : 0;
    if (!along) { g.rotation.z = 0; g.rotation.x = 0.2 * ink; } else { g.rotation.x = 0.06; }
    caneDoor.leaf.add(g);
    caneDoor.jammed = true;
    const cane = new Pickup('cane', 'cane', g, null, 'Pull the cane out', (p, game) => {
      caneDoor.jammed = false;
      if (!p.accessories.includes('cane')) p.accessories.push('cane');
      game.log('The door breathes open once the cane is free.');
      game.onAccessory();
    });
    cane.pos = () => {
      const v = new THREE.Vector3();
      g.getWorldPosition(v);
      return v;
    };
    list.push(cane);
  }

  return list;
}

function shuffle(rng, arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const t = arr[i]; arr[i] = arr[j]; arr[j] = t;
  }
  return arr;
}
