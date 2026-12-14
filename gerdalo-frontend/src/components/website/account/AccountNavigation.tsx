"use client";

import PersonOutlineIcon from "@mui/icons-material/PersonOutline";
import LocationOnOutlinedIcon from "@mui/icons-material/LocationOnOutlined";
import ReceiptLongOutlinedIcon from "@mui/icons-material/ReceiptLongOutlined";
import FavoriteBorderIcon from "@mui/icons-material/FavoriteBorder";
import ChatBubbleOutlineIcon from "@mui/icons-material/ChatBubbleOutline";
import LogoutIcon from "@mui/icons-material/Logout";
import NotificationsNoneIcon from "@mui/icons-material/NotificationsNone";
import { List, ListItemButton, ListItemIcon, ListItemText } from "@mui/material";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { Link, usePathname } from "@/i18n/routing";
import { PageUrls } from "@/lib/pages";

const pages = [
  { href: PageUrls.Website.Account, label: "marketplaceProfile.personalInformation", icon: PersonOutlineIcon },
  { href: PageUrls.Website.AccountAddresses, label: "accountAddresses.title", icon: LocationOnOutlinedIcon },
  { href: PageUrls.Website.Orders, label: "accountOrders.title", icon: ReceiptLongOutlinedIcon },
  { href: PageUrls.Website.Wishlist, label: "accountWishlist.title", icon: FavoriteBorderIcon },
  { href: PageUrls.Website.AccountComments, label: "accountComments.title", icon: ChatBubbleOutlineIcon },
  { href: PageUrls.Website.AccountNotifications, label: "marketplaceNotifications.title", icon: NotificationsNoneIcon },
] as const;

export default function AccountNavigation({ fullWidth = false, onSelect }: { fullWidth?: boolean; onSelect?: () => void }) {
  const t = useTranslations("common");
  const pathname = usePathname().replace(/\/$/, "");
  const { isAuthenticated, logout } = useAuth();
  const [leaving, setLeaving] = useState(false);
  const rowSx = fullWidth ? { borderRadius: 0, minHeight: 56, px: 3 } : { borderRadius: 2 };

  async function handleLogout() {
    setLeaving(true);
    try {
      await logout();
      onSelect?.();
    } finally {
      setLeaving(false);
    }
  }

  return (
    <List component="nav" disablePadding aria-label={t("marketplaceProfile.navigation")}>
      {pages.map(({ href, label, icon: Icon }) => {
        const selected = pathname === href.replace(/\/$/, "");
        return (
          <ListItemButton key={href} component={Link} href={href} selected={selected} onNavigate={onSelect}
            aria-current={selected ? "page" : undefined} sx={rowSx}>
            <ListItemIcon sx={{ minWidth: 36 }}><Icon fontSize="small" /></ListItemIcon>
            <ListItemText primary={t(label)} />
          </ListItemButton>
        );
      })}
      <ListItemButton component="button" type="button" disabled={!isAuthenticated || leaving}
        onClick={handleLogout} sx={{ ...rowSx, width: "100%", color: "error.main" }}>
        <ListItemIcon sx={{ minWidth: 36, color: "inherit" }}><LogoutIcon fontSize="small" /></ListItemIcon>
        <ListItemText primary={t("marketplaceProfile.logout")} />
      </ListItemButton>
    </List>
  );
}
