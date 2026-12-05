const fs = require('node:fs');
const path = require('node:path');
const { guid } = require('./policy.cjs');
class DesktopStore {
  constructor(directory) {
    this.file = path.join(directory, 'desktop-settings.json');
    this.value = { version: 1, background: true, fullscreen: false, accounts: {}, rest: null };
    try {
      const saved = JSON.parse(fs.readFileSync(this.file, 'utf8'));
      if (saved.version === 1 && saved.accounts && typeof saved.accounts === 'object')
        this.value = { ...saved, background: true, fullscreen: saved.fullscreen === true };
    } catch { /* A missing/corrupt preferences file never removes the browser profile or journal. */ }
  }
  account(id) {
    if (!guid(id)) throw new Error('Iniciá sesión para configurar los avisos.');
    return this.value.accounts[id] ??= { enabled: false, initialized: false, seen: [], day: '', count: 0 };
  }
  save() {
    const destination = this.file + '.tmp';
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    fs.writeFileSync(destination, JSON.stringify(this.value));
    fs.renameSync(destination, this.file);
  }
  remember(state, id) { state.seen = [...new Set([...state.seen, id])].slice(-2000); }
}
module.exports = { DesktopStore };
