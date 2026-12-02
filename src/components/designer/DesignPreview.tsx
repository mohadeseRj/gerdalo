"use client";

import { useEffect, useState } from "react";
import { Alert, Box, Button, Stack, Typography } from "@mui/material";
import { useTranslations } from "next-intl";
import { designBlob, designFileEndpoint, type DesignVersion } from "@/services/designerWorkflowService";

export default function DesignPreview({ version, admin = false }: { version: DesignVersion; admin?: boolean }) {
  const t = useTranslations("designer");
  const [image, setImage] = useState("");
  const [error, setError] = useState(false);
  const [downloadError, setDownloadError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);
  const endpoint = designFileEndpoint(version, admin);
  useEffect(() => {
    const abort = new AbortController();
    let url = "";
    setImage("");
    setError(false);
    designBlob(endpoint + "/preview", abort.signal).then(blob => {
      if (!abort.signal.aborted) {
        url = URL.createObjectURL(blob);
        setImage(url);
      }
    }).catch(() => { if (!abort.signal.aborted) setError(true); });
    return () => { abort.abort(); if (url) URL.revokeObjectURL(url); };
  }, [endpoint, revision]);

  async function download() {
    setBusy(true);
    setDownloadError(false);
    try {
      const blob = await designBlob(endpoint + "/download");
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      const extension = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" }[version.mime_type] ?? "bin";
      anchor.download = `design-${version.design_id}-v${version.version}.${extension}`;
      anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setDownloadError(true);
    } finally {
      setBusy(false);
    }
  }

  return <Stack spacing={1} alignItems="start">
    {error ? <Alert severity="error" action={<Button onClick={() => setRevision(value => value + 1)}>{t("retry")}</Button>}>{t("previewError")}</Alert>
      : image ? <Box component="img" src={image} alt={t("designPreviewAlt", { name: version.original_name })}
        sx={{ maxWidth: "100%", maxHeight: 250, objectFit: "contain", border: "1px solid", borderColor: "divider", borderRadius: 2 }} />
      : <Typography role="status">{t("loading")}</Typography>}
    {downloadError && <Alert severity="error">{t("error")}</Alert>}
    <Button onClick={() => void download()} loading={busy}>{t("downloadDesign")}</Button>
  </Stack>;
}
