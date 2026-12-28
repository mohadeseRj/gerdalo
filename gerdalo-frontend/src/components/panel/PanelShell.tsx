"use client";

import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";
import useMediaQuery from "@mui/material/useMediaQuery";
import { useTranslations } from "next-intl";
import { usePathname } from "next/navigation";
import PanelSidebar, { type PanelNavigation } from "./PanelSidebar";
import PanelHeader from "./PanelHeader";
import PanelFooter from "./PanelFooter";

export default function PanelShell({
  children, navigation, account, search, closeOnNavigate = false,
}: {
  children: ReactNode;
  navigation: PanelNavigation;
  account: ReactNode;
  search?: ReactNode;
  closeOnNavigate?: boolean;
}) {
  const [active, setActive] = useState(false);
  const sidebarId = useId();
  const toggleRef = useRef<HTMLButtonElement>(null);
  const mobile = useMediaQuery("(max-width: 1199px)");
  const t = useTranslations("common.navbar");
  // بلاگ پنل ظاهر پیشین را نگه می‌دارد.
  const classicLook = usePathname()?.includes("/grdl-pnl/blog");
  const toggleActive = () => {
    if (mobile && active) toggleRef.current?.focus();
    setActive(value => !value);
  };
  const closeSidebar = useCallback((returnFocus = false) => {
    setActive(false);
    if (returnFocus) toggleRef.current?.focus();
  }, []);

  useEffect(() => {
    if (!active || !mobile) return;

    const outside = (event: MouseEvent | TouchEvent) => {
      const target = event.target as Element | null;
      if (target && !target.closest(".left-sidebar-menu, .top-burger, .burger-menu")) closeSidebar();
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented) closeSidebar(true);
    };
    document.addEventListener("mousedown", outside);
    document.addEventListener("touchstart", outside, { passive: true });
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("mousedown", outside);
      document.removeEventListener("touchstart", outside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [active, mobile, closeSidebar]);

  return (
    <div className={`main-wrapper-content website-dashboard-shell ${active ? "active" : ""}`}>
      <PanelHeader search={search} baseHref={navigation.baseHref} account={account} sidebarId={sidebarId}
        expanded={mobile ? active : !active} toggleActive={toggleActive} toggleRef={toggleRef} />
      <PanelSidebar navigation={navigation} sidebarId={sidebarId} toggleActive={toggleActive}
        toggleLabel={t("tooltips.hideShow")}
        onNavigate={closeOnNavigate && mobile ? () => closeSidebar(true) : undefined} />
      <div className="main-content">
        <main className="main-content-body" data-ui={classicLook ? "classic" : undefined} style={{ marginBottom: "2rem" }}>{children}</main>
        <PanelFooter />
      </div>
    </div>
  );
}
