"use client";

import React, { useCallback, useState, useEffect, useRef } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { Placeholder } from "@tiptap/extension-placeholder";
import TiptapLink from "@tiptap/extension-link";

import Underline from "@tiptap/extension-underline";
import Highlight from "@tiptap/extension-highlight";
import { TextStyle } from "@tiptap/extension-text-style";
import Color from "@tiptap/extension-color";
import TextAlign from "@tiptap/extension-text-align";
import { Table } from "@tiptap/extension-table";
import TableRow from "@tiptap/extension-table-row";
import TableCell from "@tiptap/extension-table-cell";
import TableHeader from "@tiptap/extension-table-header";
import CharacterCount from "@tiptap/extension-character-count";
import Subscript from "@tiptap/extension-subscript";
import Superscript from "@tiptap/extension-superscript";
import Typography from "@tiptap/extension-typography";
import Youtube from "@tiptap/extension-youtube";
import Focus from "@tiptap/extension-focus";

import Box from "@mui/material/Box";
import Tooltip from "@mui/material/Tooltip";
import Popover from "@mui/material/Popover";
import Divider from "@mui/material/Divider";
import Dialog from "@mui/material/Dialog";
import DialogTitle from "@mui/material/DialogTitle";
import DialogContent from "@mui/material/DialogContent";
import DialogActions from "@mui/material/DialogActions";
import TextField from "@mui/material/TextField";
import Button from "@mui/material/Button";
import MenuItem from "@mui/material/MenuItem";
import FormControl from "@mui/material/FormControl";
import InputLabel from "@mui/material/InputLabel";
import { ScrollSafeSelect as Select } from "@/components/common/ScrollSafeSelect";
import MuiTypography from "@mui/material/Typography";
import CircularProgress from "@mui/material/CircularProgress";

import CloudUpload from "@mui/icons-material/CloudUpload";
import FormatBold from "@mui/icons-material/FormatBold";
import FormatItalic from "@mui/icons-material/FormatItalic";
import StrikethroughS from "@mui/icons-material/StrikethroughS";
import FormatUnderlined from "@mui/icons-material/FormatUnderlined";
import FormatQuote from "@mui/icons-material/FormatQuote";
import FormatListBulleted from "@mui/icons-material/FormatListBulleted";
import FormatListNumbered from "@mui/icons-material/FormatListNumbered";
import FormatAlignLeft from "@mui/icons-material/FormatAlignLeft";
import FormatAlignCenter from "@mui/icons-material/FormatAlignCenter";
import FormatAlignRight from "@mui/icons-material/FormatAlignRight";
import FormatAlignJustify from "@mui/icons-material/FormatAlignJustify";
import FormatTextdirectionLToR from "@mui/icons-material/FormatTextdirectionLToR";
import FormatTextdirectionRToL from "@mui/icons-material/FormatTextdirectionRToL";
import HorizontalRule from "@mui/icons-material/HorizontalRule";
import LinkIcon from "@mui/icons-material/Link";
import LinkOff from "@mui/icons-material/LinkOff";
import CodeIcon from "@mui/icons-material/Code";
import DataObjectIcon from "@mui/icons-material/DataObject";
import Undo from "@mui/icons-material/Undo";
import Redo from "@mui/icons-material/Redo";
import HighlightIcon from "@mui/icons-material/Highlight";
import FormatColorText from "@mui/icons-material/FormatColorText";
import FormatColorReset from "@mui/icons-material/FormatColorReset";
import ImageOutlined from "@mui/icons-material/ImageOutlined";
import TableChartOutlined from "@mui/icons-material/TableChartOutlined";
import SubscriptIcon from "@mui/icons-material/Subscript";
import SuperscriptIcon from "@mui/icons-material/Superscript";
import YouTube from "@mui/icons-material/YouTube";

import type { Editor } from "@tiptap/core";
import { blogAdminService } from "@/services/blogAdminService";
import { transformPastedHtml } from "@/lib/tiptap-paste";
import { getActiveTextDirection, TextDirection } from "@/lib/tiptap-text-direction";
import { ImageWithCaption } from "@/lib/tiptap-image";

const EDITOR_PROSE_CLASS = "rich-editor-prose";

const ACCEPT_IMAGE = "image/jpeg,image/jpg,image/png,image/gif,image/webp";
const MAX_IMAGE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

export interface RichTextEditorProps {
  value: string;
  onChange: (html: string) => void;
  placeholder?: string;
  minHeight?: number;
  disabled?: boolean;
  outlined?: boolean;
  labelledBy?: string;
  describedBy?: string;
  required?: boolean;
  textOnly?: boolean;
  allowLinks?: boolean;
  immediateUpdates?: boolean;
}

function getExtensions(placeholderText: string, allowLinks: boolean) {
  return [
    StarterKit.configure({
      link: false,
      heading: { levels: [1, 2, 3, 4, 5] },
    }),

    Placeholder.configure({
      placeholder: placeholderText,
    }),

    ...(allowLinks ? [TiptapLink.configure({
      openOnClick: false,
      HTMLAttributes: {
        rel: "noopener noreferrer",
      },
    })] : []),

    Underline,
    Highlight,
    TextStyle,
    Color,

    TextAlign.configure({
      types: ["heading", "paragraph", "blockquote"],
      alignments: ["left", "center", "right", "justify"],
      defaultAlignment: null,
    }),
    TextDirection,

    ImageWithCaption,

    Table.configure({
      resizable: true,
    }),
    TableRow,
    TableHeader,
    TableCell,

    CharacterCount,

    Subscript,
    Superscript,

    Typography,

    Youtube.configure({
      controls: true,
    }),

    Focus.configure({
      className: "has-focus",
      mode: "all",
    }),
  ];
}

interface ToolbarBtnProps {
  active?: boolean;
  onClick: () => void;
  title: string;
  children: React.ReactNode;
  disabled?: boolean;
  /** When set, use these styles when active (e.g. for highlight: keep icon readable) */
  activeSx?: object;
}

const TOOLBAR_ACTIVE_GREEN = "#2e7d32";
const TOOLBAR_ACTIVE_GREEN_HOVER = "#1b5e20";

function ToolbarBtn({ active, onClick, title, children, disabled, activeSx }: ToolbarBtnProps) {
  return (
    <Tooltip title={title} arrow>
      <Box
        component="button"
        type="button"
        onClick={onClick}
        disabled={disabled}
        aria-pressed={active}
        sx={{
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          width: 30,
          height: 28,
          border: "none",
          borderRadius: "6px",
          cursor: disabled ? "not-allowed" : "pointer",
          background: active ? TOOLBAR_ACTIVE_GREEN : "transparent",
          color: active ? "#fff" : "var(--mui-palette-text-secondary)",
          opacity: disabled ? 0.35 : 1,
          transition: "background 0.15s, color 0.15s",
          "&:hover:not(:disabled)": {
            background: active ? TOOLBAR_ACTIVE_GREEN_HOVER : "var(--mui-palette-action-hover)",
            color: active ? "#fff" : "var(--mui-palette-text-primary)",
          },
          ...(active && activeSx),
        }}>
        {children}
      </Box>
    </Tooltip>
  );
}

function applyBlockAlign(editor: Editor, align: "left" | "center" | "right" | "justify") {
  editor.chain().focus().setTextAlign(align).run();
}

function applyBlockDirection(editor: Editor, direction: "ltr" | "rtl") {
  editor.chain().focus(undefined, { scrollIntoView: false }).setTextDirection(direction).run();
}

function ToolbarSep() {
  return <Divider orientation="vertical" flexItem sx={{ mx: 0.5, my: 0.5, alignSelf: "stretch", opacity: 0.5 }} />;
}

const TEXT_COLOR_SWATCHES = [
  "#15694B",
  "#E9A23B",
  "#DC2626",
  "#2563EB",
  "#7C3AED",
  "#0F766E",
  "#EA580C",
  "#DB2777",
  "#64748B",
  "#29251D",
];

function normalizeColor(value: string | undefined) {
  if (!value) return "";
  return value.trim().toLowerCase();
}

function TextColorButton({ editor }: { editor: Editor }) {
  const t = useTranslations("common.shared.richText.toolbar");
  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);
  const currentColor = normalizeColor(editor.getAttributes("textStyle").color);
  const open = Boolean(anchorEl);

  const applyColor = (color: string) => {
    editor.chain().focus().setColor(color).run();
    setAnchorEl(null);
  };

  const removeColor = () => {
    editor.chain().focus().unsetColor().run();
    setAnchorEl(null);
  };

  return (
    <>
      <Tooltip title={t("textColor")} arrow>
        <Box
          component="button"
          type="button"
          aria-label={t("textColor")}
          aria-haspopup="true"
          aria-expanded={open}
          onClick={(event: React.MouseEvent<HTMLElement>) => setAnchorEl(event.currentTarget)}
          sx={{
            display: "inline-flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            width: 30,
            height: 28,
            border: "none",
            borderRadius: "6px",
            cursor: "pointer",
            background: open || currentColor ? "var(--mui-palette-action-hover)" : "transparent",
            color: "var(--mui-palette-text-secondary)",
            "&:hover": {
              background: "var(--mui-palette-action-hover)",
              color: "var(--mui-palette-text-primary)",
            },
          }}>
          <FormatColorText sx={{ fontSize: "1.1rem", lineHeight: 1 }} />
          <Box
            sx={{
              width: 14,
              height: 3,
              borderRadius: 1,
              mt: "1px",
              bgcolor: currentColor || "currentColor",
            }}
          />
        </Box>
      </Tooltip>
      <Popover
        open={open}
        anchorEl={anchorEl}
        onClose={() => setAnchorEl(null)}
        anchorOrigin={{ vertical: "bottom", horizontal: "left" }}
        transformOrigin={{ vertical: "top", horizontal: "left" }}
        slotProps={{ paper: { sx: { p: 1.25, width: 188 } } }}>
        <Box sx={{ display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: 0.75, mb: 1.25 }}>
          {TEXT_COLOR_SWATCHES.map((color) => {
            const selected = currentColor === color.toLowerCase();
            return (
              <Box
                key={color}
                component="button"
                type="button"
                aria-label={color}
                onClick={() => applyColor(color)}
                sx={{
                  width: 28,
                  height: 28,
                  p: 0,
                  borderRadius: "50%",
                  border: selected ? "2px solid" : "1px solid",
                  borderColor: selected ? "primary.main" : "divider",
                  bgcolor: color,
                  cursor: "pointer",
                  boxShadow: selected ? "inset 0 0 0 2px #fff" : "none",
                }}
              />
            );
          })}
        </Box>
        <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 1 }}>
          <Box
            component="input"
            type="color"
            aria-label={t("customTextColor")}
            value={currentColor && /^#([0-9a-f]{6})$/i.test(currentColor) ? currentColor : "#15694B"}
            onChange={(event: React.ChangeEvent<HTMLInputElement>) => editor.chain().focus().setColor(event.target.value).run()}
            sx={{
              width: 32,
              height: 28,
              p: 0,
              border: "1px solid",
              borderColor: "divider",
              borderRadius: 1,
              bgcolor: "transparent",
              cursor: "pointer",
            }}
          />
          <MuiTypography variant="caption" color="text.secondary">
            {t("customTextColor")}
          </MuiTypography>
        </Box>
        <Button
          size="small"
          fullWidth
          variant="outlined"
          color="inherit"
          startIcon={<FormatColorReset sx={{ fontSize: "1rem" }} />}
          onClick={removeColor}
          sx={{ textTransform: "none", fontWeight: 600, borderColor: "divider" }}>
          {t("removeTextColor")}
        </Button>
      </Popover>
    </>
  );
}

const HEADING_LABELS = ["H1", "H2", "H3", "H4", "H5"] as const;

type UrlModalType = "link" | "image" | "youtube" | null;

export interface LinkAttributes {
  target?: string;
  rel?: string;
}

interface UrlInputDialogProps {
  open: boolean;
  type: UrlModalType;
  initialValue: string;
  initialTarget?: string;
  initialRel?: string;
  onClose: () => void;
  onConfirm: (url: string, extras?: LinkAttributes & { caption?: string }) => void;
  /** When provided and type is "image", enables upload. (file) => Promise<url> */
  onUploadImage?: (file: File) => Promise<string>;
}

function UrlInputDialog({
  open,
  type,
  initialValue,
  initialTarget = "",
  initialRel = "noopener noreferrer",
  onClose,
  onConfirm,
  onUploadImage,
}: UrlInputDialogProps) {
  const interfaceText = useTranslations("common.interfaceLabels");
  const t = useTranslations("common.shared.richText");
  const [value, setValue] = useState(initialValue);
  const [target, setTarget] = useState(initialTarget);
  const [rel, setRel] = useState(initialRel);
  const [caption, setCaption] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploadLoading, setUploadLoading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setValue(initialValue);
      setTarget(initialTarget);
      setRel(initialRel);
      setCaption("");
      setSelectedFile(null);
      setUploadError(null);
    }
  }, [open, initialValue, initialTarget, initialRel]);

  const handleConfirm = () => {
    const trimmed = value.trim();
    if (type === "link") {
      onConfirm(trimmed, {
        target: target.trim() || undefined,
        rel: rel.trim() || undefined,
      });
    } else if ((type === "image" || type === "youtube") && trimmed) {
      onConfirm(trimmed, type === "image" ? { caption: caption.trim() || undefined } : undefined);
    } else if (type === "image" || type === "youtube") {
      onClose();
      return;
    } else {
      onConfirm(trimmed);
    }
    onClose();
  };

  const handleUploadAndInsert = async () => {
    if (!selectedFile || !onUploadImage) return;
    setUploadError(null);
    setUploadLoading(true);
    try {
      const url = await onUploadImage(selectedFile);
      onConfirm(url, { caption: caption.trim() || undefined });
      onClose();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : t("errors.uploadFailed");
      setUploadError(message);
    } finally {
      setUploadLoading(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) {
      setSelectedFile(null);
      setUploadError(null);
      return;
    }
    if (!ACCEPT_IMAGE.split(",").some((m) => file.type === m.trim())) {
      setUploadError(t("errors.invalidImageType"));
      setSelectedFile(null);
      return;
    }
    if (file.size > MAX_IMAGE_SIZE_BYTES) {
      setUploadError(t("errors.imageTooLarge"));
      setSelectedFile(null);
      return;
    }
    setUploadError(null);
    setSelectedFile(file);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (file) {
      const input = fileInputRef.current;
      if (input) {
        const dt = new DataTransfer();
        dt.items.add(file);
        input.files = dt.files;
        handleFileChange({ target: input } as unknown as React.ChangeEvent<HTMLInputElement>);
      }
    }
  };

  const handleDragOver = (e: React.DragEvent) => e.preventDefault();

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && type !== "image") handleConfirm();
    else if (e.key === "Enter" && type === "image" && value.trim()) handleConfirm();
  };

  if (!type) return null;

  const titles: Record<NonNullable<UrlModalType>, string> = {
    link: t("dialog.titles.link"),
    image: t("dialog.titles.image"),
    youtube: t("dialog.titles.youtube"),
  };
  const placeholders: Record<NonNullable<UrlModalType>, string> = {
    link: "https://example.com",
    image: "https://example.com/image.jpg",
    youtube: "https://www.youtube.com/watch?v=...",
  };
  const confirmLabels: Record<NonNullable<UrlModalType>, string> = {
    link: t("dialog.actions.apply"),
    image: t("dialog.actions.insertImage"),
    youtube: t("dialog.actions.insertVideo"),
  };
  const linkTargetOptions = [
    { value: "", label: t("linkTargets.sameWindow") },
    { value: "_blank", label: t("linkTargets.newTab") },
    { value: "_self", label: t("linkTargets.sameFrame") },
    { value: "_parent", label: t("linkTargets.parentFrame") },
    { value: "_top", label: t("linkTargets.fullWindow") },
  ];

  const canConfirmUrl = type === "link" ? true : value.trim().length > 0;
  const isImageWithUpload = type === "image" && onUploadImage;
  const canConfirmImageUrl = type === "image" && value.trim().length > 0;
  const canUploadAndInsert = type === "image" && selectedFile && onUploadImage && !uploadLoading;

  return (
    <Dialog
      open={open}
      onClose={onClose}
      PaperProps={{
        sx: {
          maxWidth: 380,
          width: "100%",
          borderRadius: 3,
          boxShadow: "0 24px 48px rgba(0,0,0,0.12), 0 12px 24px rgba(0,0,0,0.08)",
          overflow: "hidden",
        },
      }}>
      <DialogTitle
        component="h2"
        sx={{
          fontSize: "1rem",
          fontWeight: 600,
          py: 1.5,
          px: 2.5,
          borderBottom: "1px solid",
          borderColor: "divider",
          color: "text.primary",
        }}>
        {titles[type]}
      </DialogTitle>
      <DialogContent sx={{ px: 2.5, py: 2, "&:first-of-type": { pt: 2 } }}>
        {type === "image" && isImageWithUpload && (
          <Box sx={{ mb: 2 }}>
            <MuiTypography variant="subtitle2" color="text.secondary" sx={{ mb: 1, fontSize: "0.8125rem" }}>
              {t("upload.instructions")}
            </MuiTypography>
            <Box
              onDrop={handleDrop}
              onDragOver={handleDragOver}
              onClick={() => fileInputRef.current?.click()}
              sx={{
                border: "2px dashed",
                borderColor: selectedFile ? "primary.main" : "divider",
                borderRadius: 2,
                py: 2,
                px: 2,
                textAlign: "center",
                cursor: "pointer",
                bgcolor: selectedFile ? "action.selected" : "action.hover",
                "&:hover": { borderColor: "primary.light", bgcolor: "action.hover" },
              }}>
              <input ref={fileInputRef} type="file" accept={ACCEPT_IMAGE} onChange={handleFileChange} style={{ display: "none" }} />
              {selectedFile ? (
                <MuiTypography variant="body2" color="text.primary">
                  {selectedFile.name}
                </MuiTypography>
              ) : (
                <>
                  <CloudUpload sx={{ fontSize: 32, color: "text.secondary", mb: 0.5, display: "block", mx: "auto" }} />
                  <MuiTypography variant="body2" color="text.secondary">
                    {t("upload.dropOrBrowse")}
                  </MuiTypography>
                </>
              )}
            </Box>
            {uploadError && (
              <MuiTypography variant="caption" color="error" sx={{ mt: 0.5, display: "block" }}>
                {uploadError}
              </MuiTypography>
            )}
          </Box>
        )}

        {type === "image" && isImageWithUpload && (
          <MuiTypography variant="caption" color="text.secondary" sx={{ display: "block", textAlign: "center", my: 1 }}>
            {t("upload.orPasteUrl")}
          </MuiTypography>
        )}

        {type !== "image" && (
          <TextField
            autoFocus
            fullWidth
            size="small"
            label={t("fields.url")}
            placeholder={placeholders[type]}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={handleKeyDown}
            variant="outlined"
            sx={{ "& .MuiInputBase-root": { fontSize: "0.875rem" } }}
          />
        )}
        {type === "image" && (
          <TextField
            autoFocus={!isImageWithUpload}
            fullWidth
            size="small"
            label={t("fields.imageUrl")}
            placeholder={placeholders.image}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={handleKeyDown}
            variant="outlined"
            sx={{ "& .MuiInputBase-root": { fontSize: "0.875rem" } }}
          />
        )}
        {type === "image" && (
          <TextField
            fullWidth
            size="small"
            label={t("fields.imageCaption")}
            placeholder={t("fields.imageCaptionPlaceholder")}
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            variant="outlined"
            sx={{ mt: 1.5, "& .MuiInputBase-root": { fontSize: "0.875rem" } }}
          />
        )}
        {type === "link" && (
          <Box sx={{ display: "flex", flexDirection: "column", gap: 1.5, mt: 1.5 }}>
            <FormControl fullWidth size="small" variant="outlined">
              <InputLabel id="link-target-label">{t("fields.target")}</InputLabel>
              <Select
                labelId="link-target-label"
                value={target}
                onChange={(e) => setTarget(e.target.value)}
                label={t("fields.target")}
                sx={{ fontSize: "0.875rem" }}>
                {linkTargetOptions.map((opt) => (
                  <MenuItem key={opt.value || "_default"} value={opt.value} sx={{ fontSize: "0.875rem" }}>
                    {opt.label}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
            <TextField
              fullWidth
              size="small"
              label={t("fields.rel")}
              placeholder={interfaceText("linkRelation")}
              value={rel}
              onChange={(e) => setRel(e.target.value)}
              variant="outlined"
              sx={{ "& .MuiInputBase-root": { fontSize: "0.875rem" } }}
            />
          </Box>
        )}
      </DialogContent>
      <DialogActions
        sx={{
          px: 2.5,
          py: 1.5,
          gap: 1,
          borderTop: "1px solid",
          borderColor: "divider",
          bgcolor: "grey.50",
        }}>
        <Button size="small" onClick={onClose} sx={{ textTransform: "none" }}>
          {t("actions.cancel")}
        </Button>
        {isImageWithUpload && (
          <Button
            size="small"
            variant="outlined"
            disabled={!canUploadAndInsert}
            onClick={handleUploadAndInsert}
            startIcon={uploadLoading ? <CircularProgress size={14} color="inherit" /> : undefined}
            sx={{ textTransform: "none" }}>
            {uploadLoading ? t("actions.uploading") : t("actions.uploadAndInsert")}
          </Button>
        )}
        <Button
          size="small"
          variant="contained"
          disabled={type === "image" ? !canConfirmImageUrl : !canConfirmUrl}
          onClick={handleConfirm}
          sx={{ textTransform: "none", px: 2 }}>
          {type === "image" ? t("actions.insertFromUrl") : confirmLabels[type]}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

function EditorToolbar({ editor, textOnly, allowLinks }: { editor: Editor; textOnly: boolean; allowLinks: boolean }) {
  const locale = useLocale();
  const t = useTranslations("common.shared.richText");
  const [, forceUpdate] = useState(0);

  useEffect(() => {
    if (!editor) return;

    let frame: number | null = null;

    const handleSelectionUpdate = () => {
      if (frame !== null) return;
      frame = window.requestAnimationFrame(() => {
        frame = null;
        forceUpdate((v) => v + 1);
      });
    };

    editor.on("selectionUpdate", handleSelectionUpdate);

    return () => {
      if (frame !== null) {
        window.cancelAnimationFrame(frame);
      }
      editor.off("selectionUpdate", handleSelectionUpdate);
    };
  }, [editor]);

  const [urlModalType, setUrlModalType] = useState<UrlModalType>(null);
  const [urlModalInitialValue, setUrlModalInitialValue] = useState("");
  const [urlModalInitialTarget, setUrlModalInitialTarget] = useState("");
  const [urlModalInitialRel, setUrlModalInitialRel] = useState("noopener noreferrer");

  const handleUploadImage = useCallback(
    async (file: File) => {
      const res = await blogAdminService.uploadInlineImage(locale, file);
      return res.data.url;
    },
    [locale],
  );

  const openLinkModal = useCallback(() => {
    const attrs = editor.getAttributes("link");
    setUrlModalInitialValue(attrs.href ? String(attrs.href) : "https://");
    setUrlModalInitialTarget(attrs.target ? String(attrs.target) : "");
    setUrlModalInitialRel(attrs.rel ? String(attrs.rel) : "noopener noreferrer");
    setUrlModalType("link");
  }, [editor]);

  const openImageModal = useCallback(() => {
    setUrlModalInitialValue("");
    setUrlModalType("image");
  }, []);

  const openYoutubeModal = useCallback(() => {
    setUrlModalInitialValue("");
    setUrlModalType("youtube");
  }, []);

  const handleUrlConfirm = useCallback(
    (url: string, extras?: LinkAttributes & { caption?: string }) => {
      if (urlModalType === "link") {
        if (url === "") {
          editor.chain().focus().unsetLink().run();
        } else {
          editor
            .chain()
            .focus()
            .setLink({ href: url, ...extras })
            .run();
        }
      } else if (urlModalType === "image" && url) {
        editor
          .chain()
          .focus()
          .insertContent({
            type: "image",
            attrs: { src: url, caption: extras?.caption || null },
          })
          .run();
      } else if (urlModalType === "youtube" && url) {
        editor.chain().focus().setYoutubeVideo({ src: url }).run();
      }
      setUrlModalType(null);
    },
    [editor, urlModalType],
  );

  const commandEditor = editor as any;
  return (
    <>
      <Box
        className="wd-editor-toolbar"
        sx={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          gap: 0.25,
          px: 1.5,
          py: 0.875,
          borderBottom: "1px solid",
          borderColor: "divider",
          bgcolor: "grey.50",
          position: "sticky",
          top: 0,
          zIndex: 3,
          flexShrink: 0,
        }}>
        <ToolbarBtn active={editor.isActive("bold")} onClick={() => commandEditor.chain().focus().toggleBold().run()} title={t("toolbar.bold")}>
          <FormatBold sx={{ fontSize: "1.1rem" }} />
        </ToolbarBtn>

        <ToolbarBtn active={editor.isActive("italic")} onClick={() => commandEditor.chain().focus().toggleItalic().run()} title={t("toolbar.italic")}>
          <FormatItalic sx={{ fontSize: "1.1rem" }} />
        </ToolbarBtn>

        <ToolbarBtn active={editor.isActive("strike")} onClick={() => commandEditor.chain().focus().toggleStrike().run()} title={t("toolbar.strikethrough")}>
          <StrikethroughS sx={{ fontSize: "1.1rem" }} />
        </ToolbarBtn>

        <ToolbarBtn active={editor.isActive("underline")} onClick={() => commandEditor.chain().focus().toggleUnderline().run()} title={t("toolbar.underline")}>
          <FormatUnderlined sx={{ fontSize: "1.1rem" }} />
        </ToolbarBtn>

        <ToolbarBtn active={editor.isActive("code")} onClick={() => commandEditor.chain().focus().toggleCode().run()} title={t("toolbar.inlineCode")}>
          <CodeIcon sx={{ fontSize: "1.1rem" }} />
        </ToolbarBtn>

        <ToolbarBtn active={editor.isActive("subscript")} onClick={() => editor.chain().focus().toggleSubscript().run()} title={t("toolbar.subscript")}>
          <SubscriptIcon sx={{ fontSize: "1.1rem" }} />
        </ToolbarBtn>

        <ToolbarBtn active={editor.isActive("superscript")} onClick={() => editor.chain().focus().toggleSuperscript().run()} title={t("toolbar.superscript")}>
          <SuperscriptIcon sx={{ fontSize: "1.1rem" }} />
        </ToolbarBtn>

        <ToolbarSep />

        {([1, 2, 3, 4, 5] as const).map((level, i) => (
          <ToolbarBtn
            key={level}
            active={editor.isActive("heading", { level })}
            onClick={() => commandEditor.chain().focus().toggleHeading({ level }).run()}
            title={t("toolbar.heading", { level })}>
            <Box component="span" sx={{ fontSize: "0.65rem", fontWeight: 800 }}>
              {HEADING_LABELS[i]}
            </Box>
          </ToolbarBtn>
        ))}

        <ToolbarSep />

        <ToolbarBtn active={editor.isActive("bulletList")} onClick={() => commandEditor.chain().focus().toggleBulletList().run()} title={t("toolbar.bulletList")}>
          <FormatListBulleted sx={{ fontSize: "1.1rem" }} />
        </ToolbarBtn>

        <ToolbarBtn
          active={editor.isActive("orderedList")}
          onClick={() => commandEditor.chain().focus().toggleOrderedList().run()}
          title={t("toolbar.numberedList")}>
          <FormatListNumbered sx={{ fontSize: "1.1rem" }} />
        </ToolbarBtn>

        <ToolbarBtn active={editor.isActive("blockquote")} onClick={() => commandEditor.chain().focus().toggleBlockquote().run()} title={t("toolbar.blockquote")}>
          <FormatQuote sx={{ fontSize: "1.1rem" }} />
        </ToolbarBtn>

        <ToolbarBtn active={editor.isActive("codeBlock")} onClick={() => commandEditor.chain().focus().toggleCodeBlock().run()} title={t("toolbar.codeBlock")}>
          <DataObjectIcon sx={{ fontSize: "1.1rem" }} />
        </ToolbarBtn>

        <ToolbarSep />

        <Box sx={{ display: "inline-flex", alignItems: "center", gap: 0.25, direction: "ltr" }}>
          <ToolbarBtn
            active={editor.isActive({ textAlign: "left" })}
            onClick={() => applyBlockAlign(editor, "left")}
            title={t("toolbar.alignLeft")}>
            <FormatAlignLeft sx={{ fontSize: "1.1rem" }} />
          </ToolbarBtn>
          <ToolbarBtn
            active={editor.isActive({ textAlign: "center" })}
            onClick={() => applyBlockAlign(editor, "center")}
            title={t("toolbar.alignCenter")}>
            <FormatAlignCenter sx={{ fontSize: "1.1rem" }} />
          </ToolbarBtn>
          <ToolbarBtn
            active={editor.isActive({ textAlign: "right" })}
            onClick={() => applyBlockAlign(editor, "right")}
            title={t("toolbar.alignRight")}>
            <FormatAlignRight sx={{ fontSize: "1.1rem" }} />
          </ToolbarBtn>
          <ToolbarBtn
            active={editor.isActive({ textAlign: "justify" })}
            onClick={() => applyBlockAlign(editor, "justify")}
            title={t("toolbar.justify")}>
            <FormatAlignJustify sx={{ fontSize: "1.1rem" }} />
          </ToolbarBtn>
        </Box>

        <ToolbarSep />

        <Box sx={{ display: "inline-flex", alignItems: "center", gap: 0.25, direction: "ltr" }}>
          <ToolbarBtn
            active={getActiveTextDirection(editor) === "ltr"}
            onClick={() => applyBlockDirection(editor, "ltr")}
            title={t("toolbar.directionLtr")}>
            <FormatTextdirectionLToR sx={{ fontSize: "1.1rem" }} />
          </ToolbarBtn>
          <ToolbarBtn
            active={getActiveTextDirection(editor) === "rtl"}
            onClick={() => applyBlockDirection(editor, "rtl")}
            title={t("toolbar.directionRtl")}>
            <FormatTextdirectionRToL sx={{ fontSize: "1.1rem" }} />
          </ToolbarBtn>
        </Box>

        <ToolbarSep />

        {allowLinks && <>
          <ToolbarBtn active={editor.isActive("link")} onClick={openLinkModal} title={t("toolbar.insertEditLink")}>
            <LinkIcon sx={{ fontSize: "1.1rem" }} />
          </ToolbarBtn>
          {editor.isActive("link") && (
            <ToolbarBtn onClick={() => editor.chain().focus().unsetLink().run()} title={t("toolbar.removeLink")}>
              <LinkOff sx={{ fontSize: "1.1rem" }} />
            </ToolbarBtn>
          )}
        </>}

        <ToolbarBtn active={editor.isActive("highlight")} onClick={() => editor.chain().focus().toggleHighlight().run()} title={t("toolbar.highlight")}>
          <HighlightIcon sx={{ fontSize: "1.1rem" }} />
        </ToolbarBtn>

        <TextColorButton editor={editor} />

        {!textOnly && <>
          <ToolbarBtn onClick={openImageModal} title={t("toolbar.insertImage")}>
            <ImageOutlined sx={{ fontSize: "1.1rem" }} />
          </ToolbarBtn>
          <ToolbarBtn onClick={() => editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()} title={t("toolbar.insertTable")}>
            <TableChartOutlined sx={{ fontSize: "1.1rem" }} />
          </ToolbarBtn>
          <ToolbarBtn onClick={openYoutubeModal} title={t("toolbar.insertYoutube")}>
            <YouTube sx={{ fontSize: "1.1rem" }} />
          </ToolbarBtn>
        </>}

        <ToolbarBtn onClick={() => commandEditor.chain().focus().setHorizontalRule().run()} title={t("toolbar.horizontalRule")}>
          <HorizontalRule sx={{ fontSize: "1.1rem" }} />
        </ToolbarBtn>

        <ToolbarSep />

        <ToolbarBtn onClick={() => commandEditor.chain().focus().undo().run()} title={t("toolbar.undo")} disabled={!commandEditor.can().undo()}>
          <Undo sx={{ fontSize: "1.1rem" }} />
        </ToolbarBtn>

        <ToolbarBtn onClick={() => commandEditor.chain().focus().redo().run()} title={t("toolbar.redo")} disabled={!commandEditor.can().redo()}>
          <Redo sx={{ fontSize: "1.1rem" }} />
        </ToolbarBtn>
      </Box>
      <UrlInputDialog
        open={urlModalType !== null}
        type={urlModalType}
        initialValue={urlModalInitialValue}
        initialTarget={urlModalInitialTarget}
        initialRel={urlModalInitialRel}
        onClose={() => setUrlModalType(null)}
        onConfirm={handleUrlConfirm}
        onUploadImage={handleUploadImage}
      />
    </>
  );
}

/* ALL YOUR ORIGINAL STYLES REMAIN UNCHANGED */

const EDITOR_SELECTION_GREEN = "#2e7d32";

const proseStyles = {
  fontFamily: "inherit",
  fontSize: "0.9375rem",
  lineHeight: 1.75,
  color: "var(--mui-palette-text-primary)",
  "&::selection": {
    backgroundColor: EDITOR_SELECTION_GREEN,
    color: "#fff",
  },
  "& p": { margin: "0 0 1em", "&:last-child": { marginBottom: 0 } },
  "& h1": { fontSize: "1.75rem", fontWeight: 700, lineHeight: 1.25, margin: "1.6em 0 0.6em" },
  "& h2": { fontSize: "1.45rem", fontWeight: 700, lineHeight: 1.3, margin: "1.5em 0 0.55em" },
  "& h3": { fontSize: "1.2rem", fontWeight: 600, lineHeight: 1.35, margin: "1.3em 0 0.45em" },
  "& h4": { fontSize: "1.05rem", fontWeight: 600, lineHeight: 1.35, margin: "1.1em 0 0.4em" },
  "& h5": { fontSize: "0.95rem", fontWeight: 600, lineHeight: 1.35, margin: "1em 0 0.35em" },
  "& ul": { paddingInlineStart: "1.5em", margin: "0.75em 0" },
  "& ol": { paddingInlineStart: "1.5em", margin: "0.75em 0" },
  "& li": { margin: "0.3em 0" },
  "& blockquote": {
    borderLeft: "3px solid var(--mui-palette-primary-main)",
    paddingLeft: "1em",
    margin: "1em 0",
    color: "var(--mui-palette-text-secondary)",
    fontStyle: "italic",
  },
  "& pre": {
    background: "var(--mui-palette-grey-100)",
    borderRadius: "6px",
    padding: "1em 1.25em",
    overflow: "auto",
    fontSize: "0.875rem",
    fontFamily: "monospace",
    margin: "1em 0",
    border: "1px solid var(--mui-palette-divider)",
  },
  "& code": {
    background: "var(--mui-palette-grey-100)",
    border: "1px solid var(--mui-palette-divider)",
    borderRadius: "4px",
    padding: "0.1em 0.35em",
    fontSize: "0.875em",
    fontFamily: "monospace",
  },
  "& a": {
    color: "secondary",
    textDecoration: "underline !important",
    cursor: "pointer"
  },
  "& hr": {
    border: "none",
    borderTop: "1px solid var(--mui-palette-divider)",
    margin: "1.5em 0",
  },
  "& mark": {
    backgroundColor: "rgba(255, 235, 59, 0.5)",
    padding: "0.1em 0.2em",
    borderRadius: "2px",
  },
  "& sub": { fontSize: "0.75em", verticalAlign: "sub", lineHeight: 0 },
  "& sup": { fontSize: "0.75em", verticalAlign: "super", lineHeight: 0 },
  "& img, & video": {
    maxWidth: "100% !important",
    width: "100%",
    height: "auto",
    aspectRatio: "16 / 9",
    objectFit: "cover",
    objectPosition: "center",
    display: "block",
    boxSizing: "border-box",
    borderRadius: "6px",
    margin: "0.75em 0",
  },
  "& figure": { margin: "1em 0" },
  "& figure img": { margin: 0 },
  "& figcaption, & figure input": {
    textAlign: "center",
    fontSize: "0.85rem",
    lineHeight: 1.5,
    color: "var(--mui-palette-text-secondary)",
    marginTop: "0.5em",
  },
  "& iframe": {
    width: "100%",
    display: "block",
    border: "none",
    borderRadius: "6px",
    margin: "0.75em 0",
    aspectRatio: "16 / 9",
  },
  "& .ProseMirror-selectednode": {
    outline: `2px solid ${EDITOR_SELECTION_GREEN}`,
    outlineOffset: "2px",
    borderRadius: "6px",
  },
  "& div[data-youtube-video]": {
    position: "relative",
    width: "100%",
    paddingBottom: "56.25%",
    margin: "1em 0",
    borderRadius: "6px",
    overflow: "hidden",
  },
  "& div[data-youtube-video] iframe": {
    position: "absolute",
    top: 0,
    left: 0,
    width: "100%",
    height: "100%",
    border: "none",
    borderRadius: "6px",
  },
  "& .tableWrapper": {
    overflowX: "auto",
    margin: "1.25em 0",
    borderRadius: "14px",
    border: "1px solid var(--gerdalo-border)",
    background: "var(--gerdalo-page) !important",
    color: "var(--gerdalo-ink) !important",
  },
  "& table": {
    borderCollapse: "separate",
    borderSpacing: 0,
    width: "100%",
    margin: "1.25em 0",
    display: "table",
    overflow: "hidden",
    border: "1px solid var(--gerdalo-border)",
    borderRadius: "14px",
    background: "var(--gerdalo-page) !important",
    color: "var(--gerdalo-ink) !important",
  },
  "& .tableWrapper table": {
    margin: 0,
    border: "none",
    borderRadius: 0,
  },
  "& th, & td": {
    borderBottom: "1px solid var(--gerdalo-border)",
    borderInlineEnd: "1px solid var(--gerdalo-border)",
    padding: "0.75rem 1rem",
    textAlign: "start",
    verticalAlign: "top",
    color: "var(--gerdalo-ink) !important",
    background: "var(--gerdalo-page) !important",
  },
  "& th :where(p, span, div, strong, em, b, i, u, li), & td :where(p, span, div, strong, em, b, i, u, li)": {
    color: "inherit !important",
    background: "transparent !important",
  },
  "& th a, & td a": {
    color: "var(--gerdalo-green) !important",
    background: "transparent !important",
  },
  "& th:last-child, & td:last-child": {
    borderInlineEnd: "none",
  },
  "& tr:last-child th, & tr:last-child td": {
    borderBottom: "none",
  },
  "& th": {
    fontWeight: 700,
    background: "color-mix(in srgb, var(--gerdalo-green) 14%, var(--gerdalo-page)) !important",
    color: "var(--gerdalo-ink) !important",
  },
  "& tbody tr:nth-child(even) td": {
    background: "color-mix(in srgb, var(--gerdalo-green) 8%, var(--gerdalo-page)) !important",
  },
  "& tbody tr:hover td": {
    background: "color-mix(in srgb, var(--gerdalo-green) 12%, var(--gerdalo-page)) !important",
  },
};

export default function RichTextEditor({
  value,
  onChange,
  placeholder,
  minHeight = 320,
  disabled = false,
  outlined = false,
  labelledBy,
  describedBy,
  required = false,
  textOnly = false,
  allowLinks = true,
  immediateUpdates = false,
}: RichTextEditorProps) {
  const t = useTranslations("common.shared");
  const effectivePlaceholder = placeholder ?? t("richText.writeContent");
  const lastHtmlRef = useRef<string | null>(value ?? null);
  const debounceTimerRef = useRef<number | null>(null);
  const pendingHtmlRef = useRef<string | null>(null);

  const editor = useEditor(
    {
      extensions: getExtensions(effectivePlaceholder, allowLinks),
      content: value || "",
      onUpdate: ({ editor }) => {
        const html = editor.getHTML();
        if (html === lastHtmlRef.current) return;
        lastHtmlRef.current = html;
        if (immediateUpdates) {
          onChange(html);
          return;
        }
        pendingHtmlRef.current = html;

        if (debounceTimerRef.current !== null) {
          window.clearTimeout(debounceTimerRef.current);
        }

        debounceTimerRef.current = window.setTimeout(() => {
          if (pendingHtmlRef.current === null) return;
          onChange(pendingHtmlRef.current);
          pendingHtmlRef.current = null;
        }, 400);
      },
      immediatelyRender: false,
      shouldRerenderOnTransaction: true,
      enableCoreExtensions: { textDirection: false },
      editable: !disabled,
      editorProps: {
        attributes: {
          class: EDITOR_PROSE_CLASS,
          style: `min-height: ${minHeight}px; padding: 20px 24px; outline: none;`,
        },
        transformPastedHTML: transformPastedHtml,
        handleDOMEvents: {
          blur: () => {
            if (debounceTimerRef.current !== null) {
              window.clearTimeout(debounceTimerRef.current);
              debounceTimerRef.current = null;
            }
            if (pendingHtmlRef.current !== null) {
              onChange(pendingHtmlRef.current);
              pendingHtmlRef.current = null;
            }
            return false;
          },
        },
      },
    },
    [],
  );

  useEffect(() => {
    if (!editor || !labelledBy) return;
    const editable = editor.view.dom;
    editable.setAttribute("aria-labelledby", labelledBy);
    editable.setAttribute("role", "textbox");
    editable.setAttribute("aria-multiline", "true");
    editable.setAttribute("aria-required", String(required));
    if (describedBy) {
      editable.setAttribute("aria-describedby", describedBy);
      editable.setAttribute("aria-invalid", "true");
    } else {
      editable.removeAttribute("aria-describedby");
      editable.removeAttribute("aria-invalid");
    }
  }, [editor, labelledBy, describedBy, required]);

  useEffect(() => { editor?.setEditable(!disabled, false); }, [editor, disabled]);

  useEffect(() => {
    if (!editor) return;

    const next = value || "";
    const current = editor.getHTML();

    if (next === current || next === lastHtmlRef.current) {
      lastHtmlRef.current = next;
      return;
    }

    editor.commands.setContent(next, { emitUpdate: false });
    lastHtmlRef.current = next;
  }, [editor, value]);

  useEffect(() => {
    return () => {
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
      if (pendingHtmlRef.current !== null) {
        onChange(pendingHtmlRef.current);
        pendingHtmlRef.current = null;
      }
    };
  }, [onChange]);

  const editorStyles = { [`& .${EDITOR_PROSE_CLASS}`]: proseStyles };

  if (!editor) {
    return (
      <Box
        sx={{
          border: "1px solid",
          borderColor: "divider",
          borderRadius: 2,
          minHeight,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          color: "text.disabled",
        }}>
        {t("richText.loading")}
      </Box>
    );
  }

  const wrapperSx = {
    ...editorStyles,
    display: "flex",
    flexDirection: "column",
    maxHeight: "calc(100vh - 120px)",
    overflow: "hidden",
    ...(outlined
      ? {
          border: "1px solid",
          borderColor: "divider",
          borderRadius: 2,
          bgcolor: "background.paper",
        }
      : {}),
  };

  return (
    <Box sx={wrapperSx}>
      {!disabled && <EditorToolbar editor={editor} textOnly={textOnly} allowLinks={allowLinks} />}
      <Box sx={{ overflow: "auto", flex: 1, minHeight: 0 }}>
        <EditorContent editor={editor} />
      </Box>
    </Box>
  );
}

/** Prose styles for read-only HTML (e.g. in ViewEditModal). Use with same class or sx. */
export const richTextProseSx = {
  [`&.${EDITOR_PROSE_CLASS}`]: proseStyles,
  "&::selection": { backgroundColor: EDITOR_SELECTION_GREEN, color: "#fff" },
  "& p": { margin: "0 0 1em", "&:last-child": { marginBottom: 0 } },
  "& h1": { fontSize: "1.75rem", fontWeight: 700, lineHeight: 1.25, margin: "1.6em 0 0.6em", "&:first-child": { marginTop: 0 } },
  "& h2": { fontSize: "1.45rem", fontWeight: 700, lineHeight: 1.3, margin: "1.5em 0 0.55em", "&:first-child": { marginTop: 0 } },
  "& h3": { fontSize: "1.2rem", fontWeight: 600, lineHeight: 1.35, margin: "1.3em 0 0.45em", "&:first-child": { marginTop: 0 } },
  "& h4": { fontSize: "1.05rem", fontWeight: 600, lineHeight: 1.35, margin: "1.1em 0 0.4em", "&:first-child": { marginTop: 0 } },
  "& h5": { fontSize: "0.95rem", fontWeight: 600, lineHeight: 1.35, margin: "1em 0 0.35em", "&:first-child": { marginTop: 0 } },
  "& ul": { paddingInlineStart: "1.5em", margin: "0.75em 0" },
  "& ol": { paddingInlineStart: "1.5em", margin: "0.75em 0" },
  "& li": { margin: "0.3em 0" },
  "& blockquote": {
    borderLeft: "3px solid var(--mui-palette-primary-main)",
    paddingLeft: "1em",
    margin: "1em 0",
    color: "var(--mui-palette-text-secondary)",
    fontStyle: "italic",
  },
  "& pre": {
    background: "var(--mui-palette-grey-100)",
    borderRadius: "6px",
    padding: "1em 1.25em",
    overflow: "auto",
    fontSize: "0.875rem",
    fontFamily: "monospace",
    margin: "1em 0",
  },
  "& code": { background: "var(--mui-palette-grey-100)", borderRadius: "4px", padding: "0.1em 0.35em", fontSize: "0.875em", fontFamily: "monospace" },
  "& a": {
    color: "secondary",
    cursor: "pointer"
  },
  "& hr": { border: "none", borderTop: "1px solid var(--mui-palette-divider)", margin: "1.5em 0" },
  "& mark": { backgroundColor: "rgba(255, 235, 59, 0.5)", padding: "0.1em 0.2em", borderRadius: "2px" },
  "& sub": { fontSize: "0.75em", verticalAlign: "sub", lineHeight: 0 },
  "& sup": { fontSize: "0.75em", verticalAlign: "super", lineHeight: 0 },
  "& img, & video": { maxWidth: "100% !important", width: "100%", height: "auto", aspectRatio: "16 / 9", objectFit: "cover", objectPosition: "center", display: "block", boxSizing: "border-box", borderRadius: "6px", margin: "0.75em 0" },
  "& figure": { margin: "1em 0" },
  "& figure img": { margin: 0 },
  "& figcaption": { textAlign: "center", fontSize: "0.85rem", lineHeight: 1.5, color: "var(--mui-palette-text-secondary)", marginTop: "0.5em" },
  "& iframe": {
    width: "100%",
    display: "block",
    border: "none",
    borderRadius: "6px",
    margin: "0.75em 0",
    aspectRatio: "16 / 9",
  },
  "& div[data-youtube-video]": {
    position: "relative",
    width: "100%",
    paddingBottom: "56.25%",
    margin: "1em 0",
    borderRadius: "6px",
    overflow: "hidden",
  },
  "& div[data-youtube-video] iframe": {
    position: "absolute",
    top: 0,
    left: 0,
    width: "100%",
    height: "100%",
    border: "none",
    borderRadius: "6px",
  },
  "& .tableWrapper": {
    overflowX: "auto",
    margin: "1.25em 0",
    borderRadius: "14px",
    border: "1px solid var(--gerdalo-border)",
    background: "var(--gerdalo-page) !important",
    color: "var(--gerdalo-ink) !important",
  },
  "& table": {
    borderCollapse: "separate",
    borderSpacing: 0,
    width: "100%",
    margin: "1.25em 0",
    display: "table",
    overflow: "hidden",
    border: "1px solid var(--gerdalo-border)",
    borderRadius: "14px",
    background: "var(--gerdalo-page) !important",
    color: "var(--gerdalo-ink) !important",
  },
  "& .tableWrapper table": {
    margin: 0,
    border: "none",
    borderRadius: 0,
  },
  "& th, & td": {
    borderBottom: "1px solid var(--gerdalo-border)",
    borderInlineEnd: "1px solid var(--gerdalo-border)",
    padding: "0.75rem 1rem",
    textAlign: "start",
    verticalAlign: "top",
    color: "var(--gerdalo-ink) !important",
    background: "var(--gerdalo-page) !important",
  },
  "& th :where(p, span, div, strong, em, b, i, u, li), & td :where(p, span, div, strong, em, b, i, u, li)": {
    color: "inherit !important",
    background: "transparent !important",
  },
  "& th a, & td a": {
    color: "var(--gerdalo-green) !important",
    background: "transparent !important",
  },
  "& th:last-child, & td:last-child": {
    borderInlineEnd: "none",
  },
  "& tr:last-child th, & tr:last-child td": {
    borderBottom: "none",
  },
  "& th": {
    fontWeight: 700,
    background: "color-mix(in srgb, var(--gerdalo-green) 14%, var(--gerdalo-page)) !important",
    color: "var(--gerdalo-ink) !important",
  },
  "& tbody tr:nth-child(even) td": {
    background: "color-mix(in srgb, var(--gerdalo-green) 8%, var(--gerdalo-page)) !important",
  },
  "& tbody tr:hover td": {
    background: "color-mix(in srgb, var(--gerdalo-green) 12%, var(--gerdalo-page)) !important",
  },
};
