import { test } from "node:test";
import assert from "node:assert/strict";
import {
  waterOrientation,
  waterMotionTarget,
  springWaterAxis,
} from "../wwwroot/water-motion.js";

test("null or unavailable readings never produce a fake tilt", () => {
  for (const pair of [
    [null, null],
    [undefined, 0],
    [0, NaN],
    [Infinity, 20],
  ])
    assert.equal(waterOrientation(...pair), null);
});
test("screen rotation remaps the same gravity direction between portrait and landscape", () => {
  const portrait = waterOrientation(60, 0, 0),
    landscape = waterOrientation(0, -60, 90);
  assert(Math.abs(portrait.roll - landscape.roll) < 0.001);
  assert(Math.abs(portrait.depth - landscape.depth) < 0.001);
  assert(waterOrientation(60, 20).roll > 0);
  assert(waterOrientation(60, -20).roll < 0);
});
test("the initial position is neutral and large movements are kept within gentle limits", () => {
  const start = waterOrientation(55, 15);
  assert.deepEqual(waterMotionTarget(start, start), { tilt: -0, depth: 0 });
  assert.deepEqual(
    waterMotionTarget({ roll: 200, depth: 4 }, { roll: 0, depth: 0 }),
    { tilt: -18, depth: 3 },
  );
});
test("the spring settles, handles a suspended frame safely and follows a changed direction", () => {
  let axis = { value: 0, velocity: 0 };
  axis = springWaterAxis(axis, 18, 10000);
  assert(axis.value > 0 && axis.value < 3);
  for (let i = 0; i < 180; i++) axis = springWaterAxis(axis, 18, 16);
  assert(Math.abs(axis.value - 18) < 0.001);
  assert(Math.abs(axis.velocity) < 0.001);
  for (let i = 0; i < 180; i++) axis = springWaterAxis(axis, -18, 16);
  assert(Math.abs(axis.value + 18) < 0.001);
});
