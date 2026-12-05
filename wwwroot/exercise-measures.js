export const measurements = {reps:'Repeticiones',time:'Tiempo',distance:'Distancia',intervals:'Intervalos'};
export function plannedSet(number,previous,exercise={}) {
  const mode=exercise.measurement??'reps';
  return {number,previous,reps:mode==='reps'?String(exercise.reps>0?exercise.reps:previous?.reps??''):'',
    load:previous?.loadKg!=null?String(previous.loadKg):previous?.loadPlates!=null?String(previous.loadPlates):'',
    unit:previous?.loadPlates==null?'kg':'plates',
    duration:exercise.durationSeconds==null?'':String(exercise.durationSeconds/(exercise.durationUnit==='min'?60:1)),
    distance:exercise.distanceMeters==null?'':String(exercise.distanceMeters),
    restSeconds:exercise.restSeconds==null?'':String(exercise.restSeconds),done:false};
}
const fmt = new Intl.NumberFormat('es-UY',{maximumFractionDigits:2}).format;
export const secondsCaption = seconds => Number(seconds)>0 && Number(seconds)%60===0 ? fmt(seconds/60)+' min' : fmt(seconds??0)+' s';
export const distanceCaption = meters => Number(meters)>=1000 ? fmt(meters/1000)+' km' : fmt(meters??0)+' m';
export const exerciseCaption = exercise => {
  const count=exercise.sets??1, mode=exercise.measurement??'reps';
  if(mode==='intervals') return count+' pasadas · '+secondsCaption(exercise.durationSeconds)+' de trabajo / '+secondsCaption(exercise.restSeconds)+' de pausa';
  if(mode==='time') return (count===1?'':count+' × ')+secondsCaption(exercise.durationSeconds);
  if(mode==='distance') return (count===1?'':count+' × ')+distanceCaption(exercise.distanceMeters);
  return count+' × '+exercise.reps+(exercise.repsMax&&exercise.repsMax!==exercise.reps?'–'+exercise.repsMax:'')+' reps';
};
export const setCaption = (set,measurement='reps') => measurement==='distance' ? distanceCaption(set.distanceMeters)
  : measurement==='time'||measurement==='intervals' ? secondsCaption(set.durationSeconds)+
    (measurement==='intervals'&&set.restSeconds!=null?' · '+secondsCaption(set.restSeconds)+' de pausa':'')
  : set.reps+' reps';

export function noteTarget(note,reps,max) {
  if(Number(reps)>1 || max!=null || !note) return null;
  const text=note.trim().toLowerCase();
  let m=/^(\d+)\s+pasadas?\s+de\s+(\d+)\s+(?:segundos?|s)\s+de\s+trabajo\s+y\s+(\d+)\s+(?:segundos?|s)\s+de\s+pausa\.?$/.exec(text);
  if(m) return {measurement:'intervals',sets:Number(m[1]),durationSeconds:Number(m[2]),restSeconds:Number(m[3]),reps:0};
  m=/^(\d+)\s*(minutos?|min|segundos?|s)\.?$/.exec(text);
  if(m) return {measurement:'time',durationSeconds:Number(m[1])*(m[2].startsWith('min')?60:1),reps:0};
  m=/^(\d+(?:[,.]\d+)?)\s*(metros?|m|kil[oó]metros?|km)\.?$/.exec(text);
  if(m) return {measurement:'distance',distanceMeters:Number(m[1].replace(',','.'))*(m[2].startsWith('k')?1000:1),reps:0};
  return null;
}

export function normalizeRoutineMeasures(record) {
  if(record?.kind!=='routine') return record;
  for(const day of Array.isArray(record.data?.days)?record.data.days:[]) {
    for(const ex of Array.isArray(day?.exercises)?day.exercises:[]) {
      if(!ex||typeof ex!=='object') continue;
      if(!ex.measurement && ex.durationSeconds==null && ex.restSeconds==null && ex.distanceMeters==null) {
        const inferred=noteTarget(ex.notes??ex.loadNote,ex.reps,ex.repsMax);
        if(inferred) {
          if(inferred.sets!=null&&ex.sets!=null&&inferred.sets!==ex.sets)
            throw new Error('Las pasadas de '+ex.name+' no coinciden con las indicadas en sus notas.');
          Object.assign(ex,inferred);
        } else if(ex.reps>0) ex.measurement='reps';
      } else if(!ex.measurement) ex.measurement=ex.restSeconds!=null?'intervals':ex.durationSeconds!=null?'time':'distance';
      if(ex.measurement&&ex.measurement!=='reps'&&ex.sets==null) ex.sets=1;
    }
  }
  return record;
}

export function bindConnectMeasurements(root) {
  const update=()=>{
    for(const group of root.querySelectorAll('.connect-measure-fields')) {
      const mode=group.querySelector('select[data-connect-field$=".measurement"]')?.value||'reps';
      for(const block of group.querySelectorAll('[data-measure-show]')) {
        block.hidden=!block.dataset.measureShow.split(' ').includes(mode);
        block.querySelectorAll('input,select').forEach(field=>{field.disabled=block.hidden;});
      }
    }
  };
  update();
  if(!root.dataset.measureBound) {root.dataset.measureBound='true';root.addEventListener('change',update);}
}

export function completedExercise(exercise) {
  if (exercise.legacy) return { ...exercise.legacy, completedSets: null, effort: exercise.effort, loadNote:exercise.note };
  const mode=exercise.measurement??'reps';
  const completedSets = exercise.sets.filter(set => set.done).map(set => ({ number: set.number, reps: mode==='reps'?Number(set.reps):0,
    durationSeconds:['time','intervals'].includes(mode)?Math.round(Number(set.duration)*(exercise.durationUnit==='min'?60:1)):null,
    distanceMeters:mode==='distance'?Number(set.distance):null,restSeconds:mode==='intervals'?Number(set.restSeconds):null,
    loadKg: set.unit === 'kg' && set.load !== '' ? Number(set.load) : null,
    loadPlates: set.unit === 'plates' && set.load !== '' ? Number(set.load) : null }));
  if (!completedSets.length) return null;
  return { name: exercise.name, routineExerciseId: exercise.routineExerciseId, supersetGroup:exercise.supersetGroup??null, loadNote: exercise.note, effort: exercise.effort,
    measurement:mode,durationSeconds:['time','intervals'].includes(mode)?exercise.durationSeconds??completedSets[0].durationSeconds:null,
    distanceMeters:mode==='distance'?exercise.distanceMeters??completedSets[0].distanceMeters:null,
    restSeconds:mode==='intervals'?exercise.restSeconds??completedSets[0].restSeconds:null,
    sets: completedSets.length, reps: completedSets[0].reps, completedSets };
}
