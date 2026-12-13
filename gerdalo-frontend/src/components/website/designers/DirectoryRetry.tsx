"use client";

import { Button } from "@mui/material";
import { useTransition } from "react";
import { useRouter } from "next/navigation";

export default function DirectoryRetry({ label }: { label: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return <Button sx={{ minHeight: 44 }} loading={pending} onClick={() => startTransition(() => router.refresh())}>{label}</Button>;
}
