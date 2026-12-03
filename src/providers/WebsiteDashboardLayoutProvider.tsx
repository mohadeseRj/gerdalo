"use client";

import React, { ReactNode } from "react";
import { WebsiteDashboardLayout } from "@/components/website-dashboard/layout";

interface WebsiteDashboardLayoutProviderProps {
  children: ReactNode;
}

/**
 * Layout provider for the Website Dashboard route group (e.g. CMS / site management).
 * Renders the same UI shell as Main Dashboard (sidebar, navbar, main, footer) with empty content for now.
 */
export default function WebsiteDashboardLayoutProvider({
  children,
}: WebsiteDashboardLayoutProviderProps) {
  return <WebsiteDashboardLayout>{children}</WebsiteDashboardLayout>;
}
