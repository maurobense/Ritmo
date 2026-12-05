import { test } from "node:test";
import assert from "node:assert/strict";
import {
  libraryPreferences,
  rememberLibraryMeals,
  quickLibraryItems,
} from "../wwwroot/library.js";
import {
  revealWorkoutBlock,
  fitDialogToViewport,
} from "../wwwroot/workout-navigation.js";
const memory = () => {
  const values = new Map();
  return {
    getItem: (k) => values.get(k) ?? null,
    setItem: (k, v) => values.set(k, v),
  };
};

test("dialogs follow the visible keyboard area without recreating their fields and detach after close", () => {
  const viewport = new EventTarget();
  viewport.height = 800;
  viewport.offsetTop = 0;
  const properties = new Map(),
    dialog = new EventTarget();
  dialog.style = {
    setProperty: (key, value) => properties.set(key, value),
    removeProperty: (key) => properties.delete(key),
  };
  fitDialogToViewport(dialog, viewport);
  viewport.height = 430;
  viewport.offsetTop = 12;
  viewport.dispatchEvent(new Event("resize"));
  assert.equal(properties.get("--dialog-available"), "430px");
  assert.equal(properties.get("--dialog-offset"), "12px");
  dialog.dispatchEvent(new Event("close"));
  viewport.height = 800;
  viewport.dispatchEvent(new Event("resize"));
  assert.equal(properties.size, 0);
});
test("recent library items are isolated by account, deduplicated and never include manual meals", () => {
  const storage = memory();
  rememberLibraryMeals(
    "a",
    [
      { source: "food", sourceId: "one" },
      { source: "manual", name: "private" },
      { source: "recipe", sourceId: "two" },
    ],
    storage,
  );
  rememberLibraryMeals("a", { source: "food", sourceId: "one" }, storage);
  assert.deepEqual(libraryPreferences("a", storage).recent, [
    "food:one",
    "recipe:two",
  ]);
  assert.deepEqual(libraryPreferences("b", storage).recent, []);
  assert.doesNotThrow(() =>
    rememberLibraryMeals(
      "a",
      { source: "food", sourceId: "three" },
      {
        getItem() {
          throw Error();
        },
        setItem() {
          throw Error();
        },
      },
    ),
  );
});
test("library corruption does not prevent opening or saving the diary", () => {
  assert.deepEqual(libraryPreferences("a", { getItem: () => "{broken" }), {
    favorites: [],
    recent: [],
  });
});
test("exercise navigation waits for the mobile viewport, focuses a heading and scrolls exactly once below rest", async () => {
  let frames = 0,
    focused = 0;
  const positions = [],
    viewport = { height: 500, offsetTop: 0 };
  const target = {
    isConnected: true,
    querySelector: () => ({
      focus: (options) => {
        assert.equal(options.preventScroll, true);
        focused++;
      },
    }),
    getBoundingClientRect: () => ({ top: 320 }),
  };
  const scroller = {
    clientHeight: 500,
    scrollTop: 100,
    getBoundingClientRect: () => ({ top: 60 }),
    querySelector: () => ({ getBoundingClientRect: () => ({ height: 80 }) }),
    scrollTo: (options) => positions.push(options),
  };
  const result = await revealWorkoutBlock(scroller, target, {
    viewport,
    frame: async () => {
      frames++;
      if (frames < 6) viewport.height += 20;
    },
  });
  assert(result);
  assert(frames >= 8);
  assert.equal(focused, 1);
  assert.deepEqual(positions, [{ top: 264, behavior: "instant" }]);
});
test("an interrupted mobile transition never steals focus or scrolls a replaced exercise", async () => {
  let active = true,
    focused = false,
    scrolled = false;
  const scroller = { clientHeight: 400, scrollTo: () => (scrolled = true) };
  const target = {
    isConnected: true,
    querySelector: () => ({ focus: () => (focused = true) }),
  };
  assert.equal(
    await revealWorkoutBlock(scroller, target, {
      isCurrent: () => active,
      frame: async () => {
        active = false;
      },
    }),
    false,
  );
  assert.equal(focused, false);
  assert.equal(scrolled, false);
});
