"use client";

import React, { createContext, useCallback, useContext, useMemo, useState } from "react";

export type AuthModalView = "login" | "register" | "forgot";

export type OpenAuthModalOptions = {
  view?: AuthModalView;
  redirect?: string;
};

type AuthModalContextValue = {
  open: boolean;
  view: AuthModalView;
  redirect?: string;
  openAuthModal: (options?: OpenAuthModalOptions) => void;
  closeAuthModal: () => void;
  setView: (view: AuthModalView) => void;
};

const AuthModalContext = createContext<AuthModalContextValue | undefined>(undefined);

export function AuthModalProvider({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<AuthModalView>("login");
  const [redirect, setRedirect] = useState<string | undefined>();

  const openAuthModal = useCallback((options?: OpenAuthModalOptions) => {
    setView(options?.view ?? "login");
    setRedirect(options?.redirect);
    setOpen(true);
  }, []);

  const closeAuthModal = useCallback(() => {
    setOpen(false);
  }, []);

  const value = useMemo(
    () => ({
      open,
      view,
      redirect,
      openAuthModal,
      closeAuthModal,
      setView,
    }),
    [open, view, redirect, openAuthModal, closeAuthModal],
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
