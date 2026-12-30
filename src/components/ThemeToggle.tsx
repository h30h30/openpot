"use client";

import React, { useSyncExternalStore } from "react";
import { IconMoon, IconSun } from "@/components/Icons";

type Theme = "dark" | "light";

const listeners = new Set<() => void>();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): Theme {
  if (typeof document === "undefined") return "dark";
  return document.documentElement.dataset.theme === "light" ? "light" : "dark";
}

function getServerSnapshot(): Theme {
  return "dark";
}

function applyTheme(next: Theme) {
  document.documentElement.dataset.theme = next;
  try {
    localStorage.setItem("openpot-theme", next);
  } catch {
    // Ignore storage quota or privacy-mode errors
  }
  listeners.forEach((fn) => fn());
}

export function ThemeToggle() {
  const theme = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const isDark = theme === "dark";

  return (
    <button
      type="button"
      onClick={() => applyTheme(isDark ? "light" : "dark")}
      className="btn-paper inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-ink"
      aria-label={isDark ? "Switch to light theme" : "Switch to dark theme"}
      title={isDark ? "Day mode" : "Night mode"}
    >
      {isDark ? (
        <IconSun className="h-4 w-4 text-amber-ink" />
      ) : (
        <IconMoon className="h-4 w-4 text-cobalt-text" />
      )}
    </button>
  );
}
