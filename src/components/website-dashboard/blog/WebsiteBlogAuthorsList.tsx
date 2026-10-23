"use client";

import React, { useEffect, useRef, useState } from "react";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import IconButton from "@mui/material/IconButton";
import Dialog from "@mui/material/Dialog";
import DialogContent from "@mui/material/DialogContent";
import Alert from "@mui/material/Alert";
import Snackbar from "@mui/material/Snackbar";
import CircularProgress from "@mui/material/CircularProgress";
import AddIcon from "@mui/icons-material/Add";
import AddPhotoAlternateIcon from "@mui/icons-material/AddPhotoAlternate";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import CloseIcon from "@mui/icons-material/Close";
import { useLocale, useTranslations } from "next-intl";
import { authorService } from "@/services/authorService";
import type { BlogAuthor } from "@/types/blog";
import { ApiError } from "@/lib/api-client";
import DeleteConfirmDialog from "@/components/common/DeleteConfirmDialog";
import TableEmptyState from "@/components/common/TableEmptyState";
import PersonOutlineOutlinedIcon from "@mui/icons-material/PersonOutlineOutlined";

export default function WebsiteBlogAuthorsList() {
  const t = useTranslations("common.app");
  const ta = useTranslations("common.app.dashboard.authorAdmin");
  const locale = useLocale();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [items, setItems] = useState<BlogAuthor[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<BlogAuthor | null>(null);
  const [saving, setSaving] = useState(false);
  const [toDelete, setToDelete] = useState<BlogAuthor | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [snack, setSnack] = useState<{ open: boolean; message: string; severity: "success" | "error" }>({
    open: false,
    message: "",
    severity: "success",
  });

  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [shortBio, setShortBio] = useState("");
  const [bio, setBio] = useState("");
  const [jobTitle, setJobTitle] = useState("");
  const [metaTitle, setMetaTitle] = useState("");
  const [metaDescription, setMetaDescription] = useState("");
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);

  const load = () => {
    setLoading(true);
    authorService
      .listAdmin(locale, { per_page: 100 })
      .then((res) => setItems(res.data.data ?? []))
      .catch((err) => setError(err instanceof ApiError ? err.message : ta("loadError")))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, [locale]);

  useEffect(() => {
    return () => {
      if (photoPreview?.startsWith("blob:")) URL.revokeObjectURL(photoPreview);
    };
  }, [photoPreview]);

  const resetPhoto = (existingUrl?: string | null) => {
    if (photoPreview?.startsWith("blob:")) URL.revokeObjectURL(photoPreview);
    setPhotoFile(null);
    setPhotoPreview(existingUrl || null);
  };

  const openCreate = () => {
    setEditing(null);
    setName("");
    setSlug("");
    setShortBio("");
    setBio("");
    setJobTitle("");
    setMetaTitle("");
    setMetaDescription("");
    resetPhoto(null);
    setDialogOpen(true);
  };

  const openEdit = (author: BlogAuthor) => {
    setEditing(author);
    setName(author.name);
    setSlug(author.slug);
    setShortBio(author.short_bio || "");
    setBio(author.bio || "");
    setJobTitle(author.job_title || "");
    setMetaTitle(author.meta_title || "");
    setMetaDescription(author.meta_description || "");
    resetPhoto(author.photo?.url || null);
    setDialogOpen(true);
  };

  const handlePhotoPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setSnack({ open: true, message: ta("selectImage"), severity: "error" });
      return;
    }
    if (photoPreview?.startsWith("blob:")) URL.revokeObjectURL(photoPreview);
    setPhotoFile(file);
    setPhotoPreview(URL.createObjectURL(file));
  };

  const handleSave = async () => {
    if (!name.trim()) return;
    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        slug: slug.trim() || undefined,
        short_bio: shortBio,
        bio,
        job_title: jobTitle,
        meta_title: metaTitle,
        meta_description: metaDescription,
      };
      if (editing) {
        await authorService.update(locale, editing.id, payload, photoFile);
      } else {
        await authorService.create(locale, payload as { name: string }, photoFile);
      }
      setDialogOpen(false);
      setSnack({ open: true, message: ta("saved"), severity: "success" });
      load();
    } catch (err) {
      setSnack({
        open: true,
        message: err instanceof ApiError ? err.message : ta("saveFailed"),
        severity: "error",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!toDelete) return;
    setDeleting(true);
    try {
      await authorService.delete(locale, toDelete.id);
      setToDelete(null);
      setSnack({ open: true, message: ta("deleted"), severity: "success" });
      load();
    } catch (err) {
      setSnack({
        open: true,
        message: err instanceof ApiError ? err.message : ta("deleteFailed"),
        severity: "error",
      });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <Box>
      <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", mb: 2 }}>
        <Typography variant="h6" sx={{ fontWeight: 700 }}>
          {t("dashboard.blogAuthors")}
        </Typography>
        <Button variant="contained" startIcon={<AddIcon />} onClick={openCreate}>
          {t("dashboard.add")}
        </Button>
      </Box>

      {error && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {error}
        </Alert>
      )}

      <TableContainer sx={{ bgcolor: "background.paper", borderRadius: 2 }}>
        <Table>
          <TableHead>
            <TableRow>
              <TableCell>{ta("photo")}</TableCell>
              <TableCell>{ta("name")}</TableCell>
              <TableCell>{ta("slug")}</TableCell>
              <TableCell>{ta("posts")}</TableCell>
              <TableCell align="right" />
            </TableRow>
          </TableHead>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={5} align="center">
                  <CircularProgress size={28} />
                </TableCell>
              </TableRow>
            ) : items.length === 0 ? (
              <TableEmptyState
                colSpan={5}
                icon={<PersonOutlineOutlinedIcon />}
                message={ta("empty")}
              />
            ) : (
              items.map((author) => (
                <TableRow key={author.id}>
                  <TableCell>
                    <Box
                      sx={{
                        width: 40,
                        height: 40,
                        borderRadius: 1,
                        overflow: "hidden",
                        bgcolor: "grey.100",
                      }}>
                      {author.photo?.url ? (
                        <Box
                          component="img"
                          src={author.photo.url}
                          alt={author.name}
                          sx={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
                        />
                      ) : null}
                    </Box>
                  </TableCell>
                  <TableCell>{author.name}</TableCell>
                  <TableCell>{author.slug}</TableCell>
                  <TableCell>{author.blogs_count ?? 0}</TableCell>
                  <TableCell align="right">
                    <IconButton size="small" onClick={() => openEdit(author)}>
                      <EditOutlinedIcon fontSize="small" />
                    </IconButton>
                    <IconButton size="small" onClick={() => setToDelete(author)}>
                      <DeleteOutlineIcon fontSize="small" />
                    </IconButton>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </TableContainer>

      <Dialog open={dialogOpen} onClose={() => setDialogOpen(false)} maxWidth="sm" fullWidth>
        <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", px: 2.5, pt: 2 }}>
          <Typography fontWeight={700}>{editing ? ta("editTitle") : ta("newTitle")}</Typography>
          <IconButton onClick={() => setDialogOpen(false)}>
            <CloseIcon />
          </IconButton>
        </Box>
        <DialogContent sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
          <Box>
            <Typography sx={{ fontSize: 13, fontWeight: 600, mb: 1 }}>{ta("photoLabel")}</Typography>
            <input ref={fileInputRef} type="file" accept="image/*" hidden onChange={handlePhotoPick} />
            <Box
              onClick={() => fileInputRef.current?.click()}
              sx={{
                width: 120,
                height: 120,
                borderRadius: 2,
                border: "1px dashed",
                borderColor: "divider",
                bgcolor: "grey.50",
                overflow: "hidden",
                cursor: "pointer",
                display: "grid",
                placeItems: "center",
                "&:hover": { borderColor: "primary.main" },
              }}>
              {photoPreview ? (
                <Box
                  component="img"
                  src={photoPreview}
                  alt=""
                  sx={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
                />
              ) : (
                <Box sx={{ textAlign: "center", px: 1 }}>
                  <AddPhotoAlternateIcon sx={{ color: "grey.400", mb: 0.5 }} />
                  <Typography sx={{ fontSize: 11, color: "text.secondary" }}>{ta("uploadHint")}</Typography>
                </Box>
              )}
            </Box>
          </Box>
          <TextField label={ta("name")} value={name} onChange={(e) => setName(e.target.value)} fullWidth required />
          <TextField
            label={ta("slug")}
            value={slug}
            onChange={(e) => setSlug(e.target.value)}
            fullWidth
            helperText={ta("slugHelper")}
          />
          <TextField label={ta("jobTitle")} value={jobTitle} onChange={(e) => setJobTitle(e.target.value)} fullWidth />
          <TextField
            label={ta("shortBio")}
            value={shortBio}
            onChange={(e) => setShortBio(e.target.value)}
            fullWidth
            multiline
            minRows={2}
          />
          <TextField label={ta("bio")} value={bio} onChange={(e) => setBio(e.target.value)} fullWidth multiline minRows={4} />
          <TextField label={ta("metaTitle")} value={metaTitle} onChange={(e) => setMetaTitle(e.target.value)} fullWidth />
          <TextField
            label={ta("metaDescription")}
            value={metaDescription}
            onChange={(e) => setMetaDescription(e.target.value)}
            fullWidth
            multiline
            minRows={2}
          />
          <Button variant="contained" onClick={handleSave} disabled={saving || !name.trim()}>
            {saving ? <CircularProgress size={20} /> : ta("save")}
          </Button>
        </DialogContent>
      </Dialog>

      <DeleteConfirmDialog
        open={Boolean(toDelete)}
        onClose={() => setToDelete(null)}
        onConfirm={handleDelete}
        isLoading={deleting}
        title={ta("deleteTitle")}
        message={ta("deleteMessage")}
        itemName={toDelete?.name}
      />

      <Snackbar open={snack.open} autoHideDuration={3000} onClose={() => setSnack((s) => ({ ...s, open: false }))}>
        <Alert severity={snack.severity}>{snack.message}</Alert>
      </Snackbar>
    </Box>
  );
}
