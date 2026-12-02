'use client';

import { useEffect } from 'react';

export function useCatalogUnsaved(dirty: boolean, close: () => void, message?: string) {
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = true;
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  return () => {
    if (!dirty || window.confirm(message ?? 'تغییرات ذخیره نشده‌اند. از فرم خارج می‌شوید؟')) close();
  };
}
