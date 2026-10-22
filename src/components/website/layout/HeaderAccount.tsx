"use client";

import React, { useEffect, useRef, useState } from "react";
import { Link } from "@/i18n/routing";
import Avatar from "@mui/material/Avatar";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Stack from "@mui/material/Stack";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import PersonOutlineIcon from "@mui/icons-material/PersonOutline";
import {
  BORDER,
  INK,
  MUTED,
  ON_ACCENT,
  primaryButtonSx,
  radii,
  softShadow,
  WHITE,
  YELLOW,
} from "@/components/website/GerdaloUI";
import { useAuthModal } from "@/contexts/AuthModalContext";
import type { AccountMenuItemView, HeaderAuthState } from "./headerData";

type HeaderAccountProps = {
  authState: HeaderAuthState;
  userName: string;
  avatarUrl: string | null;
  buyerLabel: string;
  designerLabel: string;
  guestLabel: string;
  menuItems: AccountMenuItemView[];
  onLogout: () => void;
};

export default function HeaderAccount({
  authState,
  userName,
  avatarUrl,
  buyerLabel,
  designerLabel,
  guestLabel,
  menuItems,
  onLogout,
}: HeaderAccountProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const { openAuthModal } = useAuthModal();

  useEffect(() => {
    const onDocClick = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  if (authState === "guest") {
    return (
      <Button
        type="button"
        onClick={() => openAuthModal({ role: "customer", view: "login" })}
        startIcon={<PersonOutlineIcon sx={{ fontSize: 18 }} />}
        sx={{
          ...primaryButtonSx,
          px: 2,
          py: 1,
          fontSize: 13.5,
          borderRadius: radii.md,
          whiteSpace: "nowrap",
          minWidth: "auto",
          "& .MuiButton-startIcon": { marginInlineEnd: 0.75, marginInlineStart: 0 },
        }}>
        {guestLabel}
      </Button>
    );
  }

  const label = authState === "designer" ? designerLabel : buyerLabel;

  return (
    <Box ref={rootRef} sx={{ position: "relative" }}>
      <Box
        component="button"
        type="button"
        aria-expanded={open}
        aria-haspopup="true"
        onClick={() => setOpen((value) => !value)}
        sx={{
          display: "inline-flex",
          alignItems: "center",
          gap: 1,
          px: 1,
          py: 0.5,
          borderRadius: radii.md,
          border: `1px solid ${BORDER}`,
          bgcolor: WHITE,
          color: INK,
          cursor: "pointer",
          fontFamily: "inherit",
          transition: "border-color 0.18s ease, background 0.18s ease",
          "&:hover": {
            borderColor: "color-mix(in srgb, var(--yellow-500) 55%, var(--line))",
            bgcolor: "var(--paper-100)",
          },
        }}>
        <Avatar
          src={avatarUrl ?? undefined}
          alt={userName}
          sx={{
            width: 30,
            height: 30,
            bgcolor: YELLOW,
            color: ON_ACCENT,
            fontSize: 13,
            fontWeight: 800,
          }}>
          {userName.slice(0, 1)}
        </Avatar>
        <Box component="span" sx={{ fontSize: 13.5, fontWeight: 700, whiteSpace: "nowrap" }}>
          {label}
        </Box>
        <ExpandMoreIcon
          sx={{
            fontSize: 18,
            color: MUTED,
            transition: "transform 0.18s ease",
            transform: open ? "rotate(180deg)" : "none",
          }}
        />
      </Box>

      <Box
        sx={{
          position: "absolute",
          top: "calc(100% + 10px)",
          insetInlineEnd: 0,
          minWidth: 220,
          bgcolor: WHITE,
          border: `1px solid ${BORDER}`,
          borderRadius: radii.md,
          boxShadow: softShadow,
          py: 1,
          opacity: open ? 1 : 0,
          visibility: open ? "visible" : "hidden",
          pointerEvents: open ? "auto" : "none",
          transform: open ? "translateY(0)" : "translateY(6px)",
          transition: "opacity 0.18s ease, visibility 0.18s ease, transform 0.18s ease",
          zIndex: 1300,
        }}>
        <Stack>
          {menuItems.map((item) => {
            if (item.danger) {
              return (
                <Box
                  key={item.id}
                  component="button"
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    onLogout();
                  }}
                  sx={{
                    display: "block",
                    width: "100%",
                    textAlign: "start",
                    border: "none",
                    background: "none",
                    px: 2,
                    py: 1.15,
                    color: "var(--danger)",
                    fontSize: 13.5,
                    fontWeight: 600,
                    fontFamily: "inherit",
                    cursor: "pointer",
                    "&:hover": { bgcolor: "var(--danger-bg)" },
                  }}>
                  {item.label}
                </Box>
              );
            }

            return (
              <Box
                key={item.id}
                component={Link}
                href={item.href}
                onClick={() => setOpen(false)}
                sx={{
                  display: "block",
                  px: 2,
                  py: 1.15,
                  color: INK,
                  fontSize: 13.5,
                  fontWeight: 600,
                  textDecoration: "none",
                  "&:hover": { bgcolor: "var(--paper-100)" },
                }}>
                {item.label}
              </Box>
            );
          })}
        </Stack>
      </Box>
    </Box>
  );
}
