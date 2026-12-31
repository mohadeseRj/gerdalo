"use client";

import React from "react";
import type { MenuItemProps } from "@mui/material/MenuItem";
import IconButton from "@mui/material/IconButton";
import Typography from "@mui/material/Typography";
import Box from "@mui/material/Box";
import Tooltip from "@mui/material/Tooltip";
import Avatar from "@mui/material/Avatar";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import ListItemIcon from "@mui/material/ListItemIcon";
import Divider from "@mui/material/Divider";
import { Link } from "@/i18n/routing";
import Logout from "@mui/icons-material/Logout";
import KeyboardArrowDownIcon from "@mui/icons-material/KeyboardArrowDown";
import { useTranslations } from "next-intl";
import { useAuth } from "@/contexts/AuthContext";
import Skeleton from "@mui/material/Skeleton";

type LogoutAction = { href: string } | { run: () => void; busy?: boolean };

export default function PanelAccountMenu({ logout, logoutLabel, studio }: { logout: LogoutAction; logoutLabel?: string; studio?: boolean }) {
  const t = useTranslations("common.navbar.profile");
  const { user, loading } = useAuth();

  const [anchorEl, setAnchorEl] = React.useState<null | HTMLElement>(null);
  const open = Boolean(anchorEl);

  const handleClick = (event: React.MouseEvent<HTMLElement>) => {
    setAnchorEl(event.currentTarget);
  };

  const handleClose = () => {
    setAnchorEl(null);
  };

  const actionProps: MenuItemProps = {
    onClick: () => {
      handleClose();
      if ("run" in logout) logout.run();
    },
    disabled: "run" in logout && logout.busy,
    sx: { padding: "8px 20px" },
  };

  return (
    <>
      <Tooltip title={t("accountSettings")}>
        <IconButton
          onClick={handleClick}
          size="small"
          sx={studio ? { p: 0, gap: 1, minWidth: 0, borderRadius: "var(--radius-pill)" } : { p: 0, borderRadius: "5px" }}
          aria-controls={open ? "account-menu-website" : undefined}
          aria-haspopup="true"
          aria-expanded={open ? "true" : undefined}
        >
          <Avatar
            src={user?.avatar?.url ?? undefined}
            alt={user?.full_name ?? undefined}
            sx={{
              width: { xs: "35px", sm: "42px" },
              height: { xs: "35px", sm: "42px" },
              border: studio ? 0 : (theme) => `2px solid ${(theme.palette.primary as unknown as Record<string, string>)[100]}`,
            }}
            className={studio ? undefined : "mr-8"}
          />
          {loading ? (
            <Skeleton variant="text" width={100} height={20} />
          ) : (
            <Typography
              variant="h3"
              sx={{
                fontWeight: "600",
                fontSize: studio ? 16 : "13px",
                overflowWrap: "anywhere",
                display: { xs: "none", sm: "block" },
                color: "text.primary",
              }}
            >
              {user?.full_name}
            </Typography>
          )}
          <KeyboardArrowDownIcon sx={{ fontSize: "15px" }} />
        </IconButton>
      </Tooltip>

      <Menu
        anchorEl={anchorEl}
        id="account-menu-website"
        open={open}
        onClose={handleClose}
        slotProps={{
          paper: {
            elevation: 0,
            sx: {
              borderRadius: "7px",
              boxShadow: studio ? "var(--studio-shadow)" : "0 4px 45px #0000001a",
              overflow: "visible",
              mt: 1.5,
              "& .MuiAvatar-root": {
                width: 32,
                height: 32,
                ml: -0.5,
                mr: 1,
              },
              "&:before": {
                content: '""',
                display: "block",
                position: "absolute",
                top: 0,
                right: 14,
                width: 10,
                height: 10,
                bgcolor: "background.paper",
                transform: "translateY(-50%) rotate(45deg)",
                zIndex: 0,
              },
            },
          },
        }}
        transformOrigin={{ horizontal: studio ? "left" : "right", vertical: "top" }}
        anchorOrigin={{ horizontal: studio ? "left" : "right", vertical: "bottom" }}
        className={studio ? undefined : "for-dark-top-navList"}
      >
        <MenuItem sx={{ padding: "10px 20px", ...(studio && { whiteSpace: "normal", overflowWrap: "anywhere", gap: 1 }) }}>
          <Avatar
            src={user?.avatar?.url ?? undefined}
            sx={{
              width: 31,
              height: 31,
              border: studio ? 0 : (theme) => `2px solid ${(theme.palette.primary as unknown as Record<string, string>)[100]}`,
            }}
            className={studio ? undefined : "mr-8"}
          />
          <Box>
            <Typography
              variant="h5"
              sx={{
                fontSize: "13px",
                color: studio ? "text.primary" : "#260944",
                fontWeight: "500",
              }}
            >
              {user?.full_name}
            </Typography>
            <Typography sx={{ fontSize: "12px", color: "text.secondary" }}>
              {user?.email ?? t("userRole")}
            </Typography>
          </Box>
        </MenuItem>

        <Divider sx={{ borderColor: studio ? "divider" : "#F6F7F9" }} />

        {"href" in logout ? (
          <MenuItem component={Link} href={logout.href} {...actionProps}>
            <LogoutLabel label={logoutLabel ?? t("logout")} />
          </MenuItem>
        ) : (
          <MenuItem {...actionProps}>
            <LogoutLabel label={logoutLabel ?? t("logout")} />
          </MenuItem>
        )}
      </Menu>
    </>
  );
}

function LogoutLabel({ label }: { label: string }) {
  return (
    <>
      <ListItemIcon sx={{ mr: "-10px", mt: "-3px" }}>
        <Logout sx={{ fontSize: "20px" }} />
      </ListItemIcon>
      <span style={{ fontSize: "13px" }}>{label}</span>
    </>
  );
}
