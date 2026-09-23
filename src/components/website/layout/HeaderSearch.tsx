"use client";

import React, { FormEvent, RefObject, useRef } from "react";
import { useRouter } from "@/i18n/routing";
import Box from "@mui/material/Box";
import IconButton from "@mui/material/IconButton";
import InputBase from "@mui/material/InputBase";
import SearchIcon from "@mui/icons-material/Search";
import { BORDER, INK, MUTED, ON_ACCENT, radii, WHITE, YELLOW } from "@/components/website/GerdaloUI";
import { PageUrls } from "@/lib/pages";

type HeaderSearchProps = {
  placeholder: string;
  ariaLabel: string;
  submitLabel: string;
  compact?: boolean;
  autoFocus?: boolean;
  onSubmitSearch?: () => void;
  onCancel?: () => void;
  inputRef?: RefObject<HTMLInputElement | null>;
};

export default function HeaderSearch({
  placeholder,
  ariaLabel,
  submitLabel,
  compact = false,
  autoFocus = false,
  onSubmitSearch,
  onCancel,
  inputRef: externalInputRef,
}: HeaderSearchProps) {
  const router = useRouter();
  const localInputRef = useRef<HTMLInputElement | null>(null);
  const inputRef = externalInputRef ?? localInputRef;

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const query = inputRef.current?.value.trim() ?? "";
    const href = query
      ? `${PageUrls.Website.Search}?q=${encodeURIComponent(query)}`
      : PageUrls.Website.Search;
    router.push(href);
    onSubmitSearch?.();
  };

  return (
    <Box
      component="form"
      onSubmit={handleSubmit}
      role="search"
      sx={{
        display: "flex",
        alignItems: "center",
        width: "100%",
        maxWidth: compact ? "100%" : 520,
        height: compact ? 40 : 44,
        px: 0.75,
        gap: 0.5,
        bgcolor: WHITE,
        border: `1px solid ${BORDER}`,
        borderRadius: radii.pill,
        transition: "border-color 0.18s ease, box-shadow 0.18s ease",
        "&:focus-within": {
          borderColor: "var(--yellow-500)",
          boxShadow: "0 0 0 3px color-mix(in srgb, var(--yellow-500) 22%, transparent)",
        },
      }}>
      <InputBase
        inputRef={inputRef}
        autoFocus={autoFocus}
        placeholder={placeholder}
        inputProps={{ "aria-label": ariaLabel }}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            onCancel?.();
          }
        }}
        sx={{
          flex: 1,
          fontSize: compact ? 13.5 : 14,
          fontWeight: 500,
          color: INK,
          "& input::placeholder": {
            color: MUTED,
            opacity: 1,
          },
        }}
      />
      <IconButton
        type="submit"
        aria-label={submitLabel}
        size="small"
        sx={{
          width: compact ? 32 : 36,
          height: compact ? 32 : 36,
          flexShrink: 0,
          bgcolor: YELLOW,
          color: ON_ACCENT,
          border: "1px solid var(--yellow-600)",
          borderRadius: radii.pill,
          "&:hover": { bgcolor: "var(--yellow-600)" },
        }}>
        <SearchIcon sx={{ fontSize: compact ? 18 : 20 }} />
      </IconButton>
    </Box>
  );
}
