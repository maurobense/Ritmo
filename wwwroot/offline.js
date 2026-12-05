import { phoneStore } from './offline-store.js?v=54';
import { applyPending, canKeep, operationDay, operationLabel, originalRecord } from './offline-model.js?v=54';
import { requestJson } from './request-json.js?v=54';

export class RequestError extends Error {
  constructor(message, status) { super(message); this.status = status; }
}

const canonical = value => value && typeof value === 'object' ? Array.isArray(value)
  ? value.map(canonical) : Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])])) : value;
async function fingerprint(value) {
  const bytes = new TextEncoder().encode(JSON.stringify(canonical(value)));
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), byte => byte.toString(16).padStart(2, '0')).join('');
}

export function createPhoneJournal(onChange) {
  const journal = { user: null, pending: [], autoSaving: new Set(), online: navigator.onLine, storageReady: true, busy: false, shellReady: false, error: '' };
  const key = path => `cache:${journal.user.id}:${path}`;
  const change = () => onChange(journal);
  const ready = (async () => {
    try {
      journal.user = await phoneStore.get('session');
      if (journal.user) journal.pending = (await phoneStore.pending(journal.user.id)).sort((a, b) => a.createdAt - b.createdAt);
    } catch { journal.storageReady = false; }
  })();
  async function setUser(user) {
    journal.user = user;
    try {
      if (user) {
        await phoneStore.put('session', user);
        journal.pending = (await phoneStore.pending(user.id)).sort((a, b) => a.createdAt - b.createdAt);
      } else {
        await phoneStore.remove('session');
        journal.pending = [];
      }
    } catch { journal.storageReady = false; }
    change();
  }
  async function network(path, method = 'GET', payload, extra = {}) {
    const headers = { ...extra };
    if (payload !== undefined) headers['Content-Type'] = 'application/json';
    if (journal.user && !path.startsWith('access')) headers['X-Ritmo-Account'] = journal.user.id;
    let response, value;
    try {
      ({ response, value } = await requestJson(`/api/${path}`, { method, credentials: 'same-origin', headers,
        body: payload === undefined ? undefined : typeof payload === 'string' ? payload : JSON.stringify(payload) }));
    } catch {
      journal.online = false;
      change();
      throw new RequestError('Sin conexión. Tus registros quedan en este teléfono.', 0);
    }
    journal.online = response.status < 500;
    change();
    if (!response.ok) {
      const error = value ?? {};
      throw new RequestError(error.detail || (response.status === 429 ? 'Esperá un minuto y volvé a intentar.' : 'No se pudo guardar. Revisá los datos.'), response.status);
    }
    return value;
  }
  async function cache(path, value) {
    if (!journal.user || value === undefined) return;
    try {
      await phoneStore.put(key(path), value);
      if (path.startsWith('day/')) await phoneStore.put(key('last-day'), value);
    } catch { journal.storageReady = false; change(); }
  }
  async function cached(path) {
    if (!journal.user) return;
    let value = await phoneStore.get(key(path));
    if (!value && path.startsWith('day/')) {
      const day = path.slice(4);
      const last = await phoneStore.get(key('last-day'));
      if (last) value = { ...last, day, meals: [], workouts: [], steps: null, wellness: null, water: null,
        waterGoal: last.waterGoal?.day <= day ? last.waterGoal : null,
        waterTargetMl:last.waterGoal?.day<=day?last.waterGoal.baseMl:2000,
        waterTarget:{baseMl:last.waterGoal?.day<=day?last.waterGoal.baseMl:2000,trainingMl:0,stepsMl:0},
        goal: last.goal?.day <= day ? last.goal : null };
    }
    return value;
  }
  async function withPending(path, value) {
    if (!journal.pending.length) return value;
    if (path.startsWith('day/')) {
      const catalog = await cached('catalog');
      return applyPending(value, journal.pending, catalog);
    }
    if (path === 'progress') {
      const result = structuredClone(value);
      for (const op of journal.pending.filter(op => op.path.startsWith('weights/'))) {
        result.weights = result.weights.filter(row => row.day !== op.day);
        result.weights.push({ day: op.day, ...op.payload });
      }
      result.weights.sort((a, b) => b.day.localeCompare(a.day));
      return result;
    }
    return value;
  }
  async function read(path) {
    if (path === 'access') {
      if (navigator.onLine !== false) {
        try {
          const access = await network(path);
          await setUser(access.user ?? null);
          return access;
        } catch (error) { if (error.status !== 0 && error.status < 500) throw error; }
      }
      if (journal.user) return { user: journal.user, offline: true };
      throw new RequestError('Abrí Ritmo con conexión e iniciá sesión una vez para usarlo en este teléfono.', 0);
    }
    const requestedUser = journal.user?.id;
    const local = journal.storageReady && journal.user ? await cached(path) : undefined;
    if (local && (navigator.onLine === false || !journal.online || journal.pending.length)) return withPending(path, local);
    if (navigator.onLine !== false) {
      try {
        const value = await network(path);
        if (requestedUser !== journal.user?.id) throw new RequestError('Cambió la cuenta activa. Volvé a abrir tu diario.', 401);
        await cache(path, value);
        return withPending(path, value);
      } catch (error) { if (error.status !== 0 && error.status < 500) throw error; }
    }
    if (local) return withPending(path, local);
    throw new RequestError('Esta sección todavía no está guardada en el teléfono. Podés seguir con tu entrenamiento.', 0);
  }
  async function saveOperation(op) {
    try { await phoneStore.saveOperation(op); }
    catch { throw new RequestError('El teléfono no pudo guardar el registro. Conservá esta pantalla y liberá espacio antes de continuar.', 0); }
    const position = journal.pending.findIndex(item => item.id === op.id);
    if (position < 0) journal.pending.push(op); else journal.pending[position] = op;
    change();
  }
  async function acknowledge(op, response) {
    if (journal.user?.id !== op.userId) throw new RequestError('Entrá de nuevo con la cuenta de este pendiente.', 401);
    const day = await cached(`day/${op.day}`);
    if (day) {
      const [kind, id] = op.path.split('/');
      const bucket = kind === 'meals' ? 'meals' : ['workouts', 'live-workouts', 'cardio'].includes(kind) ? 'workouts' : null;
      if (bucket) {
        day[bucket] = day[bucket].filter(row => row.id !== id);
        if (response) day[bucket].push(...(Array.isArray(response) ? response : [response]).filter(row => !day[bucket].some(existing => existing.id === row.id)));
      }
      if (kind === 'steps') day.steps = response;
      if (kind === 'water') { day.water = response; day.waterTargetMl = response.targetMl; }
      if (kind === 'water-goals') day.waterGoal = response;
      if (kind === 'wellness') day.wellness = response;
      if (kind === 'weights') day.weightKg = response.weightKg;
      if (kind === 'goals') day.goal = response;
      await cache(`day/${op.day}`, day);
    }
    await phoneStore.removeOperation(op.id);
    journal.pending = journal.pending.filter(item => item.id !== op.id);
    change();
  }
  async function send(op) {
    let support;
    try { support = await network('offline-status'); }
    catch (error) {
      if (error.status === 404) throw new RequestError('Hay una actualización pendiente en el servidor. Tus registros siguen en el teléfono.', 503);
      throw error;
    }
    if (support.version !== 1) throw new RequestError('Hay una actualización pendiente en el servidor. Tus registros siguen en el teléfono.', 503);
    const headers = { 'X-Ritmo-Operation': op.id };
    if (op.before) headers['X-Ritmo-Before'] = op.before;
    op.attempted = true;
    await saveOperation(op);
    const response = await network(op.path, op.method, op.payload, headers);
    await acknowledge(op, response);
    return response;
  }
  async function write(path, method, payload, selectedDay) {
    if (!crypto.subtle || !crypto.randomUUID) {
      if (journal.online && navigator.onLine !== false) return network(path, method, payload);
      throw new RequestError('Abrí la dirección HTTPS de Ritmo con conexión para preparar este teléfono.', 0);
    }
    if (!canKeep(path, method)) {
      if (navigator.onLine === false || !journal.online) throw new RequestError('Para cambiar la biblioteca o las rutinas necesitás conexión. El entrenamiento sí se puede registrar.', 0);
      return network(path, method, payload);
    }
    if (!journal.storageReady && journal.online && navigator.onLine !== false) return network(path, method, payload);
    if (!journal.user || !journal.storageReady) throw new RequestError('Primero abrí Ritmo con conexión para preparar el guardado en el teléfono.', 0);
    if (journal.busy) throw new RequestError('Esperá a que termine el guardado de tus pendientes.', 0);
    const day = operationDay(path, payload, selectedDay);
    const previous = journal.pending.findLast(op => op.path === path && op.method === method && method !== 'POST');
    if (previous?.attempted) throw new RequestError('Este registro tiene un envío por confirmar. Tocá «Guardar en mi diario» antes de volver a editarlo.', 0);
    const original = originalRecord(path, await cached(`day/${day}`), await cached('progress'));
    const op = { id: previous?.id ?? crypto.randomUUID(), userId: journal.user.id, path, method, payload: structuredClone(payload),
      day, label: operationLabel(path, payload), before: previous?.before ?? (method === 'POST' ? null : await fingerprint(original)),
      createdAt: previous?.createdAt ?? Date.now(), attempted: false };
    // Build the local view before accepting a record that depends on the downloaded catalog.
    const savedDay = await cached(`day/${day}`);
    if (savedDay) applyPending(savedDay, [op], await cached('catalog'));
    const waiting = journal.pending.length > 0;
    const automatic = !waiting && journal.online && navigator.onLine !== false;
    if (automatic) journal.autoSaving.add(op.id);
    try {
      await saveOperation(op);
      if (automatic) {
        try { await send(op); return { pending: false }; }
        catch (error) {
          if (error.status !== 0 && error.status < 500 && error.status !== 401) {
            await phoneStore.removeOperation(op.id);
            journal.pending = journal.pending.filter(item => item.id !== op.id);
            change();
            throw error;
          }
        }
      }
      return { pending: true };
    } finally {
      if (automatic) { journal.autoSaving.delete(op.id); change(); }
    }
  }
  async function sendPending() {
    if (journal.busy) return;
    if (journal.autoSaving.size) throw new RequestError('Esperá a que termine de guardar el registro.', 0);
    journal.busy = true; journal.error = ''; change();
    try {
      const access = await network('access');
      if (access.user?.id !== journal.user?.id) throw new RequestError('Entrá con la cuenta que usaste para estos registros. Tus pendientes siguen en este teléfono.', 401);
      for (const op of [...journal.pending]) {
        try { await send(op); }
        catch (error) {
          op.error = error.message;
          op.conflict = error.status === 409;
          await saveOperation(op);
          throw error;
        }
      }
    } catch (error) { journal.error = error.message; throw error; }
    finally { journal.busy = false; change(); }
  }
  async function keepLocal(id) {
    const op = journal.pending.find(op => op.id === id);
    if (!op?.conflict) return;
    op.before = null; delete op.error; delete op.conflict;
    await saveOperation(op);
  }
  async function forget(id) {
    if (journal.autoSaving.has(id)) throw new RequestError('Esperá a que termine de guardar el registro.', 0);
    await phoneStore.removeOperation(id);
    journal.pending = journal.pending.filter(op => op.id !== id);
    journal.error = '';
    change();
  }
  let checking = false;
  async function checkConnection() {
    if (checking || !journal.user || navigator.onLine === false || document.hidden) return;
    checking = true;
    try { await network('access'); } catch { /* The banner retains the last connection result. */ }
    finally { checking = false; }
  }
  async function refresh(path) {
    const requestedUser=journal.user?.id;
    const value=await network(path);
    if(requestedUser!==journal.user?.id)throw new RequestError('Cambió la cuenta activa. Volvé a abrir tu diario.',401);
    await cache(path,value);
    return withPending(path,value);
  }
  return Object.assign(journal, { ready, setUser, read, write, sendPending, keepLocal, forget, network, checkConnection, refresh });
}
