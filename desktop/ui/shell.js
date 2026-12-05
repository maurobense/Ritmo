const status = document.querySelector("#status");
const dock = document.querySelector("#fullscreen-dock");
const feedback = document.querySelector("#dock-feedback");
const destinations = {
  home: "#inicio",
  nutrition: "#nutricion",
  water: "#nutricion/agua",
  training: "#entrenamiento",
  notifications: "#notificaciones",
};
let latest,
  navigating = false,
  feedbackTimer;

function clock() {
  const now = new Date(),
    field = document.querySelector("#dock-clock");
  field.dateTime = now.toISOString();
  field.textContent = now.toLocaleTimeString("es-UY", {
    hour: "2-digit",
    minute: "2-digit",
  });
  field.title = now.toLocaleDateString("es-UY", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
}
function draw(value) {
  latest = value;
  status.textContent = value.enabled
    ? "Avisos activados"
    : "Avisos de escritorio";
  document.querySelector("#settings").classList.toggle("active", value.enabled);
  document.querySelector("#connection").textContent = value.online
    ? ""
    : "Sin conexión";
  document
    .querySelector("#fullscreen")
    .setAttribute("aria-pressed", String(value.fullscreen));
  dock.hidden = !value.fullscreen;
  document.body.classList.toggle("is-fullscreen", value.fullscreen);
  document.querySelector("#dock-connection").textContent = value.online
    ? "Con conexión"
    : "Sin conexión";
  document
    .querySelector("#dock-status-dot")
    .classList.toggle("offline", !value.online);
  const unread = document.querySelector("#dock-unread");
  unread.hidden = !value.enabled || !value.unread;
  unread.textContent = value.unread > 99 ? "99+" : String(value.unread ?? 0);
  for (const button of document.querySelectorAll("[data-dock-action]")) {
    button.disabled = navigating || !value.loggedIn;
    const route = destinations[button.dataset.dockAction];
    const selected =
      value.route === route ||
      (button.dataset.dockAction === "nutrition" &&
        value.route?.startsWith("#nutricion/") &&
        value.route !== "#nutricion/agua") ||
      (button.dataset.dockAction === "training" &&
        value.route?.startsWith("#entrenamiento/"));
    if (selected) button.setAttribute("aria-current", "page");
    else button.removeAttribute("aria-current");
  }
  clock();
}
async function action(work) {
  clearTimeout(feedbackTimer);
  feedback.textContent = "";
  try {
    return await work();
  } catch (error) {
    feedback.textContent = error.message.replace(
      /^Error invoking remote method '[^']+': Error: /,
      "",
    );
    feedbackTimer = setTimeout(() => {
      feedback.textContent = "";
    }, 6000);
  }
}
document
  .querySelector("#settings")
  .addEventListener(
    "click",
    () => void action(() => window.desktop.settings()),
  );
document
  .querySelector("#dock-settings")
  .addEventListener(
    "click",
    () => void action(() => window.desktop.settings()),
  );
for (const button of document.querySelectorAll("#fullscreen,#dock-exit"))
  button.addEventListener(
    "click",
    () => void action(async () => draw(await window.desktop.fullscreen())),
  );
dock.addEventListener("click", (event) => {
  const button = event.target.closest("[data-dock-action]");
  if (!button || button.disabled || navigating) return;
  navigating = true;
  draw(latest);
  void action(async () =>
    draw(await window.desktop.navigate(button.dataset.dockAction)),
  ).finally(() => {
    navigating = false;
    draw(latest);
  });
});
window.desktop.changed(draw);
void window.desktop.state().then(draw);
clock();
setInterval(() => {
  if (!document.hidden) clock();
}, 15000);
