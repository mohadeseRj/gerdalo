import "../../../../styles/left-sidebar-menu.css";
import "../../../../styles/top-navbar.css";
import type { ReactNode } from "react";
import StudioShell from "@/components/designer/StudioShell";
import { fetchSiteSettings } from "@/lib/site-settings-server";
import { requireDesigner } from "@/lib/studio-session";
import { getLocale } from "next-intl/server";

export const metadata = { robots: { index: false, follow: false } };

export default async function StudioLayout({ children }: { children: ReactNode }) {
  await requireDesigner();
  const settings = await fetchSiteSettings(await getLocale());
  return <StudioShell settings={settings}>{children}</StudioShell>;
}
