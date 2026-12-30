"use client";

import React, { createContext, useContext, useState, useCallback } from "react";
import { THEME_KEY, themeCookie } from "@/lib/theme-cookie";

type ThemeMode = "light" | "dark";

interface ThemeContextType {
  isDarkMode: boolean;
  setDarkMode: (value: boolean) => void;
  toggleDarkMode: () => void;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

function applyThemeToDocument(isDark: boolean) {
  if (typeof document === "undefined") return;
  const html = document.documentElement;
  html.classList.toggle("dark-theme", isDark);
  html.setAttribute("data-theme", isDark ? "dark" : "light");
  html.style.colorScheme = isDark ? "dark" : "light";
}

function rememberTheme(isDark: boolean) {
  const mode: ThemeMode = isDark ? "dark" : "light";
  localStorage.setItem(THEME_KEY, mode);
  document.cookie = themeCookie(mode);
  applyThemeToDocument(isDark);
}

/** The server reads the theme cookie and draws the page with it, so the first paint already matches. */
export function ThemeProvider({ children, initialDark }: { children: React.ReactNode; initialDark: boolean }) {
  const [isDarkMode, setIsDarkMode] = useState(initialDark);

  const setDarkMode = useCallback((value: boolean) => {
    setIsDarkMode(value);
    rememberTheme(value);
  }, []);

  const toggleDarkMode = useCallback(() => {
    setIsDarkMode((prev) => {
      const next = !prev;
      rememberTheme(next);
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
