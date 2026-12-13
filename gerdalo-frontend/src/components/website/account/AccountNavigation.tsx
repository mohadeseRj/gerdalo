"use client";

import PersonOutlineIcon from "@mui/icons-material/PersonOutline";
import LocationOnOutlinedIcon from "@mui/icons-material/LocationOnOutlined";
import { List, ListItemButton, ListItemIcon, ListItemText, Paper } from "@mui/material";
import { useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/routing";
import { PageUrls } from "@/lib/pages";

const pages = [
  { href: PageUrls.Website.Account, label: "marketplaceProfile.personalInformation", icon: PersonOutlineIcon },
  { href: PageUrls.Website.AccountAddresses, label: "accountAddresses.title", icon: LocationOnOutlinedIcon },
] as const;

export default function AccountNavigation() {
  const t = useTranslations("common");
  const pathname = usePathname().replace(/\/$/, "");

  return (
    <Paper component="nav" variant="outlined" aria-label={t("marketplaceProfile.navigation")} sx={{ p: 1, alignSelf: "start" }}>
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
