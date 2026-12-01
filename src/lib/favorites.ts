// Favorite effects, kept in this browser only (localStorage) — no account, no server.
// The library's "★ Favorites" filter and the editor's star button share this list;
// a change in one tab reaches the others through the storage event.

const KEY = "pixjuice-favs";

function read(): string[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || "[]");
    return Array.isArray(raw) ? raw.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return []; // private mode / corrupt value: start empty rather than throw
  }
}

let favs = new Set(read());
const listeners = new Set<() => void>();

function save(): void {
  try {
    localStorage.setItem(KEY, JSON.stringify([...favs]));
  } catch {
    /* storage full or blocked — the star still works for this session */
  }
  for (const fn of listeners) fn();
}

export function isFav(id: string): boolean {
  return favs.has(id);
}

export function favCount(): number {
  return favs.size;
}

/** Flip an effect in or out of the favorites; returns the new state. */
export function toggleFav(id: string): boolean {
  if (favs.has(id)) favs.delete(id);
  else favs.add(id);
  save();
  return favs.has(id);
}

export function onFavChange(fn: () => void): void {
  listeners.add(fn);
}

addEventListener("storage", (e) => {
  if (e.key !== KEY) return;
  favs = new Set(read());
  for (const fn of listeners) fn();
});
