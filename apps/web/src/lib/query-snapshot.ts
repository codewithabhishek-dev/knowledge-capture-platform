import type { QueryClient } from "@tanstack/react-query";

// The sidebar lists (workspaces, tags) are remembered in this browser so a returning user sees
// them at once instead of skeletons; the API answer then replaces them (see staleTime).
const STORAGE_PREFIX = "kc:snapshot:";
const SNAPSHOT_KEYS = ["workspaces", "tags"] as const;

interface Snapshot {
  userId: string;
  updatedAt: number;
  data: unknown;
}

function storage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null; // Storage can be blocked; the lists then simply load as before.
  }
}

/** Puts the saved lists of this user into the cache. A snapshot of another user is ignored. */
export function restoreSnapshots(client: QueryClient, userId: string): void {
  const store = storage();
  if (!store) return;
  for (const key of SNAPSHOT_KEYS) {
    try {
      const raw = store.getItem(STORAGE_PREFIX + key);
      if (!raw) continue;
      const snapshot = JSON.parse(raw) as Snapshot;
      if (snapshot.userId !== userId || !Array.isArray(snapshot.data)) continue;
      client.setQueryData([key], snapshot.data, { updatedAt: snapshot.updatedAt });
    } catch {
      store.removeItem(STORAGE_PREFIX + key); // Corrupt entry: drop it and load from the API.
    }
  }
}

/** Saves the lists whenever the cache updates them. Returns the unsubscribe function. */
export function persistSnapshots(client: QueryClient, userId: string): () => void {
  const store = storage();
  if (!store) return () => {};
  return client.getQueryCache().subscribe((event) => {
    if (event.type !== "updated" || event.action.type !== "success") return;
    const { queryKey, state } = event.query;
    const key = queryKey[0];
    const isSnapshotKey = SNAPSHOT_KEYS.some((name) => name === key);
    if (!isSnapshotKey || queryKey.length !== 1) return;
    const snapshot: Snapshot = { userId, updatedAt: state.dataUpdatedAt, data: state.data };
    try {
      store.setItem(STORAGE_PREFIX + String(key), JSON.stringify(snapshot));
    } catch {
      // Quota or blocked storage: skip, the cache still works in memory.
    }
  });
}

/** Called on sign-out so the next person on this browser never sees these lists. */
export function clearSnapshots(): void {
  const store = storage();
  if (!store) return;
  for (const key of SNAPSHOT_KEYS) store.removeItem(STORAGE_PREFIX + key);
}
