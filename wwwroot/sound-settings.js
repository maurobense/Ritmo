import {icon} from './views.js?v=54';
import {soundFeedback} from './sounds.js?v=54';

export function soundSettingsView() {
  const {enabled,volume}=soundFeedback.settings;
  return `<section class="card sound-preferences" aria-labelledby="sounds-title"><div class="sound-preferences-head"><div>${icon('sound')}<h2 id="sounds-title">Sonidos</h2></div>
    <button type="button" class="sound-switch" role="switch" aria-checked="${enabled}" aria-label="Sonidos de comidas y agua" data-sound-toggle><span data-sound-label>${enabled?'Activados':'Silenciados'}</span><i aria-hidden="true"></i></button></div>
    <label class="field sound-volume"><span>Volumen <output data-sound-volume-label>${Math.round(volume*100)}%</output></span><input type="range" min="0" max="100" step="5" value="${Math.round(volume*100)}" data-sound-volume ${enabled?'':'disabled'}></label>
    <div class="sound-previews"><span>Probar</span><button type="button" class="button" data-sound-preview="water" ${enabled?'':'disabled'}>${icon('drop')}Agua</button><button type="button" class="button" data-sound-preview="food" ${enabled?'':'disabled'}>${icon('utensils')}Comida</button></div><p class="hint" data-sound-status role="status"></p></section>`;
}

export function bindSoundSettings(container) {
  const root=container.querySelector('.sound-preferences');if(!root)return;
  const toggle=root.querySelector('[data-sound-toggle]'),volume=root.querySelector('[data-sound-volume]');
  const status=root.querySelector('[data-sound-status]');
  toggle.addEventListener('click',()=>{
    const enabled=!soundFeedback.settings.enabled;
    soundFeedback.setEnabled(enabled);
    toggle.setAttribute('aria-checked',String(enabled));
    root.querySelector('[data-sound-label]').textContent=enabled?'Activados':'Silenciados';
    volume.disabled=!enabled;root.querySelectorAll('[data-sound-preview]').forEach(button=>{button.disabled=!enabled;});
    status.textContent='';if(enabled)void soundFeedback.cue('food')();
  });
  volume.addEventListener('input',()=>{
    soundFeedback.setVolume(Number(volume.value)/100);
    root.querySelector('[data-sound-volume-label]').textContent=volume.value+'%';status.textContent='';
  });
  volume.addEventListener('change',()=>{void soundFeedback.cue('water')();});
  root.addEventListener('click',async event=>{
    const button=event.target.closest('[data-sound-preview]');if(!button)return;
    const played=await soundFeedback.cue(button.dataset.soundPreview)();
    if(root.isConnected)status.textContent=played?'':soundFeedback.settings.volume===0?'Subí el volumen para probarlo.':'No se pudo reproducir el sonido en este momento.';
  });
}
