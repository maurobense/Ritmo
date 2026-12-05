const { trustedUrl } = require("./policy.cjs");
const destinations = Object.freeze({
  home: "#inicio",
  nutrition: "#nutricion",
  water: "#nutricion/agua",
  training: "#entrenamiento",
  notifications: "#notificaciones",
});

function dockDestination(action) {
  if (typeof action !== "string" || !Object.hasOwn(destinations, action))
    throw new Error("Acceso no permitido.");
  return destinations[action];
}

async function navigateDock(contents, action) {
  const route = dockDestination(action);
  if (contents.isDestroyed() || !trustedUrl(contents.getURL()))
    throw new Error("Esperá a que Ritmo termine de abrir.");
  const result = await contents.executeJavaScript(`(()=>{
    if(document.querySelector('dialog[open],#content form[data-refresh-dirty="true"]'))return {blocked:true};
    location.hash=${JSON.stringify(route)};
    return {blocked:false};
  })()`);
  if (result.blocked)
    throw new Error(
      "Terminá o cerrá lo que estás editando para cambiar de sección.",
    );
  contents.focus();
  return route;
}

function currentDockRoute(contents) {
  if (!contents || contents.isDestroyed() || !trustedUrl(contents.getURL()))
    return "";
  const hash = new URL(contents.getURL()).hash;
  return /^#(?:inicio|nutricion|entrenamiento|progreso|wellness|connect|objetivos|cuenta|amigos|notificaciones)(?:\/[^\s]*)?$/.test(
    hash,
  )
    ? hash
    : "#inicio";
}

module.exports = { dockDestination, navigateDock, currentDockRoute };
