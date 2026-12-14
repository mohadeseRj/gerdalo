"use client";

import React, { createContext, useCallback, useContext, useMemo, useState } from "react";

export type OpenAuthModalOptions = {
  redirect?: string;
};

type AuthModalContextValue = {
  open: boolean;
  redirect?: string;
  openAuthModal: (options?: OpenAuthModalOptions) => void;
  closeAuthModal: () => void;
};

const AuthModalContext = createContext<AuthModalContextValue | undefined>(undefined);

export function AuthModalProvider({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [redirect, setRedirect] = useState<string | undefined>();

  const openAuthModal = useCallback((options?: OpenAuthModalOptions) => {
    setRedirect(options?.redirect);
    setOpen(true);
  }, []);

  const closeAuthModal = useCallback(() => {
    setOpen(false);
  }, []);

  const value = useMemo(
    () => ({
      open,
      redirect,
      openAuthModal,
      closeAuthModal,
    }),
    [open, redirect, openAuthModal, closeAuthModal],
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
