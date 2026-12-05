let latest, saving = false;
const fields = ['enabled', 'startup'];
const feedback = document.querySelector('#feedback');
function draw(value) {
  latest = value;
  if (!saving) for (const name of fields) document.getElementById(name).checked = value[name];
  document.querySelector('#enabled').disabled = !value.loggedIn || !value.supported;
  document.querySelector('#test').disabled = !value.enabled || !value.loggedIn;
  document.querySelector('#account-hint').textContent = !value.loggedIn ? 'Iniciá sesión en Ritmo para activar tus avisos.' : 'Los horarios, categorías y privacidad se eligen desde la campana de Ritmo.';
  document.querySelector('#version').textContent = 'Ritmo para Windows · ' + value.version;
  if (value.error) { feedback.textContent = value.error; feedback.dataset.tone = 'error'; }
}
for (const name of fields) document.getElementById(name).addEventListener('change', async () => {
  if (saving) return;
  saving = true;
  const payload = Object.fromEntries(fields.map(name => [name, document.getElementById(name).checked]));
  for (const name of fields) document.getElementById(name).disabled = true;
  try {
    const result = await window.desktop.save(payload);
    feedback.textContent = 'Listo, tus preferencias quedaron guardadas.'; feedback.dataset.tone = 'success'; latest = result;
  } catch (error) { feedback.textContent = error.message.replace(/^Error invoking remote method '[^']+': Error: /, ''); feedback.dataset.tone = 'error'; }
  finally { saving = false; for (const name of fields) document.getElementById(name).disabled = false; draw(latest); }
});
document.querySelector('#test').addEventListener('click', async event => {
  const button = event.currentTarget; button.disabled = true; feedback.textContent = 'Preparando tu aviso…';
  try { await window.desktop.test(); feedback.textContent = 'Windows recibió el aviso. Si no ves el cartel, revisá No molestar o el centro de notificaciones.'; feedback.dataset.tone = 'success'; }
  catch (error) { feedback.textContent = error.message.replace(/^Error invoking remote method '[^']+': Error: /, ''); feedback.dataset.tone = 'error'; }
  finally { button.disabled = !latest.enabled; }
});
document.querySelector('#windows').addEventListener('click', () => window.desktop.windowsSettings());
document.querySelector('#taskbar').addEventListener('click', () => window.desktop.taskbarSettings());
document.querySelector('#open').addEventListener('click', async () => { await window.desktop.open(); window.close(); });
window.desktop.changed(draw); void window.desktop.state().then(draw);
