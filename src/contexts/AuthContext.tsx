"use client";

import React, { createContext, useContext, useState, useEffect, useCallback } from "react";
import { useLocale } from "next-intl";
import { User, LoginRequest, RegisterRequest } from "@/types/auth";
import authService from "@/services/auth.service";
import { useRouter } from "@/lib/router";
import { ApiError } from "@/lib/api-client";
import { getPostLoginPath, WEBSITE_DASHBOARD_BASE, STUDIO_BASE } from "@/lib/redirects";
import { PageUrls } from "@/lib/pages";

interface LoginOptions {
  redirect?: string;
}

interface AuthContextType {
  user: User | null;
  loading: boolean;
  login: (credentials: LoginRequest, options?: LoginOptions) => Promise<void>;
  register: (data: RegisterRequest) => Promise<{ success: boolean; message?: string }>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  isAuthenticated: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

let initialMePromise: Promise<User | null> | null = null;

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();
  const locale = useLocale();

  useEffect(() => {
    let mounted = true;

    const initAuth = async () => {
      if (authService.isTokenExpired()) {
        authService.clearAuth();
      }

      if (!authService.isAuthenticated()) {
        setUser(null);
        setLoading(false);
        return;
      }

      const cachedUser = authService.getUser();
      if (cachedUser) {
        setUser(cachedUser);
      }

      if (!initialMePromise) {
        initialMePromise = authService.getCurrentUser(locale);
      }
      try {
        const currentUser = await initialMePromise;
        if (!mounted) return;
        if (currentUser) {
          setUser(currentUser);
        } else {
          authService.clearAuth();
          setUser(null);
        }
      } catch (error) {
        console.error("Auth initialization error:", error);
        if (!mounted) return;
        if (error instanceof ApiError && error.status === 401) {
          authService.clearAuth();
          setUser(null);
        }
      } finally {
        if (mounted) setLoading(false);
      }
    };

    initAuth();
    return () => {
      mounted = false;
    };
  }, []);

  const login = useCallback(
    async (credentials: LoginRequest, options?: LoginOptions) => {
      try {
        const response = await authService.login(credentials, locale);
        if (response.success && response.data) {
          const stored = authService.getUser();
          if (stored) setUser(stored);
          const userType = response.data.user?.type ?? "";
          const base = getPostLoginPath(userType);
          const redirectPath = options?.redirect && options.redirect.startsWith("/") ? options.redirect : null;
          const useRedirect =
            redirectPath &&
            ((userType === "admin" && redirectPath.startsWith(WEBSITE_DASHBOARD_BASE)) ||
              (userType === "designer" && redirectPath.startsWith(STUDIO_BASE)) ||
              (userType === "customer" &&
                !redirectPath.startsWith(WEBSITE_DASHBOARD_BASE) &&
                !redirectPath.startsWith(STUDIO_BASE)));
          const target = useRedirect ? redirectPath : base;
          router.push(target);
        }
      } catch (error: unknown) {
        console.error("Login error:", error);
        throw error;
      }
    },
    [router, locale],
  );

  const register = useCallback(
    async (data: RegisterRequest) => {
      try {
        const response = await authService.register(data, locale);
        return {
          success: response.success,
          message: response.message,
        };
      } catch (error: unknown) {
        console.error("Register error:", error);
        throw error;
      }
    },
    [locale],
  );

  const logout = useCallback(async () => {
    initialMePromise = null;
    try {
      await authService.logout(locale);
      setUser(null);
      router.push(PageUrls.Website.Home);
    } catch (error) {
      console.error("Logout error:", error);
      setUser(null);
      router.push(PageUrls.Website.Home);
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
    register,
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
