// Minimap: static facility layer + dynamic entities. Canvas 2D.
import { BOUNDS, WALL_H } from './world/map.js';

const LABELS = seen => seen;

export class Minimap {
  constructor(canvas, layout) {
    this.c = canvas;
    this.layout = layout;
    this.pad = 6;
    this.sx = (canvas.width - this.pad * 2) / (BOUNDS.x2 - BOUNDS.x1);
    this.sz = (canvas.height - this.pad * 2) / (BOUNDS.z2 - BOUNDS.z1);
    this.staticC = document.createElement('canvas');
    this.staticC.width = canvas.width;
    this.staticC.height = canvas.height;
    this.drawStatic();
    this.time = 0;
  }

  px(x) { return this.pad + (x - BOUNDS.x1) * this.sx; }
  pz(z) { return this.pad + (z - BOUNDS.z1) * this.sz; }

  drawStatic() {
    const g = this.staticC.getContext('2d');
    g.fillStyle = '#0a0c0e';
    g.fillRect(0, 0, this.staticC.width, this.staticC.height);
    // room fills
    for (const r of this.layout.rooms) {
      g.fillStyle = r.corridor ? '#171a1c' : '#121514';
      g.fillRect(this.px(r.x1), this.pz(r.z1), (r.x2 - r.x1) * this.sx, (r.z2 - r.z1) * this.sz);
    }
    // wall strokes
    g.strokeStyle = '#7b8381';
    g.lineWidth = 1.4;
    g.beginPath();
    for (const b of this.layout.wallBoxes) {
      g.moveTo(this.px(b.x1), this.pz(b.z1));
      g.lineTo(this.px(b.x2), this.pz(b.z1));
      g.lineTo(this.px(b.x2), this.pz(b.z2));
      g.lineTo(this.px(b.x1), this.pz(b.z2));
      g.closePath();
    }
    g.stroke();
    // door marks (hidden portals are NOT marked - you find out the hard way)
    g.fillStyle = '#8f8262';
    for (const d of this.layout.doors) {
      if (d.orient === 'v') g.fillRect(this.px(d.x) - 1, this.pz(d.z) - 2.5, 2, 5);
      else g.fillRect(this.px(d.x) - 2.5, this.pz(d.z) - 1, 5, 2);
    }
    // labels
    g.font = '8px Consolas, "Courier New", monospace';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (const r of this.layout.rooms) {
      const w = (r.x2 - r.x1) * this.sx, h = (r.z2 - r.z1) * this.sz;
      if (w > 34 && h > 14) {
        g.fillStyle = r.corridor ? '#6a716d' : '#98a09b';
        g.fillText(r.short, this.px((r.x1 + r.x2) / 2), this.pz((r.z1 + r.z2) / 2));
      }
    }
    // compass
    g.fillStyle = '#5d6560';
    g.font = '9px Consolas, monospace';
    g.fillText('N', this.staticC.width / 2, this.pad + 4);
  }

  draw(g, dt, view) {
    this.time += dt;
    g.drawImage(this.staticC, 0, 0);

    // IT ping (only during the scheduled event window)
    if (view.eventT > 0 && view.itPos) {
      const px = this.px(view.itPos.x), pz = this.pz(view.itPos.z);
      const pulse = 0.6 + 0.4 * Math.sin(this.time * 9);
      g.strokeStyle = `rgba(255,70,64,${0.25 + 0.35 * pulse})`;
      g.lineWidth = 1.4;
      g.beginPath();
      g.arc(px, pz, 5 + (view.pingPhase % 1) * 16, 0, Math.PI * 2);
      g.stroke();
      g.fillStyle = `rgba(255,80,70,${0.55 + 0.45 * pulse})`;
      g.beginPath();
      g.arc(px, pz, 3.2, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#d43a34';
      g.font = '8px Consolas, monospace';
      g.fillText('IT', px, pz - 8);
    }

    // player arrow
    const px = this.px(view.playerPos.x), pz = this.pz(view.playerPos.z);
    g.save();
    g.translate(px, pz);
    g.rotate(-view.playerYaw);
    g.fillStyle = view.eventT > 0 ? '#e8c15a' : '#b9e0dc';
    g.beginPath();
    g.moveTo(0, -4.6);
    g.lineTo(3.2, 3.6);
    g.lineTo(0, 2.0);
    g.lineTo(-3.2, 3.6);
    g.closePath();
    g.fill();
    g.restore();
  }
}
