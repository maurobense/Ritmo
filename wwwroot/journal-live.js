const stable = (value) =>
  value && typeof value === "object"
    ? Array.isArray(value)
      ? value.map(stable)
      : Object.fromEntries(
          Object.keys(value)
            .sort()
            .map((key) => [key, stable(value[key])]),
        )
    : value;
export const journalFingerprint = (value) => JSON.stringify(stable(value));

// A read-only refresh: never reload the document, write records or replace an active editing session.
export function createJournalLive({
  context,
  canRefresh,
  read,
  current,
  apply,
  onAuth = () => {},
  timer = setTimeout,
  cancel = clearTimeout,
  interval = 20000,
}) {
  let user = null,
    scheduled,
    busy = false,
    paused = false,
    generation = 0,
    again = false;
  const plan = (delay = interval) => {
    cancel(scheduled);
    if (user && !paused) scheduled = timer(() => void refresh(), delay);
  };
  async function refresh({ manual = false } = {}) {
    cancel(scheduled);
    if (!user || paused) return { status: "blocked" };
    if (busy) {
      again = true;
      return { status: "busy" };
    }
    const requested = context();
    if (requested?.account !== user || !canRefresh({ manual })) {
      plan();
      return { status: "blocked" };
    }
    busy = true;
    again = false;
    const version = generation;
    try {
      const next = await read(requested, { manual });
      if (
        version !== generation ||
        user !== requested.account ||
        context()?.account !== requested.account ||
        context()?.key !== requested.key ||
        !canRefresh({ manual })
      )
        return { status: "stale" };
      if (journalFingerprint(next) !== journalFingerprint(current(requested))) {
        apply(next, requested);
        return { status: "updated" };
      }
      return { status: "unchanged" };
    } catch (error) {
      if (
        error.status === 401 &&
        version === generation &&
        context()?.account === requested.account &&
        context()?.key === requested.key &&
        canRefresh({ manual })
      )
        onAuth();
      // Connection failures leave the current screen and cached journal intact.
      return { status: "error", error };
    } finally {
      busy = false;
      plan(again ? 0 : interval);
    }
  }
  return {
    refresh,
    setUser(id) {
      generation++;
      user = id ?? null;
      again = Boolean(user && busy);
      plan();
    },
    pause() {
      generation++;
      paused = true;
      cancel(scheduled);
    },
    resume() {
      paused = false;
      void refresh();
    },
    stop() {
      generation++;
      user = null;
      again = false;
      cancel(scheduled);
    },
  };
}

export function preserveJournalView(container, draw) {
  const position = { x: window.scrollX, y: window.scrollY };
  const details = [...container.querySelectorAll("details")].map((node) => ({
    key:
      node.id ||
      `${node.className}:${node.querySelector("summary")?.textContent.trim()}`,
    open: node.open,
  }));
  const searches = [
    ...container.querySelectorAll("#food-search,[data-recipe-search]"),
  ].map((node) => ({
    selector: node.id ? "#" + node.id : "[data-recipe-search]",
    value: node.value,
  }));
  const filter = container.querySelector(
    '[data-library-filter][aria-pressed="true"]',
  )?.dataset.libraryFilter;
  draw();
  for (const node of container.querySelectorAll("details")) {
    const key =
      node.id ||
      `${node.className}:${node.querySelector("summary")?.textContent.trim()}`;
    const before = details.find((item) => item.key === key);
    if (before) node.open = before.open;
  }
  for (const item of searches) {
    const node = container.querySelector(item.selector);
    if (node) {
      node.value = item.value;
      node.dispatchEvent(new Event("input", { bubbles: true }));
    }
  }
  if (filter)
    container.querySelector(`[data-library-filter="${filter}"]`)?.click();
  window.scrollTo({ left: position.x, top: position.y, behavior: "instant" });
}
