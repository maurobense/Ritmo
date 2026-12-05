const ORIGIN = 'https://ritmou.netlify.app';
const APP_ID = 'uy.ritmo.desktop';
const TOAST_CLSID = '{41E3AFDC-524A-42E0-BC13-520D899BBBD3}';
const TRAY_ID = '4cbdd6ab-f5c4-4925-97eb-38c88eb0f6da';
const guid = value => typeof value === 'string' && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(value);
function trustedUrl(value, origin = ORIGIN) {
  try { const url = new URL(value); return url.origin === origin && !url.username && !url.password; } catch { return false; }
}
function safeRoute(value) {
  return typeof value === 'string' && /^#[a-záéíóúñ0-9/_?=&.%-]{1,200}$/i.test(value) ? value : '#notificaciones';
}
function localClock(settings, now = Date.now()) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: settings.timeZone || 'America/Montevideo',
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(now);
  const get = name => parts.find(p => p.type === name).value;
  return { day: `${get('year')}-${get('month')}-${get('day')}`, minutes: +get('hour') * 60 + +get('minute') };
}
function quiet(settings, now) {
  const clock = localClock(settings, now);
  const minutes = value => /^\d\d:\d\d$/.test(value ?? '') ? +value.slice(0, 2) * 60 + +value.slice(3) : 0;
  const from = minutes(settings.quietStart), to = minutes(settings.quietEnd);
  return from !== to && (from < to ? clock.minutes >= from && clock.minutes < to : clock.minutes >= from || clock.minutes < to);
}
function notificationDecision(item, overview, state, now = Date.now()) {
  if (!guid(item.id) || state.seen.includes(item.id) || item.readAt || item.hidden || item.category === 'rest') return 'ignore';
  const created = Date.parse(item.createdAt), expires = Date.parse(item.expiresAt);
  if (!Number.isFinite(created) || created > now + 60000 || now - created > 86400000 || !Number.isFinite(expires) || expires <= now) return 'ignore';
  const preference = overview.preferences.find(p => p.category === item.category);
  if (!preference?.enabled || !preference.pushEnabled) return 'ignore';
  if (quiet(overview.settings, now)) return 'wait';
  const day = localClock(overview.settings, now).day;
  const count = state.day === day ? state.count : 0;
  if (count >= Math.max(1, Math.min(10, overview.settings.maxDailyPush))) return 'wait';
  return 'show';
}
function restValue(value, account, now = Date.now()) {
  if (!value || !guid(account) || value.account !== account || !guid(value.workoutId) || !Number.isSafeInteger(value.revision)
    || Math.abs(value.revision - now) > 86400000) throw new Error('El descanso no pertenece a la sesión actual.');
  if (value.endsAt != null && (!Number.isSafeInteger(value.endsAt) || value.endsAt > now + 3600000 || value.endsAt < now - 90000))
    throw new Error('El horario del descanso no es válido.');
  return { account, workoutId: value.workoutId, revision: value.revision, endsAt: value.endsAt ?? null };
}
module.exports = { ORIGIN, APP_ID, TOAST_CLSID, TRAY_ID, guid, trustedUrl, safeRoute, quiet, localClock, notificationDecision, restValue };
