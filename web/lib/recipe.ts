import type { Ingredient, Recipe } from "./api";

/**
 * The cook's own quantities for the amounts the video never gave.
 *
 * Everything here is pure and returns new objects. The recipe that came back
 * from the server is the original and is never written to; a personalised
 * recipe is always a copy with the cook's amounts laid over it.
 */

/** Typed amounts, keyed by the ingredient's position in the recipe. */
export type Drafts = Record<number, string>;

/** What is persisted: by name, so it survives the model re-wording a list. */
export type Entry = { name: string; amount: string };

export function isByEye(item: Ingredient): boolean {
  return !item.amount || !item.amount.trim();
}

export function byEyeIndexes(recipe: Recipe): number[] {
  return recipe.ingredients.flatMap((item, index) => (isByEye(item) ? [index] : []));
}

function cleaned(drafts: Drafts): Drafts {
  const out: Drafts = {};
  for (const [key, value] of Object.entries(drafts)) {
    const trimmed = value.trim();
    if (trimmed) out[Number(key)] = trimmed;
  }
  return out;
}

/** Only the amounts that are actually filled in, and only for by-eye items. */
export function normalise(recipe: Recipe, drafts: Drafts): Drafts {
  const allowed = new Set(byEyeIndexes(recipe));
  const out: Drafts = {};
  for (const [key, value] of Object.entries(cleaned(drafts))) {
    if (allowed.has(Number(key))) out[Number(key)] = value;
  }
  return out;
}

export function sameDrafts(recipe: Recipe, a: Drafts, b: Drafts): boolean {
  const left = normalise(recipe, a);
  const right = normalise(recipe, b);
  const keys = new Set([...Object.keys(left), ...Object.keys(right)]);
  for (const key of keys) {
    if (left[Number(key)] !== right[Number(key)]) return false;
  }
  return true;
}

/** The recipe with the cook's amounts laid over the by-eye ingredients. */
export function personalise(recipe: Recipe, drafts: Drafts): Recipe {
  const mine = normalise(recipe, drafts);
  return {
    ...recipe,
    ingredients: recipe.ingredients.map((item, index) =>
      mine[index] ? { ...item, amount: mine[index], question: null } : { ...item },
    ),
  };
}

export function toEntries(recipe: Recipe, drafts: Drafts): Entry[] {
  const mine = normalise(recipe, drafts);
  return recipe.ingredients.flatMap((item, index) =>
    mine[index] ? [{ name: item.name, amount: mine[index] }] : [],
  );
}

/** Match saved entries back to ingredients by name, in order, once each. */
export function fromEntries(recipe: Recipe, entries: Entry[]): Drafts {
  const unused = [...entries];
  const out: Drafts = {};
  for (const index of byEyeIndexes(recipe)) {
    const name = recipe.ingredients[index].name.trim().toLowerCase();
    const at = unused.findIndex((entry) => entry.name.trim().toLowerCase() === name);
    if (at !== -1) {
      out[index] = unused[at].amount;
      unused.splice(at, 1);
    }
  }
  return out;
}

export function formatMinutes(minutes: number | null | undefined): string | null {
  if (!minutes || minutes < 1) return null;
  if (minutes < 60) return `${minutes} mins`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${hours} hr ${rest} mins` : `${hours} hr`;
}

/* ---------- saving on this device ---------- */

type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function defaultStore(): Store | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null; // storage blocked, e.g. a locked-down private window
  }
}

export function storageKey(recipe: Recipe): string {
  // The prefix predates the ClipCook name. Changing it would orphan every
  // quantity a cook has already saved in this browser.
  return `andaaz:mine:${recipe.title.trim().toLowerCase()}`;
}

export function loadEntries(recipe: Recipe, store: Store | null = defaultStore()): Entry[] {
  if (!store) return [];
  try {
    const parsed: unknown = JSON.parse(store.getItem(storageKey(recipe)) ?? "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (entry): entry is Entry =>
        typeof entry?.name === "string" && typeof entry?.amount === "string",
    );
  } catch {
    return [];
  }
}

/** Returns false when the browser would not let us save. */
export function saveEntries(
  recipe: Recipe,
  entries: Entry[],
  store: Store | null = defaultStore(),
): boolean {
  if (!store) return false;
  try {
    if (entries.length === 0) store.removeItem(storageKey(recipe));
    else store.setItem(storageKey(recipe), JSON.stringify(entries));
    return true;
  } catch {
    return false;
  }
}
