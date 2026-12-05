const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { shell, Notification, BrowserWindow } = require('electron');
const { ORIGIN } = require('../policy.cjs');
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
exports.run = async function ({ app, window, view, profile, poll, state, store, rest, setAccount, showNotification, openSettings, runtimeAppId, runtimeToastClsid }) {
  // Visual/OS-banner QA is an explicit action: routine test runs must never steal focus from another app.
  const visual = process.env.RITMO_DESKTOP_VISUAL_TEST === '1';
  const root = path.resolve(__dirname, '../..');
  const output = path.join(root, 'bin/Desktop/verification'); fs.mkdirSync(output, { recursive: true });
  const fixture = JSON.parse(fs.readFileSync(path.join(root, 'bin/notification-test/session.json'), 'utf8'));
  if (!/^RitmoNotificationTest_[a-f0-9]{32}$/.test(fixture.database) || fixture.httpOrigin !== 'http://127.0.0.1:5117') throw new Error('Unsafe test fixture');
  const manifest = { demo: true, productionChanged: false, checks: {} };
  const evalWeb = code => view.webContents.executeJavaScript(code);
  const capture = async contents => {
    contents.debugger.attach('1.3');
    try { const image = await contents.debugger.sendCommand('Page.captureScreenshot', { format: 'png', fromSurface: false }); return Buffer.from(image.data, 'base64'); }
    finally { contents.debugger.detach(); }
  };
  const until = async (check, label) => { for (let i = 0; i < 150; i++) { if (await check()) return; await wait(100); } throw new Error('Timed out: ' + label); };
  const shortcut = path.join(app.getPath('appData'), 'Microsoft/Windows/Start Menu/Programs/Ritmo prueba temporal.lnk');
  try {
    if (process.env.RITMO_DESKTOP_TEST_PHASE === 'restart') {
      assert((await profile.cookies.get({ url: fixture.httpOrigin })).some(c => c.name === 'Ritmo.Account'));
      manifest.checks.sessionRecoveredAfterProcessRestart = true;
    } else {
      const login = await evalWeb(`(async()=>{const response=await fetch('/api/access/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(${JSON.stringify({ username: fixture.username, password: fixture.password })})});return response.status;})()`);
      assert([200, 204].includes(login));
    }
    await profile.cookies.flushStore();
    await view.webContents.loadURL(ORIGIN);
    await until(() => evalWeb('Boolean(document.querySelector(".account-link"))'), 'authenticated app');
    await until(() => evalWeb('!document.querySelector("#content .loading")'), 'dashboard');
    assert.equal(await evalWeb('typeof require'), 'undefined');
    assert.equal(await evalWeb('typeof window.ritmoDesktop.scheduleRest'), 'function');
    assert.equal(await evalWeb('window.isSecureContext'), true);
    await poll(); assert.equal(state().loggedIn, true);
    manifest.checks.bundledInterfaceAndAuthenticatedApi = true;
    manifest.checks.rendererSandboxAndContextIsolation = true;
    const traversal = await evalWeb('(async()=>{const r=await fetch("/%2e%2e%5cpackage.json");return r.status;})()');
    assert.equal(traversal, 404); manifest.checks.publicAssetsOnly = true;
    const route = await evalWeb('location.href');
    await evalWeb('location.href="file:///C:/Windows/win.ini"'); await wait(300);
    assert.equal(await evalWeb('location.href'), route); manifest.checks.externalNavigationBlocked = true;

    await profile.cookies.flushStore();
    const cookies = await profile.cookies.get({ url: fixture.httpOrigin });
    assert(cookies.some(c => c.httpOnly));
    manifest.checks.persistentHttpOnlySession = true;

    const local = store.account(fixture.userId); local.enabled = true; local.initialized = false; store.save();
    await poll(); assert.equal(local.initialized, true); assert(local.seen.length > 0);
    manifest.checks.oldInboxNotReplayed = true;
    const saved = await evalWeb(`(async()=>{const overview=await (await fetch('/api/notifications')).json();const input={...overview.settings,preferences:overview.preferences.map(p=>({...p,times:p.times.split(',')}))};return (await fetch('/api/notifications/settings',{method:'PUT',headers:{'Content-Type':'application/json','X-Ritmo-CSRF':overview.csrfToken},body:JSON.stringify(input)})).status;})()`);
    assert.equal(saved, 204); manifest.checks.authenticatedWritesAndCsrf = true;
    shell.writeShortcutLink(shortcut, 'create', { target: process.execPath, args: '"' + path.resolve(__dirname, '..') + '"', appUserModelId: runtimeAppId, toastActivatorClsid: runtimeToastClsid });
    manifest.checks.nativeNotificationSupported = Notification.isSupported();
    if(visual)manifest.checks.nativeNotificationAcceptedByWindows = await showNotification({ account: fixture.userId, title: 'Ritmo · Prueba de escritorio', body: 'Prueba con datos de demostración.', url: '#notificaciones' });

    let fired = 0;
    const show = rest.show;
    rest.show = async item => { fired++; return visual ? show(item) : true; };
    profile.enableNetworkEmulation({ offline: true });
    await evalWeb('location.hash="#entrenamiento"');
    await until(() => evalWeb('document.querySelector("#content")?.innerText.includes("Entrenamientos")'), 'offline navigation');
    manifest.checks.offlineNavigation = true;
    const snapshot = { account: fixture.userId, workoutId: '33333333-3333-4333-8333-333333333333', revision: Date.now(), endsAt: Date.now() + 1500 };
    const result = await evalWeb(`window.ritmoDesktop.scheduleRest(${JSON.stringify(snapshot)})`);
    assert.equal(result.scheduled, true);
    window.hide(); await until(() => fired === 1, 'offline timer with hidden window');
    manifest.checks.offlineRestWithWindowHidden = true;
    const previous = { ...snapshot, revision: Date.now(), endsAt: Date.now() + 500 };
    await evalWeb(`window.ritmoDesktop.scheduleRest(${JSON.stringify(previous)})`);
    await evalWeb(`window.ritmoDesktop.scheduleRest(${JSON.stringify({ ...previous, revision: previous.revision + 1, endsAt: null })})`);
    await wait(800); assert.equal(fired, 1); manifest.checks.cancelledRestNeverFires = true;
    profile.disableNetworkEmulation();

    await evalWeb('location.hash="#inicio"'); await wait(1000);
    if(visual){window.show(); await wait(1000);
    fs.writeFileSync(path.join(output, 'ritmo-desktop.png'), await capture(view.webContents));}
    openSettings(); await wait(700);
    const settings = BrowserWindow.getAllWindows().find(w => w !== window);
    assert(settings); if(visual){settings.show();await wait(500);fs.writeFileSync(path.join(output, 'preferencias-desktop.png'), await capture(settings.webContents));}
    manifest.checks.settingsWindow = true;
    settings.close();
    window.close(); assert.equal(window.isVisible(), false); assert.equal(window.isDestroyed(), false);
    manifest.checks.closeKeepsRunningInTray = true;
    const pending = { ...snapshot, revision: Date.now(), endsAt: Date.now() + 700 };
    rest.schedule(pending); setAccount(null); await wait(850); assert.equal(fired, 1);
    manifest.checks.logoutCancelsTimer = true;
    assert.equal(state().enabled, false); manifest.checks.accountScopedConsent = true;
    manifest.passed = true;
    console.log('Desktop smoke: ' + JSON.stringify(manifest));
  } catch (error) {
    manifest.passed = false; manifest.error = error.message; console.error('Desktop smoke failed: ' + error.message);
    if(visual)try { window.show(); await wait(500); fs.writeFileSync(path.join(output, 'failure.png'), (await view.webContents.capturePage()).toPNG()); } catch { }
    process.exitCode = 1;
  } finally {
    profile.disableNetworkEmulation();
    if (fs.existsSync(shortcut)) fs.unlinkSync(shortcut);
    fs.writeFileSync(path.join(output, 'results.json'), JSON.stringify(manifest, null, 2));
    app.quit();
  }
};
