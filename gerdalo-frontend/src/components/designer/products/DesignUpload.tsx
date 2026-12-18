"use client";

import { useEffect, useRef, useState } from "react";
import { Alert, Button, LinearProgress, Stack, TextField, Typography } from "@mui/material";
import { useFormatter, useTranslations } from "next-intl";
import { ApiError } from "@/lib/api-client";
import { uploadDesign, type DesignVersion, type TypePolicy } from "@/services/designerWorkflowService";

export default function DesignUpload({ policy, design, disabled, onUpload, onBusy, onFile }: {
  policy: TypePolicy; design: number | null; disabled: boolean; onUpload: (version: DesignVersion) => void;
  onBusy: (busy: boolean) => void;
  onFile: (selected: boolean) => void;
}) {
  const t = useTranslations("designer");
  const format = useFormatter();
  const [file, setFile] = useState<File>();
  const [progress, setProgress] = useState<number>();
  const [error, setError] = useState("");
  const [uploaded, setUploaded] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const active = useRef<AbortController>(null);
  useEffect(() => () => active.current?.abort(), []);

  async function submit(submitForReview = true) {
    if (!file || active.current) return;
    setError("");
    if (file.size > policy.max_bytes) { setError(t("designErrors.size")); return; }
    if (!/\.(png|jpe?g|webp)$/i.test(file.name)) { setError(t("designErrors.format")); return; }
    const controller = new AbortController();
    active.current = controller;
    setProgress(0);
    onBusy(true);
    try {
      const result = await uploadDesign(file, policy.product_type, design, setProgress, controller.signal, submitForReview);
      onUpload(result);
      setFile(undefined);
      onFile(false);
      setUploaded(true);
      if (input.current) input.current.value = "";
    } catch (failure) {
      if (controller.signal.aborted) return;
      const code = failure instanceof ApiError ? failure.errors?.file?.[0]?.split(".").at(-1) : undefined;
      const key = code ? `designErrors.${code}` : "";
      setError(key && t.has(key) ? t(key) : t(failure instanceof ApiError && failure.status === 403 ? "notAccepted"
        : failure instanceof ApiError && failure.status === 429 ? "tooMany"
          : failure instanceof ApiError && failure.status === 413 ? "designErrors.size" : "error"));
    } finally {
      active.current = null;
      onBusy(false);
      setProgress(undefined);
    }
  }

  return <Stack spacing={1} alignItems="start">
    <TextField id="designer-artwork-file" name="file" inputRef={input} type="file" label={t("designFile")}
      disabled={disabled || progress !== undefined} error={Boolean(error)}
      slotProps={{ inputLabel: { shrink: true }, htmlInput: { accept: "image/png,image/jpeg,image/webp" } }}
      onChange={event => {
        const selected = (event.target as HTMLInputElement).files?.[0];
        setFile(selected);
        onFile(Boolean(selected));
        setError("");
        setUploaded(false);
      }} helperText={error || t("designFileLimits", {
        width: format.number(policy.min_width), height: format.number(policy.min_height),
        volume: format.number(policy.max_bytes / (1024 * 1024), { maximumFractionDigits: 2 }),
        pixels: format.number(policy.max_pixels),
      })} />
    <Stack direction="row" gap={1} flexWrap="wrap">
      <Button disabled={!file || disabled || progress !== undefined} onClick={() => void submit()}>{t(design ? "uploadNextDesignVersion" : "uploadDesign")}</Button>
      <Button disabled={!file || disabled || progress !== undefined} onClick={() => void submit(false)}>{t("saveDesignDraft")}</Button>
    </Stack>
    {progress !== undefined && <Stack sx={{ width: "100%" }}>
      <Typography role="status">{t(progress === 100 ? "processingDesign" : "uploadProgress", { progress })}</Typography>
      <LinearProgress variant={progress === 100 ? "indeterminate" : "determinate"} value={progress} aria-label={t("uploadDesign")} />
    </Stack>}
    {uploaded && <Alert severity="success">{t("designUploaded")}</Alert>}
  </Stack>;
}
