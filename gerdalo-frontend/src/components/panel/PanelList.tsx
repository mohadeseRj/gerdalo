"use client";

import type { ReactNode } from "react";
import { Alert, Button, Pagination, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography } from "@mui/material";

export function PanelTable({ label, columns, children }: { label: string; columns: string[]; children: ReactNode }) {
  return (
    <TableContainer>
      <Table aria-label={label}>
        <TableHead><TableRow>{columns.map((column, index) => <TableCell key={index} scope="col">{column}</TableCell>)}</TableRow></TableHead>
        <TableBody>{children}</TableBody>
      </Table>
    </TableContainer>
  );
}

export function PanelPagination({ page, count, onPage }: { page: number; count: number; onPage: (page: number) => void }) {
  return count > 1 ? <Pagination page={page} count={count} onChange={(_, selected) => onPage(selected)} /> : null;
}

export function PanelFeedback({ loading, empty, error, retry }: {
  loading?: string;
  empty?: string;
  error?: string;
  retry?: { label: string; run: () => void };
}) {
  return (
    <>
      {error && <Alert severity="error" action={retry && <Button onClick={retry.run}>{retry.label}</Button>}>{error}</Alert>}
      {loading && <Typography role="status">{loading}</Typography>}
      {empty && <Alert severity="info">{empty}</Alert>}
    </>
  );
}
