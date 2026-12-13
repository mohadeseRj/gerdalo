"use client";

import React, { useEffect, useState } from "react";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import NorthEastIcon from "@mui/icons-material/NorthEast";
import Accordion from "@mui/material/Accordion";
import AccordionSummary from "@mui/material/AccordionSummary";
import AccordionDetails from "@mui/material/AccordionDetails";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import { useTranslations } from "next-intl";
import type { BlogTocItem } from "@/lib/blog-utils";

interface BlogTableOfContentsProps {
  items: BlogTocItem[];
}

export default function BlogTableOfContents({ items }: BlogTableOfContentsProps) {
  const t = useTranslations("common.website.blog");
  const [active, setActive] = useState<string>();
  useEffect(() => {
    if (!("IntersectionObserver" in window) || !items.length) return;
    const observer = new IntersectionObserver(entries => {
      const current = entries.filter(entry => entry.isIntersecting)
        .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
      if (current) setActive(current.target.id);
    }, { rootMargin: "-100px 0px -65% 0px" });
    items.forEach(item => {
      const heading = document.getElementById(item.id);
      if (heading) observer.observe(heading);
    });
    return () => observer.disconnect();
  }, [items]);
  if (!items.length) return null;

  return (
    <Box component="nav" aria-label={t("tableOfContents")} sx={{ my: 5 }}>
      <Accordion
        disableGutters
        elevation={0}
        sx={{
          border: "1px solid",
          borderColor: "divider",
          borderRadius: "16px !important",
          bgcolor: "background.paper",
          "&:before": { display: "none" },
        }}
      >
        <AccordionSummary id="blog-toc" aria-controls="blog-toc-links" expandIcon={<ExpandMoreIcon />} sx={{ px: 2, py: 0.5 }}>
          <Typography sx={{ fontWeight: 500, fontSize: "1rem", color: "primary.main" }}>{t("tableOfContents")}</Typography>
        </AccordionSummary>
        <AccordionDetails sx={{ px: 2, pb: 2, pt: 0 }}>
          <Box component="ul" sx={{ m: 0, mb: 1, p: 0, listStyle: "none", display: "flex", flexDirection: "column", gap: 1.5 }}>
            {items.map((item) => (
              <Box component="li" key={item.id} sx={{ display: "flex", alignItems: "flex-start", gap: 1, paddingInlineStart: `${Math.min(3, Math.max(0, (item.level ?? 2) - 2))}rem` }}>
                <NorthEastIcon sx={{ mt: "2px", fontSize: 16, color: "text.secondary", transform: "scaleX(-1)" }} />
                <Box
                  component="a"
                  href={`#${item.id}`}
                  aria-current={active === item.id ? "location" : undefined}
                  onClick={() => setActive(item.id)}
                  sx={{
                    fontSize: "0.8125rem",
                    fontWeight: 500,
                    lineHeight: 1.5,
                    color: "text.secondary",
                    textDecoration: "none",
                    "&:hover": { color: "text.primary" },
                    "&:focus-visible": { outline: "2px solid currentColor", outlineOffset: 3 },
                    '&[aria-current="location"]': { color: "primary.main", fontWeight: 700 },
                  }}
                >
                  {item.title}
                </Box>
              </Box>
            ))}
          </Box>
        </AccordionDetails>
      </Accordion>
    </Box>
  );
}
