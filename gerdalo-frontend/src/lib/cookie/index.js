"use client";

import { useState, useTransition, useEffect } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useTheme, alpha } from "@mui/material/styles";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";
import Paper from "@mui/material/Paper";
import IconButton from "@mui/material/IconButton";
import Switch from "@mui/material/Switch";
import FormControlLabel from "@mui/material/FormControlLabel";
import Slide from "@mui/material/Slide";
import Container from "@mui/material/Container";
import Accordion from "@mui/material/Accordion";
import AccordionSummary from "@mui/material/AccordionSummary";
import AccordionDetails from "@mui/material/AccordionDetails";
import Alert from "@mui/material/Alert";
import MuiLink from "@mui/material/Link";
import CloseIcon from "@mui/icons-material/Close";
import SettingsIcon from "@mui/icons-material/Settings";
import CookieIcon from "@mui/icons-material/Cookie";
import SecurityIcon from "@mui/icons-material/Security";
import AnalyticsIcon from "@mui/icons-material/Analytics";
import CampaignIcon from "@mui/icons-material/Campaign";
import PersonIcon from "@mui/icons-material/Person";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";

// Configuration
const CONSENT_COOKIE_NAME = "cookie_consent";
const CONSENT_DURATION = 12 * 30 * 24 * 60 * 60 * 1000; // 12 months
const CONSENT_VERSION = "2.0";

const getCookieCategories = (t) => ({
  essential: {
    name: t("categories.essential.name"),
    description: t("categories.essential.description"),
    required: true,
    icon: SecurityIcon,
  },
  analytics: {
    name: t("categories.analytics.name"),
    description: t("categories.analytics.description"),
    required: false,
    icon: AnalyticsIcon,
  },
  marketing: {
    name: t("categories.marketing.name"),
    description: t("categories.marketing.description"),
    required: false,
    icon: CampaignIcon,
  },
  personalization: {
    name: t("categories.personalization.name"),
    description: t("categories.personalization.description"),
    required: false,
    icon: PersonIcon,
  },
});

const buttonStyles = {
  borderRadius: "16px",
  fontSize: "14px",
  fontWeight: 500,
  textTransform: "none",
  px: 3,
  py: 1,
};

// Utility Functions
function getClientConsent() {
  if (typeof window === "undefined") return null;

  try {
    const consentCookie = document.cookie.split("; ").find((row) => row.startsWith(`${CONSENT_COOKIE_NAME}=`));

    if (!consentCookie) return null;

    const consent = JSON.parse(decodeURIComponent(consentCookie.split("=")[1]));

    if (consent.version !== CONSENT_VERSION) return null;

    return consent;
  } catch (error) {
    console.error("Error parsing client consent:", error);
    return null;
  }
}

function setClientConsent(consent) {
  if (typeof window === "undefined") return;

  const expires = new Date(Date.now() + CONSENT_DURATION).toUTCString();
  const cookieValue = encodeURIComponent(JSON.stringify(consent));

  document.cookie = `${CONSENT_COOKIE_NAME}=${cookieValue}; expires=${expires}; path=/; SameSite=Lax${
    window.location.protocol === "https:" ? "; Secure" : ""
  }`;
}

function updateConsentV2(consent) {
  if (typeof window.gtag === "function") {
    window.gtag("consent", "update", {
      analytics_storage: consent.analytics ? "granted" : "denied",
      ad_storage: consent.marketing ? "granted" : "denied",
      ad_user_data: consent.marketing ? "granted" : "denied",
      ad_personalization: consent.personalization ? "granted" : "denied",
      personalization_storage: consent.personalization ? "granted" : "denied",
      functionality_storage: "granted",
      security_storage: "granted",
    });
  }

  if (typeof window.clarity === "function") {
    if (consent.analytics) {
      window.clarity("consent");
    } else {
      window.clarity("stop");
    }
  }
}

function saveConsent(preferences) {
  const consent = {
    essential: true,
    analytics: preferences.analytics || false,
    marketing: preferences.marketing || false,
    personalization: preferences.personalization || false,
    consentGiven: true,
    timestamp: Date.now(),
    version: CONSENT_VERSION,
  };

  setClientConsent(consent);
  updateConsentV2(consent);
  return consent;
}

// Cookie Banner Component
export function CookieBanner() {
  const t = useTranslations("common.cookie");
  const theme = useTheme();
  const [showBanner, setShowBanner] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    const consent = getClientConsent();
    const shouldShow = !consent || !consent.consentGiven || Date.now() - consent.timestamp > CONSENT_DURATION || consent.version !== CONSENT_VERSION;

    if (shouldShow) {
      setShowBanner(true);
      const timer = setTimeout(() => {
        setIsVisible(true);
      }, 6000);

      return () => clearTimeout(timer);
    }
  }, []);

  const handleAcceptAll = () => {
    startTransition(async () => {
      await saveConsent({
        analytics: true,
        marketing: true,
        personalization: true,
      });
      setIsVisible(false);
      setTimeout(() => window.location.reload(), 300);
    });
  };

  const handleRejectAll = () => {
    startTransition(async () => {
      await saveConsent({
        analytics: false,
        marketing: false,
        personalization: false,
      });
      setIsVisible(false);
      setTimeout(() => window.location.reload(), 300);
    });
  };

  if (!showBanner) return null;

  if (showSettings) {
    return (
      <CookieSettings
        onBack={() => setShowSettings(false)}
        onClose={() => {
          setIsVisible(false);
          setTimeout(() => window.location.reload(), 300);
        }}
      />
    );
  }

  return (
    <Slide direction="up" in={isVisible} mountOnEnter unmountOnExit>
      <Box
        sx={{
          position: "fixed",
          bottom: 0,
          left: 0,
          right: 0,
          zIndex: 9999,
          p: 2,
        }}>
        <Paper
          elevation={8}
          sx={{
            maxWidth: "600px",
            mx: "auto",
            p: 3,
            borderRadius: "20px",
            backgroundColor: "background.paper",
            border: `1px solid ${alpha(theme.palette.primary.main, 0.2)}`,
            boxShadow: "0 8px 32px rgba(0, 0, 0, 0.1)",
          }}>
          <Box sx={{ display: "flex", alignItems: "center", mb: 2 }}>
            <CookieIcon sx={{ color: "primary.main", marginInlineEnd: 1, fontSize: 24 }} />
            <Typography variant="h6" sx={{ fontWeight: 600, color: "text.primary", flexGrow: 1 }}>
              {t("bannerTitle")}
            </Typography>
          </Box>

          <Typography
            variant="body2"
            sx={{
              color: "grey.400",
              lineHeight: 1.6,
              mb: 3,
              fontSize: "14px",
            }}>
            {t.rich("bannerDescription", {
              policyLink: (chunks) => (
                <MuiLink
                  component={Link}
                  href="/cookie-policy/"
                  sx={{
                    color: "primary.main",
                    textDecoration: "none",
                    "&:hover": { textDecoration: "underline" },
                  }}>
                  {chunks}
                </MuiLink>
              ),
            })}
          </Typography>

          <Box
            sx={{
              display: "flex",
              gap: 1.5,
              flexWrap: "wrap",
              justifyContent: { xs: "center", sm: "flex-end" },
            }}>
            <Button
              variant="outlined"
              onClick={() => setShowSettings(true)}
              disabled={isPending}
              startIcon={<SettingsIcon sx={{ fontSize: "16px !important" }} />}
              sx={{
                ...buttonStyles,
                borderColor: "grey.200",
                color: "grey.400",
              }}>
              {t("customize")}
            </Button>
            <Button
              variant="outlined"
              onClick={handleRejectAll}
              disabled={isPending}
              sx={{
                ...buttonStyles,
                borderColor: "grey.200",
                color: "grey.400",
              }}>
              {t("rejectAll")}
            </Button>

            <Button
              variant="contained"
              onClick={handleAcceptAll}
              disabled={isPending}
              sx={{
                ...buttonStyles,
                backgroundColor: "primary.main",
                px: 4,
                boxShadow: `0 4px 12px ${alpha(theme.palette.primary.main, 0.3)}`,
                "&:hover": { backgroundColor: "primary.600" },
              }}>
              {isPending ? t("processing") : t("acceptAll")}
            </Button>
          </Box>
        </Paper>
      </Box>
    </Slide>
  );
}

// Cookie Settings Modal Component
export function CookieSettings({ onBack, onClose }) {
  const t = useTranslations("common.cookie");
  const theme = useTheme();
  const [isPending, startTransition] = useTransition();
  const [isVisible, setIsVisible] = useState(false);
  const [preferences, setPreferences] = useState({
    essential: true,
    analytics: false,
    marketing: false,
    personalization: false,
  });

  useEffect(() => {
    setIsVisible(true);
    const existingConsent = getClientConsent();
    if (existingConsent) {
      setPreferences({
        essential: existingConsent.essential,
        analytics: existingConsent.analytics,
        marketing: existingConsent.marketing || false,
        personalization: existingConsent.personalization || false,
      });
    }
  }, []);

  const handleToggle = (category) => {
    if (category === "essential") return;
    setPreferences((prev) => ({ ...prev, [category]: !prev[category] }));
  };

  const handleSave = () => {
    startTransition(async () => {
      await saveConsent(preferences);
      setIsVisible(false);
      setTimeout(onClose, 300);
    });
  };

  return (
    <Slide direction="up" in={isVisible} mountOnEnter unmountOnExit>
      <Box
        sx={{
          position: "fixed",
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          zIndex: 9999,
          backgroundColor: "rgba(0, 0, 0, 0.5)",
          backdropFilter: "blur(10px)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          p: 2,
        }}>
        <Paper
          elevation={12}
          sx={{
            width: "100%",
            maxWidth: "600px",
            maxHeight: "90vh",
            overflow: "auto",
            borderRadius: "20px",
            backgroundColor: "background.paper",
            border: `1px solid ${alpha(theme.palette.primary.main, 0.2)}`,
          }}>
          <Box
            sx={{
              p: 3,
              borderBottom: "1px solid rgba(0, 0, 0, 0.1)",
              display: "flex",
              alignItems: "center",
              gap: 2,
            }}>
            <CookieIcon sx={{ color: "primary.main", fontSize: 24 }} />
            <Typography variant="h5" sx={{ fontWeight: 600, color: "text.primary", flexGrow: 1 }}>
              {t("settingsTitle")}
            </Typography>
            <IconButton
              onClick={() => {
                setIsVisible(false);
                setTimeout(onBack, 300);
              }}
              sx={{ color: "grey.400" }}>
              <CloseIcon />
            </IconButton>
          </Box>

          <Box sx={{ p: 3 }}>
            <Typography
              variant="body2"
              sx={{
                color: "grey.400",
                lineHeight: 1.6,
                mb: 3,
                fontSize: "14px",
              }}>
              {t("settingsDescription")}
            </Typography>

            <Box sx={{ mb: 3 }}>
              {Object.entries(getCookieCategories(t)).map(([key, category]) => {
                const IconComponent = category.icon;
                const isEnabled = preferences[key];
                const isRequired = category.required;

                return (
                  <Accordion
                    key={key}
                    elevation={0}
                    sx={{
                      mb: 1,
                      border: "1px solid rgba(0, 0, 0, 0.1)",
                      borderRadius: "12px !important",
                      "&:before": { display: "none" },
                    }}>
                    <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                      <Box
                        sx={{
                          display: "flex",
                          alignItems: "center",
                          width: "100%",
                          gap: 2,
                        }}>
                        <IconComponent
                          sx={{
                            color: isEnabled ? "primary.main" : "grey.400",
                            fontSize: 20,
                          }}
                        />
                        <Box sx={{ flexGrow: 1 }}>
                          <Typography variant="subtitle1" sx={{ fontWeight: 600, color: "text.primary" }}>
                            {category.name}
                            {isRequired && (
                              <Typography
                                component="span"
                                sx={{
                                  marginInlineStart: 1,
                                  fontSize: "12px",
                                  color: "primary.main",
                                  fontWeight: 500,
                                }}>
                                {t("required")}
                              </Typography>
                            )}
                          </Typography>
                        </Box>
                        <FormControlLabel
                          control={
                            <Switch
                              checked={isEnabled}
                              onChange={() => handleToggle(key)}
                              disabled={isRequired}
                              sx={{
                                "& .MuiSwitch-switchBase.Mui-checked": {
                                  color: "primary.main",
                                },
                                "& .MuiSwitch-switchBase.Mui-checked + .MuiSwitch-track": { backgroundColor: "primary.main" },
                              }}
                            />
                          }
                          label=""
                          sx={{ m: 0 }}
                          onClick={(e) => e.stopPropagation()}
                        />
                      </Box>
                    </AccordionSummary>
                    <AccordionDetails>
                      <Typography
                        variant="body2"
                        sx={{
                          color: "grey.400",
                          fontSize: "14px",
                          lineHeight: 1.5,
                        }}>
                        {category.description}
                      </Typography>
                    </AccordionDetails>
                  </Accordion>
                );
              })}
            </Box>

            <Box sx={{ display: "flex", gap: 2, justifyContent: "center", flexWrap: "wrap" }}>
              <Button
                variant="outlined"
                onClick={() => {
                  setPreferences({
                    essential: true,
                    analytics: false,
                    marketing: false,
                    personalization: false,
                  });
                  handleSave();
                }}
                disabled={isPending}
                sx={{
                  ...buttonStyles,
                  borderColor: "grey.200",
                  color: "grey.400",
                }}>
                {t("rejectAll")}
              </Button>
              <Button
                variant="outlined"
                onClick={() => {
                  setPreferences({
                    essential: true,
                    analytics: true,
                    marketing: true,
                    personalization: true,
                  });
                  handleSave();
                }}
                disabled={isPending}
                sx={{
                  ...buttonStyles,
                  borderColor: "primary.main",
                  color: "primary.main",
                }}>
                {t("acceptAll")}
              </Button>
              <Button
                variant="contained"
                onClick={handleSave}
                disabled={isPending}
                sx={{
                  ...buttonStyles,
                  backgroundColor: "primary.main",
                  px: 4,
                  "&:hover": { backgroundColor: "primary.600" },
                }}>
                {isPending ? t("saving") : t("save")}
              </Button>
            </Box>
          </Box>
        </Paper>
      </Box>
    </Slide>
  );
}

// Cookie Settings Page Component
export function CookieSettingsPage({ currentConsent }) {
  const t = useTranslations("common.cookie");
  const theme = useTheme();
  const [isPending, startTransition] = useTransition();
  const [preferences, setPreferences] = useState({
    essential: true,
    analytics: false,
    marketing: false,
    personalization: false,
  });
  const [showSuccess, setShowSuccess] = useState(false);

  useEffect(() => {
    const clientConsent = getClientConsent();
    const consent = clientConsent || currentConsent;

    if (consent) {
      setPreferences({
        essential: consent.essential,
        analytics: consent.analytics,
        marketing: consent.marketing || false,
        personalization: consent.personalization || false,
      });
    }
  }, [currentConsent]);

  const handleSave = () => {
    startTransition(async () => {
      await saveConsent(preferences);
      setShowSuccess(true);
      setTimeout(() => setShowSuccess(false), 3000);
    });
  };

  return (
    <Container
      maxWidth="md"
      sx={{
        py: 4,
        border: 1,
        borderColor: "grey.200",
        borderRadius: "16px",
        mt: 4,
      }}>
      {showSuccess && (
        <Alert icon={<CheckCircleIcon fontSize="inherit" />} severity="success" sx={{ mb: 3 }}>
          {t("preferencesSaved")}
        </Alert>
      )}

      <Box sx={{ mb: 4 }}>
        <Box sx={{ display: "flex", alignItems: "center", gap: 2, mb: 2 }}>
          <CookieIcon sx={{ color: "primary.main" }} />
          <Typography variant="h5" sx={{ fontWeight: 600, color: "text.primary" }}>
            {t("preferencesTitle")}
          </Typography>
        </Box>
        <Typography variant="body2" sx={{ display: "block", color: "grey.400", fontSize: "14px" }}>
          {t("preferencesDescription")}
        </Typography>
      </Box>

      <Box
        sx={{
          border: 1,
          borderColor: "grey.200",
          borderRadius: "16px",
          overflow: "hidden",
          mb: 6,
        }}>
        {(() => {
          const categories = getCookieCategories(t);
          return Object.entries(categories).map(([key, category], index) => {
            const IconComponent = category.icon;
            const isEnabled = preferences[key];
            const isRequired = category.required;
            const isLast = index === Object.entries(categories).length - 1;

            return (
              <Box key={key}>
                <Accordion elevation={0} disableGutters sx={{ "&:before": { display: "none" } }}>
                  <AccordionSummary expandIcon={<ExpandMoreIcon />} sx={{ px: 3, py: 2 }}>
                    <Box
                      sx={{
                        display: "flex",
                        alignItems: "center",
                        width: "100%",
                        gap: 2,
                      }}>
                      <IconComponent
                        sx={{
                          color: isEnabled ? "primary.main" : "grey.400",
                          fontSize: 24,
                        }}
                      />
                      <Box sx={{ flexGrow: 1 }}>
                        <Typography
                          variant="h6"
                          sx={{
                            fontWeight: 600,
                            color: "text.primary",
                            fontSize: "18px",
                            mb: 0.5,
                          }}>
                          {category.name}
                          {isRequired && (
                            <Typography
                              component="span"
                              sx={{
                                marginInlineStart: 1,
                                fontSize: "12px",
                                color: "primary.main",
                                fontWeight: 500,
                              }}>
                              {t("required")}
                            </Typography>
                          )}
                        </Typography>
                        <Typography
                          variant="body2"
                          sx={{
                            color: "grey.400",
                            fontSize: "14px",
                          }}>
                          {category.description}
                        </Typography>
                      </Box>
                      <FormControlLabel
                        control={
                          <Switch
                            checked={isEnabled}
                            onChange={() =>
                              !isRequired &&
                              setPreferences((prev) => ({
                                ...prev,
                                [key]: !prev[key],
                              }))
                            }
                            disabled={isRequired}
                            sx={{
                              "& .MuiSwitch-switchBase.Mui-checked": {
                                color: "primary.main",
                              },
                              "& .MuiSwitch-switchBase.Mui-checked + .MuiSwitch-track": { backgroundColor: "primary.main" },
                              overflow: "visible",
                            }}
                          />
                        }
                        label=""
                        sx={{ m: 0 }}
                        onClick={(e) => e.stopPropagation()}
                      />
                    </Box>
                  </AccordionSummary>
                  <AccordionDetails sx={{ px: 3, pb: 3 }}>
                    <Typography
                      variant="body2"
                      sx={{
                        color: "grey.400",
                        fontSize: "14px",
                        lineHeight: 1.6,
                      }}>
                      {category.description}
                    </Typography>
                  </AccordionDetails>
                </Accordion>
                {!isLast && <Box sx={{ height: "1px", bgcolor: "grey.200" }} />}
              </Box>
            );
          });
        })()}
      </Box>

      <Box
        sx={{
          display: "flex",
          gap: 2,
          flexWrap: "wrap",
          justifyContent: "center",
          mb: 4,
        }}>
        <Button
          variant="outlined"
          onClick={() => {
            setPreferences({
              essential: true,
              analytics: false,
              marketing: false,
              personalization: false,
            });
            handleSave();
          }}
          disabled={isPending}
          sx={{
            ...buttonStyles,
            borderColor: "grey.200",
            color: "grey.400",
            px: 4,
            py: 1.5,
          }}>
          {t("rejectAll")}
        </Button>
        <Button
          variant="outlined"
          onClick={() => {
            setPreferences({
              essential: true,
              analytics: true,
              marketing: true,
              personalization: true,
            });
            handleSave();
          }}
          disabled={isPending}
          sx={{
            ...buttonStyles,
            borderColor: "primary.main",
            color: "primary.main",
            px: 4,
            py: 1.5,
          }}>
          {t("acceptAll")}
        </Button>
        <Button
          variant="contained"
          onClick={handleSave}
          disabled={isPending}
          sx={{
            ...buttonStyles,
            backgroundColor: "primary.main",
            px: 4,
            py: 1.5,
            boxShadow: `0 4px 12px ${alpha(theme.palette.primary.main, 0.3)}`,
            "&:hover": { backgroundColor: "primary.600" },
          }}>
          {isPending ? t("saving") : t("savePreferences")}
        </Button>
      </Box>
    </Container>
  );
}

// Initialize ConsentV2
export function initializeConsentV2() {
  if (typeof window === "undefined") return;

  if (typeof window.gtag === "function") {
    window.gtag("consent", "default", {
      analytics_storage: "denied",
      ad_storage: "denied",
      ad_user_data: "denied",
      ad_personalization: "denied",
      personalization_storage: "denied",
      functionality_storage: "granted",
      security_storage: "granted",
      wait_for_update: 500,
    });
  }

  const consent = getClientConsent();
  if (consent && consent.consentGiven) {
    const isExpired = Date.now() - consent.timestamp > CONSENT_DURATION;
    const isValidVersion = consent.version === CONSENT_VERSION;

    if (!isExpired && isValidVersion) {
      updateConsentV2(consent);
    }
  }
}

// ConsentV2 Initializer Component
export function ConsentInitializer() {
  useEffect(() => {
    initializeConsentV2();
  }, []);
  return null;
}
