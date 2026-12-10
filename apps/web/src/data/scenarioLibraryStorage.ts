import { createEmptyCatalog, SCENARIO_LIBRARY_LIMITS, validateCatalog, type ScenarioCatalogV1 } from "./scenarioLibrary.ts";

/**
 * Browser persistence for the saved scenario library.
 *
 * Two independent scopes, never merged: "session" (this tab, the default) and "device" (kept on
 * this browser after an explicit opt-in). Browser storage is best effort: it is not encrypted,
 * synced or backed up, so names should not contain sensitive content.
 */
export type LibraryScope = "session" | "device";

export const SCENARIO_LIBRARY_STORAGE_KEY = "diagnostic-odyssey.scenario-library.v1";
export const SCENARIO_LIBRARY_SCOPE_KEY = "diagnostic-odyssey.scenario-library.scope";

/** The subset of the Web Storage API this module needs; injectable for tests and fault injection. */
export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface LoadedLibrary {
  catalog: ScenarioCatalogV1;
  raw: string | null;
  /** Set when stored data existed but was unreadable or invalid. The stored bytes are left untouched. */
  problem: string | null;
}

export type PersistOutcome =
  | { status: "saved" }
  | { status: "stale"; reason: string }
  /** The write was refused; persisted data is unchanged as far as this tab can tell. */
  | { status: "rejected"; reason: string }
  /** The write did not read back as written; what is persisted is unknown. */
  | { status: "uncertain"; reason: string };

/** Resolve the Storage object for a scope, or null where the browser blocks it (private mode, policy). */
export function storageForScope(scope: LibraryScope): StorageLike | null {
  try {
    const storage = scope === "device" ? globalThis.localStorage : globalThis.sessionStorage;
    return storage ?? null;
  } catch {
    return null;
  }
}

/** A corrupt or unsupported library never displaces the workspace defaults: it loads as empty with a notice. */
export function loadLibrary(storage: StorageLike | null): LoadedLibrary {
  if (!storage) return { catalog: createEmptyCatalog(), raw: null, problem: null };
  let raw: string | null;
  try {
    raw = storage.getItem(SCENARIO_LIBRARY_STORAGE_KEY);
  } catch {
    return { catalog: createEmptyCatalog(), raw: null, problem: "Saved scenarios could not be read from this browser." };
  }
  if (raw === null) return { catalog: createEmptyCatalog(), raw, problem: null };
  if (raw.length > SCENARIO_LIBRARY_LIMITS.catalogBytes) {
    return { catalog: createEmptyCatalog(), raw, problem: "Saved library ignored: it exceeds the size limit." };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { catalog: createEmptyCatalog(), raw, problem: "Saved library ignored: it is not readable." };
  }
  const validated = validateCatalog(parsed);
  return validated.ok
    ? { catalog: validated.catalog, raw, problem: null }
    : { catalog: createEmptyCatalog(), raw, problem: validated.reason };
}

/**
 * Validate, write, read back and verify. Success is reported only when the stored text equals what
 * was written; a mismatch is "uncertain", never silently treated as saved or as unchanged.
 */
export function persistLibrary(storage: StorageLike | null, catalog: ScenarioCatalogV1, expected: string | null): PersistOutcome {
  if (!storage) return { status: "rejected", reason: "This browser does not allow saving here." };
  const validated = validateCatalog(catalog);
  if (!validated.ok) return { status: "rejected", reason: validated.reason };
  const serialized = JSON.stringify(catalog);
  try {
    if (storage.getItem(SCENARIO_LIBRARY_STORAGE_KEY) !== expected) {
      return { status: "stale", reason: "The saved library changed in this browser. Review the latest version and retry." };
    }
  } catch {
    return { status: "rejected", reason: "The browser would not let this tab verify the existing library." };
  }
  try {
    storage.setItem(SCENARIO_LIBRARY_STORAGE_KEY, serialized);
  } catch {
    return { status: "rejected", reason: "The browser refused the write (storage may be full or blocked)." };
  }
  let stored: string | null;
  try {
    stored = storage.getItem(SCENARIO_LIBRARY_STORAGE_KEY);
  } catch {
    return { status: "uncertain", reason: "The write could not be read back, so it is not confirmed." };
  }
  return stored === serialized
    ? { status: "saved" }
    : { status: "uncertain", reason: "The stored library differs from what was written (another tab may have changed it)." };
}

/** The scope preference itself is kept per device; anything unexpected falls back to "session". */
export function loadScopePreference(deviceStorage: StorageLike | null): LibraryScope {
  try {
    return deviceStorage?.getItem(SCENARIO_LIBRARY_SCOPE_KEY) === "device" ? "device" : "session";
  } catch {
    return "session";
  }
}

export function storeScopePreference(deviceStorage: StorageLike | null, scope: LibraryScope): void {
  try {
    if (scope === "device") deviceStorage?.setItem(SCENARIO_LIBRARY_SCOPE_KEY, "device");
    else deviceStorage?.removeItem(SCENARIO_LIBRARY_SCOPE_KEY);
  } catch {
    // The preference is a convenience; failing to store it only means "session" next time.
  }
}
