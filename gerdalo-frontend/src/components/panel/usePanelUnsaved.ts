'use client';

import { useEffect } from 'react';
import { useTranslations } from "next-intl";

export function usePanelUnsaved(dirty: boolean, close: () => void, message?: string) {
  const panelText = useTranslations("panel.usePanelUnsaved");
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
    if (!dirty || window.confirm(message ?? panelText("unsavedChanges"))) close();
  };
}
