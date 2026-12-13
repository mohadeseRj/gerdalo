"use client";

import { useId } from "react";
import { Button, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle } from "@mui/material";

export default function PanelConfirmDialog({
  open, title, description, cancel, confirm, busy = false, onCancel, onConfirm,
}: {
  open: boolean;
  title: string;
  description: string;
  cancel: string;
  confirm: string;
  busy?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const id = useId();
  return (
    <Dialog open={open} onClose={() => { if (!busy) onCancel(); }} aria-labelledby={id} aria-describedby={id + "-description"}>
      <DialogTitle id={id}>{title}</DialogTitle>
      <DialogContent><DialogContentText id={id + "-description"}>{description}</DialogContentText></DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onCancel} disabled={busy}>{cancel}</Button>
        <Button variant="contained" color="error" onClick={onConfirm} disabled={busy}>{confirm}</Button>
      </DialogActions>
    </Dialog>
  );
}
