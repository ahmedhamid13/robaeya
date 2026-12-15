"use client";

import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";

const THEME_KEY = "robaeya_theme";
const THEME_EVENT = "robaeya:theme-changed";

export function ThemeToggle() {
  const [isDark, setIsDark] = useState(false);

  useEffect(() => {
    const applySavedTheme = () => {
      try {
        const saved = window.localStorage.getItem(THEME_KEY);
        const prefersDark =
          window.matchMedia &&
          window.matchMedia("(prefers-color-scheme: dark)").matches;
        const shouldBeDark = saved === "dark" || (!saved && prefersDark);
        document.documentElement.classList.toggle("dark", shouldBeDark);
        setIsDark(shouldBeDark);
      } catch {
        setIsDark(document.documentElement.classList.contains("dark"));
      }
    };
    const sync = () => {
      setIsDark(document.documentElement.classList.contains("dark"));
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === THEME_KEY) {
        const nextDark = e.newValue === "dark";
        document.documentElement.classList.toggle("dark", nextDark);
        setIsDark(nextDark);
      }
    };
    const timer = setTimeout(applySavedTheme, 0);
    window.addEventListener(THEME_EVENT, sync);
    window.addEventListener("storage", onStorage);
    return () => {
      clearTimeout(timer);
      window.removeEventListener(THEME_EVENT, sync);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  const toggleTheme = () => {
    const nextDark = !document.documentElement.classList.contains("dark");
    setIsDark(nextDark);
    document.documentElement.classList.toggle("dark", nextDark);
    try {
      window.localStorage.setItem(THEME_KEY, nextDark ? "dark" : "light");
    } catch {
      // Ignore storage errors
    }
    window.dispatchEvent(new Event(THEME_EVENT));
  };

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={isDark ? "التبديل للوضع الفاتح" : "التبديل للوضع الداكن"}
      title={isDark ? "الوضع الفاتح" : "الوضع الداكن"}
      className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-stone-600 transition hover:bg-stone-200/70 hover:text-stone-900 dark:text-stone-300 dark:hover:bg-white/10 dark:hover:text-white"
    >
      {isDark ? <Sun className="h-5 w-5 text-amber-400" /> : <Moon className="h-5 w-5" />}
    </button>
  );
}
