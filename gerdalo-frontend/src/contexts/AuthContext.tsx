"use client";

import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from "react";
import { useLocale } from "next-intl";
import { User, LoginRequest, OtpLoginRequest } from "@/types/auth";
import authService from "@/services/auth.service";
import { useRouter } from "@/lib/router";
import { ApiError } from "@/lib/api-client";
import { normalizeAuthUser } from "@/lib/auth-user-normalize";
import { getPostLoginPath, isAllowedLoginRedirect, withLocalePrefix } from "@/lib/redirects";
import { PageUrls } from "@/lib/pages";

interface LoginOptions {
  redirect?: string;
  designer?: boolean;
}

interface AuthContextType {
  user: User | null;
  loading: boolean;
  login: (credentials: LoginRequest | OtpLoginRequest, options?: LoginOptions) => Promise<"CODE_REQUIRED" | void>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  isAuthenticated: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();
  const locale = useLocale();
  const authEpochRef = useRef(0);

  useEffect(() => {
    let mounted = true;
    const epoch = authEpochRef.current;

    const initAuth = async () => {
      if (authService.isTokenExpired()) {
        authService.clearAuth();
      }

      if (!authService.isAuthenticated()) {
        if (!mounted || epoch !== authEpochRef.current) return;
        setUser(null);
        setLoading(false);
        return;
      }

      const cachedUser = authService.getUser();
      if (cachedUser && mounted && epoch === authEpochRef.current) {
        setUser(cachedUser);
      }

      try {
        const currentUser = await authService.getCurrentUser(locale);
        if (!mounted || epoch !== authEpochRef.current) return;
        if (currentUser) {
          setUser(currentUser);
        } else {
          const stillCached = authService.getUser();
          if (stillCached && authService.isAuthenticated()) {
            setUser(stillCached);
          } else if (!authService.isAuthenticated()) {
            setUser(null);
          }
        }
      } catch (error) {
        console.error("Auth initialization error:", error);
        if (!mounted || epoch !== authEpochRef.current) return;
        if (error instanceof ApiError && error.status === 401) {
          if (!authService.isAuthenticated()) {
            setUser(null);
          }
        }
      } finally {
        if (mounted && epoch === authEpochRef.current) setLoading(false);
      }
    };

    initAuth();
    return () => {
      mounted = false;
    };
  }, [locale]);

  const login = useCallback(
    async (credentials: LoginRequest | OtpLoginRequest, options?: LoginOptions) => {
      try {
        authEpochRef.current += 1;
        const response = await authService.login(credentials, locale);
        if (response.code === "CODE_REQUIRED") return "CODE_REQUIRED" as const;
        if (response.success && response.data) {
          const nextUser = normalizeAuthUser(
            response.data.user as unknown as Record<string, unknown>,
          );
          authService.setUser(nextUser);
          setUser(nextUser);
          setLoading(false);

          const userType = nextUser.type ?? response.data.user?.type ?? "";
          const base = getPostLoginPath(userType);
          const redirectPath = options?.designer
            ? nextUser.can_sell ? PageUrls.Website.Studio : "/designer-request/?form=1"
            : options?.redirect;
          const target = isAllowedLoginRedirect(redirectPath, userType === "admin") ? redirectPath : base;
          if ("otp" in credentials) {
            window.location.replace(withLocalePrefix(target, locale));
          } else router.replace(target);
        }
      } catch (error: unknown) {
        console.error("Login error:", error);
        throw error;
      }
    },
    [router, locale],
  );

  useEffect(() => {
    function sync(event: StorageEvent) {
      if (event.key === "auth_token" && !event.newValue) window.location.replace(withLocalePrefix("/", locale));
    }
    function check(event: PageTransitionEvent) {
      if (event.persisted && user && !authService.isAuthenticated()) window.location.replace(withLocalePrefix("/", locale));
    }
    window.addEventListener("storage", sync);
    window.addEventListener("pageshow", check);
    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener("pageshow", check);
    };
  }, [locale, user]);

  const logout = useCallback(async () => {
    authEpochRef.current += 1;
    try {
      await authService.logout(locale);
      setUser(null);
      window.location.replace(withLocalePrefix("/", locale));
    } catch (error) {
      console.error("Logout error:", error);
      setUser(null);
      window.location.replace(withLocalePrefix("/", locale));
    }
  }, [locale, router]);

  const refreshUser = useCallback(async () => {
    try {
      const currentUser = await authService.getCurrentUser(locale);
      if (currentUser) {
        setUser(currentUser);
      }
    } catch (error) {
      console.error("Refresh user error:", error);
    }
  }, [locale]);

  const value: AuthContextType = {
    user,
    loading,
    login,
    logout,
    refreshUser,
    isAuthenticated: !!user && authService.isAuthenticated(),
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
