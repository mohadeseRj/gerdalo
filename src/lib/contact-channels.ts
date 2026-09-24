import type { SvgIconComponent } from "@mui/icons-material";
import LocationOnOutlinedIcon from "@mui/icons-material/LocationOnOutlined";
import LocalPhoneOutlinedIcon from "@mui/icons-material/LocalPhoneOutlined";
import TelegramIcon from "@mui/icons-material/Telegram";
import WhatsAppIcon from "@mui/icons-material/WhatsApp";
import { CONTACT_INFO } from "@/lib/contact-info";

export interface ContactChannel {
  icon: SvgIconComponent;
  label: string;
  value: string;
  href: string | null;
}

type ContactChannelsTranslate = (
  key: "email" | "phone" | "office" | "whatsapp" | "linkedin" | "linkedinValue" | "telegram"
) => string;

export function buildContactChannels(t: ContactChannelsTranslate): ContactChannel[] {
  const channels: ContactChannel[] = [
    {
      icon: TelegramIcon,
      label: t("telegram"),
      value: CONTACT_INFO.telegram || t("telegram"),
      href: CONTACT_INFO.telegramHref || null,
    },
    {
      icon: LocalPhoneOutlinedIcon,
      label: t("phone"),
      value: CONTACT_INFO.phone,
      href: CONTACT_INFO.phoneHref || null,
    },
    {
      icon: WhatsAppIcon,
      label: t("whatsapp"),
      value: CONTACT_INFO.whatsapp,
      href: CONTACT_INFO.whatsappHref || null,
    },
    {
      icon: LocationOnOutlinedIcon,
      label: t("office"),
      value: CONTACT_INFO.address,
      href: null,
    },
  ];

  return channels.filter((c) => Boolean(c.value?.trim()));
}
