import { dateName, e, icon, integer, intro } from './views.js?v=54';

const periodOptions = [7, 14, 30, 90];
const kcal = amount => amount == null ? '—' : `${integer(amount)} kcal`;

function historyRow(entry) {
  const { day, steps, balance } = entry;
  const logged = balance.mealsLogged > 0;
  const credit = (balance.credited ?? 0) + balance.stepCredited;
  const remaining = balance.remaining;
  const result = !logged ? 'Sin comidas registradas' : remaining == null ? 'Sin meta vigente'
    : remaining < 0 ? `${kcal(-remaining)} sobre la meta` : `${kcal(remaining)} disponibles`;
  const progress = logged && balance.budget > 0 ? Math.min(100, balance.consumed.calories / balance.budget * 100) : 0;
  return `<button type="button" class="history-row" data-action="history-day" data-day="${e(day)}">
    <span class="history-date"><strong>${dateName(day)}</strong><small>${steps == null ? 'Sin pasos cargados' : `${integer(steps)} pasos`}</small></span>
    <span><small>Consumidas</small><strong>${logged ? kcal(balance.consumed.calories) : '—'}</strong></span>
    <span><small>Meta ajustada</small><strong>${kcal(balance.budget)}</strong>
      ${credit ? `<small>+${kcal(credit)} de actividad</small>` : ''}</span>
    <span class="history-result"><strong>${result}</strong><span class="history-meter" aria-hidden="true"><span style="width:${progress}%"></span></span></span>
    ${icon('right')}</button>`;
}

export function balanceHistoryView(through, days, history) {
  const rows = history?.rows;
  const logged = rows?.filter(entry => entry.balance.mealsLogged > 0) ?? [];
  const average = logged.length ? logged.reduce((sum, entry) => sum + entry.balance.consumed.calories, 0) / logged.length : null;
  return `${intro('Resumen diario', 'Historial calórico', `Balance por fecha hasta ${dateName(through)}.`)}
    <section class="card"><div class="history-controls"><div><h2>Balance por día</h2>
      <p class="card-subtitle">Elegí una fecha para abrir su resumen.</p></div>
      <label class="field"><span>Período</span><select id="balance-period">${periodOptions.map(period =>
        `<option value="${period}"${days === period ? ' selected' : ''}>${period} días</option>`).join('')}</select></label></div>
    ${rows ? `<div class="history-overview"><span><strong>${logged.length}</strong> de ${rows.length} días con comidas</span>
      <span><strong>${kcal(average)}</strong> promedio en días con registro</span></div>${rows.map(historyRow).join('')}`
      : history?.error ? `<p class="error" role="alert">${e(history.error)}</p>` : '<p class="hint" role="status">Cargando el historial…</p>'}</section>`;
}
