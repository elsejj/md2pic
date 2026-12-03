import { useCallback, useState } from "react";

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function deepMergeDefaults<T>(defaults: T, stored: unknown): T {
  if (!isPlainObject(defaults) || !isPlainObject(stored)) {
    return (stored !== undefined ? stored : defaults) as T;
  }

  const result: Record<string, unknown> = { ...defaults };
  for (const key of Object.keys(defaults)) {
    const defVal = (defaults as Record<string, unknown>)[key];
    const storedVal = stored[key];
    if (storedVal === undefined) continue;
    if (isPlainObject(defVal) && isPlainObject(storedVal)) {
      result[key] = deepMergeDefaults(defVal, storedVal);
    } else if (typeof storedVal === typeof defVal) {
      result[key] = storedVal;
    }
  }
  return result as T;
}

export function usePersistedState<T>(
  storageKey: string,
  defaultValue: T,
): [T, (next: T | ((prev: T) => T)) => void] {
  const [state, setState] = useState<T>(() => {
    if (typeof window === "undefined") return defaultValue;
    try {
      const raw = window.localStorage.getItem(storageKey);
      if (!raw) return defaultValue;
      const parsed: unknown = JSON.parse(raw);
      return deepMergeDefaults(defaultValue, parsed);
    } catch {
      return defaultValue;
    }
  });

  const setPersisted = useCallback(
    (next: T | ((prev: T) => T)) => {
      setState((prev) => {
        const resolved =
          typeof next === "function" ? (next as (p: T) => T)(prev) : next;
        try {
          window.localStorage.setItem(storageKey, JSON.stringify(resolved));
        } catch {
          // Ignore quota errors (e.g. very large pasted images)
        }
        return resolved;
      });
    },
    [storageKey],
  );

  return [state, setPersisted];
}
