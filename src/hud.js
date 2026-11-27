// HUD: bars, clock, REC, room name, prompts, event banner, log lines.
import { GAME_MINUTES } from './core/state.js';

export class HUD {
  constructor() {
    this.el = {
      hunger: document.getElementById('bar-hunger'),
      stamina: document.getElementById('bar-stamina'),
      battery: document.getElementById('bar-battery'),
      batteryIcon: document.getElementById('flash-state'),
      clock: document.getElementById('hud-clock'),
      stamp: document.getElementById('hud-date'),
      room: document.getElementById('hud-room'),
      prompt: document.getElementById('hud-prompt'),
      ping: document.getElementById('hud-ping'),
      log: document.getElementById('hud-log'),
      rec: document.getElementById('hud-rec'),
      vig: document.getElementById('dazed-vignette')
    };
    this.logLines = [];
    this.logTimer = [];
  }

  fmtClock(min) {
    const h = Math.floor(min / 60);
    const m = Math.floor(min % 60);
    const s = Math.floor((min % 1) * 60);
    const hx = String(h).padStart(2, '0');
    const mx = String(m).padStart(2, '0');
    const sx = String(s).padStart(2, '0');
    return hx + ':' + mx + ':' + sx;
  }

  log(text) {
    const line = document.createElement('div');
    line.className = 'logline';
    line.textContent = '> ' + text;
    this.el.log.appendChild(line);
    this.el.log.style.opacity = '1';
    setTimeout(() => {
      line.style.opacity = '0';
      setTimeout(() => line.remove(), 900);
    }, 3600);
    while (this.el.log.children.length > 4) this.el.log.firstChild.remove();
  }

  update(dt, p, game) {
    const mins = game.gameMin();
    this.el.hunger.style.width = Math.max(0, p.hunger) + '%';
    this.el.stamina.style.width = Math.max(0, p.stamina) + '%';
    this.el.battery.style.width = Math.max(0, p.battery) + '%';
    this.el.hunger.classList.toggle('low', p.hunger < 22);
    this.el.stamina.classList.toggle('low', p.stamina < 25 || p.exhausted);
    this.el.battery.classList.toggle('low', p.battery < 18);
    this.el.batteryIcon.textContent = p.flashOn ? 'FLASH:ON' : (p.battery <= 0 ? 'FLASH:DEAD' : 'FLASH:OFF');
    this.el.clock.textContent = this.fmtClock(mins);
    this.el.stamp.textContent = 'NOV-04-2026  CAM-SEC-07';
    const room = p.room();
    this.el.room.textContent = room ? room.name.toUpperCase() : '???';
    // prompt handled by main via setPrompt
    if (game.pingT > 0) {
      this.el.ping.style.visibility = 'visible';
      this.el.ping.textContent = 'SIGNAL PING — ' + game.pingT.toFixed(1) + 's — POSITION SHARED';
    } else {
      this.el.ping.style.visibility = 'hidden';
    }
    this.el.vig.style.opacity = p.dazed > 0.2 ? Math.min(0.85, p.dazed / 6) : 0;
  }

  setPrompt(txt) {
    this.el.prompt.textContent = txt || '';
  }
}
