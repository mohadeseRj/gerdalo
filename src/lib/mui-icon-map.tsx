"use client";

import React from "react";
import DashboardOutlinedIcon from "@mui/icons-material/DashboardOutlined";
import WorkOutlineIcon from "@mui/icons-material/WorkOutline";
import AssignmentOutlinedIcon from "@mui/icons-material/AssignmentOutlined";
import CalendarTodayOutlinedIcon from "@mui/icons-material/CalendarTodayOutlined";
import ContactPageOutlinedIcon from "@mui/icons-material/ContactPageOutlined";
import HelpOutlineOutlinedIcon from "@mui/icons-material/HelpOutlineOutlined";
import GroupOutlinedIcon from "@mui/icons-material/GroupOutlined";
import AdminPanelSettingsOutlinedIcon from "@mui/icons-material/AdminPanelSettingsOutlined";
import LockOutlinedIcon from "@mui/icons-material/LockOutlined";
import InputIcon from "@mui/icons-material/Input";
import PermMediaOutlinedIcon from "@mui/icons-material/PermMediaOutlined";
import DescriptionOutlinedIcon from "@mui/icons-material/DescriptionOutlined";
import MenuIcon from "@mui/icons-material/Menu";
import SearchIcon from "@mui/icons-material/Search";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import DeleteOutlinedIcon from "@mui/icons-material/DeleteOutlined";
import HomeOutlinedIcon from "@mui/icons-material/HomeOutlined";
import LoginIcon from "@mui/icons-material/Login";
import EmailOutlinedIcon from "@mui/icons-material/EmailOutlined";
import RefreshIcon from "@mui/icons-material/Refresh";
import PersonAddOutlinedIcon from "@mui/icons-material/PersonAddOutlined";
import AppsIcon from "@mui/icons-material/Apps";
import CloseIcon from "@mui/icons-material/Close";
import AddIcon from "@mui/icons-material/Add";
import ArticleOutlinedIcon from "@mui/icons-material/ArticleOutlined";
import FullscreenIcon from "@mui/icons-material/Fullscreen";
import CategoryOutlinedIcon from "@mui/icons-material/CategoryOutlined";
import AccountBalanceOutlinedIcon from "@mui/icons-material/AccountBalanceOutlined";
import AttachMoneyOutlinedIcon from "@mui/icons-material/AttachMoneyOutlined";
import FolderOutlinedIcon from "@mui/icons-material/FolderOutlined";
import ViewListOutlinedIcon from "@mui/icons-material/ViewListOutlined";
import PublicOutlinedIcon from "@mui/icons-material/PublicOutlined";
import FlagOutlinedIcon from "@mui/icons-material/FlagOutlined";
import BadgeOutlinedIcon from "@mui/icons-material/BadgeOutlined";
import BusinessOutlinedIcon from "@mui/icons-material/BusinessOutlined";
import CheckCircleOutlinedIcon from "@mui/icons-material/CheckCircleOutlined";
import PersonOutlineIcon from "@mui/icons-material/PersonOutline";
import PictureAsPdfOutlinedIcon from "@mui/icons-material/PictureAsPdfOutlined";
import ImageOutlinedIcon from "@mui/icons-material/ImageOutlined";
import TableChartOutlinedIcon from "@mui/icons-material/TableChartOutlined";
import SlideshowOutlinedIcon from "@mui/icons-material/SlideshowOutlined";
import InsertDriveFileOutlinedIcon from "@mui/icons-material/InsertDriveFileOutlined";
import MoreVertIcon from "@mui/icons-material/MoreVert";
import ErrorOutlineIcon from "@mui/icons-material/ErrorOutline";
import VisibilityOutlinedIcon from "@mui/icons-material/VisibilityOutlined";
import RestoreOutlinedIcon from "@mui/icons-material/RestoreOutlined";
import LayersOutlinedIcon from "@mui/icons-material/LayersOutlined";
/** Map Material Symbol (and similar) names to MUI icon components for consistent migration */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const ICON_MAP: Record<string, React.ComponentType<any>> = {
  dashboard: DashboardOutlinedIcon,
  handshake: GroupOutlinedIcon,
  work: WorkOutlineIcon,
  task: AssignmentOutlinedIcon,
  calendar_today: CalendarTodayOutlinedIcon,
  contact_page: ContactPageOutlinedIcon,
  help_outline: HelpOutlineOutlinedIcon,
  group: GroupOutlinedIcon,
  admin_panel_settings: AdminPanelSettingsOutlinedIcon,
  lock: LockOutlinedIcon,
  input: InputIcon,
  perm_media: PermMediaOutlinedIcon,
  description: DescriptionOutlinedIcon,
  menu: MenuIcon,
  search: SearchIcon,
  edit: EditOutlinedIcon,
  delete: DeleteOutlinedIcon,
  home: HomeOutlinedIcon,
  login: LoginIcon,
  email: EmailOutlinedIcon,
  autorenew: RefreshIcon,
  person_add: PersonAddOutlinedIcon,
  person_4: PersonOutlineIcon,
  apps: AppsIcon,
  close: CloseIcon,
  refresh: RefreshIcon,
  add: AddIcon,
  article: ArticleOutlinedIcon,
  fullscreen: FullscreenIcon,
  category: CategoryOutlinedIcon,
  account_balance: AccountBalanceOutlinedIcon,
  payments: AttachMoneyOutlinedIcon,
  folder_special: FolderOutlinedIcon,
  view_list: ViewListOutlinedIcon,
  public: PublicOutlinedIcon,
  flag: FlagOutlinedIcon,
  badge: BadgeOutlinedIcon,
  business: BusinessOutlinedIcon,
  check_circle: CheckCircleOutlinedIcon,
  done: CheckCircleOutlinedIcon,
  folder: FolderOutlinedIcon,
  more_vert: MoreVertIcon,
  drive_file_rename_outline: EditOutlinedIcon,
  error: ErrorOutlineIcon,
  visibility: VisibilityOutlinedIcon,
  picture_as_pdf: PictureAsPdfOutlinedIcon,
  image: ImageOutlinedIcon,
  table_chart: TableChartOutlinedIcon,
  slideshow: SlideshowOutlinedIcon,
  insert_drive_file: InsertDriveFileOutlinedIcon,
  activity_log: RestoreOutlinedIcon,
  portfolio: LayersOutlinedIcon,
};

const DEFAULT_ICON = DescriptionOutlinedIcon;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function getMuiIcon(name: string): React.ComponentType<any> {
  const key = (name || "").trim().toLowerCase();
  return ICON_MAP[key] ?? DEFAULT_ICON;
}

/** Render an MUI icon by name with optional sx and className */
export function MuiIconByName({
  name,
  sx,
  fontSize = 24,
  className,
}: {
  name: string;
  sx?: any;
  fontSize?: string | number;
  className?: string;
}) {
  const Icon = getMuiIcon(name);
  return <Icon className={className} sx={{ fontSize, ...sx }} />;
}
