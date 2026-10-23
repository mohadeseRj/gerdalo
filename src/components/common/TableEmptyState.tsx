"use client";

import type { ReactNode } from "react";
import Box from "@mui/material/Box";
import TableCell from "@mui/material/TableCell";
import TableRow from "@mui/material/TableRow";
import Typography from "@mui/material/Typography";

type TableEmptyStateProps = {
  colSpan: number;
  icon?: ReactNode;
  message: ReactNode;
  description?: ReactNode;
};

export default function TableEmptyState({
  colSpan,
  icon,
  message,
  description,
}: TableEmptyStateProps) {
  return (
    <TableRow>
      <TableCell
        colSpan={colSpan}
        sx={{
          py: { xs: 6, sm: 8 },
          borderBottom: 0,
          // RTL globals force text-align:right on td; flex centering bypasses that.
          textAlign: "center !important",
        }}
      >
        <Box
          sx={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: 1.25,
            px: 2,
            minHeight: 140,
            mx: "auto",
            maxWidth: 420,
          }}
        >
          {icon ? (
            <Box
              sx={{
                width: 56,
                height: 56,
                borderRadius: "50%",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                bgcolor: (theme) =>
                  theme.palette.mode === "dark" ? "action.selected" : "primary.50",
                color: "text.disabled",
                mb: 0.5,
                "& .MuiSvgIcon-root": { fontSize: "1.75rem" },
              }}
            >
              {icon}
            </Box>
          ) : null}
          <Typography
            variant="body2"
            color="text.secondary"
            sx={{ fontWeight: 500, textAlign: "center", lineHeight: 1.6 }}
          >
            {message}
          </Typography>
          {description ? (
            <Typography
              variant="caption"
              color="text.disabled"
              sx={{ textAlign: "center", lineHeight: 1.5 }}
            >
              {description}
            </Typography>
          ) : null}
        </Box>
      </TableCell>
    </TableRow>
  );
}
