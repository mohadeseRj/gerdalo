"use client";
// eslint-disable-next-line no-restricted-imports
import { useRouter as useNextRouter, usePathname } from "@/i18n/routing";

/** Re-export for building locale-aware canonical paths (used by SEO metadata). */
export { getCanonicalPathname } from "./canonical-path";
import { useEffect, useCallback } from "react";
import NProgress from "nprogress";
import {
  AppRouterInstance,
  NavigateOptions,
} from "next/dist/shared/lib/app-router-context.shared-runtime";

/**
 * Custom useRouter hook to work with Next.js App Router and NProgress
 * @returns {AppRouterInstance}
 */
export const useRouter = (): AppRouterInstance => {
  const router = useNextRouter();
  const pathname = usePathname();

  // Complete the progress bar whesn the pathname changes
  useEffect(() => {
    NProgress.done();
  }, [pathname]);

  // Custom replace method that starts the loading bar
  const replace = useCallback(
    (href: string, options?: NavigateOptions) => {
      if (href !== pathname) {
        NProgress.start();
      }
      router.replace(href, options);
    },
    [router, pathname],
  );

  // Custom push method that starts the loading bar
  const push = useCallback(
    (href: string, options?: NavigateOptions) => {
      if (href !== pathname) {
        NProgress.start();
      }
      router.push(href, options);
    },
    [router, pathname],
  );

  return {
    ...router,
    replace,
    push,
  };
};

export { usePathname };
