"use client";

import React, { createContext, useCallback, useContext, useMemo, useState } from "react";
import type { MarketplaceUserType } from "@/types/auth";

export type AuthModalView = "login" | "register" | "forgot";
export type AuthModalRole = MarketplaceUserType;

export type OpenAuthModalOptions = {
  role?: AuthModalRole;
  view?: AuthModalView;
  redirect?: string;
};

type AuthModalContextValue = {
  open: boolean;
  role: AuthModalRole;
  view: AuthModalView;
  redirect?: string;
  openAuthModal: (options?: OpenAuthModalOptions) => void;
  closeAuthModal: () => void;
  setRole: (role: AuthModalRole) => void;
  setView: (view: AuthModalView) => void;
};

const AuthModalContext = createContext<AuthModalContextValue | undefined>(undefined);

export function AuthModalProvider({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [role, setRole] = useState<AuthModalRole>("customer");
  const [view, setView] = useState<AuthModalView>("login");
  const [redirect, setRedirect] = useState<string | undefined>();

  const openAuthModal = useCallback((options?: OpenAuthModalOptions) => {
    if (options?.role) setRole(options.role);
    if (options?.view) setView(options.view);
    setRedirect(options?.redirect);
    setOpen(true);
  }, []);

  const closeAuthModal = useCallback(() => {
    setOpen(false);
  }, []);

  const value = useMemo(
    () => ({
      open,
      role,
      view,
      redirect,
      openAuthModal,
      closeAuthModal,
      setRole,
      setView,
    }),
    [open, role, view, redirect, openAuthModal, closeAuthModal],
  );

  return <AuthModalContext.Provider value={value}>{children}</AuthModalContext.Provider>;
}

export function useAuthModal() {
  const ctx = useContext(AuthModalContext);
  if (!ctx) {
    throw new Error("useAuthModal must be used within an AuthModalProvider");
  }
  return ctx;
}
