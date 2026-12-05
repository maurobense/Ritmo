const { restValue } = require('./policy.cjs');
// The deadline runs in the main process, independent of the WebContents/window visibility.
class RestTimer {
  constructor({ store, account, enabled, show, clock = Date.now, timer = setTimeout, cancel = clearTimeout }) {
    Object.assign(this, { store, account, enabled, show, clock, timer, cancel });
    this.handle = null;
  }
  clear() { this.cancel(this.handle); this.handle = null; this.store.value.rest = null; this.store.save(); }
  schedule(input) {
    const value = restValue(input, this.account(), this.clock());
    const previous = this.store.value.rest;
    if (previous?.account === value.account && previous.workoutId === value.workoutId && previous.revision > value.revision)
      return { scheduled: false, stale: true };
    this.cancel(this.handle); this.handle = null;
    this.store.value.rest = value;
    this.store.save();
    if (!value.endsAt) return { scheduled: false };
    if (!this.enabled(value.account)) throw new Error('Activá los avisos de escritorio en el botón de arriba.');
    this.handle = this.timer(() => void this.fire(value), Math.max(0, value.endsAt - this.clock()));
    return { scheduled: true };
  }
  async fire(value) {
    if (this.store.value.rest !== value || this.account() !== value.account || !this.enabled(value.account)) return;
    this.store.value.rest = null; this.store.save();
    if (this.clock() - value.endsAt > 90000) return;
    try { await this.show({ title: '¡Descanso terminado!', body: 'Vamos con la próxima serie.', url: '#entrenamiento', account: value.account, rest: true }); }
    catch { /* The notification service presents the Windows permission error in desktop preferences. */ }
  }
  resume() {
    const value = this.store.value.rest;
    if (!value || value.account !== this.account() || !this.enabled(value.account)) return;
    try { this.schedule(value); } catch { this.clear(); }
  }
}
module.exports = { RestTimer };
