// Keyboard + mouse input with pointer lock.

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.consumed = new Set();
    this.taps = new Map();      // code -> keydown time, survives keyup-long-before-tick races
    this.mdx = 0;        // accumulated mouse delta
    this.mdy = 0;
    this.locked = false;
    this.wheel = 0;
    this.onLockChange = null;
    this.onKey = null;   // (code, event) - for UI toggles

    document.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      this.keys.add(e.code);
      this.taps.set(e.code, performance.now());   // buffer taps that may land between frames
      this.consumed.delete(e.code);               // a fresh keydown revives the key
      if (this.onKey) this.onKey(e.code, e);
    });
    document.addEventListener('keyup', (e) => this.keys.delete(e.code));
    document.addEventListener('mousemove', (e) => {
      if (this.locked) {
        this.mdx += e.movementX || 0;
        this.mdy += e.movementY || 0;
      }
    });
    document.addEventListener('wheel', (e) => { this.wheel += e.deltaY; }, { passive: true });
    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === this.canvas;
      if (this.locked) this.consumed.clear();
      if (this.onLockChange) this.onLockChange(this.locked);
    });
    document.addEventListener('pointerlockerror', () => { this.locked = false; });
    canvas.addEventListener('click', () => this.requestLock());
    document.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  requestLock() {
    if (!this.locked && this.canvas.requestPointerLock) {
      try { this.canvas.requestPointerLock(); } catch { /* ignore */ }
    }
  }

  releaseLock() {
    if (this.locked) document.exitPointerLock();
  }

  down(code) { return this.keys.has(code); }

  // consumeKey: fire-once semantics (e.g. interact key); take = non-consuming peek
  pressed(code) {
    if (this.consumed.has(code)) return false;
    if (this.keys.has(code)) return true;
    const t = this.taps.get(code);
    if (t === undefined) return false;
    if (performance.now() - t > 400) { this.taps.delete(code); return false; }   // stale taps expire
    return true;
  }
  take(code) { this.consumed.add(code); this.taps.delete(code); }

  takeMouse() {
    const d = { x: this.mdx, y: this.mdy };
    this.mdx = 0; this.mdy = 0;
    return d;
  }

  takeWheel() {
    const w = this.wheel; this.wheel = 0;
    return w;
  }

  clear() {
    this.keys.clear();
    this.taps.clear();
    this.mdx = 0; this.mdy = 0;
  }
}
