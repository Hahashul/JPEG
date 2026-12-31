"use client";

import { useMemo, useSyncExternalStore } from "react";

// Kept for this browser tab only. Phones often reload the page after a visit to the payment app,
// and nobody should lose their form or their price then. Memory is the fallback when storage is blocked.
const memory = new Map<string, string>();
const listeners = new Set<() => void>();

function read(key: string) {
  if (memory.has(key)) return memory.get(key)!;
  try {
    return sessionStorage.getItem(key) ?? "";
  } catch {
    return "";
  }
}

/** null removes it. */
export function store(key: string, value: unknown) {
  const json = value === null ? "" : JSON.stringify(value);
  memory.set(key, json);
  try {
    if (json) sessionStorage.setItem(key, json);
    else sessionStorage.removeItem(key);
  } catch {}
  listeners.forEach((l) => l());
}

export function clearStored() {
  memory.clear();
  try {
    sessionStorage.clear();
  } catch {}
}

const parse = <T,>(json: string) => (json ? (JSON.parse(json) as T) : null);
export const readStored = <T,>(key: string) => parse<T>(read(key));

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export function useStored<T>(key: string): T | null {
  const json = useSyncExternalStore(subscribe, () => read(key), () => "");
  return useMemo(() => parse<T>(json), [json]);
}
