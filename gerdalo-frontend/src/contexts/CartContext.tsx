"use client";

import { useLocale } from "next-intl";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { cartLoadProblem, cartService, type Cart } from "@/services/cartService";

type CartState = {
  cart?: Cart;
  /** The message key of a cart that could not be read. */
  failed?: string;
  /** Server time minus browser time, so countdowns follow the server's deadlines. */
  skew: number;
  reload: () => void;
  /** Runs one cart action and shows its result; the error is left to the caller. */
  run: (action: () => Promise<Cart>) => Promise<Cart>;
};

const CartContext = createContext<CartState | null>(null);

export function CartProvider({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const locale = useLocale();
  const [cart, setCart] = useState<Cart>();
  const [failed, setFailed] = useState<string>();
  const [skew, setSkew] = useState(0);
  const [version, setVersion] = useState(0);
  const channel = useRef<BroadcastChannel | undefined>(undefined);
  const sequence = useRef(0);
  const reload = useCallback(() => setVersion((value) => value + 1), []);
  const admin = user?.type === "admin";

  const show = useCallback((next: Cart) => {
    setCart(next);
    setFailed(undefined);
    setSkew(Date.parse(next.now) - Date.now());
  }, []);

  useEffect(() => {
    if (loading || admin) return;
    const turn = ++sequence.current;
    // A signed-in buyer first takes over what was chosen as a guest.
    (user ? cartService.merge(locale) : cartService.show(locale))
      .then((next) => { if (turn === sequence.current) show(next); })
      .catch((error) => { if (turn === sequence.current) setFailed(cartLoadProblem(error)); });
  }, [loading, user?.id, admin, locale, version, show]); // eslint-disable-line react-hooks/exhaustive-deps

  // Other tabs, coming back to the page and the nearest deadline all refresh the cart.
  useEffect(() => {
    const shared = typeof BroadcastChannel === "undefined" ? undefined : new BroadcastChannel("cart");
    channel.current = shared;
    if (shared) shared.onmessage = reload;
    const back = () => { if (document.visibilityState === "visible") reload(); };
    document.addEventListener("visibilitychange", back);
    window.addEventListener("online", reload);
    return () => {
      shared?.close();
      document.removeEventListener("visibilitychange", back);
      window.removeEventListener("online", reload);
    };
  }, [reload]);

  useEffect(() => {
    const ends = cart?.lines.map((line) => Date.parse(line.expires_at)) ?? [];
    if (!ends.length) return;
    const timer = setTimeout(reload, Math.max(1000, Math.min(...ends) - (Date.now() + skew) + 500));
    return () => clearTimeout(timer);
  }, [cart, skew, reload]);

  const run = useCallback(async (action: () => Promise<Cart>) => {
    const next = await action();
    sequence.current += 1;
    show(next);
    channel.current?.postMessage("changed");
    return next;
  }, [show]);

  return <CartContext.Provider value={{ cart: admin ? undefined : cart, failed, skew, reload, run }}>{children}</CartContext.Provider>;
}

/** For pieces also shown where there is no cart around them, such as the editor. */
export const useOptionalCart = () => useContext(CartContext);

export function useCart() {
  const context = useContext(CartContext);
  if (!context) throw new Error("useCart must be used within a CartProvider");
  return context;
}
