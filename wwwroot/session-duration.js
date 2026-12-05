export function clockMinutes(value) {
  const match=/^(?:(\d{1,2}):)?(\d{1,3}):([0-5]\d)$/.exec(value.trim());
  if(!match || (match[1]!=null && Number(match[2])>59))
    throw new Error('Escribí la duración como minutos:segundos, por ejemplo 32:58, o usá el campo Minutos con decimales.');
  const seconds=Number(match[1]??0)*3600+Number(match[2])*60+Number(match[3]);
  return Math.round(seconds/60*10000)/10000;
}
export function durationText(minutes) {
  if(!Number.isFinite(Number(minutes))||minutes==null||minutes==='')return '';
  const seconds=Math.round(Number(minutes)*60),rest=seconds%60;
  return Math.floor(seconds/60)+' min'+(rest?' '+rest+' s':'');
}
export function bindDurationHints(root) {
  const update=()=>{
    for(const input of root.querySelectorAll('input[data-connect-field="data.minutes"]')) {
      const hint=input.closest('label').querySelector('[data-duration-hint]');
      if(hint) hint.textContent=input.value===''?'Admite minutos con decimales.':durationText(input.value)+' · minutos con decimales';
    }
  };
  update();
  if(!root.dataset.durationBound){root.dataset.durationBound='true';root.addEventListener('input',update);}
}
