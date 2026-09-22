"use client";

import React, { createContext, useContext } from "react";
import type { SEOSettings } from "@/types/seo";

interface SiteSettingsContextValue {
  settings: SEOSettings | null;
}

const SiteSettingsContext = createContext<SiteSettingsContextValue>({
  settings: null,
});

export function SiteSettingsProvider({
  settings,
  children,
}: {
  settings: SEOSettings | null;
  children: React.ReactNode;
}) {
  return (
    <SiteSettingsContext.Provider value={{ settings }}>
      {children}
    </SiteSettingsContext.Provider>
  );
}

export function useSiteSettings() {
  return useContext(SiteSettingsContext);
}
