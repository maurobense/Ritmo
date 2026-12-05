import { test } from "node:test";
import assert from "node:assert/strict";
import { pullDistance } from "../wwwroot/pull-refresh.js";

test("refresh requires a deliberate downward drag from the top", () => {
  const start = { x: 100, y: 200 };
  assert(pullDistance(start, { x: 103, y: 325 }, 0) >= 56);
  assert(pullDistance(start, { x: 103, y: 225 }, 0) < 56);
  assert.equal(pullDistance(start, { x: 103, y: 325 }, 180), 0);
  assert.equal(pullDistance(start, { x: 103, y: 150 }, 0), 0);
});
test("horizontal drags do not refresh and the feedback distance stays bounded", () => {
  assert.equal(pullDistance({ x: 0, y: 0 }, { x: 110, y: 50 }, 0), 0);
  assert.equal(pullDistance({ x: 0, y: 0 }, { x: 0, y: 10000 }, 0), 88);
});
