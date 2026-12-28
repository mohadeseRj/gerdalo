import type { FavoriteType } from "@/services/favoriteService";

/** An action a guest asked for, finished once they sign in. */
export type PendingAction =
  | { kind: "favorite"; type: FavoriteType; id: number }
  | { kind: "restock"; variantId: number; productId: number | null };

const KEY = "pending-account-action";
const LIFETIME = 15 * 60 * 1000;

export function savePendingAction(storage: Pick<Storage, "setItem">, action: PendingAction, now = Date.now()) {
  storage.setItem(KEY, JSON.stringify({ action, at: now }));
}

/** Returns the waiting action once; an old or broken entry is dropped. */
export function takePendingAction(storage: Pick<Storage, "getItem" | "removeItem">, now = Date.now()): PendingAction | null {
  const raw = storage.getItem(KEY);
  if (!raw) return null;
  storage.removeItem(KEY);
  try {
    const { action, at } = JSON.parse(raw);
    return now - at <= LIFETIME && (action?.kind === "favorite" || action?.kind === "restock") ? action : null;
  } catch {
    return null;
  }
}
