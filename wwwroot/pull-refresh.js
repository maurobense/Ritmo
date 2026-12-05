// Direction is decided once: horizontal drags, scrolling back from mid-page and multi-touch never refresh.
export function pullDistance(start, point, scrollTop) {
  const dx = point.x - start.x,
    dy = point.y - start.y;
  if (scrollTop > 1 || dy <= 0 || Math.abs(dx) > Math.max(8, dy * 0.8))
    return 0;
  return Math.min(88, dy * 0.48);
}

export function bindPullRefresh({
  canStart,
  refresh,
  notify,
  root = document,
}) {
  const indicator = root.createElement("div");
  indicator.className = "pull-refresh";
  indicator.hidden = true;
  indicator.setAttribute("role", "status");
  indicator.setAttribute("aria-live", "polite");
  indicator.innerHTML =
    '<span class="pull-refresh-mark" aria-hidden="true">↻</span><span data-pull-message></span>';
  root.body.append(indicator);
  const message = indicator.querySelector("[data-pull-message]");
  let start = null,
    distance = 0,
    busy = false,
    hideTimer;
  const show = (text, state = "pulling") => {
    clearTimeout(hideTimer);
    indicator.hidden = false;
    indicator.dataset.state = state;
    if (message.textContent !== text) message.textContent = text;
  };
  const hide = () => {
    start = null;
    distance = 0;
    indicator.hidden = true;
  };
  const reset = () => {
    start = null;
    distance = 0;
    if (!busy) hide();
  };
  const run = async () => {
    if (busy) return;
    if (navigator.onLine === false) {
      notify("Sin conexión. Tus datos siguen guardados.", { tone: "info" });
      return;
    }
    if (!canStart()) {
      notify("Terminá o cerrá lo que estás editando antes de actualizar.", {
        tone: "info",
      });
      return;
    }
    busy = true;
    root.documentElement.dataset.journalRefreshing = "true";
    show("Actualizando…", "loading");
    try {
      const result = await refresh();
      if (result?.status === "error") throw result.error;
      if (["blocked", "busy", "stale"].includes(result?.status)) {
        hide();
        notify(
          result.status === "busy"
            ? "Ya estamos buscando tus datos."
            : "Conservamos lo que estás haciendo. Volvé a intentar al terminar.",
          { tone: "info" },
        );
      } else {
        show("Al día", "done");
        hideTimer = setTimeout(hide, 1200);
      }
    } catch (error) {
      hide();
      notify(
        error.status === 401
          ? "Volvé a iniciar sesión. Tus registros locales siguen guardados."
          : "No pudimos actualizar. Tus datos siguen disponibles; probá de nuevo cuando tengas conexión.",
        { tone: "error" },
      );
    } finally {
      busy = false;
      delete root.documentElement.dataset.journalRefreshing;
    }
  };
  const touchStart = (event) => {
    reset();
    if (busy || event.touches.length !== 1 || window.scrollY > 1 || !canStart())
      return;
    if (
      event.target.closest(
        "input,textarea,select,button,a,[contenteditable],dialog,[data-no-pull-refresh]",
      )
    )
      return;
    for (
      let node = event.target;
      node && node !== root.body;
      node = node.parentElement
    ) {
      if (node.scrollTop > 1 || node.scrollLeft > 1) return;
    }
    start = { x: event.touches[0].clientX, y: event.touches[0].clientY };
  };
  const touchMove = (event) => {
    if (!start) return;
    if (event.touches.length !== 1 || !canStart()) {
      reset();
      return;
    }
    const point = { x: event.touches[0].clientX, y: event.touches[0].clientY };
    const dx = point.x - start.x,
      dy = point.y - start.y;
    if (
      (Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy) * 0.8) ||
      dy < -8 ||
      window.scrollY > 1
    ) {
      reset();
      return;
    }
    distance = pullDistance(start, point, window.scrollY);
    if (distance < 4) return;
    if (event.cancelable) event.preventDefault();
    show(
      navigator.onLine === false
        ? "Sin conexión"
        : distance >= 56
          ? "Soltá para actualizar"
          : "Tirá para actualizar",
    );
    indicator.style.setProperty("--pull-progress", String(distance / 56));
  };
  const touchEnd = () => {
    const ready = start && distance >= 56;
    reset();
    if (ready) void run();
  };
  const click = (event) => {
    if (!event.target.closest("[data-refresh-journal]")) return;
    event.preventDefault();
    void run();
  };
  const visibility = () => {
    if (root.hidden) reset();
  };
  root.addEventListener("touchstart", touchStart, { passive: true });
  root.addEventListener("touchmove", touchMove, { passive: false });
  root.addEventListener("touchend", touchEnd, { passive: true });
  root.addEventListener("touchcancel", reset, { passive: true });
  root.addEventListener("click", click);
  root.addEventListener("visibilitychange", visibility);
  return () => {
    clearTimeout(hideTimer);
    indicator.remove();
    root.removeEventListener("touchstart", touchStart);
    root.removeEventListener("touchmove", touchMove);
    root.removeEventListener("touchend", touchEnd);
    root.removeEventListener("touchcancel", reset);
    root.removeEventListener("click", click);
    root.removeEventListener("visibilitychange", visibility);
  };
}
