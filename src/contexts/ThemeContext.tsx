"use client";

import React, { createContext, useContext, useState, useEffect, useCallback } from "react";

export const THEME_KEY = "theme";

type ThemeMode = "light" | "dark";

interface ThemeContextType {
  isDarkMode: boolean;
  setDarkMode: (value: boolean) => void;
  toggleDarkMode: () => void;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

function resolveTheme(): ThemeMode {
  if (typeof window === "undefined") return "light";
  const stored = localStorage.getItem(THEME_KEY);
  if (stored === "dark" || stored === "light") return stored;
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function applyThemeToDocument(isDark: boolean) {
  if (typeof document === "undefined") return;
  const html = document.documentElement;
  html.classList.toggle("dark-theme", isDark);
  html.setAttribute("data-theme", isDark ? "dark" : "light");
  html.style.colorScheme = isDark ? "dark" : "light";
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [isDarkMode, setIsDarkMode] = useState(false);

  useEffect(() => {
    const isDark = resolveTheme() === "dark";
    setIsDarkMode(isDark);
    applyThemeToDocument(isDark);
  }, []);

  const setDarkMode = useCallback((value: boolean) => {
    setIsDarkMode(value);
    localStorage.setItem(THEME_KEY, value ? "dark" : "light");
    applyThemeToDocument(value);
  }, []);

  const toggleDarkMode = useCallback(() => {
    setIsDarkMode((prev) => {
      const next = !prev;
      localStorage.setItem(THEME_KEY, next ? "dark" : "light");
      applyThemeToDocument(next);
      return next;
    });
  }, []);

  const value: ThemeContextType = {
    isDarkMode,
    setDarkMode,
    toggleDarkMode,
  };

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useThemeMode() {
  const ctx = useContext(ThemeContext);
  if (ctx === undefined) {
    throw new Error("useThemeMode must be used within a ThemeProvider");
  }
  return ctx;
}
