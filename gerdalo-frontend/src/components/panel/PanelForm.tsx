"use client";

import { useState, type FormEvent, type ReactNode, type Ref, type FormEventHandler } from "react";
import { submitOnce } from "@/lib/submit-once";
import { Paper, Stack } from "@mui/material";

export function PanelForm({ children, onSubmit, onChange, busy, method, ref }: {
  children: ReactNode;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void | Promise<void>;
  onChange?: FormEventHandler<HTMLFormElement>;
  ref?: Ref<HTMLFormElement>;
  busy?: boolean;
  method?: "post";
}) {
  const [submit] = useState(submitOnce);
  return <Stack component="form" ref={ref} method={method} onSubmit={event => {
    event.preventDefault();
    if (!busy) void submit(() => onSubmit(event));
  }} onChange={onChange}
    spacing={2} aria-busy={busy}>{children}</Stack>;
}

export function PanelFormCard({ children }: { children: ReactNode }) {
  return <Paper sx={{ p: { xs: 2, sm: 3 } }}>{children}</Paper>;
}
