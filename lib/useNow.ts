"use client";

import { useSyncExternalStore } from "react";

const TICK = 30_000;
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | null = null;

const snapshot = () => Math.floor(Date.now() / TICK) * TICK;

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (!timer) timer = setInterval(() => listeners.forEach((l) => l()), TICK);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && timer) {
      clearInterval(timer);
      timer = null;
    }
  };
}

/** Current time, updated every 30s. Null during server render. */
export function useNow(): number | null {
  return useSyncExternalStore(subscribe, snapshot, () => null);
}
