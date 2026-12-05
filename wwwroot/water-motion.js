const preferenceKey = "ritmo.water-motion.v1";
let grantedInPage = false;
const clamp = (value, limit) => Math.max(-limit, Math.min(limit, value));

// Project gravity into the current screen axes; alpha/compass heading is unnecessary.
export function waterOrientation(beta, gamma, angle = 0) {
  if (!Number.isFinite(beta) || !Number.isFinite(gamma)) return null;
  const radians = Math.PI / 180,
    b = beta * radians,
    g = gamma * radians,
    a = (Number.isFinite(angle) ? angle : 0) * radians;
  const x = Math.sin(g) * Math.cos(b),
    y = Math.sin(b);
  const horizontal = x * Math.cos(a) + y * Math.sin(a),
    vertical = y * Math.cos(a) - x * Math.sin(a);
  return {
    roll: Math.atan2(horizontal, Math.max(0.3, Math.abs(vertical))) / radians,
    depth: Math.cos(b) * Math.cos(g),
  };
}
export function waterMotionTarget(sample, baseline) {
  return {
    tilt: clamp(-(sample.roll - baseline.roll) * 0.7, 18),
    depth: clamp((sample.depth - baseline.depth) * 5, 3),
  };
}
export function springWaterAxis(axis, target, elapsed) {
  const dt = Math.max(0.001, Math.min(0.032, elapsed / 1000));
  const velocity =
    axis.velocity + ((target - axis.value) * 100 - axis.velocity * 18) * dt;
  return { value: axis.value + velocity * dt, velocity };
}

export function bindWaterMotion(world, { notify = () => {} } = {}) {
  const button = world.querySelector("[data-water-motion-toggle]"),
    label = button.querySelector("span");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const mobile = matchMedia("(any-pointer: coarse)");
  const orientation = window.DeviceOrientationEvent;
  const supported =
    isSecureContext &&
    Boolean(orientation) &&
    navigator.maxTouchPoints > 0 &&
    mobile.matches &&
    window.CSS?.supports("rotate", "1deg");
  button.hidden = !supported;
  if (!supported) return () => {};
  let wanted = false,
    disposed = false,
    prompting = false,
    listening = false,
    visible = true,
    baseline = null,
    frame,
    timer,
    lastTime;
  let received = false,
    userRequested = false,
    tilt = { value: 0, velocity: 0 },
    depth = { value: 0, velocity: 0 },
    target = { tilt: 0, depth: 0 };
  try {
    wanted = localStorage.getItem(preferenceKey) === "on";
  } catch {
    /* Optional device preference. */
  }
  const allowed = () =>
    !reduced.matches && document.documentElement.dataset.motion !== "off";
  const remember = (value) => {
    wanted = value;
    try {
      localStorage.setItem(preferenceKey, value ? "on" : "off");
    } catch {}
  };
  const draw = () => {
    button.disabled = prompting || !allowed();
    button.setAttribute("aria-pressed", String(wanted));
    label.textContent = !allowed()
      ? "Movimiento pausado"
      : prompting
        ? "Activando…"
        : wanted
          ? listening
            ? received
              ? "Movimiento activo"
              : "Mové el celu"
            : "Movimiento en pausa"
          : "Mover con el celu";
    button.title = !allowed()
      ? "Activá las animaciones para mover el agua"
      : wanted
        ? "Pausar el movimiento del agua"
        : "Mover el agua al inclinar el celular";
  };
  const neutral = () => {
    cancelAnimationFrame(frame);
    frame = undefined;
    lastTime = undefined;
    baseline = null;
    tilt = { value: 0, velocity: 0 };
    depth = { value: 0, velocity: 0 };
    target = { tilt: 0, depth: 0 };
    world.style.removeProperty("--water-tilt");
    world.style.removeProperty("--water-depth");
    delete world.dataset.waterMotion;
  };
  const tick = (time) => {
    frame = undefined;
    if (disposed || !listening) return;
    const dt = lastTime === undefined ? 16 : time - lastTime;
    lastTime = time;
    tilt = springWaterAxis(tilt, target.tilt, dt);
    depth = springWaterAxis(depth, target.depth, dt);
    world.style.setProperty(
      "--water-tilt",
      `${clamp(tilt.value, 22).toFixed(2)}deg`,
    );
    world.style.setProperty(
      "--water-depth",
      `${clamp(depth.value, 4).toFixed(2)}px`,
    );
    if (
      Math.abs(tilt.value - target.tilt) > 0.015 ||
      Math.abs(tilt.velocity) > 0.015 ||
      Math.abs(depth.value - target.depth) > 0.015 ||
      Math.abs(depth.velocity) > 0.015
    )
      frame = requestAnimationFrame(tick);
    else lastTime = undefined;
  };
  const sample = (event) => {
    if (!listening) return;
    const point = waterOrientation(
      event.beta,
      event.gamma,
      window.screen.orientation?.angle ?? window.orientation ?? 0,
    );
    if (!point) return;
    const first = !received;
    received = true;
    clearTimeout(timer);
    if (first) draw();
    if (!baseline) {
      baseline = point;
      world.dataset.waterMotion = "active";
    }
    const next = waterMotionTarget(point, baseline);
    if (
      Math.abs(next.tilt - target.tilt) < 0.08 &&
      Math.abs(next.depth - target.depth) < 0.02
    )
      return;
    target = next;
    if (frame === undefined) frame = requestAnimationFrame(tick);
  };
  const stop = () => {
    window.removeEventListener("deviceorientation", sample);
    clearTimeout(timer);
    listening = false;
    neutral();
  };
  const sync = () => {
    const permissionReady =
      typeof orientation.requestPermission !== "function" || grantedInPage;
    const shouldListen =
      !disposed &&
      wanted &&
      permissionReady &&
      allowed() &&
      !document.hidden &&
      visible &&
      mobile.matches;
    if (shouldListen && !listening) {
      listening = true;
      received = false;
      window.addEventListener("deviceorientation", sample, { passive: true });
      timer = setTimeout(() => {
        if (disposed || received) return;
        stop();
        remember(false);
        draw();
        if (userRequested)
          notify(
            "No recibimos movimiento del teléfono. Podés seguir cargando agua normalmente.",
            { tone: "info" },
          );
      }, 4000);
    } else if (!shouldListen && listening) stop();
    if (!disposed) draw();
  };
  const click = async () => {
    if (disposed || prompting || !allowed()) return;
    if (wanted) {
      remember(false);
      sync();
      return;
    }
    userRequested = true;
    prompting = true;
    draw();
    try {
      // Must run directly from the tap, before any other await, for iOS user activation.
      const permission =
        typeof orientation.requestPermission === "function"
          ? await orientation.requestPermission()
          : "granted";
      if (disposed) return;
      if (permission !== "granted") {
        remember(false);
        notify(
          "No se habilitó el movimiento. Revisá el permiso del navegador si querés activarlo.",
          { tone: "info" },
        );
        return;
      }
      grantedInPage = true;
      remember(true);
    } catch {
      if (!disposed) {
        remember(false);
        notify(
          "No pudimos activar el movimiento. El registro de agua sigue disponible.",
          { tone: "info" },
        );
      }
    } finally {
      prompting = false;
      if (!disposed) sync();
    }
  };
  const reorient = () => {
    neutral();
  };
  const observer = new MutationObserver(sync);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-motion"],
  });
  const intersection =
    typeof IntersectionObserver === "function"
      ? new IntersectionObserver(
          (entries) => {
            visible = entries[0].isIntersecting;
            sync();
          },
          { threshold: 0.05 },
        )
      : null;
  intersection?.observe(world.querySelector(".water-scene"));
  button.addEventListener("click", click);
  document.addEventListener("visibilitychange", sync);
  reduced.addEventListener("change", sync);
  mobile.addEventListener("change", sync);
  window.addEventListener("orientationchange", reorient);
  window.screen.orientation?.addEventListener("change", reorient);
  // Never trigger an iOS permission prompt on page load.
  if (typeof orientation.requestPermission === "function" && !grantedInPage)
    wanted = false;
  sync();
  return () => {
    disposed = true;
    stop();
    observer.disconnect();
    intersection?.disconnect();
    button.removeEventListener("click", click);
    document.removeEventListener("visibilitychange", sync);
    reduced.removeEventListener("change", sync);
    mobile.removeEventListener("change", sync);
    window.removeEventListener("orientationchange", reorient);
    window.screen.orientation?.removeEventListener("change", reorient);
  };
}
