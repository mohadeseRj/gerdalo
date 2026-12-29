"use client";

import { Box } from "@mui/material";
import { useEffect, useState } from "react";
import { designBlob } from "@/services/designerWorkflowService";

/** A private picture: fetched with the signed-in token, opened full size in a new tab. */
export default function AuthImage({ path, alt, size = 120 }: { path: string; alt: string; size?: number }) {
  const [url, setUrl] = useState("");
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    let made = "";
    setUrl("");
    setFailed(false);
    designBlob(path, controller.signal).then(blob => setUrl(made = URL.createObjectURL(blob)))
      .catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => { controller.abort(); if (made) URL.revokeObjectURL(made); };
  }, [path]);

  return <Box sx={{
    width: size, height: size, flexShrink: 0, display: "grid", placeItems: "center", overflow: "hidden",
    bgcolor: "var(--paper-100)", border: "1px solid var(--line)", borderRadius: "var(--radius-sm)",
  }}>
    {url ? <a href={url} target="_blank" rel="noreferrer" style={{ display: "contents" }}>
      <Box component="img" src={url} alt={alt} sx={{ maxWidth: "100%", maxHeight: "100%" }} />
    </a> : <Box component="span" role="status" sx={{ color: "var(--ink-700)", fontSize: 12, textAlign: "center", p: 1 }}>{failed ? "—" : "…"}<span hidden>{alt}</span></Box>}
  </Box>;
}
