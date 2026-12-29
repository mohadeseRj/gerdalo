"use client";

import DashboardOutlinedIcon from "@mui/icons-material/DashboardOutlined";
import BrushOutlinedIcon from "@mui/icons-material/BrushOutlined";
import AssignmentOutlinedIcon from "@mui/icons-material/AssignmentOutlined";
import ArrowForwardIosIcon from "@mui/icons-material/ArrowForwardIos";
import { useMarketplaceNotifications } from "@/contexts/MarketplaceNotificationsContext";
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
import { accountMenu } from "@/lib/account-menu";

const icons = {
  dashboard: DashboardOutlinedIcon, profile: PersonOutlineIcon, addresses: LocationOnOutlinedIcon,
  orders: ReceiptLongOutlinedIcon, designs: BrushOutlinedIcon, requests: AssignmentOutlinedIcon,
  favorites: FavoriteBorderIcon, reviews: ChatBubbleOutlineIcon, notifications: NotificationsNoneIcon,
  seller: BrushOutlinedIcon, earnings: ReceiptLongOutlinedIcon,
};

export default function AccountNavigation({ fullWidth = false, onSelect }: { fullWidth?: boolean; onSelect?: () => void }) {
  const t = useTranslations("common");
  const pathname = usePathname().replace(/\/$/, "");
  const { user, isAuthenticated, logout } = useAuth();
  const { unreadCount } = useMarketplaceNotifications();
  const [leaving, setLeaving] = useState(false);
  const rowSx = fullWidth ? { borderRadius: 0, minHeight: 56, px: 3 } : { borderRadius: "var(--radius-sm)" };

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
    <List component="nav" disablePadding aria-label={t("marketplaceProfile.navigation")} sx={{ "&:lang(fa)": { "--account-arrow": "rotate(180deg)" } }}>
      {accountMenu(!!user?.can_sell, user?.designer_status === "disabled").map(({ href, label, id }) => {
        const Icon = icons[id];
        const profile = href === PageUrls.Website.AccountProfile;
        const status = user?.designer_status;
        const selected = pathname === href.replace(/\/$/, "");
        return (
          <ListItemButton key={href} component={Link} prefetch={false} href={id === "seller" && !user?.can_sell ? href + "?form=1" : href} selected={selected} onNavigate={onSelect}
            aria-current={selected ? "page" : undefined} sx={rowSx}>
            <ListItemIcon sx={{ minWidth: 36 }}><Icon fontSize="small" /></ListItemIcon>
            <ListItemText primary={profile && user?.full_name ? user.full_name : t(label)}
              secondary={profile && !user?.can_sell ? status ? t("marketplaceProfile." + status) : user?.seller_draft ? t("seller.draft") : undefined : undefined}
              sx={{ overflowWrap: "anywhere" }} />
            {profile && <ArrowForwardIosIcon fontSize="small" sx={{ transform: "var(--account-arrow)" }} />}
            {href === PageUrls.Website.AccountNotifications && unreadCount > 0 && unreadCount}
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
