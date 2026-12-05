const { test } = require('node:test');
const assert = require('node:assert/strict');
const { trustedUrl, safeRoute, quiet, notificationDecision, restValue, localClock } = require('../policy.cjs');
const { RestTimer } = require('../rest-timer.cjs');
const { socialNotices } = require('../social-notices.cjs');
const a = '11111111-1111-4111-8111-111111111111', b = '22222222-2222-4222-8222-222222222222';
const now = Date.parse('2026-11-26T15:00:00Z');
const overview = { settings: { timeZone: 'America/Montevideo', quietStart: '22:00', quietEnd: '08:00', maxDailyPush: 2 }, preferences: [{ category: 'weekly', enabled: true, pushEnabled: true }] };
const row = { id: a, category: 'weekly', createdAt: new Date(now - 10000).toISOString(), expiresAt: new Date(now + 86400000).toISOString() };
test('only the exact secure Ritmo origin can navigate or invoke the bridge', () => {
  assert.equal(trustedUrl('https://ritmou.netlify.app/#inicio'), true);
  for (const value of ['http://ritmou.netlify.app', 'https://ritmou.netlify.app.attacker.test', 'https://evil@ritmou.netlify.app', 'file:///C:/secret', 'javascript:alert(1)']) assert.equal(trustedUrl(value), false);
  assert.equal(safeRoute('https://evil.test'), '#notificaciones');
  assert.equal(safeRoute('#progreso/reportes'), '#progreso/reportes');
});
test('quiet hours use the user timezone and cross midnight correctly', () => {
  assert.equal(quiet(overview.settings, now), false);
  assert.equal(quiet(overview.settings, Date.parse('2026-11-27T02:00:00Z')), true);
  assert.equal(quiet(overview.settings, Date.parse('2026-11-27T10:59:00Z')), true);
  assert.equal(quiet(overview.settings, Date.parse('2026-11-27T11:00:00Z')), false);
  assert.equal(localClock(overview.settings, Date.parse('2026-11-27T01:00:00Z')).day, '2026-11-26');
});
test('social notices distinguish a new request, acceptance and shared recipe without replaying the baseline', () => {
  const previous = { friendships: [{ id: a, status: 'outgoing' }], shares: [] };
  const next = { friendships: [{ id: a, status: 'accepted', username: 'Demo' }, { id: b, status: 'incoming', username: 'Otra demo' }], shares: [{ id: '33333333-3333-4333-8333-333333333333', username: 'Demo' }] };
  assert.equal(socialNotices(null, next, now).length, 0);
  assert.equal(socialNotices(previous, next, now).length, 3);
  assert.equal(socialNotices(next, next, now).length, 0);
});
test('notifications honor preferences, read state, expiry, deduplication and daily cap', () => {
  const state = { seen: [], count: 0 };
  assert.equal(notificationDecision(row, overview, state, now), 'show');
  assert.equal(notificationDecision({ ...row, readAt: 'today' }, overview, state, now), 'ignore');
  assert.equal(notificationDecision(row, overview, { seen: [a] }, now), 'ignore');
  assert.equal(notificationDecision({ ...row, expiresAt: new Date(now - 1).toISOString() }, overview, state, now), 'ignore');
  assert.equal(notificationDecision({ ...row, category: 'rest' }, overview, state, now), 'ignore');
  assert.equal(notificationDecision(row, overview, { seen: [], day: '2026-11-26', count: 2 }, now), 'wait');
  assert.equal(notificationDecision(row, { ...overview, preferences: [{ category: 'weekly', enabled: true, pushEnabled: false }] }, state, now), 'ignore');
});
test('native rest cannot belong to a different account or schedule outside its limits', () => {
  const value = { account: a, workoutId: b, revision: now, endsAt: now + 5000 };
  assert.deepEqual(restValue(value, a, now), value);
  assert.throws(() => restValue(value, b, now));
  assert.throws(() => restValue({ ...value, endsAt: now + 3600001 }, a, now));
});
function timerFixture() {
  const store = { value: { rest: null }, save() {} };
  let current = a, enabled = true, callback, time = now; const shown = [];
  const rest = new RestTimer({ store, account: () => current, enabled: () => enabled, show: value => shown.push(value), clock: () => time,
    timer: value => { callback = value; return 1; }, cancel() {} });
  return { rest, store, shown, callback: () => callback(), setAccount: id => current = id, enabled: v => enabled = v, time: v => time = v };
}
test('rest timer cancels or extends without sending an obsolete notification', async () => {
  const f = timerFixture(), initial = { account: a, workoutId: b, revision: now, endsAt: now + 5000 };
  f.rest.schedule(initial); const old = f.store.value.rest;
  f.rest.schedule({ ...initial, revision: now + 1, endsAt: now + 15000 });
  f.time(now + 5000); await f.rest.fire(old); assert.equal(f.shown.length, 0);
  const latest = f.store.value.rest; f.rest.schedule({ ...initial, revision: now + 2, endsAt: null });
  await f.rest.fire(latest); assert.equal(f.shown.length, 0);
});
test('rest is independent of browser visibility, but never crosses account/logout or expired deadlines', async () => {
  const f = timerFixture(), value = { account: a, workoutId: b, revision: now, endsAt: now + 5000 };
  f.rest.schedule(value); f.time(now + 5000); await f.callback(); assert.equal(f.shown.length, 1);
  f.rest.schedule({ ...value, revision: now + 1 }); f.setAccount(b); await f.callback(); assert.equal(f.shown.length, 1);
  f.setAccount(a); f.rest.schedule({ ...value, revision: now + 2 }); f.time(now + 100001); await f.callback(); assert.equal(f.shown.length, 1);
});
