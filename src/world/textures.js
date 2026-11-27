// Procedural canvas textures - aged facility surfaces. No external files.
import * as THREE from 'three';

const cache = new Map();

function makeCanvas(size, draw) {
  const c = document.createElement('canvas');
  c.width = size; c.height = size;
  const g = c.getContext('2d');
  draw(g, size);
  return c;
}

function tex(canvas, repX = 1, repY = 1) {
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repX, repY);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function grunge(g, size, rnd, strength, tint) {
  // blotches + streaks
  const n = 90;
  for (let i = 0; i < n; i++) {
    const r = 4 + rnd() * 26;
    g.globalAlpha = 0.03 + rnd() * strength * 0.08;
    g.fillStyle = tint;
    g.beginPath();
    g.ellipse(rnd() * size, rnd() * size, r, r * (0.4 + rnd()), rnd() * Math.PI, 0, Math.PI * 2);
    g.fill();
  }
  // vertical drip streaks
  for (let i = 0; i < 26; i++) {
    const x = rnd() * size, w = 1 + rnd() * 3, len = 20 + rnd() * size * 0.6;
    g.globalAlpha = 0.05 + rnd() * strength * 0.06;
    g.fillStyle = tint;
    g.fillRect(x, rnd() * size * 0.4, w, len);
  }
  g.globalAlpha = 1;
}

function speck(g, size, rnd, count, color, alpha) {
  g.fillStyle = color;
  g.globalAlpha = alpha;
  for (let i = 0; i < count; i++) {
    g.fillRect(rnd() * size, rnd() * size, 1 + rnd() * 2, 1 + rnd() * 2);
  }
  g.globalAlpha = 1;
}

export function getTexture(key, repeats = [1, 1]) {
  const id = key + '|' + repeats.join(',');
  if (cache.has(id)) return cache.get(id);
  const t = build(key);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeats[0], repeats[1]);
  cache.set(id, t);
  return t;
}

function seed512(key) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < key.length; i++) { h ^= key.charCodeAt(i); h = Math.imul(h, 16777619); }
  return function () {
    h ^= h << 13; h ^= h >>> 17; h ^= h << 5; h >>>= 0;
    return (h % 100000) / 100000;
  };
}

function build(key) {
  const rnd = seed512(key);
  const S = 256;
  let canvas;

  switch (key) {
    case 'wall': // aged painted concrete, desaturated green-grey
      canvas = makeCanvas(S, (g, s) => {
        g.fillStyle = '#5d625c';
        g.fillRect(0, 0, s, s);
        speck(g, s, rnd, 2600, '#454a45', 0.10);
        speck(g, s, rnd, 1800, '#72786f', 0.10);
        grunge(g, s, rnd, 1.0, '#2e332f');
        // horizontal paint seam
        g.globalAlpha = 0.16; g.fillStyle = '#3a3f39';
        g.fillRect(0, s * 0.66, s, 2);
        g.globalAlpha = 0.10; g.fillStyle = '#202420';
        g.fillRect(0, s * 0.66 + 2, s, 5);
        g.globalAlpha = 1;
      });
      break;
    case 'wallWard': // psych ward - colder, stained
      canvas = makeCanvas(S, (g, s) => {
        g.fillStyle = '#5a6266';
        g.fillRect(0, 0, s, s);
        speck(g, s, rnd, 2600, '#3f464a', 0.12);
        grunge(g, s, rnd, 1.3, '#22282b');
        for (let i = 0; i < 5; i++) {
          g.globalAlpha = 0.08; g.fillStyle = '#151a1c';
          g.beginPath(); g.ellipse(rnd() * s, s * 0.75 + rnd() * s * 0.2, 30 + rnd() * 30, 12 + rnd() * 14, 0, 0, Math.PI * 2); g.fill();
        }
        g.globalAlpha = 1;
      });
      break;
    case 'floor': // grey vinyl tiles, dirty
      canvas = makeCanvas(S, (g, s) => {
        const T = 64;
        for (let y = 0; y < s / T; y++) {
          for (let x = 0; x < s / T; x++) {
            const v = 0.30 + rnd() * 0.10;
            g.fillStyle = `rgb(${(v * 255) | 0},${(v * 255) | 0},${(v * 255 * 0.96) | 0})`;
            g.fillRect(x * T, y * T, T, T);
          }
        }
        g.strokeStyle = 'rgba(20,22,20,0.5)'; g.lineWidth = 2;
        for (let i = 0; i <= s / T; i++) {
          g.beginPath(); g.moveTo(i * T, 0); g.lineTo(i * T, s); g.stroke();
          g.beginPath(); g.moveTo(0, i * T); g.lineTo(s, i * T); g.stroke();
        }
        grunge(g, s, rnd, 0.9, '#191b18');
        speck(g, s, rnd, 1400, '#101210', 0.16);
      });
      break;
    case 'floorWard': // psych ward linoleum
      canvas = makeCanvas(S, (g, s) => {
        g.fillStyle = '#3c4346'; g.fillRect(0, 0, s, s);
        speck(g, s, rnd, 2400, '#2c3336', 0.14);
        grunge(g, s, rnd, 1.1, '#171b1d');
        g.strokeStyle = 'rgba(12,14,15,0.45)'; g.lineWidth = 2;
        for (let i = 0; i <= 4; i++) {
          g.beginPath(); g.moveTo(0, i * 64); g.lineTo(s, i * 64); g.stroke();
        }
      });
      break;
    case 'ceil': // panels
      canvas = makeCanvas(S, (g, s) => {
        g.fillStyle = '#41454a'; g.fillRect(0, 0, s, s);
        const T = 128;
        g.strokeStyle = 'rgba(10,12,12,0.6)'; g.lineWidth = 3;
        for (let i = 0; i <= s / T; i++) {
          g.beginPath(); g.moveTo(0, i * T); g.lineTo(s, i * T); g.stroke();
          g.beginPath(); g.moveTo(i * T, 0); g.lineTo(i * T, s); g.stroke();
        }
        grunge(g, s, rnd, 0.8, '#22262a');
        speck(g, s, rnd, 900, '#282c30', 0.2);
      });
      break;
    case 'door': // scratched wood door
      canvas = makeCanvas(S, (g, s) => {
        g.fillStyle = '#4e4438'; g.fillRect(0, 0, s, s);
        for (let i = 0; i < 60; i++) {
          g.globalAlpha = 0.05 + rnd() * 0.05;
          g.fillStyle = rnd() > 0.5 ? '#3a322a' : '#5d5041';
          g.fillRect(0, rnd() * s, s, 1 + rnd() * 4);
        }
        g.globalAlpha = 1;
        // inset panels
        g.strokeStyle = 'rgba(20,16,12,0.65)'; g.lineWidth = 4;
        g.strokeRect(s * 0.18, s * 0.10, s * 0.64, s * 0.32);
        g.strokeRect(s * 0.18, s * 0.52, s * 0.64, s * 0.34);
        // kick plate
        g.fillStyle = 'rgba(58,61,60,0.9)';
        g.fillRect(s * 0.10, s * 0.88, s * 0.80, s * 0.09);
        grunge(g, s, rnd, 1.0, '#241f1a');
      });
      break;
    case 'metal': // lockers / cabinets
      canvas = makeCanvas(S, (g, s) => {
        g.fillStyle = '#3d4a4e'; g.fillRect(0, 0, s, s);
        for (let i = 0; i < 200; i++) {
          g.globalAlpha = 0.04 + rnd() * 0.05;
          g.fillStyle = rnd() > 0.5 ? '#2f3b3e' : '#4a585c';
          g.fillRect(0, rnd() * s, s, 1 + rnd() * 2);
        }
        g.globalAlpha = 0.25; g.fillStyle = '#242b2d';
        for (let i = 0; i < 7; i++) {
          g.beginPath(); g.ellipse(rnd() * s, rnd() * s, 12 + rnd() * 24, 10 + rnd() * 18, 0, 0, Math.PI * 2); g.fill();
        }
        g.globalAlpha = 1;
        speck(g, s, rnd, 800, '#1c2224', 0.15);
      });
      break;
    case 'fabric': // mattress / bedding
      canvas = makeCanvas(S, (g, s) => {
        g.fillStyle = '#7a7c74'; g.fillRect(0, 0, s, s);
        speck(g, s, rnd, 3000, '#6a6c64', 0.14);
        speck(g, s, rnd, 1200, '#5c5e56', 0.2);
        for (let i = 0; i < 6; i++) {
          g.globalAlpha = 0.1; g.fillStyle = '#4a4c46';
          g.beginPath(); g.ellipse(rnd() * s, rnd() * s, 20 + rnd() * 30, 12 + rnd() * 20, rnd() * 3, 0, Math.PI * 2); g.fill();
        }
        g.globalAlpha = 1;
      });
      break;
    case 'wood': // tables desks
      canvas = makeCanvas(S, (g, s) => {
        g.fillStyle = '#5a4a3a'; g.fillRect(0, 0, s, s);
        for (let i = 0; i < 40; i++) {
          g.globalAlpha = 0.06 + rnd() * 0.07;
          g.fillStyle = rnd() > 0.5 ? '#4a3c2e' : '#66553f';
          g.fillRect(rnd() * s * 0.3, rnd() * s, s * 0.7 + rnd() * s * 0.3, 2 + rnd() * 5);
        }
        g.globalAlpha = 1;
        grunge(g, s, rnd, 0.7, '#332a20');
      });
      break;
    case 'concrete': // shaft rim / exterior
      canvas = makeCanvas(S, (g, s) => {
        g.fillStyle = '#6a6f6a'; g.fillRect(0, 0, s, s);
        speck(g, s, rnd, 3200, '#565b56', 0.14);
        grunge(g, s, rnd, 1.2, '#3a3f3a');
      });
      break;
    case 'cushion': // chairs lounge
      canvas = makeCanvas(S, (g, s) => {
        g.fillStyle = '#5a4444'; g.fillRect(0, 0, s, s);
        speck(g, s, rnd, 2200, '#4a3838', 0.16);
        grunge(g, s, rnd, 0.8, '#332424');
      });
      break;
    case 'grass': // not used inside; sky pool
      canvas = makeCanvas(S, (g, s) => { g.fillStyle = '#000'; g.fillRect(0, 0, s, s); });
      break;
    default:
      canvas = makeCanvas(8, (g, s) => { g.fillStyle = '#808080'; g.fillRect(0, 0, s, s); });
  }
  return tex(canvas);
}

// One-shot labelled sign texture (not cached - unique text)
export function signTexture(text, sub) {
  const w = 512, h = 128;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = '#2b2f2d';
  g.fillRect(0, 0, w, h);
  g.strokeStyle = '#565e58';
  g.lineWidth = 6;
  g.strokeRect(6, 6, w - 12, h - 12);
  g.fillStyle = '#b7bdb4';
  g.font = '600 54px Consolas, "Courier New", monospace';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const t = text.toUpperCase();
  g.font = (text.length > 14 ? '600 40px' : '600 58px') + ' Consolas, "Courier New", monospace';
  g.fillText(t, w / 2, sub ? h / 2 - 12 : h / 2);
  if (sub) {
    g.font = '28px Consolas, "Courier New", monospace';
    g.fillStyle = '#7e847d';
    g.fillText(sub, w / 2, h / 2 + 34);
  }
  // wear
  for (let i = 0; i < 40; i++) {
    g.globalAlpha = 0.05 + rndUni() * 0.06;
    g.fillStyle = '#141715';
    g.beginPath(); g.ellipse(rndUni() * w, rndUni() * h, 6 + rndUni() * 26, 4 + rndUni() * 14, rndUni() * 3, 0, Math.PI * 2); g.fill();
  }
  g.globalAlpha = 1;
  const t2 = new THREE.CanvasTexture(c);
  t2.colorSpace = THREE.SRGBColorSpace;
  return t2;
}

function rndUni() { return Math.random(); }

// Soft radial light pool decal (additive blending)
export function poolTexture() {
  if (cache.has('pool')) return cache.get('pool');
  const S = 128;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(S / 2, S / 2, 4, S / 2, S / 2, S / 2 - 2);
  grad.addColorStop(0, 'rgba(190,205,255,0.55)');
  grad.addColorStop(0.5, 'rgba(140,160,220,0.20)');
  grad.addColorStop(1, 'rgba(120,140,200,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, S, S);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  cache.set('pool', t);
  return t;
}

// Moon glow disc for window panes / shafts
export function glowTexture() {
  if (cache.has('glow')) return cache.get('glow');
  const S = 128;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(S / 2, S / 2, 2, S / 2, S / 2, S / 2);
  grad.addColorStop(0, 'rgba(225,235,255,0.9)');
  grad.addColorStop(0.3, 'rgba(160,180,230,0.45)');
  grad.addColorStop(1, 'rgba(120,140,200,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, S, S);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  cache.set('glow', t);
  return t;
}

export function disposeTextures() {
  for (const t of cache.values()) t.dispose();
  cache.clear();
}
