// iOS restores focus/viewport after a dialog closes. Wait for that layout before positioning the next exercise.
export function fitDialogToViewport(
  dialog,
  viewport = globalThis.visualViewport,
) {
  if (!viewport) return;
  const update = () => {
    dialog.style.setProperty("--dialog-available", `${viewport.height}px`);
    dialog.style.setProperty(
      "--dialog-offset",
      `${Math.max(0, viewport.offsetTop)}px`,
    );
  };
  const cleanup = () => {
    viewport.removeEventListener("resize", update);
    viewport.removeEventListener("scroll", update);
    dialog.style.removeProperty("--dialog-available");
    dialog.style.removeProperty("--dialog-offset");
  };
  viewport.addEventListener("resize", update, { passive: true });
  viewport.addEventListener("scroll", update, { passive: true });
  dialog.addEventListener("close", cleanup, { once: true });
  update();
  return cleanup;
}

export async function revealWorkoutBlock(
  scroller,
  target,
  {
    isCurrent = () => true,
    viewport = globalThis.visualViewport,
    frame = () => new Promise((resolve) => requestAnimationFrame(resolve)),
    focusHeading = true,
  } = {},
) {
  let previous = "",
    stable = 0;
  for (let i = 0; i < 32 && (stable < 3 || i < 8); i++) {
    await frame();
    if (!isCurrent() || !target.isConnected) return false;
    const signature = `${viewport?.height ?? 0}:${viewport?.offsetTop ?? 0}:${scroller.clientHeight}`;
    stable = signature === previous ? stable + 1 : 0;
    previous = signature;
  }
  if (!isCurrent() || !target.isConnected) return false;
  const heading = target.querySelector("summary");
  if (focusHeading) heading?.focus({ preventScroll: true });
  await frame();
  if (!isCurrent() || !target.isConnected) return false;
  const pause = scroller.querySelector("[data-rest]:not([hidden])");
  const clearance = pause ? pause.getBoundingClientRect().height + 16 : 12;
  const top =
    scroller.scrollTop +
    target.getBoundingClientRect().top -
    scroller.getBoundingClientRect().top -
    clearance;
  scroller.scrollTo({ top: Math.max(0, top), behavior: "instant" });
  return true;
}
