import { badge, e, icon, intro } from './views.js?v=54';
import { notify } from './feedback.js?v=54';
import {soundSettingsView,bindSoundSettings} from './sound-settings.js?v=54';

export function accountView(user) {
  return `${intro('Tu espacio', 'Mi cuenta', 'Cuidá el acceso a tu diario.')}
    <div class="account-layout">
      <nav class="card account-destinations" aria-label="Tu Ritmo"><a href="#objetivos">${icon('target')}<span><strong>Mis objetivos</strong><small>Calorías, macros e hidratación</small></span>${icon('right')}</a><a href="#wellness">${icon('sun')}<span><strong>Mi bienestar</strong><small>Descanso, energía y sensaciones</small></span>${icon('right')}</a><a href="#cuenta/notificaciones">${icon('bell')}<span><strong>Mis avisos</strong><small>Horarios y dispositivos</small></span>${icon('right')}</a></nav>
      <section class="card account-identity">${badge('user')}<div><span class="eyebrow">Tu usuario</span>
        <h2>${e(user.username)}</h2><p>Tu entrenamiento, tus comidas y tu progreso siguen en esta cuenta.</p></div>
        <button type="button" class="button subtle" data-action="logout">${icon('logout')}Cerrar sesión</button>
        <a class="button" href="#amigos">${icon('connect')}Mis amigos y recetas compartidas</a>
      </section>
      <section class="card password-card" aria-labelledby="password-title">
        <div class="card-heading">${badge('shield')}<div><h2 id="password-title">Cambiar contraseña</h2>
          <p class="card-subtitle">Elegí una nueva clave para entrar a Ritmo.</p></div></div>
        <form id="password-form" class="form-grid">
          <input type="text" name="username" autocomplete="username" value="${e(user.username)}" hidden>
          <label class="field"><span>Contraseña actual</span><input name="currentPassword" type="password" required
            maxlength="128" autocomplete="current-password" data-private></label>
          <label class="field"><span>Nueva contraseña</span><input name="newPassword" type="password" required
            minlength="10" maxlength="128" autocomplete="new-password" aria-describedby="password-hint" data-private>
            <small id="password-hint">Entre 10 y 128 caracteres. Podés usar una frase fácil de recordar.</small></label>
          <label class="field"><span>Repetí la nueva contraseña</span><input name="confirmPassword" type="password" required
            minlength="10" maxlength="128" autocomplete="new-password" data-private></label>
          <button type="button" class="text-link password-visibility" aria-pressed="false" data-password-visibility>Mostrar contraseñas</button>
          <p class="hint password-note">${icon('shield')}Vas a seguir conectado acá. En los otros dispositivos tendrás que entrar con la nueva contraseña.</p>
          <p class="error" role="alert" data-password-error></p>
          <p class="hint" role="status" data-password-status>Preparando tu cuenta…</p>
          <button type="button" class="button" data-password-retry hidden>Reintentar conexión</button>
          <button class="button primary" type="submit" disabled>${icon('check')}Guardar nueva contraseña</button>
        </form>
      </section>
    </div><a class="report-entry" href="#cuenta/notificaciones"><div><strong>${icon('bell')} Notificaciones a tu medida</strong><p>Dispositivos, recordatorios, reportes y horarios de silencio.</p></div>${icon('right')}</a>${soundSettingsView()}`;
}

export function bindAccount(container, api, user, onAuth) {
  bindSoundSettings(container);
  const form = container.querySelector('#password-form');
  const submit = form.querySelector('[type="submit"]');
  const status = form.querySelector('[data-password-status]');
  const error = form.querySelector('[data-password-error]');
  const visibility = form.querySelector('[data-password-visibility]');
  const retry = form.querySelector('[data-password-retry]');
  const accountHeaders = { 'X-Ritmo-Account': user.id };
  let csrfToken;
  let busy = false;
  const privateFields = () => [...form.querySelectorAll('[data-private]')];
  const clear = () => {
    for (const field of privateFields()) { field.value = ''; field.type = 'password'; field.setCustomValidity(''); }
    visibility.setAttribute('aria-pressed', 'false');
    visibility.textContent = 'Mostrar contraseñas';
  };
  form.addEventListener('input', () => { form.elements.confirmPassword.setCustomValidity(''); error.textContent = ''; });
  visibility.addEventListener('click', () => {
    const visible = visibility.getAttribute('aria-pressed') !== 'true';
    for (const field of privateFields()) field.type = visible ? 'text' : 'password';
    visibility.setAttribute('aria-pressed', String(visible));
    visibility.textContent = visible ? 'Ocultar contraseñas' : 'Mostrar contraseñas';
  });
  async function prepare() {
    retry.disabled = true;
    error.textContent = '';
    try {
      const result = await api('access/security', 'GET', undefined, accountHeaders);
      if (!container.contains(form)) return;
      csrfToken = result.csrfToken;
      retry.hidden = true;
      status.textContent = 'Para guardar el cambio necesitás conexión a internet.';
      submit.disabled = false;
    } catch (failure) {
      if (!container.contains(form)) return;
      if (failure.status === 401) { onAuth(); return; }
      error.textContent = failure.status === 0 ? 'Necesitás conexión para cambiar tu contraseña.' : failure.message;
      status.textContent = 'Cuando tengas conexión, tocá Reintentar.';
      retry.hidden = false;
    } finally {
      retry.disabled = false;
    }
  }
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (busy) return;
    if (!csrfToken) return;
    if (form.elements.newPassword.value !== form.elements.confirmPassword.value) {
      form.elements.confirmPassword.setCustomValidity('Repetí la misma contraseña que elegiste arriba.');
      form.elements.confirmPassword.reportValidity();
      return;
    }
    busy = true;
    submit.disabled = true;
    error.textContent = '';
    status.textContent = 'Guardando tu nueva contraseña…';
    const payload = Object.fromEntries(privateFields().map(field => [field.name, field.value]));
    try {
      await api('access/password', 'POST', payload, { ...accountHeaders, 'X-Ritmo-CSRF': csrfToken });
      if (!container.contains(form)) return;
      clear();
      status.textContent = 'Contraseña actualizada. La próxima vez entrá con la nueva.';
      notify('Tu contraseña quedó actualizada.', { tone: 'success' });
    } catch (failure) {
      if (!container.contains(form)) return;
      if (failure.status === 401) { clear(); onAuth(); return; }
      error.textContent = failure.status === 0
        ? 'Se interrumpió la conexión. El cambio puede haberse guardado; si la contraseña actual ya no funciona, probá la nueva.'
        : failure.message;
      status.textContent = 'Tu diario y tus registros no se modificaron.';
      if (failure.status === 403) { csrfToken = null; await prepare(); }
    } finally {
      for (const name of Object.keys(payload)) payload[name] = '';
      busy = false;
      submit.disabled = !csrfToken;
    }
  });
  const lifecycle = new AbortController();
  window.addEventListener('pagehide', clear, { signal: lifecycle.signal });
  window.addEventListener('hashchange', () => { clear(); lifecycle.abort(); }, { once: true, signal: lifecycle.signal });
  retry.addEventListener('click', () => void prepare());
  void prepare();
}
