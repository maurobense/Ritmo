const { test } = require("node:test");
const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const {
  bindWindowMode,
  fullscreenKey,
  contentBounds,
  closeWindow,
} = require("../window-mode.cjs");
const { DesktopStore } = require("../store.cjs");

function fixture({ saved = false, visible = true } = {}) {
  const window = new EventEmitter(),
    webContents = new EventEmitter(),
    viewContents = new EventEmitter();
  let full = false,
    saves = 0,
    changes = 0,
    size = [1380, 940];
  const requests = [],
    bounds = [];
  Object.assign(window, {
    webContents,
    isFullScreen: () => full,
    isVisible: () => visible,
    getContentSize: () => size,
    setFullScreen: (value) => requests.push(value),
  });
  const view = {
    webContents: viewContents,
    setBounds: (value) => bounds.push(value),
  };
  const store = { value: { fullscreen: saved }, save: () => saves++ };
  const mode = bindWindowMode({
    window,
    view,
    store,
    changed: () => changes++,
  });
  return {
    window,
    webContents,
    viewContents,
    view,
    store,
    mode,
    requests,
    bounds,
    get saves() {
      return saves;
    },
    get changes() {
      return changes;
    },
    visible: (value) => {
      visible = value;
    },
    resize: (next) => {
      size = next;
      window.emit("resize");
    },
    commit: (value) => {
      full = value;
      window.emit(value ? "enter-full-screen" : "leave-full-screen");
    },
    key: (key, other = {}) => {
      let prevented = false;
      viewContents.emit(
        "before-input-event",
        {
          preventDefault: () => {
            prevented = true;
          },
        },
        { type: "keyDown", key, ...other },
      );
      return prevented;
    },
  };
}

test("fullscreen reserves the bottom dock and restores the toolbar without replacing the view", () => {
  const f = fixture(),
    original = f.view.webContents;
  assert.deepEqual(f.bounds.at(-1), { x: 0, y: 49, width: 1380, height: 891 });
  f.mode.toggle();
  assert.deepEqual(f.requests, [true]);
  assert.equal(
    f.store.value.fullscreen,
    false,
    "Only persist the actual native transition",
  );
  f.commit(true);
  assert.deepEqual(f.bounds.at(-1), { x: 0, y: 0, width: 1380, height: 852 });
  f.resize([1920, 1080]);
  assert.deepEqual(f.bounds.at(-1), { x: 0, y: 0, width: 1920, height: 992 });
  assert.equal(f.store.value.fullscreen, true);
  f.mode.toggle();
  f.commit(false);
  assert.deepEqual(f.bounds.at(-1), { x: 0, y: 49, width: 1920, height: 1031 });
  assert.equal(f.store.value.fullscreen, false);
  assert.equal(f.saves, 2);
  assert.equal(f.changes, 2);
  assert.equal(f.view.webContents, original);
});

test("F11 and Escape are local to the app and do not repeat or consume normal editor Escape", () => {
  const f = fixture();
  assert.equal(f.key("Escape"), false);
  assert.equal(f.key("F11", { isAutoRepeat: true }), true);
  assert.deepEqual(f.requests,[],'Auto-repeat is consumed without toggling');
  assert.equal(f.key("F11", { control: true }), false);
  assert.equal(f.key("F11"), true);
  f.commit(true);
  assert.equal(f.key("Escape"), true);
  assert.deepEqual(f.requests, [true, false]);
  f.commit(false);
  assert.equal(f.key("Escape"), false);
  assert.equal(fullscreenKey({ type: "keyUp", key: "F11" }, false), null);
  f.window.emit("closed");
  assert.equal(f.viewContents.listenerCount("before-input-event"), 0);
  assert.equal(f.webContents.listenerCount("before-input-event"), 0);
});

test("a saved fullscreen preference never activates during hidden startup", () => {
  const f = fixture({ saved: true, visible: false });
  f.mode.restore();
  assert.deepEqual(f.requests, []);
  assert.equal(f.saves, 0);
  f.visible(true);
  f.mode.restore();
  assert.deepEqual(f.requests, [true]);
  f.commit(true);
  f.mode.restore();
  assert.deepEqual(f.requests, [true]);
});

test("rapid explicit toggles respect the requested transition before native events arrive", () => {
  const f = fixture();
  f.mode.toggle();
  f.mode.toggle();
  assert.deepEqual(f.requests, [true, false]);
  assert.deepEqual(contentBounds([800, 30], false), {
    x: 0,
    y: 49,
    width: 800,
    height: 0,
  });
});

test("upgrading keeps account settings while retiring close-to-exit and saving fullscreen", () => {
  const directory = fs.mkdtempSync(
      path.join(os.tmpdir(), "ritmo-window-mode-"),
    ),
    file = path.join(directory, "desktop-settings.json");
  try {
    const accounts = { example: { enabled: true, seen: ["known"] } };
    fs.writeFileSync(
      file,
      JSON.stringify({ version: 1, background: false, accounts, rest: null }),
    );
    const store = new DesktopStore(directory);
    assert.equal(store.value.background, true);
    assert.equal(store.value.fullscreen, false);
    assert.deepEqual(store.value.accounts, accounts);
    store.value.fullscreen = true;
    store.save();
    assert.equal(new DesktopStore(directory).value.fullscreen, true);
  } finally {
    fs.unlinkSync(file);
    fs.rmdirSync(directory);
  }
});

test("closing hides to the tray, while explicit exit and an unavailable tray terminate safely", () => {
  for (const [quitting, available] of [
    [false, true],
    [true, true],
    [false, false],
  ]) {
    let prevented = false,
      hidden = 0,
      quit = 0;
    closeWindow({
      quitting,
      tray: { isDestroyed: () => !available },
      event: {
        preventDefault: () => {
          prevented = true;
        },
      },
      window: { hide: () => hidden++ },
      settingsWindow: { hide: () => hidden++ },
      quit: () => quit++,
    });
    const background = !quitting && available;
    assert.equal(prevented, background);
    assert.equal(hidden, background ? 2 : 0);
    assert.equal(quit, quitting||background ? 0 : 1);
  }
});
