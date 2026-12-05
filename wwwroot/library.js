import { searchFoods } from "./food-search.js?v=54";

const keyFor = (user) => `ritmo.library.v1.${user}`;
const bindings = new WeakMap();
export function libraryPreferences(user, storage = globalThis.localStorage) {
  try {
    const value = JSON.parse(storage.getItem(keyFor(user)));
    return {
      favorites: Array.isArray(value?.favorites)
        ? value.favorites.filter((v) => typeof v === "string").slice(0, 500)
        : [],
      recent: Array.isArray(value?.recent)
        ? value.recent.filter((v) => typeof v === "string").slice(0, 100)
        : [],
    };
  } catch {
    return { favorites: [], recent: [] };
  }
}
export function rememberLibraryMeals(
  user,
  payload,
  storage = globalThis.localStorage,
) {
  if (!user) return;
  const entries = Array.isArray(payload) ? payload : [payload],
    current = libraryPreferences(user, storage);
  const added = entries
    .filter((row) => ["food", "recipe"].includes(row?.source) && row.sourceId)
    .map((row) => `${row.source}:${row.sourceId}`);
  if (!added.length) return;
  current.recent = [...new Set([...added, ...current.recent])].slice(0, 100);
  try {
    storage.setItem(keyFor(user), JSON.stringify(current));
  } catch {
    /* Preferences must never prevent a journal save. */
  }
}
export function quickLibraryItems(user, kind, items) {
  if (!user) return [];
  const saved = libraryPreferences(user),
    keys = [...new Set([...saved.favorites, ...saved.recent])];
  return keys
    .filter((key) => key.startsWith(kind + ":"))
    .map((key) => items.find((item) => `${kind}:${item.id}` === key))
    .filter(Boolean)
    .slice(0, 5);
}
export function bindLibrary(container, user) {
  bindings.get(container)?.abort();
  const lifecycle = new AbortController();
  bindings.set(container, lifecycle);
  const input = container.querySelector("#food-search,[data-recipe-search]"),
    grid = container.querySelector(".catalog-layout");
  if (!input || !grid) return;
  const cards = [...grid.querySelectorAll("[data-library-key]")],
    food = input.id === "food-search";
  const count = container.querySelector(
    food ? "#food-count" : "[data-recipe-count]",
  );
  let empty = container.querySelector(
    food ? "#food-search-empty" : "[data-recipe-search-empty]",
  );
  if (!empty) {
    empty = document.createElement("p");
    empty.className = "comparison-empty";
    grid.before(empty);
  }
  let filter = "all",
    preferences = libraryPreferences(user);
  function draw() {
    const subset = cards.filter(
      (card) =>
        filter === "all" ||
        preferences[filter === "favorites" ? "favorites" : "recent"].includes(
          card.dataset.libraryKey,
        ),
    );
    const matches = searchFoods(
      subset,
      input.value,
      (card) => card.dataset[food ? "foodName" : "recipeName"],
    );
    if (filter === "recent" && !input.value.trim())
      matches.sort(
        (a, b) =>
          preferences.recent.indexOf(a.item.dataset.libraryKey) -
          preferences.recent.indexOf(b.item.dataset.libraryKey),
      );
    cards.forEach((card) => {
      card.hidden = true;
    });
    for (const { item, approximate } of matches) {
      item.hidden = false;
      grid.append(item);
      const similar = item.querySelector("[data-food-approximate]");
      if (similar) similar.hidden = !approximate;
    }
    if (count)
      count.textContent = `${matches.length} ${food ? "alimentos" : "recetas"}`;
    empty.hidden = matches.length > 0;
    empty.textContent =
      filter === "favorites" && !input.value
        ? "Guardá tus favoritos con la estrella para encontrarlos acá."
        : filter === "recent" && !input.value
          ? "Acá aparecerán los alimentos y recetas que vayas registrando."
          : "No encontramos coincidencias. Probá otro nombre.";
    for (const button of container.querySelectorAll("[data-library-filter]"))
      button.setAttribute(
        "aria-pressed",
        String(button.dataset.libraryFilter === filter),
      );
    for (const button of container.querySelectorAll(
      "[data-library-favorite]",
    )) {
      const favorite = preferences.favorites.includes(
        button.dataset.libraryFavorite,
      );
      button.setAttribute("aria-pressed", String(favorite));
      button.title = favorite ? "Quitar de favoritos" : "Guardar en favoritos";
      const card = button.closest("[data-library-key]");
      button.setAttribute(
        "aria-label",
        `${button.title} · ${card?.dataset.foodName ?? card?.dataset.recipeName ?? ""}`,
      );
    }
  }
  input.addEventListener("input", draw, { signal: lifecycle.signal });
  container.addEventListener(
    "click",
    (event) => {
      const mode = event.target.closest("[data-library-filter]"),
        favorite = event.target.closest("[data-library-favorite]");
      if (mode) {
        filter = mode.dataset.libraryFilter;
        draw();
      }
      if (favorite) {
        const key = favorite.dataset.libraryFavorite;
        preferences.favorites = preferences.favorites.includes(key)
          ? preferences.favorites.filter((value) => value !== key)
          : [...preferences.favorites, key].slice(-500);
        try {
          localStorage.setItem(keyFor(user), JSON.stringify(preferences));
        } catch {}
        draw();
        favorite.focus({ preventScroll: true });
      }
    },
    { signal: lifecycle.signal },
  );
  draw();
  return () => lifecycle.abort();
}
