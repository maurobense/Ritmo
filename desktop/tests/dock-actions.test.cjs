const { test } = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const {
  dockDestination,
  navigateDock,
  currentDockRoute,
} = require("../dock-actions.cjs");

function fixture({
  editing = false,
  url = "https://ritmou.netlify.app/#inicio",
  destroyed = false,
} = {}) {
  const location = { hash: "#inicio" };
  let focused = 0,
    evaluated = 0;
  return {
    location,
    get focused() {
      return focused;
    },
    get evaluated() {
      return evaluated;
    },
    contents: {
      isDestroyed: () => destroyed,
      getURL: () => url,
      focus: () => focused++,
      executeJavaScript: async (script) => {
        evaluated++;
        return vm.runInNewContext(script, {
          document: { querySelector: () => (editing ? {} : null) },
          location,
        });
      },
    },
  };
}
test("dock navigation selects an existing SPA route without reloading or replacing the document", async () => {
  for (const [action, route] of [
    ["home", "#inicio"],
    ["nutrition", "#nutricion"],
    ["water", "#nutricion/agua"],
    ["training", "#entrenamiento"],
    ["notifications", "#notificaciones"],
  ]) {
    const f = fixture();
    assert.equal(await navigateDock(f.contents, action), route);
    assert.equal(f.location.hash, route);
    assert.equal(f.focused, 1);
  }
});
test("an open editor or dirty form keeps its route and focus when a dock shortcut is pressed", async () => {
  const f = fixture({ editing: true });
  await assert.rejects(navigateDock(f.contents, "water"), /editando/);
  assert.equal(f.location.hash, "#inicio");
  assert.equal(f.focused, 0);
});
test("only known dock actions and the trusted app view can receive navigation", async () => {
  for (const value of [
    "__proto__",
    "constructor",
    "https://example.com",
    "javascript:alert(1)",
    {},
    null,
  ])
    assert.throws(() => dockDestination(value), /permitido/);
  for (const options of [
    { url: "file:///C:/private" },
    { url: "https://ritmou.netlify.app.attacker.test/" },
    { destroyed: true },
  ]) {
    const f = fixture(options);
    await assert.rejects(navigateDock(f.contents, "home"), /termine de abrir/);
    assert.equal(f.evaluated, 0);
  }
});
test("dock selection tracks nested routes and ignores untrusted or destroyed pages", () => {
  assert.equal(
    currentDockRoute(
      fixture({ url: "https://ritmou.netlify.app/#entrenamiento/rutinas" })
        .contents,
    ),
    "#entrenamiento/rutinas",
  );
  assert.equal(
    currentDockRoute(fixture({ url: "https://example.com/" }).contents),
    "",
  );
  assert.equal(currentDockRoute(fixture({ destroyed: true }).contents), "");
});
