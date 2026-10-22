"use client";

/**
 * Living brand book — demos only. Visual truth lives in shared DS sources.
 */

import React, { useState } from "react";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import VisibilityRoundedIcon from "@mui/icons-material/VisibilityRounded";
import VisibilityOffRoundedIcon from "@mui/icons-material/VisibilityOffRounded";
import InstagramIcon from "@mui/icons-material/Instagram";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import CloseIcon from "@mui/icons-material/Close";
import Accordion from "@mui/material/Accordion";
import AccordionDetails from "@mui/material/AccordionDetails";
import AccordionSummary from "@mui/material/AccordionSummary";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import CircularProgress from "@mui/material/CircularProgress";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import IconButton from "@mui/material/IconButton";
import InputAdornment from "@mui/material/InputAdornment";
import Skeleton from "@mui/material/Skeleton";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { useTranslations } from "next-intl";
import { Section, SocialIconButton } from "@/components/website/ds";
import SiteLogo from "@/components/website/SiteLogo";
import WebsiteBreadcrumbs from "@/components/website/WebsiteBreadcrumbs";
import SectionLabel from "@/components/website/homepage/SectionLabel";
import { BORDER, CREAM, INK, MUTED, ON_ACCENT, radii, softShadow, WHITE, YELLOW } from "@/components/website/GerdaloUI";
import { PageUrls } from "@/lib/pages";

const COLOR_SWATCHES = [
  { name: "yellow-500", varName: "--yellow-500" },
  { name: "yellow-600", varName: "--yellow-600" },
  { name: "yellow-100", varName: "--yellow-100" },
  { name: "ink-900", varName: "--ink-900" },
  { name: "ink-700", varName: "--ink-700" },
  { name: "ink-400", varName: "--ink-400" },
  { name: "paper-0", varName: "--paper-0" },
  { name: "paper-100", varName: "--paper-100" },
  { name: "line", varName: "--line" },
  { name: "success", varName: "--success" },
  { name: "warning", varName: "--warning" },
  { name: "danger", varName: "--danger" },
] as const;

const RADIUS_SAMPLES = [
  { name: "sm", token: radii.sm },
  { name: "md", token: radii.md },
  { name: "lg", token: radii.lg },
  { name: "pill", token: radii.pill },
] as const;

const BUTTON_VARIANTS = ["contained", "outlined", "text", "dark", "soft"] as const;
const BUTTON_SIZES = ["small", "medium", "large"] as const;

function Group({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <Box
      id={id}
      component="section"
      sx={{
        py: { xs: 4, md: 5 },
        borderTop: `1px solid ${BORDER}`,
        scrollMarginTop: 88,
      }}>
      <Typography
        component="h2"
        sx={{
          m: 0,
          mb: 2.5,
          color: INK,
          fontWeight: 800,
          fontSize: { xs: 18, md: 20 },
        }}>
        {title}
      </Typography>
      {children}
    </Box>
  );
}

function Label({ children }: { children: React.ReactNode }) {
  return (
    <Typography sx={{ mb: 1.25, fontWeight: 600, fontSize: 13, color: MUTED }}>{children}</Typography>
  );
}

function StackGap({ children, gap = 3 }: { children: React.ReactNode; gap?: number }) {
  return <Box sx={{ display: "flex", flexDirection: "column", gap }}>{children}</Box>;
}

function Row({ children }: { children: React.ReactNode }) {
  return (
    <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 1.25 }}>{children}</Box>
  );
}

export default function DesignSystemPage() {
  const t = useTranslations("common.website.designSystem");

  const [email, setEmail] = useState("sara@gerdalo.ir");
  const [phone, setPhone] = useState("09121234567");
  const [password, setPassword] = useState("secret-pass");
  const [showPassword, setShowPassword] = useState(false);
  const [search, setSearch] = useState("");
  const [note, setNote] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [loadingDemo, setLoadingDemo] = useState(false);

  const runLoadingDemo = () => {
    setLoadingDemo(true);
    window.setTimeout(() => setLoadingDemo(false), 1600);
  };

  return (
    <Box sx={{ bgcolor: WHITE, color: INK, pt: { xs: 3, md: 4 }, pb: { xs: 8, md: 10 } }}>
      <Section>
        <Typography
          component="h1"
          sx={{
            m: 0,
            mb: 1,
            fontWeight: 800,
            fontSize: { xs: 22, md: 26 },
          }}>
          {t("title")}
        </Typography>

        <Group id="foundations" title={t("nav.foundations")}>
          <StackGap>
            <Box>
              <Label>{t("color.title")}</Label>
              <Box
                sx={{
                  display: "grid",
                  gridTemplateColumns: {
                    xs: "repeat(3, 1fr)",
                    sm: "repeat(4, 1fr)",
                    md: "repeat(6, 1fr)",
                  },
                  gap: 1.5,
                }}>
                {COLOR_SWATCHES.map((swatch) => (
                  <Box key={swatch.name} sx={{ minWidth: 0 }}>
                    <Box
                      sx={{
                        height: 56,
                        borderRadius: radii.md,
                        bgcolor: `var(${swatch.varName})`,
                        border: `1px solid ${BORDER}`,
                        mb: 0.75,
                      }}
                    />
                    <Typography sx={{ fontWeight: 600, fontSize: 12, color: INK }}>
                      {t(`colors.${swatch.name}`)}
                    </Typography>
                  </Box>
                ))}
              </Box>
            </Box>

            <Box>
              <Label>{t("typography.title")}</Label>
              <Box sx={{ display: "flex", flexDirection: "column", gap: 1.25 }}>
                <Typography sx={{ m: 0, fontWeight: 800, fontSize: { xs: 28, md: 36 } }}>
                  {t("typography.display")}
                </Typography>
                <Typography sx={{ m: 0, fontWeight: 800, fontSize: { xs: 20, md: 24 } }}>
                  {t("typography.section")}
                </Typography>
                <Typography sx={{ m: 0, fontWeight: 700, fontSize: 16 }}>{t("typography.subsection")}</Typography>
                <Typography sx={{ m: 0, fontSize: 15, lineHeight: 1.6, maxWidth: 520 }}>
                  {t("typography.body")}
                </Typography>
                <Typography sx={{ m: 0, fontSize: 14, color: MUTED }}>{t("typography.muted")}</Typography>
                <SectionLabel>{t("typography.sectionLabel")}</SectionLabel>
              </Box>
            </Box>

            <Box>
              <Label>{t("radiiShadow.title")}</Label>
              <Row>
                {RADIUS_SAMPLES.map((sample) => (
                  <Box key={sample.name} sx={{ textAlign: "center" }}>
                    <Box
                      sx={{
                        width: 56,
                        height: 56,
                        bgcolor: YELLOW,
                        borderRadius: sample.token,
                        border: "1px solid var(--yellow-600)",
                        mb: 0.75,
                      }}
                    />
                    <Typography sx={{ fontSize: 12, fontWeight: 600 }}>
                      {t(`radiiShadow.sizes.${sample.name}`)}
                    </Typography>
                  </Box>
                ))}
                <Box
                  sx={{
                    width: 120,
                    height: 56,
                    borderRadius: radii.lg,
                    bgcolor: WHITE,
                    border: `1px solid ${BORDER}`,
                    boxShadow: softShadow,
                    display: "grid",
                    placeItems: "center",
                  }}>
                  <Typography sx={{ fontWeight: 600, fontSize: 12 }}>{t("radiiShadow.shadowCard")}</Typography>
                </Box>
              </Row>
            </Box>
          </StackGap>
        </Group>

        <Group id="actions" title={t("nav.actions")}>
          <StackGap>
            {BUTTON_VARIANTS.map((variant) => (
              <Box key={variant}>
                <Label>{t(`buttons.variants.${variant}`)}</Label>
                <Row>
                  {BUTTON_SIZES.map((size) => (
                    <Button key={`${variant}-${size}`} variant={variant} size={size}>
                      {t(`buttons.sizes.${size}`)}
                    </Button>
                  ))}
                  <Button variant={variant} size="medium" disabled>
                    {t("buttons.disabled")}
                  </Button>
                  {variant === "contained" ? (
                    <Button variant="contained" size="medium" startIcon={<SearchRoundedIcon sx={{ fontSize: 18 }} />}>
                      {t("buttons.withIcon")}
                    </Button>
                  ) : null}
                </Row>
              </Box>
            ))}

            <Box>
              <Label>{t("actions.loading")}</Label>
              <Row>
                <Button
                  variant="contained"
                  onClick={runLoadingDemo}
                  disabled={loadingDemo}
                  startIcon={loadingDemo ? <CircularProgress size={16} color="inherit" /> : undefined}>
                  {loadingDemo ? t("actions.loadingLabel") : t("actions.loadingTrigger")}
                </Button>
              </Row>
            </Box>

            <Box>
              <Label>{t("actions.iconButtons")}</Label>
              <Row>
                <IconButton aria-label={t("actions.iconSearch")}>
                  <SearchRoundedIcon />
                </IconButton>
                <IconButton aria-label={t("actions.iconSearch")} disabled>
                  <SearchRoundedIcon />
                </IconButton>
                <SocialIconButton href="https://instagram.com" label="Instagram">
                  <InstagramIcon />
                </SocialIconButton>
                <Box sx={{ display: "inline-flex", p: 1.25, borderRadius: radii.md, bgcolor: INK }}>
                  <SocialIconButton href="https://instagram.com" label={t("elements.socialDark")} tone="dark">
                    <InstagramIcon />
                  </SocialIconButton>
                </Box>
              </Row>
            </Box>
          </StackGap>
        </Group>

        <Group id="forms" title={t("nav.forms")}>
          <Box
            sx={{
              display: "grid",
              gridTemplateColumns: { xs: "1fr", md: "1fr 1fr" },
              gap: 2,
              maxWidth: 820,
            }}>
            <TextField
              label={t("forms.email")}
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              fullWidth
              inputProps={{ dir: "ltr" }}
            />
            <TextField
              label={t("forms.phone")}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              fullWidth
              inputProps={{ inputMode: "tel", dir: "ltr" }}
            />
            <TextField
              label={t("forms.password")}
              type={showPassword ? "text" : "password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              fullWidth
              InputProps={{
                endAdornment: (
                  <InputAdornment position="end">
                    <IconButton
                      aria-label={showPassword ? t("forms.hidePassword") : t("forms.showPassword")}
                      onClick={() => setShowPassword((v) => !v)}
                      edge="end">
                      {showPassword ? <VisibilityOffRoundedIcon /> : <VisibilityRoundedIcon />}
                    </IconButton>
                  </InputAdornment>
                ),
              }}
            />
            <TextField
              label={t("forms.search")}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              fullWidth
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchRoundedIcon sx={{ fontSize: 18, color: MUTED }} />
                  </InputAdornment>
                ),
              }}
            />
            <TextField label={t("forms.filled")} variant="filled" defaultValue={t("forms.filledValue")} fullWidth />
            <TextField label={t("forms.error")} defaultValue="bad@" error helperText={t("forms.errorHint")} fullWidth />
            <TextField label={t("forms.disabled")} defaultValue={t("forms.disabledValue")} disabled fullWidth />
            <TextField
              label={t("forms.readonly")}
              defaultValue={t("forms.readonlyValue")}
              InputProps={{ readOnly: true }}
              fullWidth
            />
            <TextField
              label={t("forms.multiline")}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              multiline
              minRows={3}
              fullWidth
              sx={{ gridColumn: { md: "1 / -1" } }}
            />
          </Box>
        </Group>

        <Group id="navigation" title={t("nav.navigation")}>
          <StackGap>
            <Box>
              <Label>{t("elements.breadcrumbs")}</Label>
              <WebsiteBreadcrumbs
                items={[
                  { label: t("breadcrumb"), href: PageUrls.Website.UI },
                  { label: t("navigation.current") },
                ]}
              />
            </Box>
            <Box>
              <Label>{t("navigation.accordion")}</Label>
              <Box
                sx={{
                  maxWidth: 440,
                  border: `1px solid ${BORDER}`,
                  borderRadius: radii.md,
                  overflow: "hidden",
                  bgcolor: WHITE,
                }}>
                <Accordion defaultExpanded>
                  <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                    <Typography sx={{ fontWeight: 700 }}>{t("navigation.accordionOne")}</Typography>
                  </AccordionSummary>
                  <AccordionDetails>
                    <Typography sx={{ color: MUTED, fontSize: 14, lineHeight: 1.55 }}>
                      {t("navigation.accordionBody")}
                    </Typography>
                  </AccordionDetails>
                </Accordion>
                <Accordion>
                  <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                    <Typography sx={{ fontWeight: 700 }}>{t("navigation.accordionTwo")}</Typography>
                  </AccordionSummary>
                  <AccordionDetails>
                    <Typography sx={{ color: MUTED, fontSize: 14, lineHeight: 1.55 }}>
                      {t("navigation.accordionBody")}
                    </Typography>
                  </AccordionDetails>
                </Accordion>
              </Box>
            </Box>
          </StackGap>
        </Group>

        <Group id="surfaces" title={t("nav.surfaces")}>
          <StackGap>
            <Box>
              <Label>{t("elements.siteLogo")}</Label>
              <SiteLogo imageHeight={40} />
            </Box>
            <Box>
              <Label>{t("elements.accentChip")}</Label>
              <Box
                sx={{
                  display: "inline-flex",
                  alignItems: "center",
                  px: 1.4,
                  py: 0.55,
                  borderRadius: radii.pill,
                  bgcolor: YELLOW,
                  color: ON_ACCENT,
                  fontSize: 12,
                  fontWeight: 700,
                  lineHeight: 1.2,
                  border: "1px solid var(--yellow-600)",
                }}>
                {t("elements.badge")}
              </Box>
            </Box>
            <Box>
              <Label>{t("elements.section")}</Label>
              <Box
                sx={{
                  border: `1px dashed ${BORDER}`,
                  borderRadius: radii.lg,
                  py: 2,
                  bgcolor: CREAM,
                }}>
                <Section>
                  <Typography sx={{ fontSize: 14, color: MUTED }}>{t("elements.sectionHint")}</Typography>
                </Section>
              </Box>
            </Box>
          </StackGap>
        </Group>

        <Group id="feedback" title={t("nav.feedback")}>
          <StackGap>
            <Box>
              <Label>{t("feedback.alerts")}</Label>
              <Box sx={{ display: "flex", flexDirection: "column", gap: 1.25, maxWidth: 560 }}>
                <Alert severity="success">{t("feedback.success")}</Alert>
                <Alert severity="error">{t("feedback.error")}</Alert>
                <Alert severity="warning">{t("feedback.warning")}</Alert>
                <Alert severity="info">{t("feedback.info")}</Alert>
              </Box>
            </Box>

            <Box>
              <Label>{t("feedback.loading")}</Label>
              <Row>
                <CircularProgress size={28} />
                <Box sx={{ width: "100%", maxWidth: 240, display: "flex", flexDirection: "column", gap: 1 }}>
                  <Skeleton variant="rounded" height={44} />
                  <Skeleton variant="text" width="70%" />
                  <Skeleton variant="text" width="45%" />
                </Box>
              </Row>
            </Box>

            <Box>
              <Label>{t("feedback.dialog")}</Label>
              <Button variant="outlined" onClick={() => setDialogOpen(true)}>
                {t("feedback.openDialog")}
              </Button>
              <Dialog
                open={dialogOpen}
                onClose={() => setDialogOpen(false)}
                aria-labelledby="ds-dialog-title"
                fullWidth
                maxWidth="xs">
                <DialogTitle id="ds-dialog-title" sx={{ position: "relative", fontWeight: 800, pe: 6 }}>
                  {t("feedback.dialogTitle")}
                  <IconButton
                    aria-label={t("feedback.closeDialog")}
                    onClick={() => setDialogOpen(false)}
                    sx={{ position: "absolute", top: 8, insetInlineEnd: 8 }}>
                    <CloseIcon fontSize="small" />
                  </IconButton>
                </DialogTitle>
                <DialogContent>
                  <Typography sx={{ color: MUTED, fontSize: 14, lineHeight: 1.55 }}>
                    {t("feedback.dialogBody")}
                  </Typography>
                </DialogContent>
                <DialogActions sx={{ px: 3, pb: 2.5, gap: 1 }}>
                  <Button variant="text" onClick={() => setDialogOpen(false)}>
                    {t("feedback.cancel")}
                  </Button>
                  <Button variant="contained" onClick={() => setDialogOpen(false)}>
                    {t("feedback.confirm")}
                  </Button>
                </DialogActions>
              </Dialog>
            </Box>
          </StackGap>
        </Group>
      </Section>
    </Box>
  );
}
