const TOOLBAR_HEIGHT = 49;
const DOCK_HEIGHT = 88;

function contentBounds([width, height], fullscreen) {
  const top = fullscreen ? 0 : TOOLBAR_HEIGHT;
  return {
    x: 0,
    y: top,
    width,
    height: Math.max(0, height - top - (fullscreen ? DOCK_HEIGHT : 0)),
  };
}

function fullscreenKey(input, fullscreen) {
  if (
    input.type !== "keyDown" ||
    input.control ||
    input.meta ||
    input.alt ||
    input.shift
  )
    return null;
  if (input.key === "F11") return input.isAutoRepeat ? "ignore" : "toggle";
  if (input.key === "Escape" && fullscreen)
    return input.isAutoRepeat ? "ignore" : "exit";
  return null;
}

// Only changes presentation. It never opens, focuses, reloads or recreates the application view.
function bindWindowMode({ window, view, store, changed }) {
  let target = window.isFullScreen();
  const layout = () =>
    view.setBounds(
      contentBounds(window.getContentSize(), window.isFullScreen()),
    );
  const commit = () => {
    target = window.isFullScreen();
    store.value.fullscreen = target;
    store.save();
    layout();
    changed();
  };
  const set = (fullscreen) => {
    target = fullscreen;
    window.setFullScreen(fullscreen);
  };
  const toggle = () => set(!target);
  const key = (event, input) => {
    const action = fullscreenKey(input, target);
    if (!action) return;
    event.preventDefault();
    if (action === "toggle") toggle();
    else if (action === "exit") set(false);
  };
  window.on("resize", layout);
  window.on("enter-full-screen", commit);
  window.on("leave-full-screen", commit);
  for (const contents of [window.webContents, view.webContents])
    contents.on("before-input-event", key);
  window.once("closed", () => {
    window.removeListener("resize", layout);
    window.removeListener("enter-full-screen", commit);
    window.removeListener("leave-full-screen", commit);
    for (const contents of [window.webContents, view.webContents])
      contents.removeListener("before-input-event", key);
  });
  layout();
  return {
    set,
    toggle,
    // Called only after an explicit show; hidden startup must never activate fullscreen.
    restore: () => {
      if (
        window.isVisible() &&
        store.value.fullscreen &&
        !window.isFullScreen()
      )
        set(true);
    },
  };
}

function closeWindow({ event, quitting, tray, window, settingsWindow, quit }) {
  if (quitting) return;
  if (tray && !tray.isDestroyed()) {
    event.preventDefault();
    window.hide();
    settingsWindow?.hide();
    return;
  }
  quit();
}

module.exports = { contentBounds, fullscreenKey, bindWindowMode, closeWindow };
