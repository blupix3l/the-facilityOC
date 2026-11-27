// THE FACILITY - game bootstrap & loop.
import * as THREE from 'three';
import { Input } from './core/input.js';
import {
  DIFFICULTIES, GAME_MINUTES, SECONDS_PER_GAME_MINUTE,
  TRACK_EVENT_INTERVAL, TRACK_EVENT_SECONDS, readSave, writeSave, clearSave
} from './core/state.js';
import { buildLayout, roomAt } from './world/map.js';
import { buildWorld, disposeWorld } from './world/build.js';
import { buildFurniture } from './world/furniture.js';
import { spawnPickups } from './world/pickups.js';
import { Player } from './player.js';
import { Entity } from './entity.js';
import { NavGrid } from './nav.js';
import { Minimap } from './minimap.js';
import { HUD } from './hud.js';
import { PostFX } from './postfx.js';
import { UI } from './ui.js';

class Game {
  constructor() {
    this.canvas = document.getElementById('game');
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: false, powerPreference: 'high-performance' });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.NoToneMapping;

    this.scene = new THREE.Scene();
    this.fog = new THREE.FogExp2(0x05070b, 0.052);
    this.scene.fog = this.fog;
    this.camera = new THREE.PerspectiveCamera(72, 1, 0.08, 150);
    this.camera.rotation.order = 'YXZ';

    this.post = new PostFX(this.renderer);
    this.hud = new HUD();
    this.ui = new UI(this);
    this.input = new Input(this.canvas);
    this.input.onLockChange = (locked) => {
      if (!locked && this.state === 'playing') this.pause();
    };
    this.input.onKey = (code, e) => {
      if (code === 'KeyF' && this.state === 'playing' && this.player) {
        if (e && e.ctrlKey && e.shiftKey) {          // dev shortcut: refill battery
          e.preventDefault();
          this.player.battery = 100;
          this.log('Battery topped up. Don\'t make a habit of it.');
          return;
        }
        this.player.toggleFlash();
      }
      if (code === 'Escape' && this.state === 'playing') this.pause();
    };

    this.state = 'menu';
    this.player = null;
    this.entity = null;
    this.world = null;
    this.layout = null;
    this.nav = null;
    this.pickups = [];
    this.minimap = null;

    this.mins = 0;                 // in-game minutes 0..360
    this.pingT = 0;                // >0 while shared-position event runs
    this.nextPingMin = TRACK_EVENT_INTERVAL;
    this.travelT = 0;              // portal transition timer
    this.travelPending = null;
    this.captureT = 0;
    this.capturePhase = -1;
    this.capturePhase2 = 0;
    this.endT = 0;
    this.caught = 0;
    this.portalsUsed = 0;
    this.accessoriesFound = 0;
    this.autosaveT = 0;
    this.dawnGraceDone = false;
    this.cctvActive = false;
    this.cctvIdx = 0;

    this.staticColliders = [];
    this.frameColliders = [];

    window.addEventListener('resize', () => this.resize());
    this.resize();
    this.clock = new THREE.Clock();

    window.addEventListener('error', (e) => {
      window.__facilityError = String(e.message || e.error);
    });

    this.ui.refreshContinue();
    this.ui.show('screen-menu');
    this.loop();
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    if (this.world && this.world.cctv) {
      for (const e of this.world.cctv) {
        e.cam.aspect = w / h;
        e.cam.updateProjectionMatrix();
      }
    }
    const q = this.ui ? this.ui.settings.quality : 'medium';
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, q === 'high' ? 1.5 : (q === 'low' ? 0.75 : 1)));
    this.post.setQualityScale(q === 'low' ? 0.7 : 1);
  }

  disposeRun() {
    if (this.world) disposeWorld(this.world);
    this.world = null;
    if (this.scene.children.length) {
      for (const c of [...this.scene.children]) this.scene.remove(c);
    }
    this.pickups = [];
    this.staticColliders = [];
    this.entity = null;
    this.player = null;
    this.minimap = null;
    this.cctvActive = false;
    this.renderer.renderLists.dispose();
  }

  startRun(useSave) {
    const save = useSave ? readSave() : null;
    const seed = save ? save.seed : ('N' + Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36));
    this.runDiff = save ? (save.diff || 'standard') : this.ui.diff;
    this.diff = DIFFICULTIES[this.runDiff];
    this.seed = seed;
    this.caught = save ? (save.caught || 0) : 0;
    this.portalsUsed = save ? (save.portalsUsed || 0) : 0;
    this.mins = save ? save.mins : 0;
    this.nextPingMin = (Math.floor(this.mins / TRACK_EVENT_INTERVAL) + 1) * TRACK_EVENT_INTERVAL;

    this.disposeRun();
    this.cctvActive = false;               // fresh run starts on the bodycam
    this.cctvIdx = 0;
    const q = this.ui.settings.quality;
    this.layout = buildLayout(seed);
    this.world = buildWorld(this.scene, this.layout, q);
    if (this.world.cctv) {
      for (const e of this.world.cctv) {
        e.cam.aspect = this.camera.aspect;
        e.cam.updateProjectionMatrix();
      }
    }
    this.furn = buildFurniture(this.scene, this.layout, this.world.mats, this.world);
    this.staticColliders = this.layout.wallBoxes.map(b => ({ ...b, solid: true })).concat(this.furn.colliders);
    this.nav = new NavGrid(this.layout.wallBoxes, this.furn.colliders);
    for (const d of this.layout.doors) this.nav.registerDoorCells(d, d.id);

    this.player = new Player(this.camera, this.scene, q);
    this.pickups = spawnPickups(this.scene, this.layout, this.world, this.furn, seed, save ? (save.found || []) : []);

    if (save) {
      for (const [id, open] of Object.entries(save.doors || {})) {
        const d = this.world.doorById(id);
        if (d) d.door.open = !!open;
      }
      this.player.accessories = (save.accessories || []).slice();
      this.player.battery = save.battery;
      this.player.hunger = save.hunger;
      this.player.stamina = save.stamina;
      this.player.flashOn = !!save.flashOn;
      this.player.spawn(save.pos[0], save.pos[1], save.yaw);
    } else {
      this.player.spawn(this.layout.playerSpawn.x, this.layout.playerSpawn.z, this.layout.playerSpawn.yaw);
    }

    this.entity = new Entity(this.scene, this.layout, this.nav, this.diff);
    this.minimap = new Minimap(document.getElementById('minimap'), this.layout);

    this.pingT = 0;
    this.travelT = 0;
    this.travelPending = null;
    this.captureT = 0;
    this.capturePhase = -1;
    this.capturePhase2 = 0;
    this.endT = 0;
    this.dawnGraceDone = false;
    this.autosaveT = 0;
    this.endShown = false;
    this.endingKind = 'dawn';

    this.applySettings(this.ui.settings);
    this.ui.show(null);
    document.getElementById('hud').classList.remove('hidden');
    this.state = 'playing';
    this.input.requestLock();
    this.log(save ? 'The camera picks up mid-recording.' : 'You clock in at 00:00. The doors close behind you.');
    if (this.player.accessories.length > 0) this.log('You are still carrying what you found.');
    window.__facilityReady = true;
  }

  applySettings(s) {
    this.camera.fov = s.fov;
    this.camera.updateProjectionMatrix();
    const fx = this.post.u;
    if (s.cameraEffects) {
      fx.uGrain.value = 0.045; fx.uBarrel.value = 0.075; fx.uVig.value = 0.85;
    } else {
      fx.uGrain.value = 0.015; fx.uBarrel.value = 0.0; fx.uVig.value = 0.45;
    }
    this.brightness = s.brightness;
    const q = s.quality;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, q === 'high' ? 1.5 : (q === 'low' ? 0.75 : 1)));
  }

  log(t) { this.hud.log(t); }

  timeFrac() { return THREE.MathUtils.clamp(this.mins / GAME_MINUTES, 0, 1); }
  gameMin() { return this.mins; }

  onAccessory() {
    this.accessoriesFound++;
    this.log('Conditions have changed. IT can come now.');
  }

  startEnding(kind) {
    this.endingKind = kind;
    this.state = 'capturedEnd';
    this.endT = 0;
    this.input.releaseLock();
    this.hud.el.ping.style.visibility = 'hidden';
    this.hud.setPrompt('');
    this.log(kind === 'blackout'
      ? 'Vision closes in from the edges. The camera keeps recording.'
      : 'Light crawls across the ceiling. 06:00.');
  }

  capture() {
    if (this.state !== 'playing' || this.capturePhase !== -1) return false;
    this.capturePhase = 0;
    this.caught++;
    this.post.u.uGlitch.value = 1;
    return true;
  }

  pause() {
    if (this.state !== 'playing') return;
    this.state = 'paused';
    document.getElementById('hud').classList.add('hidden');
    this.ui.show('screen-pause');
    this.ui.refreshContinue();
    this.saveRun();
  }

  resume() {
    if (this.state !== 'paused') return;
    this.ui.show(null);
    document.getElementById('hud').classList.remove('hidden');
    this.state = 'playing';
    this.input.requestLock();
  }

  quitToMenu(save = true, ending = false) {
    if (save && !ending && this.state !== 'menu') this.saveRun();
    if (ending) clearSave();
    this.state = 'menu';
    document.getElementById('hud').classList.add('hidden');
    this.input.releaseLock();
    this.ui.show('screen-menu');
    this.ui.refreshContinue();
  }

  saveRun() {
    if (!this.player || this.state === 'menu') return;
    const p = this.player;
    const doors = {};
    for (const d of this.world.doors) doors[d.door.id] = d.door.open;
    writeSave({
      v: 1, seed: this.seed, diff: this.runDiff, mins: this.mins,
      pos: [p.pos.x, p.pos.z], yaw: p.yaw, hunger: p.hunger, stamina: p.stamina,
      battery: p.battery, flashOn: p.flashOn, accessories: p.accessories.slice(),
      found: this.pickups.filter(k => k.used).map(k => k.id),
      doors, caught: this.caught, portalsUsed: this.portalsUsed
    });
  }

  bestInteractable() {
    const eye = this.player.pos;
    const view = new THREE.Vector2(-Math.sin(this.player.yaw), -Math.cos(this.player.yaw));
    let best = null, bestScore = 2.4;
    const consider = (it, bias) => {
      const pos = it.pos();
      const dx = pos.x - eye.x, dz = pos.z - eye.z;
      const d = Math.hypot(dx, dz);
      if (d > 2.4) return;
      const to = new THREE.Vector2(dx, dz);
      if (d > 0.05) to.divideScalar(d);
      if (d > 0.4 && view.dot(to) < 0.55) return;
      const score = d + bias;
      if (score < bestScore) { bestScore = score; best = it; }
    };
    for (const pk of this.pickups) if (!pk.used) consider(pk, 0);
    if (this.world && this.world.cctvPoint) {
      const cp = this.world.cctvPoint;
      consider({ pos: () => ({ x: cp.x, z: cp.z }), label: 'Access Security Feeds', console: true }, 0.3);
    }
    for (const d of this.world.doors) consider(d, 0.25);
    return best;
  }

  portalTravel(door) {
    this.portalsUsed++;
    this.travelPending = 0.32;
    this.post.u.uGlitch.value = 0.9;
    const it = this.entity;
    const from = it.active ? it.pos : it.home;
    const spot = this.nav.findCellNear(Math.random, from.x, from.z, 7, 14);
    this.travelDest = spot ? spot : { x: (this.layout.rooms[0].x1 + this.layout.rooms[0].x2) / 2, z: (this.layout.rooms[0].z1 + this.layout.rooms[0].z2) / 2 };
    this.log('The door does not lead where it should.');
  }

  finishTravel() {
    const dest = this.travelDest;
    this.player.spawn(dest.x, dest.z, this.player.yaw + Math.PI + (Math.random() - 0.5));
    this.travelPending = null;
    this.post.u.uBlack.value = 1;
    this.log('The headcam re-synchronizes. Same facility. Wrong place.');
  }

  loop() {
    requestAnimationFrame(() => this.loop());
    const dt = Math.min(0.1, this.clock.getDelta());
    if (this.state === 'playing') this.tick(dt);
    else if (this.state === 'capturedEnd') this.tickEnding(dt);

    const t = this.timeFrac();
    if (this.world) this.world.setNight(t, this.fog);
    if (this.player) {
      const sp = Math.hypot(this.player.vel.x, this.player.vel.z);
      const want = this.ui.settings.fov + (sp > 4.6 ? 5 : 0);
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, want, Math.min(1, dt * 6));
      this.camera.updateProjectionMatrix();
    }
    this.updatePost(dt);
    if (this.cctvActive && this.world && this.world.cctv && this.world.cctv.length) {
      this.post.render(this.scene, this.world.cctv[this.cctvIdx % this.world.cctv.length].cam, dt);
    } else {
      this.post.render(this.scene, this.camera, dt);
    }
  }

  tick(dt) {
    const diff = this.diff;
    const world = this.world;

    this.mins = Math.min(GAME_MINUTES, this.mins + dt / SECONDS_PER_GAME_MINUTE);

    for (const d of world.doors) d.update(dt);

    // ---------- CCTV console view: render switches to the selected feed ------
    if (this.cctvActive && world.cctv && world.cctv.length) {
      this.player.vel.set(0, 0, 0);
      const feeds = world.cctv;
      if (this.input.pressed('KeyA') || this.input.pressed('ArrowLeft')) {
        this.input.take('KeyA'); this.input.take('ArrowLeft');
        this.cctvIdx = (this.cctvIdx + feeds.length - 1) % feeds.length;
      }
      if (this.input.pressed('KeyD') || this.input.pressed('ArrowRight')) {
        this.input.take('KeyD'); this.input.take('ArrowRight');
        this.cctvIdx = (this.cctvIdx + 1) % feeds.length;
      }
      const feed = feeds[this.cctvIdx];
      this.hud.setPrompt('CAM-' + String(this.cctvIdx + 1).padStart(2, '0') + ' · ' +
        feed.room.name.toUpperCase() + '   [A/D] SWEEP · [E] BODYCAM');
      if (this.input.pressed('KeyE')) {
        this.input.take('KeyE');
        this.cctvActive = false;
        this.log('The screens go cold. The headcam is yours again.');
      }
    } else {
      const colliders = [...this.staticColliders];
      for (const d of world.doors) if (d.colliderActive) colliders.push(d.collider);
      this.player.update(dt, this.input, diff, colliders, world, this.ui.settings.fov, this.ui.settings);

      const it = this.bestInteractable();
      this.hud.setPrompt(it ? ('[E] ' + (typeof it.label === 'function' ? it.label() : (it.label || ''))) : '');
      if (it && this.input.pressed('KeyE')) {
        this.input.take('KeyE');
        if (it.console) {
          this.cctvIdx = 0;
          this.cctvActive = true;
          this.log('You take the seat and connect to the wall of feeds.');
        } else if (it.kind !== undefined) {
          if (it.use(this.player, this)) {
            it.used = true;
            if (it.kind === 'hat' || it.kind === 'cane') this.onAccessory();
          }
        } else if (it.door) {
          const wasClosed = !it.door.open;
          const res = it.use();
          if (res && res.jammed) {
            this.log('Something long and thin is wedged in the door frame.');
          } else if (wasClosed && it.door.portal) {
            this.portalTravel(it);
          }
        }
      }
    }

    if (this.entity) {
      if (!this.dawnGraceDone && this.mins > 330) {
        this.dawnGraceDone = true;
        if (this.entity.active) { this.entity.vanish(); this.log('The east windows pale. Something leaves through a wall.'); }
      }
      this.entity.update(dt, this.player, world, this);
    }

    if (this.mins >= this.nextPingMin && this.pingT <= 0) {
      this.nextPingMin += TRACK_EVENT_INTERVAL;
      this.pingT = TRACK_EVENT_SECONDS;
      this.post.u.uGlitch.value = 1.0;
      if (this.entity) this.entity.onTrackEventStart(this.player);
      this.log('SIGNAL BURST — headcam shares your position for five seconds.');
    }
    if (this.pingT > 0) {
      this.pingT -= dt;
      if (this.pingT <= 0) {
        this.pingT = 0;
        if (this.entity) {
          this.entity.onTrackEventEnd(this.player);
          this.log('The signal cuts. IT remembers where you were.');
        }
      }
    }

    if (this.travelPending !== null) {
      this.travelPending -= dt;
      this.post.u.uBlack.value = Math.min(1, this.post.u.uBlack.value + dt / 0.32);
      if (this.travelPending <= 0) this.finishTravel();
    } else if (this.capturePhase === -1) {
      this.post.u.uBlack.value = Math.max(0, this.post.u.uBlack.value - dt / 1.1);
    }

    if (this.capturePhase !== -1) this.captureTick(dt);

    if (this.player.dying) this.startEnding('blackout');
    else if (this.mins >= GAME_MINUTES) this.startEnding('dawn');

    this.autosaveT += dt;
    if (this.autosaveT > 25) { this.autosaveT = 0; this.saveRun(); }

    this.hud.update(dt, this.player, this);
    const mg = document.getElementById('minimap').getContext('2d');
    const mmEl = document.getElementById('minimap');
    const show = this.ui.settings.minimap === 'always' || (this.ui.settings.minimap !== 'always' && this.pingT > 0);
    mmEl.style.visibility = show ? 'visible' : 'hidden';
    if (show) {
      mg.clearRect(0, 0, mmEl.width, mmEl.height);
      this.minimap.draw(mg, dt, {
        playerPos: this.player.pos,
        playerYaw: this.player.yaw,
        eventT: this.pingT,
        pingPhase: (performance.now() / 900) % 1,
        itPos: (this.pingT > 0 && this.entity && this.entity.active) ? this.entity.pos : null
      });
    }
  }

  captureTick(dt) {
    this.capturePhase += dt;
    const ph = this.capturePhase;
    const u = this.post.u;
    if (ph < 0.45) {
      u.uBlack.value = Math.min(1, ph / 0.4);
      this.player.vel.set(0, 0, 0);
    } else if (ph < 1.5) {
      if (this.capturePhase2 !== 1) {
        this.capturePhase2 = 1;
        let best = null, bd = 1e9;
        for (const b of this.layout.beds) {
          const d = Math.hypot(b.x - this.player.pos.x, b.z - this.player.pos.z);
          if (d < bd) { bd = d; best = b; }
        }
        if (best) this.player.spawn(best.x, best.z, best.ry + Math.PI / 2);
        this.player.hunger = Math.max(4, this.player.hunger - this.diff.captureHungerLoss);
        this.player.stamina = this.diff.captureStamina;
        this.player.dazed = 6;
        if (this.entity) { this.entity.vanish(); this.entity.pos.set(this.entity.home.x, 0, this.entity.home.z); }
      }
      u.uBlack.value = Math.max(0.0, 1 - (ph - 0.45) / 0.5);
      if (ph > 0.95 && this.capturePhase2 !== 3) {
        this.capturePhase2 = 3;
        this.log('You wake up on a bed that is not yours. Your head is ringing.');
        this.log('Everything you had is still on you. Somehow.');
      }
    } else {
      u.uBlack.value = Math.max(0, u.uBlack.value - dt / 1.0);
      if (ph > 2.2) this.capturePhase = -1;
    }
    if (this.capturePhase === -1) this.capturePhase2 = 0;
  }

  tickEnding(dt) {
    this.endT += dt;
    this.hud.el.ping.style.visibility = 'hidden';
    const u = this.post.u;
    const blackout = this.endingKind === 'blackout';
    if (blackout) {
      u.uBlack.value = Math.min(1, this.endT / 3.5);
      u.uGrain.value = Math.max(0.05, 0.085 - this.endT / 140);
    } else {
      u.uWhite.value = Math.min(0.92, this.endT / 6);
      u.uGrain.value = Math.max(0.02, 0.075 - this.endT / 90);
    }
    if (this.endT > (blackout ? 5.5 : 6.5) && !this.endShown) {
      this.endShown = true;
      this.state = 'ended';
      const acc = this.player ? this.player.accessories.length : 0;
      const stats = `CAUGHT ${this.caught} TIMES &nbsp;·&nbsp; PORTALS ${this.portalsUsed} &nbsp;·&nbsp; ACCESSORIES ${acc}`;
      this.ui.showEnding(blackout
        ? `${stats}<br />YOU FADED OUT ON CAMERA. A REPLACEMENT CLOCKS IN AT 00:00.`
        : `${stats}<br />SHIFT COMPLETE. THE FACILITY RELEASES YOU.`,
        blackout
          ? { clock: this.hud.fmtClock(this.mins), text: 'The feed drops. The room goes on without you.' }
          : {});
      clearSave();
      this.ui.refreshContinue();
    }
  }

  updatePost(dt) {
    const u = this.post.u;
    let target = this.brightness || 1;
    if (this.player) {
      target *= this.player.flashOn ? 0.95 : 1.12;
      if (this.mins > 300) target *= 1.0 + (this.timeFrac() - 0.83) * 0.55;
    }
    u.uExpo.value += (target - u.uExpo.value) * Math.min(1, dt * 2.2);
    let dread = 0;
    if (this.entity && this.entity.active && this.player) {
      const dist = Math.hypot(this.entity.pos.x - this.player.pos.x, this.entity.pos.z - this.player.pos.z);
      const seen = this.player.seesPoint(this.entity.pos.x, this.entity.pos.z);
      if (!seen) dread = THREE.MathUtils.clamp((9 - dist) / 9, 0, 1) * 0.8;
    }
    u.uDread.value += (dread - u.uDread.value) * Math.min(1, dt * 2.5);
    const ping = this.pingT > 0 ? Math.min(1, this.pingT) : 0;
    u.uPing.value += (ping - u.uPing.value) * Math.min(1, dt * 3);
    u.uGlitch.value = Math.max(0, u.uGlitch.value - dt * 1.4);
  }
}

window.addEventListener('DOMContentLoaded', () => {
  window.__facilityGame = new Game();
});
