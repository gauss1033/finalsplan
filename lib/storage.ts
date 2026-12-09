"use client";

import { useSyncExternalStore } from "react";
import { DEFAULT_SETTINGS } from "./engine/defaults";
import type { AppData, Course, Settings } from "./engine/types";
import type { StoredPlan } from "./schedule/types";

// Kept from the app's original name so saved courses survive the rename.
const KEY = "finalsplan:v1";

function emptyData(): AppData {
  return { version: 1, courses: [], settings: { ...DEFAULT_SETTINGS } };
}

function load(): AppData {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return emptyData();
    const parsed = JSON.parse(raw) as Partial<AppData>;
    if (parsed.version !== 1) return emptyData();
    return {
      version: 1,
      courses: Array.isArray(parsed.courses) ? parsed.courses : [],
      settings: { ...DEFAULT_SETTINGS, ...parsed.settings },
      schedule: parsed.schedule,
    };
  } catch {
    return emptyData();
  }
}

let cache: AppData | null = null;
const listeners = new Set<() => void>();

function getSnapshot(): AppData {
  if (!cache) cache = load();
  return cache;
}

function getServerSnapshot(): AppData | null {
  return null;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY) {
      cache = load();
      listener();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

function write(next: AppData) {
  cache = next;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Private mode or full storage: keep working in memory.
  }
  listeners.forEach((l) => l());
}

/** App data from localStorage; null during server render / before hydration. */
export function useAppData(): AppData | null {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

const stamp = () => new Date().toISOString();

export function newId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2);
}

export function addCourse(course: Omit<Course, "id" | "createdAt" | "updatedAt">): Course {
  const full: Course = { ...course, id: newId(), createdAt: stamp(), updatedAt: stamp() };
  const data = getSnapshot();
  write({ ...data, courses: [...data.courses, full] });
  return full;
}

export function updateCourse(id: string, patch: Partial<Course>) {
  const data = getSnapshot();
  write({
    ...data,
    courses: data.courses.map((c) => (c.id === id ? { ...c, ...patch, id, updatedAt: stamp() } : c)),
  });
}

export function removeCourse(id: string) {
  const data = getSnapshot();
  write({ ...data, courses: data.courses.filter((c) => c.id !== id) });
}

export function updateSettings(patch: Partial<Settings>) {
  const data = getSnapshot();
  write({ ...data, settings: { ...data.settings, ...patch } });
}

export function setPlan(plan: StoredPlan | undefined) {
  write({ ...getSnapshot(), schedule: plan });
}
