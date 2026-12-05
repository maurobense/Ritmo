const routes={inicio:['','historial'],nutricion:['','agua','plan','alimentos','recetas','comunidad','compartidas'],
  entrenamiento:['','rutinas'],progreso:['','reportes'],wellness:[''],objetivos:[''],connect:['','revisar'],cuenta:['','notificaciones'],notificaciones:[''],amigos:['','recetas']};
export function parseRoute(hash='') {
  let [page='',tab='',id]=hash.replace(/^#\/?/,'').split('/');
  if(['social','mis-amigos'].includes(page))page='amigos';
  if(page==='entrenamiento'&&tab==='progreso')return {page:'progreso',tab:'',reviewId:null};
  page=Object.hasOwn(routes,page)?page:'inicio';
  tab=routes[page].includes(tab)?tab:'';
  return {page,tab,reviewId:page==='connect'&&tab==='revisar'&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id??'')?id:null};
}
