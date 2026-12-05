import { test } from "node:test";
import assert from "node:assert/strict";
import {
  createJournalLive,
  journalFingerprint,
} from "../wwwroot/journal-live.js";

function fixture() {
  let account = "a",
    key = "a:today:0",
    allowed = true,
    value = { calories: 100 },
    next = { calories: 200 },
    reads = 0,
    release;
  const applied = [],
    timers = [];
  let block = false;
  const live = createJournalLive({
    context: () => ({ account, key }),
    canRefresh: () => allowed,
    current: () => value,
    read: async () => {
      reads++;
      if (block) await new Promise((resolve) => (release = resolve));
      return next;
    },
    apply: (data) => {
      applied.push(data);
      value = data;
    },
    timer: (callback, delay) => {
      timers.push({ callback, delay });
      return timers.length;
    },
    cancel: () => {},
  });
  live.setUser("a");
  return {
    live,
    applied,
    timers,
    get reads() {
      return reads;
    },
    set allowed(v) {
      allowed = v;
    },
    set value(v) {
      value = v;
    },
    set next(v) {
      next = v;
    },
    set key(v) {
      key = v;
    },
    set account(v) {
      account = v;
    },
    set block(v) {
      block = v;
    },
    release: () => release(),
  };
}
test("desktop journal updates on the regular interval and skips unchanged snapshots", async () => {
  const f = fixture();
  assert.equal(f.timers.at(-1).delay, 20000);
  await f.live.refresh();
  assert.equal(f.applied.length, 1);
  await f.live.refresh();
  assert.equal(f.applied.length, 1);
  assert.equal(f.reads, 2);
  assert.equal(
    journalFingerprint({ b: 2, a: 1 }),
    journalFingerprint({ a: 1, b: 2 }),
  );
});
test("an open editor, offline state or pending write prevents reads and repainting", async () => {
  const f = fixture();
  f.allowed = false;
  await f.live.refresh();
  assert.equal(f.reads, 0);
  assert.equal(f.applied.length, 0);
  f.allowed = true;
  await f.live.refresh();
  assert.equal(f.applied.length, 1);
});
test("starting to edit while a remote read is running discards its result", async () => {
  const f = fixture();
  f.block = true;
  const pending = f.live.refresh();
  f.allowed = false;
  f.release();
  await pending;
  assert.equal(f.applied.length, 0);
});
test("changing account or the selected day cannot paint an old response", async () => {
  for (const change of ["account", "key"]) {
    const f = fixture();
    f.block = true;
    const pending = f.live.refresh();
    f[change] = change === "account" ? "b" : "a:yesterday:0";
    f.release();
    await pending;
    assert.equal(f.applied.length, 0);
  }
});
test("a local mutation revision invalidates a response read before the save", async () => {
  const f = fixture();
  f.block = true;
  const pending = f.live.refresh();
  f.key = "a:today:1";
  f.value = { calories: 300 };
  f.release();
  await pending;
  assert.equal(f.applied.length, 0);
});
test("hiding the app pauses polling and drops an in-flight response", async () => {
  const f = fixture();
  f.block = true;
  const pending = f.live.refresh();
  f.live.pause();
  f.release();
  await pending;
  assert.equal(f.applied.length, 0);
  const reads = f.reads;
  await f.live.refresh();
  assert.equal(f.reads, reads);
});
test("failed connections keep the current view and the next poll can recover", async () => {
  let fail = true,
    value = 1,
    applied = 0;
  const live = createJournalLive({
    context: () => ({ account: "a", key: "same" }),
    canRefresh: () => true,
    current: () => value,
    read: async () => {
      if (fail) throw new Error("offline");
      return 2;
    },
    apply: (next) => {
      value = next;
      applied++;
    },
    timer: () => 1,
    cancel: () => {},
  });
  live.setUser("a");
  await live.refresh();
  assert.equal(value, 1);
  assert.equal(applied, 0);
  fail = false;
  await live.refresh();
  assert.equal(value, 2);
  assert.equal(applied, 1);
});

test("manual refresh bypasses device eligibility but still respects editing guards", async () => {
  let editing = false,
    reads = 0;
  const live = createJournalLive({
    context: () => ({ account: "a", key: "same" }),
    canRefresh: ({ manual }) => manual && !editing,
    current: () => 1,
    read: async (_, { manual }) => {
      assert.equal(manual, true);
      reads++;
      return 2;
    },
    apply: () => {},
    timer: () => 1,
    cancel: () => {},
  });
  live.setUser("a");
  assert.equal((await live.refresh()).status, "blocked");
  assert.equal((await live.refresh({ manual: true })).status, "updated");
  editing = true;
  assert.equal((await live.refresh({ manual: true })).status, "blocked");
  assert.equal(reads, 1);
});

test("manual refresh reports network errors instead of claiming success", async () => {
  const error = new Error("offline");
  const live = createJournalLive({
    context: () => ({ account: "a", key: "same" }),
    canRefresh: () => true,
    current: () => 1,
    read: async () => {
      throw error;
    },
    apply: () => assert.fail("Must retain view"),
    timer: () => 1,
    cancel: () => {},
  });
  live.setUser("a");
  const result = await live.refresh({ manual: true });
  assert.equal(result.status, "error");
  assert.equal(result.error, error);
});
