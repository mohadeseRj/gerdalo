"use client";

import type { FormEventHandler, ReactNode, Ref } from "react";
import { Paper, Stack } from "@mui/material";

export function PanelForm({ children, onSubmit, onChange, busy, method, ref }: {
  children: ReactNode;
  onSubmit: FormEventHandler<HTMLFormElement>;
  onChange?: FormEventHandler<HTMLFormElement>;
  ref?: Ref<HTMLFormElement>;
  busy?: boolean;
  method?: "post";
}) {
  return <Stack component="form" ref={ref} method={method} onSubmit={onSubmit} onChange={onChange}
    spacing={2} aria-busy={busy}>{children}</Stack>;
}

export function PanelFormCard({ children }: { children: ReactNode }) {
  return <Paper sx={{ p: { xs: 2, sm: 3 } }}>{children}</Paper>;
}
