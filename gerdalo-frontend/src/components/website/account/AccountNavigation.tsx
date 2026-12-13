"use client";

import PersonOutlineIcon from "@mui/icons-material/PersonOutline";
import { List, ListItemButton, ListItemIcon, ListItemText, Paper } from "@mui/material";
import { useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/routing";
import { PageUrls } from "@/lib/pages";

const pages = [
  { href: PageUrls.Website.Account, label: "personalInformation", icon: PersonOutlineIcon },
] as const;

export default function AccountNavigation() {
  const t = useTranslations("common.marketplaceProfile");
  const pathname = usePathname().replace(/\/$/, "");

  return (
    <Paper component="nav" variant="outlined" aria-label={t("navigation")} sx={{ p: 1, alignSelf: "start" }}>
      <List disablePadding>
        {pages.map(({ href, label, icon: Icon }) => {
          const selected = pathname === href.replace(/\/$/, "");
          return (
            <ListItemButton key={href} component={Link} href={href} selected={selected}
              aria-current={selected ? "page" : undefined} sx={{ borderRadius: 2 }}>
              <ListItemIcon sx={{ minWidth: 36 }}><Icon fontSize="small" /></ListItemIcon>
              <ListItemText primary={t(label)} />
            </ListItemButton>
          );
        })}
      </List>
    </Paper>
  );
}
