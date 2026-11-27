// IT - patrols the building permanently; visibility manifests only while the
// player's headcam is hot (accessory + stamina). Ported from the CLAUDE build:
// states roaming / returning / searching / investigating / pursuing, with the
// 10-minute ping feeding IT the player's position every frame while it runs.
import * as THREE from 'three';
import { roomAt } from './world/map.js';

const SPEEDS = { roaming: 1.5, returning: 1.8, searching: 1.9, investigating: 2.6 };
const LOOK_HIDE_DIST = 16;   // if you stare straight at it from this far, it hides
const PURSUE_SEE_DIST = 14;
const PURSUE_REPATH = 0.4;

export class Entity {
  constructor(scene, layout, navGrid, diff) {
    this.scene = scene;
    this.layout = layout;
    this.nav = navGrid;
    this.diff = diff;
    this.home = new THREE.Vector3(layout.itHome.x, 0, layout.itHome.z);
    this.pos = this.home.clone();
    this.state = 'roaming';
    this.wait = 3;                // start resting at the psych ward like the reference
    this.rested = true;
    this.lastKnown = null;        // last believed player position (continuously fed during pings)
    this.path = null;
    this.pathI = 0;
    this.mT = 0;                  // consecutive eligible time before it manifests visibly
    this.hideT = 0;               // forced-invisible counter (stared at / capture recovery)
    this.cool = 0;                // blocks pursuing right after a capture
    this.seenT = 0;               // seconds lost sight while pursuing
    this.rep = 0;                 // pursue/ping repath timer
    this.stateT = 0;
    this.searchQueue = [];
    this.idleStopT = undefined;
    this.returnT = undefined;
    this.target = null;
    this.vis = false;
    this.facing = 0;
    this.walkPhase = 0;
    this.buildModel();
    this.group.position.set(this.pos.x, 0, this.pos.z);
    this.group.visible = false;
  }

  buildModel() {
    const g = new THREE.Group();
    const suit = new THREE.MeshStandardMaterial({ color: 0x101014, roughness: 0.88, metalness: 0.05 });
    const skin = new THREE.MeshStandardMaterial({ color: 0xcfc8bb, roughness: 0.9 });
    const hatM = new THREE.MeshStandardMaterial({ color: 0x0a0a0e, roughness: 0.5, metalness: 0.1 });

    const body = new THREE.Group();
    g.add(body);

    for (const sx of [-0.09, 0.09]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.04, 1.5, 6), suit);
      leg.position.set(sx, 0.75, 0);
      body.add(leg);
    }
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.19, 0.95, 7), suit);
    torso.position.y = 1.85;
    body.add(torso);
    const shoulders = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.19, 0.1, 7), suit);
    shoulders.position.y = 2.28; shoulders.scale.z = 0.7;
    body.add(shoulders);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.24, 6), skin);
    neck.position.y = 2.42;
    body.add(neck);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 7), skin);
    head.scale.set(0.85, 1.25, 0.9);
    head.position.y = 2.6;
    body.add(head);
    for (const ex of [-0.04, 0.04]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.016, 5, 4), new THREE.MeshBasicMaterial({ color: 0x050505 }));
      eye.position.set(ex, 0.02, 0.095);
      head.add(eye);
    }
    // top hat
    const hatG = new THREE.Group();
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.115, 0.3, 10), hatM);
    crown.position.y = 0.15;
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.175, 0.175, 0.02, 12), hatM);
    brim.position.y = -0.01;
    hatG.add(crown); hatG.add(brim);
    hatG.position.y = 2.76;
    hatG.rotation.z = 0.06;
    body.add(hatG);
    // arms
    const armL = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.028, 0.95, 6), suit);
    armL.position.set(-0.24, 1.88, 0); armL.rotation.z = 0.12;
    body.add(armL);
    const armR = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.028, 0.95, 6), suit);
    armR.position.set(0.24, 1.9, 0.02); armR.rotation.z = -0.35; armR.rotation.x = 0.25;
    body.add(armR);
    // cane in the right hand
    const cane = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.02, 1.15, 6), hatM);
    cane.position.set(0.32, 1.35, 0.16);
    cane.rotation.z = 0.12;
    body.add(cane);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.03, 6, 5), hatM);
    tip.position.set(0.30, 1.93, 0.15);
    body.add(tip);

    body.traverse(o => { if (o.isMesh) o.castShadow = true; });

    this.body = body;
    this.group = g;
    this.scene.add(g);
  }

  // ----------------------------------------------------------------- helpers
  get active() { return true; }   // IT always roams the building (reference mechanics)

  setVisible(v) {
    this.vis = v;
    this.group.visible = v;
  }

  // kept for callers (pause transitions, dawn grace); hides without cooldown spam
  vanish() {
    this.setVisible(false);
    this.mT = 0;
    this.path = null;
    return true;
  }

  room() { return roomAt(this.pos.x, this.pos.z); }

  // CLAUDE rule: an accessory plus stamina >= 70. Reading the difficulty
  // manifestChance row is no longer the trigger, but COOLDOWN rows still
  // define recovery timing after a capture.
  eligibleFor(player) {
    return player.accessories.length > 0 && player.stamina >= 70;
  }

  pickRoam() {
    const room = this.layout.rooms[Math.floor(Math.random() * this.layout.rooms.length)];
    const cx = room.x1 + 1.2 + Math.random() * Math.max(1, (room.x2 - room.x1 - 2.4));
    const cz = room.z1 + 1.2 + Math.random() * Math.max(1, (room.z2 - room.z1 - 2.4));
    this.target = { x: cx, z: cz };
    this.path = this.nav.path(this.pos.x, this.pos.z, cx, cz);
    this.pathI = 0;
  }

  goTo(x, z) {
    this.target = { x, z };
    this.path = this.nav.path(this.pos.x, this.pos.z, x, z);
    this.pathI = 0;
  }

  goLast() {
    if (!this.lastKnown) return;
    this.goTo(this.lastKnown.x, this.lastKnown.z);
  }

  // kept for external callers that existed before the port; the ping no longer
  // teleports IT, it just hands over the freshest position every frame below.
  onTrackEventStart(player) {
    this.lastKnown = player.pos.clone();
  }

  onTrackEventEnd(player) {
    this.lastKnown = player.pos.clone();
    if (this.state !== 'pursuing') {
      this.state = 'investigating';
      this.stateT = 0;
      this.idleStopT = undefined;
      this.goLast();
    }
  }

  startSearch() {
    const rooms = this.layout.rooms.filter(r => !r.corridor)
      .map(r => ({ r, d: Math.hypot((r.x1 + r.x2) / 2 - this.pos.x, (r.z1 + r.z2) / 2 - this.pos.z) }))
      .sort((a, b) => a.d - b.d)
      .slice(0, 5);
    this.searchQueue = [...new Set(rooms.map(o => o.r.id))].slice(0, 4);
    this.searchQueue = this.searchQueue.filter(id => id !== (this.room() && this.room().id));
    if (!this.searchQueue.length) {
      this.state = 'returning';
      this.returnT = undefined;
      return;
    }
    this.state = 'searching';
    this.stateT = 0;
    this.nextSearchStop();
  }

  nextSearchStop() {
    const id = this.searchQueue.shift();
    if (id == null) {
      this.state = 'returning';
      this.returnT = undefined;
      return;
    }
    const room = this.layout.rooms.find(r => r.id === id);
    const cx = room.x1 + 1.2 + Math.random() * Math.max(1, (room.x2 - room.x1 - 2.4));
    const cz = room.z1 + 1.2 + Math.random() * Math.max(1, (room.z2 - room.z1 - 2.4));
    this.target = { x: cx, z: cz };
    this.path = this.nav.path(this.pos.x, this.pos.z, cx, cz);
    this.pathI = 0;
    this.idleStopT = 2.2 + Math.random() * 2.6;
  }

  update(dt, player, world, game) {
    this.stateT += dt;
    const can = this.eligibleFor(player);
    this.mT = can ? this.mT + dt : 0;
    this.hideT = Math.max(0, this.hideT - dt);
    this.cool = Math.max(0, this.cool - dt);
    this.rep = Math.max(0, this.rep - dt);
    if (this.idleStopT !== undefined) this.idleStopT -= dt;

    const dist = Math.hypot(this.pos.x - player.pos.x, this.pos.z - player.pos.z);
    const los = this.nav.los(this.pos.x, this.pos.z, player.pos.x, player.pos.z, id => {
      const doorObj = world.doorById(id);
      return doorObj ? doorObj.door.open : true;
    });
    const sees = los && player.seesPoint(this.pos.x, this.pos.z);
    const visibleNow = can && this.mT > 1.5 && this.hideT <= 0;

    // ---------------- visibility + being watched -----------------------------
    if (visibleNow && sees && dist > LOOK_HIDE_DIST) {
      this.hideT = 10;   // it does not like being watched from afar
      if (this.state === 'pursuing') {
        this.state = 'investigating';
        this.stateT = 0;
        this.idleStopT = undefined;
        this.goLast();
      }
      return;            // brief frame-out like the reference hide
    }
    this.setVisible(visibleNow);

    // ---------------- southbound channel: the tracking ping ------------------
    // While the 5 s event runs, IT's position feed updates EVERY FRAME and it
    // drops whatever it does to investigate the source (reference: goLast()).
    if (game.pingT > 0 && this.state !== 'pursuing') {
      this.lastKnown = player.pos.clone();
      if (this.state !== 'investigating' || this.rep <= 0) {
        this.rep = 0.5;
        this.state = 'investigating';
        this.stateT = 0;
        this.idleStopT = undefined;
        this.goLast();
      }
    }

    // ---------------- pursue entry ------------------------------------------
    if (visibleNow && sees && dist < PURSUE_SEE_DIST && this.cool <= 0 && this.state !== 'pursuing') {
      this.state = 'pursuing';
      this.stateT = 0;
      this.seenT = 0;
      this.rep = 0;
      this.lastKnown = player.pos.clone();
      game.log('IT has seen you.');
    }
    if (!can && this.state === 'pursuing') {   // eligibility lost mid-chase
      this.state = 'investigating';
      this.stateT = 0;
      this.idleStopT = undefined;
      this.goLast();
    }

    // ---------------- per-state behaviour -----------------------------------
    if (this.state === 'pursuing') {
      if (sees) {
        this.lastKnown = player.pos.clone();
        this.seenT = 0;
        if (this.rep <= 0) {
          this.rep = PURSUE_REPATH;
          this.goTo(player.pos.x, player.pos.z);
        }
        if (dist < 1.4 && this.cool <= 0) {
          if (game.capture()) {
            // post-capture recovery pocket (reference numbers)
            this.cool = 15;
            this.hideT = 15;
            this.state = 'returning';
            this.returnT = undefined;
            this.stateT = 0;
            this.lastKnown = null;
            this.path = null;
            this.idleStopT = undefined;
            return;
          }
        }
      } else {
        this.seenT += dt;
        if (this.seenT > 4) {
          this.state = 'investigating';
          this.stateT = 0;
          this.idleStopT = undefined;
          this.goLast();
        }
      }
      if (this.state === 'pursuing') this.followPath(dt, this.diff.itPursueSpeed, player, world);
    } else {
      switch (this.state) {
        case 'roaming': {
          if (this.wait > 0) { this.wait -= dt; this.swayIdle(); break; }
          this.followPath(dt, SPEEDS.roaming, player, world);
          if (!this.path || this.pathI >= this.path.length) {
            if (!this.rested) {              // reference: pause between rooms, longer at the psych ward
              this.rested = true;
              this.wait = this.room() && this.room().id === 'psych' ? 10 + Math.random() * 10 : 2 + Math.random() * 3;
            } else {
              this.rested = false;
              this.stateT = 0;
              this.pickRoam();
            }
          }
          break;
        }
        case 'investigating': {
          this.followPath(dt, SPEEDS.investigating, player, world);
          if ((!this.path || this.pathI >= this.path.length) && this.stateT > 1.5) {
            // investigate -> up to 3 further probes like the reference sN counter
            this.startSearch();
          }
          break;
        }
        case 'searching': {
          this.followPath(dt, SPEEDS.searching, player, world);
          if (!this.path || this.pathI >= this.path.length) {
            if (this.idleStopT === undefined || this.idleStopT <= 0) {
              this.idleStopT = undefined;
              this.nextSearchStop();
            } else this.swayIdle();
          }
          break;
        }
        case 'returning': {
          if (this.returnT === undefined) {
            this.returnT = 0;
            this.goTo(this.home.x, this.home.z);
          }
          this.returnT += dt;
          this.followPath(dt, SPEEDS.returning, player, world);
          if (!this.path || this.pathI >= this.path.length || this.returnT > 90) {
            this.returnT = undefined;
            this.state = 'roaming';
            this.stateT = 0;
            this.pos.set(this.home.x, 0, this.home.z);
            this.wait = 10 + Math.random() * 10;   // rests at home like the reference
            this.path = null;
          }
          break;
        }
        default:
          this.state = 'roaming';
          break;
      }
    }

    // keep the rendered figure exactly on the logical position
    this.group.position.set(this.pos.x, 0, this.pos.z);
  }

  followPath(dt, speed, player, world) {
    if (!this.path || this.pathI >= this.path.length) return;
    const wp = this.path[this.pathI];
    let dx = wp.x - this.pos.x, dz = wp.z - this.pos.z;
    let dd = Math.hypot(dx, dz);
    if (dd < 0.35) { this.pathI++; return; }
    const did = this.nav.doorByCell.get(wp.i);
    if (did !== undefined) {
      const doorObj = world.doorById(did);
      if (doorObj && !doorObj.door.open && !doorObj.jammed && dd < 2.4) doorObj.openBy('it');
    }
    dx /= dd; dz /= dd;
    this.pos.x += dx * speed * dt;
    this.pos.z += dz * speed * dt;
    this.faceToward(this.pos.x + dx, this.pos.z + dz, dt, 9);
    this.walkPhase += dt * speed * 2.0;
    this.body.position.y = Math.abs(Math.sin(this.walkPhase)) * 0.05;
    this.body.rotation.x = this.state === 'pursuing' ? 0.16 : 0.05;
  }

  swayIdle() {
    this.body.position.y = 0;
    this.body.rotation.x = 0;
  }

  faceToward(x, z, dt, rate) {
    const want = Math.atan2(x - this.pos.x, z - this.pos.z);
    let d = want - this.facing;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    this.facing += clamp(d, -rate * dt, rate * dt);
    this.group.rotation.y = this.facing;
  }
}

function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
