// Menu / pause / settings screens.
import { loadSettings, saveSettings, readSave, DIFFICULTIES } from './core/state.js';

export class UI {
  constructor(game) {
    this.game = game;
    this.diff = 'standard';
    this.settings = loadSettings();
    this.el = {};
    const ids = ['screen-loading', 'screen-menu', 'screen-settings', 'screen-credits',
      'screen-pause', 'screen-ending', 'btn-new', 'btn-continue', 'btn-settings',
      'btn-credits', 'btn-settings-back', 'btn-credits-back', 'btn-resume',
      'btn-pause-settings', 'btn-quit', 'btn-end', 'set-bright', 'set-sens', 'set-fov',
      'set-quality', 'set-effects', 'set-minimap', 'lbl-bright', 'lbl-sens', 'lbl-fov',
      'end-stats', 'end-clock', 'end-text'];
    for (const id of ids) this.el[id] = document.getElementById(id) || {};
    this.bind();
  }

  bind() {
    const g = this.game;
    document.querySelectorAll('.diffbtn').forEach(b => {
      b.addEventListener('click', () => {
        document.querySelectorAll('.diffbtn').forEach(x => x.classList.remove('selected'));
        b.classList.add('selected');
        this.diff = b.dataset.diff;
      });
    });
    this.el['btn-new'].addEventListener('click', () => g.startRun(false));
    this.el['btn-continue'].addEventListener('click', () => g.startRun(true));
    this.el['btn-settings'].addEventListener('click', () => this.show('screen-settings', { from: 'menu' }));
    this.el['btn-credits'].addEventListener('click', () => this.show('screen-credits'));
    this.el['btn-settings-back'].addEventListener('click', () => {
      saveSettings(this.settings);
      if (this.settingsFrom === 'pause') this.show('screen-pause');
      else this.show('screen-menu');
    });
    this.el['btn-credits-back'].addEventListener('click', () => this.show('screen-menu'));
    this.el['btn-resume'].addEventListener('click', () => g.resume());
    this.el['btn-pause-settings'].addEventListener('click', () => this.show('screen-settings', { from: 'pause' }));
    this.el['btn-quit'].addEventListener('click', () => g.quitToMenu(true));
    this.el['btn-end'].addEventListener('click', () => g.quitToMenu(false, true));

    const s = this.settings;
    const sync = () => {
      this.el['set-bright'].value = s.brightness;
      this.el['set-sens'].value = s.sensitivity;
      this.el['set-fov'].value = s.fov;
      this.el['set-quality'].value = s.quality;
      this.el['set-effects'].value = s.cameraEffects ? 'on' : 'off';
      this.el['set-minimap'].value = s.minimap;
      this.el['lbl-bright'].textContent = Number(s.brightness).toFixed(2);
      this.el['lbl-sens'].textContent = Number(s.sensitivity).toFixed(2);
      this.el['lbl-fov'].textContent = s.fov;
    };
    sync();
    this.el['set-bright'].addEventListener('input', e => { s.brightness = +e.target.value; sync(); g.applySettings(s); saveSettings(s); });
    this.el['set-sens'].addEventListener('input', e => { s.sensitivity = +e.target.value; sync(); g.applySettings(s); saveSettings(s); });
    this.el['set-fov'].addEventListener('input', e => { s.fov = +e.target.value; sync(); g.applySettings(s); saveSettings(s); });
    this.el['set-quality'].addEventListener('change', e => { s.quality = e.target.value; sync(); saveSettings(s); });
    this.el['set-effects'].addEventListener('change', e => { s.cameraEffects = e.target.value === 'on'; sync(); g.applySettings(s); saveSettings(s); });
    this.el['set-minimap'].addEventListener('change', e => { s.minimap = e.target.value; sync(); g.applySettings(s); saveSettings(s); });
  }

  refreshContinue() {
    this.el['btn-continue'].disabled = !readSave();
  }

  show(id, opts = {}) {
    this.settingsFrom = opts.from || 'menu';
    for (const key of ['screen-loading', 'screen-menu', 'screen-settings', 'screen-credits', 'screen-pause', 'screen-ending']) {
      this.el[key].classList.add('hidden');
    }
    if (id) this.el[id] && this.el[id].classList.remove('hidden');
  }

  showEnding(stats, head = {}) {
    if (head.clock) this.el['end-clock'].textContent = head.clock;
    if (head.text) this.el['end-text'].textContent = head.text;
    this.el['end-stats'].innerHTML = stats;
    this.show('screen-ending');
  }
}
