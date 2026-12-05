const { app, BrowserWindow, WebContentsView, session, ipcMain, Menu, Tray, Notification, nativeImage, nativeTheme, shell, powerMonitor, dialog } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const { ORIGIN, APP_ID, TOAST_CLSID, TRAY_ID, guid, trustedUrl, safeRoute, notificationDecision, localClock } = require('./policy.cjs');
const { DesktopStore } = require('./store.cjs');
const { RestTimer } = require('./rest-timer.cjs');
const { socialNotices } = require('./social-notices.cjs');
const { bindWindowMode, closeWindow } = require('./window-mode.cjs');
const { navigateDock, currentDockRoute } = require('./dock-actions.cjs');

const testing = !app.isPackaged && process.env.RITMO_DESKTOP_TEST === '1';
if (testing) {
  app.setPath('userData', path.resolve(__dirname, '../bin/Desktop/smoke-profile'));
  app.disableHardwareAcceleration();
}
app.setName('Ritmo');
// Development notifications must never register Electron's icon under the installed app identity.
const runtimeAppId = app.isPackaged ? APP_ID : APP_ID + '.development';
const runtimeToastClsid = app.isPackaged ? TOAST_CLSID : '{627544DA-B64D-40B3-B6B4-C9BB8C53BB1E}';
const runtimeTrayId = app.isPackaged ? TRAY_ID : 'b10e5837-cee1-4457-918e-c416fb08cc1d';
app.setAppUserModelId(runtimeAppId);
app.setToastActivatorCLSID(runtimeToastClsid);
nativeTheme.themeSource = 'dark';
const locked = app.requestSingleInstanceLock();
if (!locked) app.quit();
else {
  let window, view, windowMode, settingsWindow, tray, store, profile, rest, account = null, epoch = 0, busy = false, quitting = false;
  let online = true, unread = 0, lastError = '', interval, retryAt = 0;
  const activeToasts = new Set();
  const iconPath = path.join(__dirname, 'assets/ritmo.png');
  function brandWindow(target) {
    const image = nativeImage.createFromBuffer(fs.readFileSync(iconPath));
    if (image.isEmpty()) throw new Error('No se pudo cargar el icono de Ritmo.');
    target.setIcon(image);
    target.setAppDetails({ appId: runtimeAppId, appIconPath: app.getPath('exe'), appIconIndex: 0,
      relaunchCommand: '"' + app.getPath('exe') + '"', relaunchDisplayName: 'Ritmo' });
  }
  const shellPage = pathToFileURL(path.join(__dirname, 'ui/shell.html')).href;
  const settingsPage = pathToFileURL(path.join(__dirname, 'ui/settings.html')).href;
  const apiOrigin = testing ? 'http://127.0.0.1:5117' : ORIGIN;
  const enabled = id => Boolean(id && store.account(id).enabled);
  const fullscreenActive = () => Boolean(window && !window.isDestroyed() && window.isFullScreen());

  function state() {
    return { version: app.getVersion(), loggedIn: Boolean(account), enabled: enabled(account),
      background: true, fullscreen: fullscreenActive(), startup: app.getLoginItemSettings({ path: app.getPath('exe'), args: ['--hidden'] }).openAtLogin,
      supported: Notification.isSupported(), online, unread, route: currentDockRoute(view?.webContents), error: lastError };
  }
  function publish() {
    for (const contents of [window?.webContents, settingsWindow?.webContents])
      if (contents && !contents.isDestroyed()) contents.send('desktop:changed', state());
    if (tray && !tray.isDestroyed()) {
      tray.setToolTip(unread ? `Ritmo · ${unread} novedades` : 'Ritmo');
      tray.setContextMenu(Menu.buildFromTemplate([
        { label: 'Abrir Ritmo', click: () => openApp() },
        { label: 'Pantalla completa', type: 'checkbox', checked: fullscreenActive(), click: () => { if(!window||window.isDestroyed())return;const desired=!fullscreenActive();openApp();windowMode.set(desired); } },
        { label: 'Avisos de escritorio', type: 'checkbox', checked: enabled(account), enabled: Boolean(account), click: () => openSettings() },
        { label: 'Preferencias de escritorio', click: () => openSettings() },
        { type: 'separator' }, { label: 'Salir de Ritmo', click: () => { quitting = true; app.quit(); } }
      ]));
    }
  }
  function setAccount(id) {
    id = guid(id) ? id : null;
    if (account === id) return;
    account = id; epoch++; unread = 0;
    store.value.activeAccount = id; store.save();
    for (const toast of activeToasts) toast.close();
    activeToasts.clear();
    // A logout/account switch revokes pending local timers immediately.
    if (store.value.rest?.account !== id) rest.clear();
    if (id) rest.resume();
    publish();
  }
  async function fetchApi(relative, options = {}) {
    const generation = epoch;
    const response = await profile.fetch(`${apiOrigin}/api/${relative}`, {
      ...options, credentials: 'include', redirect: 'error', bypassCustomProtocolHandlers: true,
      signal: AbortSignal.timeout(12000), headers: { ...(account ? { 'X-Ritmo-Account': account } : {}), ...options.headers }
    });
    if (response.status === 401) { if (generation === epoch) setAccount(null); throw new Error('Iniciá sesión para recibir avisos.'); }
    if (!response.ok) throw new Error(response.status === 429 ? 'Los avisos se actualizarán en un momento.' : 'No pudimos consultar las novedades. Vamos a volver a intentar.');
    return response.status === 204 ? null : response.json();
  }
  async function acknowledge(item) {
    if (item.account !== account || !item.id || item.social) return;
    const generation = epoch, overview = await fetchApi('notifications');
    if (generation !== epoch || item.account !== account) return;
    await fetchApi('notifications/read', { method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Ritmo-CSRF': overview.csrfToken }, body: JSON.stringify({ ids: [item.id] }) });
    void poll();
  }
  async function showNotification(item) {
    if (item.account !== account || !enabled(item.account)) return false;
    if (!Notification.isSupported()) throw new Error('Windows no tiene disponibles los avisos en esta computadora.');
    return new Promise(resolve => {
      const notification = new Notification({ title: item.title, body: item.body, icon: iconPath, timeoutType: 'default' });
      activeToasts.add(notification);
      let complete = false;
      const done = success => { if (!complete) { complete = true; clearTimeout(timeout); resolve(success); } };
      const timeout = setTimeout(() => { lastError = 'Windows no confirmó el aviso. Revisá Notificaciones en la configuración de Windows.'; publish(); done(false); }, 8000);
      notification.on('show', () => { lastError = ''; publish(); done(true); });
      notification.on('failed', () => { activeToasts.delete(notification); lastError = 'Windows no pudo mostrar el aviso. Revisá que Ritmo tenga permiso en Configuración → Sistema → Notificaciones.'; publish(); done(false); });
      notification.on('close', () => activeToasts.delete(notification));
      notification.on('click', () => {
        if (item.account !== account) return;
        openApp(safeRoute(item.url));
        void acknowledge(item).catch(() => {});
      });
      notification.show();
    });
  }
  async function poll() {
    if (busy || quitting || Date.now() < retryAt) return;
    busy = true;
    try {
      const accessEpoch = epoch, access = await fetchApi('access');
      if (accessEpoch !== epoch) return;
      setAccount(access.user?.id);
      online = true;
      if (!account || !enabled(account)) return;
      const owner = account, generation = epoch;
      const [overview, inbox, social] = await Promise.all([fetchApi('notifications'), fetchApi('notifications/inbox?take=50'), fetchApi('social/activity')]);
      if (owner !== account || generation !== epoch) return;
      const local = store.account(owner);
      local.socialPending = [...(local.socialPending ?? []), ...socialNotices(local.socialSnapshot, social)].slice(-100);
      // Keep IDs/statuses only in the baseline. Names exist only in pending, privacy-protected notices.
      local.socialSnapshot = { friendships: social.friendships.map(f => ({ id: f.id, status: f.status })), shares: social.shares.map(s => ({ id: s.id })) };
      overview.preferences.push({ category: 'desktop-social', enabled: true, pushEnabled: true });
      unread = inbox.unread;
      if (!local.initialized) {
        // Enabling on a new PC must not replay an entire inbox of old reminders.
        for (const row of inbox.items) store.remember(local, row.id);
        local.initialized = true; local.socialPending = []; store.save(); return;
      }
      for (const row of [...inbox.items].reverse().concat(local.socialPending)) {
        if (owner !== account || generation !== epoch || !enabled(owner)) break;
        const decision = notificationDecision(row, overview, local);
        if (decision === 'wait') continue;
        if (decision === 'show') {
          const sensitive = overview.settings.sensitivePreview;
          const shown = await showNotification({ account: owner, id: row.id,
            title: sensitive ? row.title : 'Ritmo · Tenés novedades',
            body: sensitive ? row.body : 'Abrí Ritmo para ver tu novedad.', url: row.url, social: row.category === 'desktop-social' });
          if (!shown) { retryAt = Date.now() + 60000; break; }
          const day = localClock(overview.settings).day;
          local.count = local.day === day ? local.count + 1 : 1; local.day = day;
        }
        store.remember(local, row.id); store.save();
      }
      local.socialPending = local.socialPending.filter(row => !local.seen.includes(row.id) && Date.parse(row.expiresAt) > Date.now());
      store.save();
    } catch {
      online = false;
      // Network failures never erase cached meals, training drafts or the account-scoped opt-in.
    } finally { busy = false; publish(); }
  }

  function openApp(route) {
    if (!window || window.isDestroyed()) return;
    if (window.isMinimized()) window.restore();
    window.show(); window.focus();
    windowMode?.restore();
    if (route && view && trustedUrl(view.webContents.getURL())) {
      // Hash navigation keeps the SPA/profile alive; closing a live form persists its draft.
      void view.webContents.executeJavaScript(`document.querySelector('#editor[open]')?.close();location.hash=${JSON.stringify(safeRoute(route))};`).catch(() => {});
    }
  }
  function protect(contents, local = false) {
    const allowed = value => local ? value === shellPage || value === settingsPage : trustedUrl(value);
    const external = value => {
      try { const url = new URL(value); if (url.protocol === 'https:' && !url.username && !url.password) void shell.openExternal(url.href); } catch { }
    };
    contents.setWindowOpenHandler(({ url }) => { if (!local) external(url); return { action: 'deny' }; });
    contents.on('will-navigate', (event, value) => { if (!allowed(value)) { event.preventDefault(); if (!local) external(value); } });
    contents.on('will-redirect', (event, value) => { if (!allowed(value)) event.preventDefault(); });
    contents.on('will-attach-webview', event => event.preventDefault());
  }
  function openSettings() {
    if (settingsWindow && !settingsWindow.isDestroyed()) { settingsWindow.show(); settingsWindow.focus(); return; }
    settingsWindow = new BrowserWindow({ title: 'Ritmo · Tu escritorio', parent: window, width: 560, height: 728, show: !testing,
      minWidth: 500, minHeight: 560, backgroundColor: '#0b101a', icon: iconPath, autoHideMenuBar: true,
      webPreferences: { preload: path.join(__dirname, 'ui-preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false, webSecurity: true } });
    brandWindow(settingsWindow);
    protect(settingsWindow.webContents, true);
    void settingsWindow.loadFile(path.join(__dirname, 'ui/settings.html'));
    settingsWindow.on('closed', () => { settingsWindow = null; });
  }
  function trustedIpc(event, localOnly = false) {
    if (event.senderFrame !== event.sender.mainFrame) throw new Error('Origen no permitido.');
    const local = (event.sender === window?.webContents && event.senderFrame.url === shellPage)
      || (event.sender === settingsWindow?.webContents && event.senderFrame.url === settingsPage);
    const web = event.sender === view?.webContents && trustedUrl(event.senderFrame.url);
    if (!local && (localOnly || !web)) throw new Error('Origen no permitido.');
  }
  function handle(name, fn, localOnly = false) {
    ipcMain.handle('desktop:' + name, async (event, value) => {
      trustedIpc(event, localOnly);
      try { return await fn(value); } catch (error) { throw new Error(error?.message || 'No pudimos completar la acción.'); }
    });
  }
  function registerIpc() {
    handle('state', () => state(), true);
    handle('open-settings', () => { openSettings(); return true; });
    handle('open-app', () => { openApp(); return true; }, true);
    handle('toggle-fullscreen', () => { windowMode.toggle(); return state(); }, true);
    handle('dock-navigate', async action => {
      if(!account)throw new Error('Primero iniciá sesión en Ritmo.');
      await navigateDock(view.webContents,action);publish();return state();
    }, true);
    handle('windows-settings', () => shell.openExternal('ms-settings:notifications'), true);
    handle('taskbar-settings', () => shell.openExternal('ms-settings:taskbar'), true);
    handle('save', async value => {
      if (!value || ['enabled', 'startup'].some(key => typeof value[key] !== 'boolean')) throw new Error('Revisá las preferencias.');
      if (value.enabled && !account) throw new Error('Primero iniciá sesión en Ritmo.');
      if (account) {
        const local = store.account(account), turningOn = value.enabled && !local.enabled;
        local.enabled = value.enabled;
        if (turningOn) local.initialized = false;
        if (!value.enabled) { rest.clear(); for (const toast of activeToasts) toast.close(); activeToasts.clear(); }
      }
      store.value.background = true; store.save();
      // Startup is explicit opt-in and affects this user's account only.
      if (!testing) app.setLoginItemSettings({ openAtLogin: value.startup, path: app.getPath('exe'), args: ['--hidden'] });
      publish(); void poll(); return state();
    }, true);
    handle('test', async () => {
      if (!enabled(account)) throw new Error('Activá los avisos de escritorio primero.');
      const shown = await showNotification({ title: '¡Ritmo ya está en tu compu!', body: 'Así vas a recibir tus avisos.', url: '#notificaciones', account });
      if (!shown) throw new Error(lastError || 'Revisá los permisos de Windows.');
      return { shown: true };
    });
    handle('rest', value => rest.schedule(value));
  }
  function registerShortcut() {
    if (!app.isPackaged) return;
    const directory = path.join(app.getPath('appData'), 'Microsoft/Windows/Start Menu/Programs');
    fs.mkdirSync(directory, { recursive: true });
    shell.writeShortcutLink(path.join(directory, 'Ritmo.lnk'), 'create', { target: app.getPath('exe'),
      cwd: path.dirname(app.getPath('exe')), description: 'Tu entrenamiento y nutrición',
      appUserModelId: runtimeAppId, toastActivatorClsid: runtimeToastClsid, icon: app.getPath('exe'), iconIndex: 0 });
  }
  async function prepareProtocol() {
    const root = path.join(__dirname, 'web'), publicFiles = new Map();
    for (const name of fs.readdirSync(root, { recursive: true })) {
      const file = path.join(root, name);
      if (fs.statSync(file).isFile()) publicFiles.set('/' + name.split(path.sep).join('/'), file);
    }
    const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
      '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2' };
    profile.protocol.handle('https', async request => {
      const url = new URL(request.url);
      if (!trustedUrl(url.href)) return new Response('Origen no permitido', { status: 403 });
      if (url.pathname.startsWith('/api/')) {
        try {
          if (url.pathname.startsWith('/api/access') && ['POST', 'DELETE'].includes(request.method)) setAccount(null);
          const requestEpoch = epoch;
          // Session.fetch uses the same persistent, HttpOnly cookie jar as the WebContents.
          const destination = apiOrigin + url.pathname + url.search;
          const options = { method: request.method, headers: request.headers, credentials: 'include', redirect: 'error',
            bypassCustomProtocolHandlers: true, signal: AbortSignal.timeout(20000) };
          if (!['GET', 'HEAD'].includes(request.method)) options.body = Buffer.from(await request.arrayBuffer());
          const response = await profile.fetch(destination, options);
          if (url.pathname.startsWith('/api/access')) {
            if (response.ok && requestEpoch === epoch) {
              const value = await response.clone().json().catch(() => null);
              if (value?.user) setAccount(value.user.id);
              else if (url.pathname === '/api/access' || /logout$/.test(url.pathname)) setAccount(null);
            }
            void profile.cookies.flushStore().catch(() => {});
          }
          if (response.status === 401 && requestEpoch === epoch) setAccount(null);
          return response;
        } catch { throw new Error('Sin conexión con Ritmo'); }
      }
      // Asset resolution is an exact manifest lookup, never a request-controlled filesystem path.
      const key = url.pathname === '/' ? '/index.html' : url.pathname;
      const file = publicFiles.get(key);
      if (!file || !['GET', 'HEAD'].includes(request.method)) return new Response('No encontrado', { status: 404 });
      return new Response(request.method === 'HEAD' ? null : fs.readFileSync(file), { headers: {
        'Content-Type': mime[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache',
        'Content-Security-Policy': "script-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'",
        'X-Content-Type-Options': 'nosniff'
      } });
    });
  }
  async function createWindow() {
    window = new BrowserWindow({ title: 'Ritmo', width: 1380, height: 940, minWidth: 800, minHeight: 620,
      backgroundColor: '#080b12', icon: iconPath, show: !testing && !process.argv.includes('--hidden'), autoHideMenuBar: true,
      titleBarStyle: 'hidden', titleBarOverlay: { color: '#080b12', symbolColor: '#edf4fc', height: 48 },
      webPreferences: { preload: path.join(__dirname, 'ui-preload.cjs'), sandbox: true, contextIsolation: true, nodeIntegration: false } });
    brandWindow(window);
    window.setMenu(null);
    protect(window.webContents, true);
    view = new WebContentsView({ webPreferences: { session: profile, preload: path.join(__dirname, 'preload.cjs'),
      sandbox: true, contextIsolation: true, nodeIntegration: false, webSecurity: true, navigateOnDragDrop: false, backgroundThrottling: false } });
    view.setBackgroundColor('#080b12');
    protect(view.webContents);
    window.contentView.addChildView(view);
    windowMode = bindWindowMode({ window, view, store, changed: publish });
    view.webContents.on('did-navigate-in-page',(_event,url,isMainFrame)=>{if(isMainFrame&&trustedUrl(url))publish();});
    window.on('close', event => {
      closeWindow({ event, quitting, tray, window, settingsWindow, quit: () => { quitting = true; app.quit(); } });
    });
    window.on('closed', () => { view.webContents.close(); });
    await window.loadFile(path.join(__dirname, 'ui/shell.html'));
    await view.webContents.loadURL(ORIGIN).catch(() => { lastError = 'No pudimos abrir Ritmo. Cerrá y volvé a abrir la aplicación.'; publish(); });
    if (!process.argv.includes('--hidden') && !testing) { window.show(); windowMode.restore(); }
    view.webContents.on('did-finish-load', () => { publish(); void poll(); });
  }
  app.on('second-instance', () => openApp());
  app.on('activate', () => openApp());
  app.on('window-all-closed', () => { if (quitting) app.quit(); });
  app.on('before-quit', () => { quitting = true; clearInterval(interval); if (rest) clearTimeout(rest.handle); for (const toast of activeToasts) toast.close(); });
  app.whenReady().then(async () => {
    store = new DesktopStore(app.getPath('userData'));
    profile = session.fromPartition('persist:ritmo');
    profile.setPermissionRequestHandler((_contents, permission, callback) => callback(permission === 'clipboard-sanitized-write'));
    profile.setPermissionCheckHandler((_contents, permission) => permission === 'clipboard-sanitized-write');
    profile.on('will-download', event => event.preventDefault());
    rest = new RestTimer({ store, account: () => account, enabled, show: showNotification });
    await prepareProtocol();
    const previousAccount = store.value.activeAccount;
    const cookies = await profile.cookies.get({ url: apiOrigin });
    if (guid(previousAccount) && cookies.some(c => c.name === 'Ritmo.Account' && (c.session || c.expirationDate * 1000 > Date.now()))) setAccount(previousAccount);
    registerIpc(); registerShortcut();
    tray = new Tray(nativeImage.createFromPath(iconPath).resize({ width: 24, height: 24 }), runtimeTrayId);
    tray.on('click', () => openApp());
    await createWindow(); publish();
    if (process.argv.includes('--hidden')) window.hide();
    powerMonitor.on('resume', () => { rest.resume(); void poll(); });
    interval = setInterval(() => void poll(), 20000);
    if (testing) await require('./tests/smoke.cjs').run({ app, window, view, profile, poll, state, store, rest, setAccount, showNotification, openSettings, runtimeAppId, runtimeToastClsid });
  }).catch(error => {
    if (testing) console.error(error);
    else dialog.showErrorBox('Ritmo', 'No pudimos iniciar la aplicación. Volvé a abrirla o reinstalá Ritmo conservando tus datos.');
    quitting = true; app.quit();
  });
}
