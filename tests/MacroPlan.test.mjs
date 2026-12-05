import { test } from "node:test";
import assert from "node:assert/strict";
import {
  fitMacros,
  macroCalories,
  macrosMatch,
  baseCalories,
  dailyMacroTargets,
} from "../wwwroot/macro-plan.js";

test("loss, maintenance and gain use the base after the daily adjustment", () => {
  for (const [mode, expected] of [
    ["lose", 1850],
    ["maintain", 2150],
    ["gain", 2450],
  ])
    assert.equal(
      baseCalories({ mode, maintenanceCalories: 2150, adjustment: 300 }),
      expected,
    );
});
test("macro targets close daily budgets while preserving proportions and zero-valued choices", () => {
  for (const calories of [1538, 1701, 1826, 1850, 2050, 2501, 3001])
    for (const source of [
      { protein: 150, carbs: 200, fat: 50 },
      { protein: 158, carbs: 108.6, fat: 84.9 },
      { protein: 140, carbs: 132, fat: 50 },
      { protein: 150, carbs: 0, fat: 50 },
      { protein: 0, carbs: 150, fat: 50 },
      { protein: 150, carbs: 200, fat: 0 },
    ]) {
      const fitted = fitMacros(calories, source),
        ratio = calories / macroCalories(source);
      assert(Math.abs(macroCalories(fitted) - calories) < 1e-8);
      for (const key of ["protein", "carbs", "fat"])
        assert(
          Math.abs(fitted[key] - source[key] * ratio) < 0.051,
          JSON.stringify({ calories, source, fitted }),
        );
    }
});
test("invalid manual targets are rejected and fitting never changes maintenance or deficit", () => {
  const goal = {
    mode: "lose",
    maintenanceCalories: 1838,
    adjustment: 300,
    baseCalories: 1538,
    protein: 148.9,
    carbs: 208.3,
    fat: 61.5,
  };
  const original = structuredClone(goal);
  assert.equal(macrosMatch(1538, goal), false);
  const day = { goal, budget: 1838 };
  assert(macrosMatch(1838, dailyMacroTargets(day)));
  assert.deepEqual(goal, original);
  assert.deepEqual(dailyMacroTargets(day), dailyMacroTargets(day));
  assert.equal(fitMacros(1850, { protein: 0, carbs: 0, fat: 0 }), null);
});
