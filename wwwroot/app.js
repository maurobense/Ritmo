import { accessView, badge, button, dashboard, e, nutritionView, shell, socialStatus, trainingView } from './views.js?v=54';
import { bindGoal, dialogScroller, editorFor, goalsView, profileEditor, readGoal, routineForDay, showDialog, stepsEditor, weightEditor } from './forms.js?v=54';
import { balanceHistoryView } from './balance-history.js?v=54';
import { bindProgress, clearTimeCharts, progressView } from './progress.js?v=54';
import { activeWorkout, clearWorkoutDraft, liveWorkout } from './live-workout.js?v=54';
import { wellnessEditor, wellnessView } from './wellness.js?v=54';
import { pulseMark } from './objects.js?v=54';
import { animateView, toggleMotion } from './motion.js?v=54';
import { bindConnect, connectView } from './connect.js?v=54';
import { createPhoneJournal, RequestError } from './offline.js?v=54';
import { rememberedScreen } from './offline-store.js?v=54';
import { confirmAction, notify } from './feedback.js?v=54';
import { accountView, bindAccount } from './account.js?v=54';
import {friendsView,bindFriends,bindSocialRecipes,openRecipeShare} from './social.js?v=54';
import {parseRoute} from './navigation.js?v=54';
import {createSocialLive} from './social-live.js?v=54';
import {mealPlanView,bindMealPlan} from './meal-planner.js?v=54';
import {searchFoods} from './food-search.js?v=54';
import {bindWater,waterGoalsView,bindWaterGoals} from './water.js?v=54';
import {bindLibrary,rememberLibraryMeals} from './library.js?v=54';
import {progressNavigation} from './views.js?v=54';
import {loadPeriod} from './period-loader.js?v=54';
import {soundFeedback} from './sounds.js?v=54';
import {bindNotifications,notificationView,reportsView,bindReports} from './notifications.js?v=54';
import {createNotificationLive,notificationStatus,reconcilePushAccount,notificationDeviceId,clearPushDevice} from './push-client.js?v=54';
import {createJournalLive,preserveJournalView} from './journal-live.js?v=54';
import {bindPullRefresh} from './pull-refresh.js?v=54';

const content = document.querySelector('#content');
const dialog = document.querySelector('#editor');
const sidebar = document.querySelector('#sidebar');
const topbar = document.querySelector('#topbar');
const dates = date => `${String(date.getFullYear()).padStart(4, '0')}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
const loading = `<div class="loading product-loading" role="status"><span class="sr-only">Cargando Ritmo…</span><div class="skeleton-heading" aria-hidden="true"></div><div class="skeleton-cards" aria-hidden="true"><div></div><div></div><div></div></div></div>`;
const collection = { meal: 'meals', workout: 'workouts', cardio: 'cardio', food: 'foods', recipe: 'recipes', plan: 'routine-plans' };
const state = { day: dates(new Date()), page: 'inicio', tab: '', data: null, catalog: null, progress: null,
  access: null, registering: false, error: null, history: null, historyDays: 14, progressDays: 30, progressSummary: null,
  wellnessHistory: null, waterHistory:null, mealPlan:null, progressFilters: {} };
let sequence = 0;
let localWrites=0,dataRevision=0;
let renderedView;
let restoringScreen = false;
let disposeSocialView=()=>{};
const connectionBanner = document.querySelector('#connection-banner');
const phone = createPhoneJournal(renderConnection);

async function api(path, method = 'GET', payload, headers = {}) {
  if(method==='GET')return requestApi(path,method,payload,headers);
  localWrites++;dataRevision++;
  try{return await requestApi(path,method,payload,headers);}
  finally{localWrites--;dataRevision++;}
}
async function requestApi(path, method = 'GET', payload, headers = {}) {
  if(path==='notifications'||path.startsWith('notifications/'))return phone.network(path,method,payload,headers);
  if(path==='social'||path.startsWith('social/')) {
    const result=await phone.network(path,method,payload,headers);
    if(method!=='GET')void socialLive.refresh();
    return result;
  }
  if (path.startsWith('access/') || path.startsWith('meal-plan')) return phone.network(path, method, payload, headers);
  if (method === 'GET') return phone.read(path);
  if (path.startsWith('access') || path.startsWith('connect/')) return phone.network(path, method, payload, headers);
  return phone.write(path, method, payload, state.day);
}

const socialLive=createSocialLive({api,canPoll:()=>Boolean(state.access?.user)&&!document.hidden&&navigator.onLine!==false,
  onUpdate:(activity,changes)=>{state.socialActivity=activity;socialStatus(document,activity);
    window.dispatchEvent(new CustomEvent('ritmo-social-update',{detail:changes}));},
  onNotice:message=>{if(!document.hidden)notify(message,{tone:'info'});}});

const notificationLive=createNotificationLive({api,canPoll:()=>Boolean(state.access?.user)&&!document.hidden&&navigator.onLine!==false,
  onUpdate:data=>{state.notificationUnread=data.unread;notificationStatus(document,data.unread);window.dispatchEvent(new CustomEvent('ritmo-notifications-update',{detail:data}));}});
const updateNotifications=data=>{state.notificationUnread=data.unread;notificationStatus(document,data.unread);};

function journalContext(){
  let period=null;
  if(state.page==='progreso'&&!state.tab)period={property:'progressSummary',key:`${state.day}?days=${state.progressDays}`,path:`balance-history/${state.day}?days=${state.progressDays}`};
  if(state.page==='inicio'&&state.tab==='historial')period={property:'history',key:`${state.day}?days=${state.historyDays}`,path:`balance-history/${state.day}?days=${state.historyDays}`};
  if(state.page==='wellness')period={property:'wellnessHistory',key:`${state.day}?days=30`,path:`balance-history/${state.day}?days=30`};
  if(state.page==='nutricion'&&state.tab==='agua')period={property:'waterHistory',key:state.day,path:`water-history/${state.day}`};
  if(state.page==='nutricion'&&state.tab==='plan')period={property:'mealPlan',key:state.day,path:`meal-plan/${state.day}`,field:'data'};
  const account=state.access?.user?.id;
  return {account,day:state.day,period,key:JSON.stringify([account,state.day,state.page,state.tab,sequence,dataRevision,period?.key])};
}
function journalEditingBlocked(){
  return document.hidden||navigator.onLine===false||restoringScreen||localWrites||phone.busy||phone.pending.length||phone.autoSaving.size
    ||!state.access?.user||document.querySelector('dialog[open]')
    ||document.activeElement?.matches('input,select,textarea,[contenteditable="true"]')
    ||content.querySelector('form[data-refresh-dirty="true"]');
}
function journalCanRefresh({manual=false}={}){
  const pc=Boolean(globalThis.ritmoDesktop||matchMedia('(any-hover: hover) and (any-pointer: fine)').matches);
  if(!manual&&!pc||journalEditingBlocked())return false;
  if(!state.data||!state.catalog||!state.progress)return false;
  if(!['inicio','nutricion','entrenamiento','progreso','wellness',...(manual?['objetivos']:[])].includes(state.page))return false;
  if(manual&&state.page==='nutricion'&&state.tab==='plan')return Boolean(state.mealPlan?.data);
  if(state.page==='nutricion'&&['plan','comunidad','compartidas'].includes(state.tab)||state.page==='progreso'&&state.tab==='reportes')return false;
  if(state.page==='nutricion'&&state.tab==='agua'&&!disposeSocialView.canRefreshDay?.())return false;
  const period=journalContext().period;
  return !period||!state[period.property]?.pending;
}
const journalLive=createJournalLive({context:journalContext,canRefresh:journalCanRefresh,
  current:request=>({data:state.data,catalog:state.catalog,progress:state.progress,...(request.period?{period:state[request.period.property]?.[request.period.field??'rows']??null}:{})}),
  read:async(request,{manual})=>{
    const read=manual?path=>phone.refresh(path):path=>api(path);
    const [data,catalog,progress,period]=await Promise.all([read(`day/${request.day}`),read('catalog'),read('progress'),request.period?read(request.period.path):null]);
    return {data,catalog,progress,...(request.period?{period}:{})};
  },
  apply:(next,request)=>{
    state.data=next.data;state.catalog=next.catalog;state.progress=next.progress;state.error=null;
    state.history=null;state.progressSummary=null;state.wellnessHistory=null;state.waterHistory=null;state.mealPlan=null;
    if(request.period)state[request.period.property]={key:request.period.key,[request.period.field??'rows']:next.period,pending:false};
    if(state.page==='nutricion'&&state.tab==='agua'){
      disposeSocialView.refreshDay?.(state.data);disposeSocialView.refreshHistory?.(state.waterHistory);return;
    }
    preserveJournalView(content,render);
  },onAuth:requireAccess});

const componentRefresh=()=>state.page==='amigos'||state.page==='notificaciones'||state.page==='progreso'&&state.tab==='reportes'||state.page==='nutricion'&&['comunidad','compartidas'].includes(state.tab);
bindPullRefresh({
  canStart:()=>!journalEditingBlocked()&&(componentRefresh()?Boolean(disposeSocialView.refresh)&&disposeSocialView.canRefresh():journalCanRefresh({manual:true})),
  refresh:async()=>{
    const context=journalContext(),component=componentRefresh(),binding=disposeSocialView;
    const result=await (component?binding.refresh():journalLive.refresh({manual:true}));
    if(component?binding!==disposeSocialView:journalContext().key!==context.key)return {status:'stale'};
    return result;
  },
  notify
});
for(const name of ['input','change'])content.addEventListener(name,event=>{
  const form=event.target.closest('form');if(form)form.dataset.refreshDirty='true';
});

let connectionMarkup;
function renderConnection() {
  const offline = !phone.online || navigator.onLine === false;
  const visiblePending = phone.pending.filter(op => offline || !phone.autoSaving.has(op.id));
  const count = visiblePending.length;
  const open = connectionBanner.querySelector('details')?.open;
  const title = !phone.storageReady ? 'El teléfono no pudo preparar el guardado' : count
    ? `${count} ${count === 1 ? 'registro guardado' : 'registros guardados'} en este teléfono`
    : offline ? 'Sin conexión · Podés seguir registrando' : phone.shellReady ? 'Ritmo está listo para usar sin conexión' : 'Preparando Ritmo para llevar al gym…';
  const markup = `<div class="phone-status"><div><strong>${e(title)}</strong>
    ${count ? `<p>${offline ? 'Cuando vuelvas a tener internet, guardalos en tu diario.' : 'Ya tenés conexión. Podés pasarlos a tu diario.'}</p>` : ''}
    ${!phone.storageReady ? '<p>Conservá esta pantalla abierta. Revisá el espacio disponible del teléfono.</p>' : ''}</div>
    ${count ? `<button type="button" class="button primary" data-action="phone-save" ${offline || phone.busy ? 'disabled' : ''}>${phone.busy ? 'Guardando…' : 'Guardar en mi diario'}</button>` : ''}</div>
    ${phone.error ? `<p class="error" role="alert">${e(phone.error)}</p>` : ''}
    ${count ? `<details><summary>Ver lo pendiente</summary><div class="phone-pending">${visiblePending.map(op => `
      <article><div><strong>${e(op.label)}</strong><time>${e(op.day.split('-').reverse().join('/'))}</time>
      ${op.error ? `<p class="error">${e(op.error)}</p>` : ''}</div>
      ${op.conflict ? `<button type="button" class="button" data-action="phone-keep" data-id="${op.id}">Guardar mi versión</button>` : ''}
      <button type="button" class="button subtle" data-action="phone-remove" data-id="${op.id}" ${phone.busy ? 'disabled' : ''}>Quitar pendiente</button></article>`).join('')}</div></details>` : ''}`;
  connectionBanner.hidden = !phone.user || (phone.storageReady && phone.shellReady && !count && !offline && !phone.error);
  connectionBanner.dataset.offline = offline;
  document.documentElement.dataset.offline = offline;
  if (connectionMarkup !== markup) {
    connectionBanner.innerHTML = markup;
    connectionMarkup = markup;
    if (open) connectionBanner.querySelector('details')?.setAttribute('open', '');
  }
}

function route() {
  Object.assign(state,parseRoute(location.hash));
}

function render() {
  disposeSocialView();disposeSocialView=()=>{};
  clearTimeCharts(content);
  content.dataset.page = state.access?.user ? state.page : 'access';
  shell(state, sidebar, topbar);
  socialStatus(topbar,state.socialActivity);
  notificationStatus(topbar,state.notificationUnread??0);
  if (state.access && !state.access.user) {
    content.innerHTML = accessView(state.access, state.registering);
  } else if (state.access?.user && (state.page==='notificaciones'||state.page==='cuenta'&&state.tab==='notificaciones')) {
    const settings=state.page==='cuenta';content.innerHTML=notificationView(settings);
    disposeSocialView=bindNotifications(content,api,state.access.user,{settings,onUpdate:updateNotifications});
  } else if(state.access?.user&&state.page==='progreso'&&state.tab==='reportes'){
    content.innerHTML=reportsView();disposeSocialView=bindReports(content,api);
  } else if (state.page === 'cuenta' && state.access?.user) {
    content.innerHTML = accountView(state.access.user);
    bindAccount(content, api, state.access.user, requireAccess);
  } else if(state.page==='amigos'&&state.access?.user) {
    content.innerHTML=friendsView(state.tab);
    socialStatus(content,state.socialActivity);
    disposeSocialView=state.tab==='recetas'?bindSocialRecipes(content,'compartidas',api,recipeCopied,requireAccess):bindFriends(content,api,requireAccess);
  } else if (state.error) {
    content.innerHTML = `<section class="card center-card">${badge('pulse')}<h1>Conexión con Ritmo</h1><p role="alert">${e(state.error)}</p>
      ${button('Volver a intentar', 'retry', 'arrow', 'primary')}</section>`;
  } else if (state.page === 'connect' && state.access?.user) {
    content.innerHTML = connectView(state.reviewId);
    void bindConnect(content, api, { reviewId: state.reviewId, onAuth: requireAccess, onSaved: connectSaved });
  } else if (!state.data || !state.catalog) {
    content.innerHTML = loading;
  } else if (state.page === 'nutricion') {
    if(state.tab==='agua'&&state.waterHistory?.key!==state.day){
      state.waterHistory={key:state.day};void loadWaterHistory(state.waterHistory);
    }
    if(state.tab==='plan'&&state.mealPlan?.key!==state.day){
      state.mealPlan={key:state.day};
      void api(`meal-plan/${state.day}`).then(data=>{if(state.mealPlan?.key===state.day){state.mealPlan.data=data;render();}}).catch(error=>{state.mealPlan.error=error.message;render();});
    }
    content.innerHTML = nutritionView(state.data, state.catalog, state.tab,state.mealPlan?.data,(plan,catalog)=>mealPlanView(plan,catalog,state.day),state.waterHistory);
    if(state.tab==='agua'){
      const selectedDay=state.day;
      disposeSocialView=bindWater(content,state.data,state.waterHistory,{notify,selectDay:setDay,retry:()=>{state.waterHistory=null;render();},
        save:async payload=>{const result=await api(`water/${selectedDay}`,'PUT',payload);if(state.day===selectedDay){state.data.water={day:selectedDay,...payload};state.data.waterTargetMl=payload.targetMl;}return result;}});
    }
    if(['recetas','alimentos'].includes(state.tab))disposeSocialView=bindLibrary(content,state.access.user.id)??(()=>{});
    if(state.tab==='plan'&&state.mealPlan?.data)bindMealPlan(content,api,state.mealPlan.data,data=>{state.mealPlan={key:state.day,data};render();},state.catalog);
    if(['comunidad','compartidas'].includes(state.tab))disposeSocialView=bindSocialRecipes(content,state.tab,api,recipeCopied,requireAccess);
  } else if (state.page === 'entrenamiento') {
    content.innerHTML = trainingView(state.data, state.catalog, state.tab, Boolean(activeWorkout(state.access.user.id)));
  } else if (state.page === 'progreso') {
    const key = `${state.day}?days=${state.progressDays}`;
    if (state.progressSummary?.key !== key) {
      state.progressSummary = { key };
      void loadHistory(state.progressSummary, 'progreso');
    }
    try {
      content.innerHTML = progressView(state.progress, state.catalog, state.data, state.progressDays, state.progressSummary);
      bindProgress(content, state.progress, state.catalog, state.day, state.progressFilters, state.progressSummary);
    } catch(error) {
      console.error('No se pudo mostrar Progreso',error);
      content.innerHTML=`<section class="card"><h1>Progreso</h1><p>No pudimos preparar esta vista. Tus registros siguen guardados.</p><button class="button primary" data-action="retry-progress">Volver a intentar</button></section>`;
    }
  } else if (state.page === 'wellness') {
    const key = `${state.day}?days=30`;
    if (state.wellnessHistory?.key !== key) {
      state.wellnessHistory = { key };
      void loadHistory(state.wellnessHistory, 'wellness');
    }
    content.innerHTML = progressNavigation('wellness')+wellnessView(state.data, state.wellnessHistory);
  } else if (state.page === 'objetivos') {
    content.innerHTML = `${goalsView(state.data)}${waterGoalsView(state.data)}<section class="card motion-preference" aria-label="Preferencias de pantalla">
      <div><h2>Movimiento en pantalla</h2><p class="hint">Pausá las animaciones y los objetos flotantes.</p></div>
      <button type="button" class="button" data-action="motion" aria-pressed="false">Pausar animaciones</button></section>`;
    bindGoal(document.querySelector('#goal-form'));
    bindWaterGoals(content);
  } else if (state.tab === 'historial') {
    const key = `${state.day}?days=${state.historyDays}`;
    if (state.history?.key !== key) {
      state.history = { key };
      void loadHistory(state.history);
    }
    content.innerHTML = balanceHistoryView(state.day, state.historyDays, state.history);
  } else {
    content.innerHTML = dashboard(state.data, activeWorkout(state.access.user.id), routineForDay(state.catalog, state.day),
      state.access.user.username, dates(new Date()));
  }
  const view = `${content.dataset.page}/${state.tab}`;
  animateView(content, `${state.access?.user?.id}/${state.day}`, Boolean(state.data && view !== renderedView));
  renderedView = view;
}

function connectSaved() {
  state.catalog = null;
  state.history = null;
  state.progressSummary = null;
  state.wellnessHistory = null;
  state.data = null;
  state.progress = null;
}

async function recipeCopied({recipeId,register}) {
  state.catalog=await phone.refresh('catalog');
  if(register)open('meal',{source:'recipe',sourceId:recipeId});
}

async function loadHistory(request, page = 'inicio') {
  await loadPeriod(request,()=>api(`balance-history/${request.key}`));
    if (request.status === 401 && (state.history === request || state.progressSummary === request || state.wellnessHistory === request)) {
      requireAccess();
      return;
    }
  if ((state.history === request && state.page === 'inicio' && state.tab === 'historial') ||
      ((state.progressSummary === request || state.wellnessHistory === request) && state.page === page)) render();
}

async function loadWaterHistory(request){
  await loadPeriod(request,()=>api(`water-history/${request.key}`));
  if(state.waterHistory!==request)return;
  if(request.status===401){requireAccess();return;}
  if(state.page==='nutricion'&&state.tab==='agua')disposeSocialView.refreshHistory?.();
}

function requireAccess() {
  if (dialog.open) dialog.close();
  void start();
}

async function load(refreshCatalog = false) {
  const token = ++sequence;
  try {
    const [day, catalog, progress] = await Promise.all([api(`day/${state.day}`),
      refreshCatalog || !state.catalog ? api('catalog') : state.catalog,
      refreshCatalog || !state.progress ? api('progress') : state.progress]);
    if (token !== sequence) return;
    state.data = day;
    state.catalog = catalog;
    state.progress = progress;
    state.error = null;
    render();
    if (!restoringScreen) saveScreen();
  } catch (error) {
    if (token !== sequence) return;
    if (error.status === 401) {
      requireAccess();
    } else {
      state.error = error.message;
      render();
    }
  }
}

async function start() {
  journalLive.stop();
  notificationLive.stop();
  socialLive.stop();state.socialActivity=null;
  await phone.ready;
  const token = ++sequence;
  state.access = null;
  state.error = null;
  state.data = null;
  state.catalog = null;
  state.progress = null;
  state.history = null;
  state.progressSummary = null;
  state.wellnessHistory = null;
  state.waterHistory = null;
  state.progressFilters = {};
  state.registering = false;
  render();
  try {
    const access = await api('access');
    if (token !== sequence) return;
    state.access = access;
    notificationLive.setUser(access.user?.id??null);
    journalLive.setUser(access.user?.id??null);
    void reconcilePushAccount(access.user?.id??null,api,message=>notify(message,{tone:'info'})).catch(()=>{});
    socialLive.setUser(access.user?.id??null);
    if (access.user) {
      const noticeId=new URLSearchParams(location.search).get('notice');
      const openedNotice=/^[\da-f-]{36}$/i.test(noticeId??'');
      if(openedNotice){
        void api('notifications').then(data=>api('notifications/read','POST',{ids:[noticeId]},{'X-Ritmo-CSRF':data.csrfToken})).then(()=>notificationLive.refresh()).catch(()=>{});
        const cleanUrl=new URL(location.href);cleanUrl.searchParams.delete('notice');history.replaceState(null,'',cleanUrl);
      }
      const saved = rememberedScreen(access.user.id);
      if (saved && !state.data && !openedNotice) {
        restoringScreen = true;
        state.day = saved.day ?? state.day;
        state.historyDays = saved.historyDays ?? state.historyDays;
        state.progressDays = saved.progressDays ?? state.progressDays;
        state.progressFilters = saved.progressFilters ?? {};
        if (saved.hash && (!location.hash || location.hash === '#inicio')) {
          history.replaceState(null, '', saved.hash);
          route();
        }
      }
      const returnTo = new URLSearchParams(location.search).get('connectReturn');
      if (returnTo?.startsWith('/connect/oauth/authorize?')) {
        const url = new URL(returnTo, location.origin);
        if (url.origin === location.origin && url.pathname === '/connect/oauth/authorize') { location.replace(url.href); return; }
      }
      if (state.page === 'connect') render();
      else await load(true);
      if (saved?.dialog?.kind && state.data && !openedNotice) {
        if (saved.dialog.kind === 'workout' && !saved.dialog.fields?.length) open('workout', saved.dialog.data);
        else restoreDialog(saved.dialog);
      }
      if (saved && !dialog.open && !openedNotice) window.scrollTo(0, saved.scroll ?? 0);
      restoringScreen = false;
    }
    else render();
  } catch (error) {
    if (token !== sequence) return;
    state.error = error.message;
    render();
  }
}

function setDay(day) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || day === state.day || day < '0001-01-01') return;
  state.day = day;
  state.data = null;
  state.error = null;
  render();
  void load();
}

function shiftDay(amount) {
  const day = new Date(`${state.day}T12:00:00`);
  day.setDate(day.getDate() + amount);
  setDay(dates(day));
}

function showToast(message, success = false) {
  notify(message, { tone: success ? 'success' : 'info' });
}

async function mutate(form, path, method, data, message, onSaved) {
  const submit = form.querySelector('[type="submit"]');
  const errorLabel = form.querySelector('.error');
  if (submit.disabled) return;
  const sound=method==='POST'&&/^meals(?:\/batch)?$/.test(path)?soundFeedback.cue('food'):null;
  const inDialog = dialog.contains(form);
  const trigger = inDialog ? dialogTrigger : null;
  submit.disabled = true;
  submit.dataset.pending = 'true';
  const submitLabel = submit.textContent;
  submit.textContent = method === 'DELETE' ? 'Eliminando…' : 'Guardando…';
  errorLabel.textContent = '';
  if (inDialog) dialog.dataset.busy = 'true';
  try {
    const saved = await api(path, method, data);
    if(/^meals(?:\/|$)/.test(path)&&method!=='DELETE')rememberLibraryMeals(state.access?.user?.id,data);
    void sound?.();
    state.history = null;
    state.progressSummary = null;
    state.wellnessHistory = null;
    onSaved?.();
    if (inDialog && dialog.open) dialog.close();
    if (message) showToast(saved?.pending ? 'Guardado en este teléfono. Lo vas a poder pasar a tu diario cuando tengas conexión.' : message, true);
    await load(true);
    if (trigger) {
      const match = [...document.querySelectorAll('[data-action]')].find(control =>
        control.dataset.action === trigger.action && control.dataset.id === trigger.id && control.dataset.meal === trigger.meal &&
        control.dataset.startWithDay === trigger.startWithDay && control.dataset.day === trigger.day);
      (match ?? content).focus({ preventScroll: true });
    }
  } catch (error) {
    if (error.status === 401) requireAccess();
    else errorLabel.textContent = error.status === 0 && method === 'POST'
      ? 'Se perdió la conexión. Revisá el diario antes de intentar guardar otra vez.'
      : error.message;
  } finally {
    submit.disabled = false;
    delete submit.dataset.pending;
    submit.textContent = submitLabel;
    if (inDialog) delete dialog.dataset.busy;
  }
}

function getRecord(kind, id) {
  if (!id) return null;
  if (kind === 'meal') return state.data.meals.find(item => item.id === id);
  if (kind === 'workout' || kind === 'cardio') return state.data.workouts.find(item =>
    item.id === id && Boolean(item.cardioActivity) === (kind === 'cardio'));
  return state.catalog[kind === 'plan' ? 'routinePlans' : collection[kind]].find(item => item.id === id);
}

let dialogTrigger;
function open(kind, data) {
  const entry = getRecord(kind, data.id);
  if (data.id && !entry) return;
  if (entry?.pending) { showToast('Este registro ya está guardado en el teléfono. Pasalo al diario antes de editarlo.'); return; }
  dialogTrigger = { ...data, action: kind };
  dialog.dataset.kind = kind;
  dialog.dataset.record = JSON.stringify(data);
  if (kind === 'workout' && (!entry || entry.exercises.some(exercise => exercise.completedSets?.length))) {
    const model = liveWorkout({ ...state, notificationApi: api }, entry, data.routine);
    dialog.classList.add('live-dialog');
    dialog.addEventListener('close', () => {
      dialog.classList.remove('live-dialog');
      if (!dialog.dataset.busy) render();
    }, { once: true });
    showDialog(dialog, model, (form, payload) => {
      if (!payload) return;
      form.inert = true;
      const path = entry ? `workouts/${entry.id}` : `live-workouts/${model.id}`;
      void mutate(form, path, 'PUT', payload, entry ? 'Cambios guardados.' : 'Sesión guardada.',
        () => clearWorkoutDraft(model.userId, model.id, Boolean(entry))).finally(() => { form.inert = false; });
    }, entry ? 'Guardar cambios' : 'Finalizar y guardar');
    return;
  }
  const model = editorFor(kind, { ...state }, entry, {...data,accountId:state.access?.user?.id});
  if (kind === 'meal') model.presentation = 'meal-sheet';
  const path = entry ? `${collection[kind]}/${entry.id}` : kind === 'meal' ? 'meals/batch' : collection[kind];
  showDialog(dialog, model, (form, payload) => void mutate(form, path, entry ? 'PUT' : 'POST', payload,
    entry ? 'Cambios guardados.' : 'Registro guardado.'));
}

async function activatePlan(control) {
  control.disabled = true;
  try {
    await api(`routine-plans/${control.dataset.id}/active`, 'PUT');
    await load(true);
    showToast('Rutina activada.', true);
  } catch (error) {
    if (error.status === 401) requireAccess();
    else notify(error.message, { tone: 'error' });
  } finally {
    control.disabled = false;
  }
}

function openWeight(data) {
  const day = data.day ?? state.day;
  const entry = state.progress.weights.find(row => row.day === day);
  dialogTrigger = { ...data };
  dialog.dataset.kind = 'weight';
  dialog.dataset.record = JSON.stringify(data);
  showDialog(dialog, weightEditor(day, entry), (form, payload) =>
    void mutate(form, `weights/${day}`, 'PUT', payload, 'Peso corporal guardado.'));
}

function openWellness(data) {
  const day = data.day ?? state.day;
  const entry = day === state.day ? state.data.wellness : state.wellnessHistory?.rows?.find(row => row.day === day)?.wellness;
  dialogTrigger = { ...data };
  dialog.dataset.kind = 'wellness-edit';
  dialog.dataset.record = JSON.stringify(data);
  showDialog(dialog, wellnessEditor(day, entry), (form, payload) =>
    void mutate(form, `wellness/${day}`, 'PUT', payload, 'Check-in guardado.'));
}

function openBalanceEditor(action) {
  const steps = action === 'steps';
  const model = steps ? stepsEditor(state.data) : profileEditor(state.data);
  dialogTrigger = { action };
  dialog.dataset.kind = action;
  dialog.dataset.record = '{}';
  showDialog(dialog, model, (form, payload) => void mutate(form, steps ? `steps/${state.day}` : 'profile',
    'PUT', payload, steps ? 'Pasos guardados.' : 'Altura guardada.'));
}

function remove(data) {
  const { id, kind } = data;
  const entry = getRecord(kind, id);
  if (!entry) return;
  if (entry.pending) { showToast('Podés quitar este registro desde «Ver lo pendiente».'); return; }
  dialog.dataset.kind = '';
  dialogTrigger = { action: 'delete', id };
  const food=kind==='food';
  showDialog(dialog, { title: food?'Ocultar de mis alimentos':'Eliminar registro', copy: food?
    `«${e(entry.name)}» se ocultará solo para vos. Los demás seguirán viéndolo. Tus recetas y comidas registradas se conservan. Podés volver a agregarlo cuando quieras.`:`¿Querés eliminar «${e(entry.name)}»?`, fields: '', danger: true },
    form => void mutate(form, `${collection[kind]}/${id}`, 'DELETE', undefined, food?'Alimento oculto solo para vos.':'Registro eliminado.'), food?'Ocultar para mí':'Eliminar');
  dialog.querySelector('[data-action="close"].button')?.focus();
}

async function login(form) {
  const errorLabel = form.querySelector('.error');
  const submit = form.querySelector('button');
  submit.disabled = true;
  errorLabel.textContent = '';
  try {
    await api(`access/${form.dataset.mode}`, 'POST', { username: form.elements.username.value, password: form.elements.password.value });
    await start();
    content.focus({ preventScroll: true });
  } catch (error) {
    errorLabel.textContent = error.message;
  } finally {
    submit.disabled = false;
  }
}

async function logout() {
  if (phone.pending.length && !await confirmAction({
    title: 'Tenés registros pendientes',
    message: 'Los registros de este teléfono quedarán pendientes en tu cuenta. Podés guardarlos en tu diario cuando vuelvas a entrar.',
    confirmLabel: 'Cerrar sesión', cancelLabel: 'Seguir en Ritmo'
  })) return;
  try {
    await api('access/logout', 'POST',undefined,{'X-Ritmo-Device':notificationDeviceId()});
    await clearPushDevice().catch(()=>{});notificationLive.stop();
    await phone.setUser(null);
    await start();
  } catch (error) {
    notify(error.message, { tone: 'error' });
  }
}

async function changePending(action, id) {
  const operation = phone.pending.find(item => item.id === id);
  if (!operation) return;
  const replacing = action === 'keep';
  const accepted = await confirmAction({
    title: replacing ? '¿Guardar tu versión?' : '¿Quitar este pendiente?',
    message: replacing ? 'El registro del diario se reemplazará con lo que cargaste en este teléfono: ' + operation.label + '.'
      : 'Se quitará del teléfono: ' + operation.label + '. Si todavía no llegó al diario, perderás ese registro.',
    confirmLabel: replacing ? 'Guardar mi versión' : 'Quitar pendiente',
    cancelLabel: replacing ? 'Conservar diario' : 'Conservarlo', danger: true
  });
  if (!accepted) return;
  try {
    if (replacing) {
      await phone.keepLocal(id);
      await savePending();
    } else {
      await phone.forget(id);
      await load(true);
      notify('Pendiente quitado de este teléfono.', { tone: 'success' });
    }
  } catch (error) {
    notify(error.message, { tone: 'error' });
  }
}

window.addEventListener('hashchange', () => {
  if (dialog.open && !dialog.dataset.busy) dialog.close();
  route();
  render();
  if (state.access?.user && state.page !== 'connect' && !state.data) void load();
  window.scrollTo(0, 0);
  content.focus({ preventScroll: true });
});
document.addEventListener('click', event => {
  const control = event.target.closest('[data-action]');
  if (!control) return;
  const data = control.dataset;
  if (data.action === 'close' && !dialog.dataset.busy) dialog.close();
  if (data.action === 'date-prev') shiftDay(-1);
  if (data.action === 'date-next') shiftDay(1);
  if (data.action === 'retry') void start();
  if (data.action === 'retry-progress') { state.progressSummary=null;state.progressFilters={};render(); }
  if (data.action === 'switch-access') {
    state.registering = !state.registering;
    render();
    document.querySelector('#login-form [name="username"]')?.focus();
  }
  if (data.action === 'logout') void logout();
  if(data.action==='share-recipe') {
    const recipe=state.catalog?.recipes.find(row=>row.id===data.id);
    if(recipe)void openRecipeShare(recipe,api,requireAccess);
  }
  if (data.action === 'phone-save') void savePending();
  if (data.action === 'phone-keep') void changePending('keep', data.id);
  if (data.action === 'phone-remove') void changePending('remove', data.id);
  if (!state.data || !state.catalog) return;
  if (data.action === 'steps' || data.action === 'profile') openBalanceEditor(data.action);
  if (data.action === 'history-day') {
    setDay(data.day);
    location.hash = '#inicio';
  }
  if (data.action === 'weight') openWeight(data);
  if (data.action === 'motion') toggleMotion();
  if (data.action === 'wellness-day') setDay(data.day);
  if (data.action === 'wellness-edit') openWellness(data);
  if (data.action === 'activate-plan') void activatePlan(control);
  if (data.action === 'delete') remove(data);
  if (Object.hasOwn(collection, data.action)) open(data.action, data);
});
document.addEventListener('change', event => {
  if (event.target.id === 'day-picker') setDay(event.target.value);
  if (event.target.id === 'balance-period') {
    state.historyDays = Number(event.target.value);
    render();
    document.querySelector('#balance-period')?.focus();
  }
  if (['progress-period', 'comparison-period'].includes(event.target.id)) {
    state.progressDays = Number(event.target.value);
    render();
    document.getElementById(event.target.id)?.focus({ preventScroll: true });
  }
});
document.addEventListener('input', event => {
  if (event.target.id !== 'food-search') return;
  if(content.querySelector('[data-library-filter]'))return;
  const cards=[...content.querySelectorAll('[data-food-name]')];
  cards.forEach((card,index)=>{card.dataset.searchOrder??=String(index);});
  cards.sort((a,b)=>Number(a.dataset.searchOrder)-Number(b.dataset.searchOrder));
  const results=searchFoods(cards,event.target.value,card=>card.dataset.foodName);
  cards.forEach(card=>{card.hidden=true;});
  for(const {item:card,approximate}of results){card.hidden=false;card.querySelector('[data-food-approximate]').hidden=!approximate;}
  content.querySelector('.catalog-layout')?.append(...results.map(result=>result.item));
  const shown=results.length,similar=results.filter(result=>result.approximate).length;
  content.querySelector('#food-count').textContent = `${shown===1?'1 alimento':`${shown} alimentos`}${similar?` · ${similar} ${similar===1?'coincidencia similar':'coincidencias similares'}`:''}`;
  content.querySelector('#food-search-empty').hidden = shown > 0;
});
document.addEventListener('submit', event => {
  if(event.target.id==='water-goal-form'){
    event.preventDefault();const form=event.target;
    void mutate(form,`water-goals/${state.day}`,'PUT',Object.fromEntries(['baseMl','trainingHourMl','thousandStepsMl'].map(name=>[name,Number(form.elements[name].value)])),'Meta de agua guardada.',()=>{state.waterHistory=null;});
    return;
  }
  if (event.target.id === 'goal-form') {
    event.preventDefault();
    if(!event.target.reportValidity())return;
    void mutate(event.target, `goals/${state.day}`, 'PUT', readGoal(event.target), 'Objetivos guardados.');
  }
  if (event.target.id === 'login-form') {
    event.preventDefault();
    void login(event.target);
  }
});
dialog.addEventListener('cancel', event => {
  if (dialog.dataset.busy) event.preventDefault();
});
async function savePending() {
  try {
    await phone.sendPending();
    showToast('Todo quedó guardado en tu diario.', true);
    if (!dialog.open) await load(true);
  } catch (error) {
    notify(error.message, { tone: 'error' });
    if (error.status === 401 && !dialog.open) requireAccess();
  }
}

function captureFields(container) {
  return [...container.querySelectorAll('input[name],select[name],textarea[name]')]
    .filter(field => field.type !== 'password').map(field => ({ name: field.name, value: field.value, checked: field.checked, type: field.type }));
}
function saveScreen() {
  if (!state.access?.user || restoringScreen) return;
  const current = dialog.open && dialog.dataset.kind ? { kind: dialog.dataset.kind, data: JSON.parse(dialog.dataset.record ?? '{}'),
    fields: dialog.querySelector('.live-form') ? [] : captureFields(dialog), items: dialog.querySelectorAll('[data-meal-item]').length,
    rows: dialog.querySelector('[data-rows]')?.children.length,
    scroll: dialogScroller(dialog).scrollTop } : null;
  rememberedScreen(state.access.user.id, { day: state.day, hash: location.hash, scroll: window.scrollY, dialog: current,
    historyDays: state.historyDays, progressDays: state.progressDays, progressFilters: state.progressFilters });
}
function restoreDialog(saved) {
  if (['meal', 'cardio', 'workout'].includes(saved.kind)) open(saved.kind, saved.data);
  if (saved.kind === 'weight') openWeight(saved.data);
  if (saved.kind === 'wellness-edit') openWellness(saved.data);
  if (['steps', 'profile'].includes(saved.kind)) openBalanceEditor(saved.kind);
  if (!dialog.open) return;
  while (dialog.querySelectorAll('[data-meal-item]').length < Math.min(50, saved.items ?? 0)) {
    const add = dialog.querySelector('[data-add-row]');
    if (!add || add.disabled) break;
    add.click();
  }
  while ((dialog.querySelector('[data-rows]')?.children.length ?? 0) < Math.min(50, saved.rows ?? 0)) {
    const add = dialog.querySelector('[data-add-row]');
    if (!add || add.disabled) break;
    add.click();
  }
  const used = {};
  for (const item of saved.fields ?? []) {
    const fields = [...dialog.querySelectorAll('[name]')].filter(field => field.name === item.name &&
      (item.type !== 'radio' || field.value === item.value));
    const index = item.type === 'radio' ? 0 : (used[item.name] ?? 0);
    const field = fields[index];
    used[item.name] = index + 1;
    if (!field) continue;
    if (item.type === 'radio' || item.type === 'checkbox') field.checked = item.checked;
    else field.value = item.value;
    field.dispatchEvent(new Event('change', { bubbles: true }));
    field.dispatchEvent(new Event('input', { bubbles: true }));
  }
  dialogScroller(dialog).scrollTop = saved.scroll ?? 0;
}
document.addEventListener('input', saveScreen);
document.addEventListener('change', saveScreen);
dialog.addEventListener('close', () => { delete dialog.dataset.kind; delete dialog.dataset.record; saveScreen();void journalLive.refresh(); });
window.addEventListener('pagehide', saveScreen);
window.addEventListener('hashchange', saveScreen);
let screenSaveTimer;
window.addEventListener('scroll', () => {
  clearTimeout(screenSaveTimer);
  screenSaveTimer = setTimeout(saveScreen, 200);
}, { passive: true });
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {saveScreen();socialLive.pause();notificationLive.pause();journalLive.pause();soundFeedback.cancel();}
  else {void phone.checkConnection().then(()=>journalLive.resume());void socialLive.refresh();void notificationLive.refresh();}
});
window.addEventListener('offline', () => { socialLive.pause();notificationLive.pause();phone.online = false; renderConnection(); saveScreen(); });
window.addEventListener('online', () => { void phone.checkConnection().then(()=>journalLive.resume());void socialLive.refresh();void notificationLive.refresh(); });
window.addEventListener('focus',()=>{void phone.checkConnection().then(()=>journalLive.resume());});
window.addEventListener('pageshow', () => { void phone.checkConnection();void socialLive.refresh();void notificationLive.refresh(); });
if(navigator.serviceWorker)navigator.serviceWorker.addEventListener('message',event=>{if(event.data?.type==='ritmo-notification')void notificationLive.refresh();
  if(event.data?.type==='ritmo-notification-open'&&event.data.account===state.access?.user?.id){
    const destination=new URL(event.data.url,location.origin);
    if(destination.origin===location.origin){
      const noticeId=destination.searchParams.get('notice');
      if(/^[\da-f-]{36}$/i.test(noticeId??''))void api('notifications').then(data=>api('notifications/read','POST',{ids:[noticeId]},{'X-Ritmo-CSRF':data.csrfToken})).then(()=>notificationLive.refresh()).catch(()=>{});
      location.hash=destination.hash;
    }
  }
  if(event.data?.type==='ritmo-push-renewal')notify('Los avisos de este dispositivo necesitan renovarse. Podés hacerlo desde Mi cuenta, Notificaciones.',{tone:'info'});});
setInterval(() => { if (!phone.online || phone.pending.length) void phone.checkConnection(); }, 20000);
window.addEventListener('beforeunload', event => {
  saveScreen();
  if (navigator.onLine === false || !phone.online) {
    event.preventDefault(); event.returnValue = '';
  }
});
document.addEventListener('keydown', event => {
  if ((navigator.onLine === false || !phone.online) && (event.key === 'F5' || ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'r'))) {
    event.preventDefault();
    showToast('Estás sin conexión. Podés seguir usando Ritmo.');
  }
});
let touchStartY = 0;
document.addEventListener('touchstart', event => { touchStartY = event.touches[0]?.clientY ?? 0; }, { passive: true });
document.addEventListener('touchmove', event => {
  if (navigator.onLine !== false && phone.online) return;
  if (event.touches.length !== 1 || event.touches[0].clientY <= touchStartY) return;
  let element = event.target;
  while (element instanceof Element) {
    if (element.scrollHeight > element.clientHeight && element.scrollTop > 0) return;
    element = element.parentElement;
  }
  if (event.cancelable) event.preventDefault();
}, { passive: false });
if (globalThis.ritmoDesktop) {
  // The installed desktop application ships its own shell/assets, independent of the network.
  phone.shellReady = true; renderConnection();
} else if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).then(() => navigator.serviceWorker.ready).then(() => {
    phone.shellReady = true; renderConnection();
    navigator.storage?.persist?.().catch(() => {});
  }).catch(() => { phone.error = 'Abrí Ritmo con conexión para terminar de prepararlo en este teléfono.'; renderConnection(); });
}
route();
void start();
