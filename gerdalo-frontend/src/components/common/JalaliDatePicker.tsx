"use client";

import React from "react";
import { LocalizationProvider } from "@mui/x-date-pickers/LocalizationProvider";
import { AdapterDateFnsJalali } from "@mui/x-date-pickers/AdapterDateFnsJalali";
import { DateTimePicker } from "@mui/x-date-pickers/DateTimePicker";
import { DatePicker } from "@mui/x-date-pickers/DatePicker";
import { faIR } from "@mui/x-date-pickers/locales";
import type { PickersActionBarAction } from "@mui/x-date-pickers/PickersActionBar";
import type { SxProps, Theme } from "@mui/material/styles";

const localeText = faIR.components.MuiLocalizationProvider.defaultProps.localeText;

function pad(n: number) {
  return String(n).padStart(2, "0");
}

function parseDateValue(value: string): Date | null {
  if (!value) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/.exec(value);
  if (match) {
    return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), match[4] ? Number(match[4]) : 0, match[5] ? Number(match[5]) : 0);
  }
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function toLocalDateTime(date: Date | null): string {
  if (!date || Number.isNaN(date.getTime())) return "";
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function toLocalDate(date: Date | null): string {
  if (!date || Number.isNaN(date.getTime())) return "";
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export type JalaliPickerProps = {
  label?: string;
  value: string;
  onChange: (value: string) => void;
  helperText?: React.ReactNode;
  size?: "small" | "medium";
  disabled?: boolean;
  error?: boolean;
  fullWidth?: boolean;
  sx?: SxProps<Theme>;
  /** Last day that can be picked, as YYYY-MM-DD; only the date picker uses it. */
  maxDate?: string;
};

function JalaliProvider({ children }: { children: React.ReactNode }) {
  return (
    <LocalizationProvider dateAdapter={AdapterDateFnsJalali} localeText={localeText}>
      {children}
    </LocalizationProvider>
  );
}

function pickerSlotProps({ size, fullWidth, helperText, error }: Pick<JalaliPickerProps, "size" | "fullWidth" | "helperText" | "error">) {
  return {
    textField: { size, fullWidth, helperText, error },
    actionBar: { actions: ["clear", "today", "accept"] as PickersActionBarAction[] },
    openPickerButton: { sx: { marginInlineEnd: -2 } },
  };
}

export function JalaliDateTimePicker({
  label,
  value,
  onChange,
  helperText,
  size = "small",
  disabled,
  error,
  fullWidth = true,
  sx,
}: JalaliPickerProps) {
  return (
    <JalaliProvider>
      <DateTimePicker
        label={label}
        value={parseDateValue(value)}
        onChange={(next) => onChange(toLocalDateTime(next))}
        ampm={false}
        disabled={disabled}
        sx={sx}
        slotProps={pickerSlotProps({ size, fullWidth, helperText, error })}
      />
    </JalaliProvider>
  );
}

export function JalaliDatePicker({ label, value, onChange, helperText, size = "small", disabled, error, fullWidth = true, sx, maxDate }: JalaliPickerProps) {
  return (
    <JalaliProvider>
      <DatePicker
        label={label}
        value={parseDateValue(value)}
        onChange={(next) => onChange(toLocalDate(next))}
        maxDate={parseDateValue(maxDate ?? "") ?? undefined}
        disabled={disabled}
        sx={sx}
        slotProps={pickerSlotProps({ size, fullWidth, helperText, error })}
      />
    </JalaliProvider>
  );
}
