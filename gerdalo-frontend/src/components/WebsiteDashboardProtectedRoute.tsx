"use client";

import { useEffect } from "react";
import { useRouter, usePathname } from "@/lib/router";
import { useAuth } from "@/contexts/AuthContext";
import { PANEL_SIGN_IN_PATH } from "@/lib/redirects";
import { PageUrls } from "@/lib/pages";
import Box from "@mui/material/Box";
import CircularProgress from "@mui/material/CircularProgress";

interface WebsiteDashboardProtectedRouteProps {
  children: React.ReactNode;
}

export default function WebsiteDashboardProtectedRoute({
  children,
}: WebsiteDashboardProtectedRouteProps) {
  const { user, isAuthenticated, loading } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (loading) return;

    if (!isAuthenticated || !user) {
      const redirect = pathname ? `?redirect=${encodeURIComponent(pathname + window.location.search)}` : "";
      window.location.replace(`${PANEL_SIGN_IN_PATH}/${redirect}`);
      return;
    }

    if (user.type !== "admin") {
      router.push(PageUrls.Website.Home);
    }
  }, [isAuthenticated, user, loading, router, pathname]);

  if (loading) {
    return (
      <Box
        sx={{
          display: "flex",
          justifyContent: "center",
          alignItems: "center",
          minHeight: "100vh",
        }}>
        <CircularProgress />
      </Box>
    );
  }

  if (!isAuthenticated || !user || user.type !== "admin") {
    return null;
  }

  return <>{children}</>;
}
