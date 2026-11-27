// First-person player: movement, collision, flashlight, vitals (hunger/stamina/battery).
import * as THREE from 'three';
import { roomAt } from './world/map.js';

const WALK = 3.2;
const SPRINT = 5.35;
const ACCEL = 24;
const DECEL = 14;
const RADIUS = 0.36;
const EYE = 1.68;

export class Player {
  constructor(camera, scene, quality) {
    this.camera = camera;
    this.pos = new THREE.Vector3(24, 0, 42);
    this.yaw = Math.PI;
    this.pitch = 0;
    this.vel = new THREE.Vector3();
    this.hunger = 68;
    this.stamina = 100;
    this.battery = 88;
    this.flashOn = true;
    this.accessories = [];
    this.exhausted = false;
    this.bobPhase = 0;
    this.roll = 0;
    this.dazed = 0;

    const shadows = quality !== 'low';
    this.flash = new THREE.SpotLight(0xffe6b8, 0, 26, 0.5, 0.5, 1.3);
    this.flash.position.set(0, 0, 0);
    if (shadows) {
      this.flash.castShadow = true;
      this.flash.shadow.mapSize.set(1024, 1024);
      this.flash.shadow.bias = -0.002;
      this.flash.shadow.normalBias = 0.4;
    }
    this.flashTarget = new THREE.Object3D();
    scene.add(this.flash);
    scene.add(this.flashTarget);
    this.flash.target = this.flashTarget;
    this._dir = new THREE.Vector3();
    this._right = new THREE.Vector3();
  }

  get dying() { return this.hunger <= 0; }

  spawn(x, z, yaw) {
    this.pos.set(x, 0, z);
    this.yaw = yaw;
    this.pitch = 0;
    this.vel.set(0, 0, 0);
  }

  toggleFlash() {
    if (!this.flashOn && this.battery <= 0) return false;
    this.flashOn = !this.flashOn;
    return true;
  }

  update(dt, input, diff, colliders, world, fovBase, settings) {
    // ---- look
    const m = input.takeMouse();
    const sens = 0.0021 * settings.sensitivity;
    this.yaw -= m.x * sens;
    this.pitch = clamp(this.pitch - m.y * sens, -1.45, 1.45);

    // ---- intent
    let ix = 0, iz = 0;
    if (input.down('KeyW')) iz += 1;
    if (input.down('KeyS')) iz -= 1;
    if (input.down('KeyA')) ix -= 1;
    if (input.down('KeyD')) ix += 1;
    const wish = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)).multiplyScalar(iz)
      .add(new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw)).multiplyScalar(ix));
    if (wish.lengthSq() > 0) wish.normalize();

    const wantSprint = input.down('ShiftLeft') || input.down('ShiftRight');
    const canSprint = wantSprint && wish.lengthSq() > 0 && !this.exhausted && this.stamina > 0;
    let speed = canSprint ? SPRINT : WALK;
    if (this.hunger < 20) speed *= 0.92;
    if (this.dazed > 0) speed *= 0.55;

    // ---- stamina & hunger
    const moving = wish.lengthSq() > 0;
    if (canSprint) {
      let drain = diff.staminaDrain * (this.hunger < 20 ? 1.5 : 1);
      this.stamina = Math.max(0, this.stamina - drain * dt);
      if (this.stamina <= 0) this.exhausted = true;
    } else {
      let regen = diff.staminaRegen;
      if (this.hunger < 20) regen *= 0.35;
      this.stamina = Math.min(100, this.stamina + (moving ? regen * 0.6 : regen) * dt);
      if (this.exhausted && this.stamina > 25) this.exhausted = false;
      if (this.hunger < 20) this.stamina = Math.max(0, this.stamina - 0.9 * dt); // drains even at rest
    }
    this.hunger = Math.max(0, this.hunger - diff.hungerDrain * dt);

    // ---- flashlight battery
    if (this.flashOn) {
      this.battery = Math.max(0, this.battery - diff.flashDrain * dt);
      if (this.battery <= 0) {
        this.flashOn = false;
        game_logOnce(this, 'flashDead');
        return this.deadFlash(dt);
      }
    }

    // ---- velocity
    const accel = moving ? ACCEL : DECEL;
    const tx = wish.x * speed, tz = wish.z * speed;
    this.vel.x += clamp(tx - this.vel.x, -accel * dt, accel * dt);
    this.vel.z += clamp(tz - this.vel.z, -accel * dt, accel * dt);
    this.pos.x += this.vel.x * dt;
    this.pos.z += this.vel.z * dt;

    // ---- collide with walls, furniture, closed doors
    for (let pass = 0; pass < 3; pass++) {
      let hit = false;
      for (const c of colliders) {
        const nx = clamp(this.pos.x, c.x1, c.x2);
        const nz = clamp(this.pos.z, c.z1, c.z2);
        let dx = this.pos.x - nx, dz = this.pos.z - nz;
        let d2 = dx * dx + dz * dz;
        if (d2 < RADIUS * RADIUS) {
          if (d2 < 1e-8) {
            dx = 1; dz = 0; d2 = 1;
          }
          const d = Math.sqrt(d2);
          const push = (RADIUS - d) / d;
          this.pos.x += dx * push;
          this.pos.z += dz * push;
          hit = true;
        }
      }
      if (!hit) break;
    }
    this.pos.x = clamp(this.pos.x, 2.6, 101.4);
    this.pos.z = clamp(this.pos.z, 2.6, 73.4);

    // ---- head bob & camera
    const sp = Math.hypot(this.vel.x, this.vel.z);
    this.bobPhase += dt * (2.0 + sp * 1.3);
    const bobA = Math.min(1, sp / WALK) * (canSprint ? 0.06 : 0.04) * (this.stamina < 25 ? 1.25 : 1);
    const bobY = Math.sin(this.bobPhase * 2.1) * bobA;
    const swayR = Math.sin(this.bobPhase * 1.05) * bobA * 0.55;
    const breath = this.stamina < 30 ? Math.sin(performance.now() / 560) * 0.012 : 0;
    this.roll = swayR;
    let dive = this.dazed > 0 ? Math.sin(performance.now() / 300) * 0.05 : 0;
    this.camera.position.set(this.pos.x, EYE + bobY, this.pos.z);
    this.camera.rotation.set(this.pitch + breath + dive, this.yaw, this.roll, 'YXZ');

    // ---- flashlight follow
    const fwd = this._dir.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    const right = this._right.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const flicker = this.battery < 15 ? (0.7 + Math.random() * 0.3) : 1;
    this.flash.position.set(
      this.pos.x + right.x * 0.24, EYE - 0.12 + bobY, this.pos.z + right.z * 0.24);
    this.flashTarget.position.set(
      this.pos.x + fwd.x * 8, EYE - 0.25 + this.pitch * 5, this.pos.z + fwd.z * 8);
    this.flash.intensity = this.flashOn ? 58 * flicker : 0;
    this.flash.angle = 0.52;
    if (this.dazed > 0) this.dazed = Math.max(0, this.dazed - dt);
  }

  deadFlash(dt) {
    // battery died mid-frame: keep camera stable
    this.camera.position.set(this.pos.x, EYE, this.pos.z);
    this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
    this.flash.intensity = 0;
  }

  eye() { return new THREE.Vector3(this.pos.x, EYE, this.pos.z); }

  // is a world point inside what the player can currently see (horizontal cone + range)
  seesPoint(x, z, maxDist = 70) {
    const dx = x - this.pos.x, dz = z - this.pos.z;
    const d = Math.hypot(dx, dz);
    if (d > maxDist) return false;
    const view = new THREE.Vector2(-Math.sin(this.yaw), -Math.cos(this.yaw));
    const to = new THREE.Vector2(dx, dz).normalize();
    const halfFov = (this.camera.fov * Math.PI / 180) * 0.62 + 0.12;
    return view.dot(to) >= Math.cos(Math.min(1.35, halfFov));
  }

  viewDir() {
    const cp = Math.cos(this.pitch);
    return new THREE.Vector3(-Math.sin(this.yaw) * cp, Math.sin(this.pitch), -Math.cos(this.yaw) * cp);
  }
  room() { return roomAt(this.pos.x, this.pos.z); }
}

function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function game_logOnce(p, key) {
  // dedup helper - main polls this via listener
  if (!p._logs) p._logs = new Set();
  if (!p._logs.has(key)) { p._logs.add(key); if (p.onAutoLog) p.onAutoLog(key); }
}
