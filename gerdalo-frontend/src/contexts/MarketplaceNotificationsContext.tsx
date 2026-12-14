"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useLocale } from "next-intl";
import { useAuth } from "@/contexts/AuthContext";
import { marketplaceNotificationService } from "@/services/marketplaceNotificationService";

const MarketplaceNotificationsContext = createContext<{ unreadCount: number; refreshUnread: () => void } | null>(null);

export function MarketplaceNotificationsProvider({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const locale = useLocale();
  const owner = !loading && user?.type !== "admin" ? user?.id : undefined;
  const [unread, setUnread] = useState<{ owner: number; count: number }>();
  const request = useRef<AbortController | null>(null);

  const refreshUnread = useCallback(() => {
    if (!owner || document.visibilityState === "hidden") return;
    request.current?.abort();
    const abort = new AbortController();
    request.current = abort;
    marketplaceNotificationService.unread(locale, abort.signal).then(({ data }) => {
      if (!abort.signal.aborted) setUnread({ owner, count: data.count });
    }).catch(() => { /* Keep the last known count until the next refresh. */ });
  }, [locale, owner]);

  useEffect(() => {
    if (!owner) {
      setUnread(undefined);
      return;
    }
    refreshUnread();
    const interval = window.setInterval(refreshUnread, 30_000);
    document.addEventListener("visibilitychange", refreshUnread);
    window.addEventListener("focus", refreshUnread);
    return () => {
      request.current?.abort();
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", refreshUnread);
      window.removeEventListener("focus", refreshUnread);
    };
  }, [owner, refreshUnread]);

  return (
    <MarketplaceNotificationsContext.Provider value={{
      unreadCount: unread?.owner === owner ? unread?.count ?? 0 : 0,
      refreshUnread,
    }}>
      {children}
    </MarketplaceNotificationsContext.Provider>
  );
}

export function useMarketplaceNotifications() {
  const inbox = useContext(MarketplaceNotificationsContext);
  if (!inbox) throw new Error("MarketplaceNotificationsProvider is missing");
  return inbox;
}
