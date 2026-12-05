import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';

const origin = process.env.RITMO_TEST_ORIGIN ?? 'http://127.0.0.1:5099';
assert.ok(/^http:\/\/127\.0\.0\.1:\d+$/.test(origin), 'Use a local test fixture.');
const canonical = value => value && typeof value === 'object' ? Array.isArray(value) ? value.map(canonical) :
  Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])])) : value;
const hash = value => createHash('sha256').update(JSON.stringify(canonical(value))).digest('hex');
function client() {
  const cookies = new Map();
  return async (path, { method = 'GET', payload, headers = {} } = {}) => {
    if (payload !== undefined) headers['Content-Type'] = 'application/json';
    headers.Cookie = [...cookies.entries()].map(([key, value]) => key + '=' + value).join('; ');
    const response = await fetch(origin + '/api/' + path, { method, headers,
      body: payload === undefined ? undefined : JSON.stringify(payload) });
    for (const line of response.headers.getSetCookie()) {
      const pair = line.split(';', 1)[0];
      cookies.set(pair.slice(0, pair.indexOf('=')), pair.slice(pair.indexOf('=') + 1));
    }
    const body = response.status === 204 ? null : await response.json();
    return { status: response.status, body };
  };
}
const a = client(), b = client();
const credentials = { username: 'alternativa', password: process.env.RITMO_TEST_PASSWORD ?? 'Ritmo-Connect-Integration-2026' };
assert.equal((await a('access/login', { method: 'POST', payload: credentials })).status, 204);
assert.equal((await b('access/login', { method: 'POST', payload: { username: 'cuenta2',
  password: process.env.RITMO_TEST_SECOND_PASSWORD ?? 'Ritmo-Connect-Integration-2026' } })).status, 204);
const user = (await a('access')).body.user.id;
const operation = randomUUID();
const day = '2026-11-01';
const headers = { 'X-Ritmo-Operation': operation, 'X-Ritmo-Before': hash(null), 'X-Ritmo-Account': user };
const first = await a('weights/' + day, { method: 'PUT', payload: { weightKg: 103.7 }, headers: { ...headers } });
assert.equal(first.status, 200);
const replay = await a('weights/' + day, { method: 'PUT', payload: { weightKg: 103.7 }, headers: { ...headers } });
assert.deepEqual(replay, first);
assert.equal((await a('weights/' + day, { method: 'PUT', payload: { weightKg: 104 }, headers: { ...headers } })).status, 409);
assert.equal((await b('weights/' + day, { method: 'PUT', payload: { weightKg: 103.7 }, headers: { ...headers } })).status, 401);
assert.equal((await a('weights/' + day, { method: 'PUT', payload: { weightKg: 104 },
  headers: { 'X-Ritmo-Operation': randomUUID(), 'X-Ritmo-Before': hash(null) } })).status, 409);
assert.equal((await a('weights/' + day, { method: 'PUT', payload: { weightKg: 104 },
  headers: { 'X-Ritmo-Operation': randomUUID(), 'X-Ritmo-Before': hash(first.body) } })).status, 200);

const meal = { day, mealType: 'lunch', source: 'manual', name: 'Almuerzo QA con tildes', quantity: 1,
  referenceAmount: 1, unit: 'porción', nutrition: { calories: 400, protein: 40, carbs: 20, fat: 18 } };
const mealId = randomUUID();
const duplicates = await Promise.all([1, 2].map(() => a('meals/batch', { method: 'POST', payload: [meal],
  headers: { 'X-Ritmo-Operation': mealId } })));
assert.equal(duplicates[0].status, 200);
assert.deepEqual(duplicates[1], duplicates[0]);
const recorded = (await a('day/' + day)).body.meals.filter(row => row.name === meal.name);
assert.equal(recorded.length, 1);
const edit = { ...meal, quantity: 1.5, source: 'original' };
assert.equal((await a('meals/' + recorded[0].id, { method: 'PUT', payload: edit,
  headers: { 'X-Ritmo-Operation': randomUUID(), 'X-Ritmo-Before': hash(recorded[0]) } })).status, 200);
const deleteId = randomUUID();
for (const retry of [1, 2]) {
  assert.equal((await a('meals/' + recorded[0].id, { method: 'DELETE',
    headers: { 'X-Ritmo-Operation': deleteId } })).status, 204, 'The deletion replay must stay bodyless.');
}
const cardioId=randomUUID();
const cardio={day,activity:'walking',minutes:32.58,weightKg:105.3,effort:'hard',distanceKm:4};
const cardioHeaders={'X-Ritmo-Operation':cardioId,'X-Ritmo-Account':user};
const savedCardio=await a('cardio',{method:'POST',payload:cardio,headers:{...cardioHeaders}});
assert.equal(savedCardio.status,200);
assert.deepEqual(await a('cardio',{method:'POST',payload:cardio,headers:{...cardioHeaders}}),savedCardio);
const cardioRows=(await a('day/'+day)).body.workouts.filter(row=>row.id===savedCardio.body.id);
assert.equal(cardioRows.length,1);assert.equal(cardioRows[0].minutes,32.58);
console.log('Offline receipts, concurrent retries, account isolation, conflict detection, exact decimal cardio and Unicode record hashes verified.');
