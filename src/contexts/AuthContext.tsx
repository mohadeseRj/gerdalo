"use client";

import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from "react";
import { useLocale } from "next-intl";
import { User, LoginRequest, RegisterRequest } from "@/types/auth";
import authService from "@/services/auth.service";
import { useRouter } from "@/lib/router";
import { ApiError } from "@/lib/api-client";
import { normalizeAuthUser } from "@/lib/auth-user-normalize";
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
      const expired = authService.isTokenExpired();
      // #region agent log
      fetch('http://127.0.0.1:7765/ingest/116d828f-79e0-42a2-9e0e-045c335cc2b6',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'fb5895'},body:JSON.stringify({sessionId:'fb5895',runId:'pre-fix',hypothesisId:'C,D',location:'AuthContext.tsx:initAuth',message:'auth init start',data:{epoch,locale,isTokenExpired:expired,isAuthenticated:authService.isAuthenticated(),tokenLen:authService.getToken()?.length??0,expiryTime:authService.getTokenExpiryTime(),now:Date.now()},timestamp:Date.now()})}).catch(()=>{});
      // #endregion
      if (expired) {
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
    async (credentials: LoginRequest, options?: LoginOptions) => {
      try {
        authEpochRef.current += 1;
        const response = await authService.login(credentials, locale);
        if (response.success && response.data) {
          const nextUser = normalizeAuthUser(
            response.data.user as unknown as Record<string, unknown>,
          );
          authService.setUser(nextUser);
          setUser(nextUser);
          setLoading(false);

          const userType = nextUser.type ?? response.data.user?.type ?? "";
          const base = getPostLoginPath(userType);
          const redirectPath =
            options?.redirect && options.redirect.startsWith("/") ? options.redirect : null;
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
    authEpochRef.current += 1;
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
