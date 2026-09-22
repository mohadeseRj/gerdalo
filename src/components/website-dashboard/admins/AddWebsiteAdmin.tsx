"use client";

import { useRouter } from "@/lib/router";
import { WebsiteAdminsService } from "@/services/websiteAdminsService";
import type { CreateWebsiteAdminRequest } from "@/types/websiteAdmin";
import { ApiError } from "@/lib/api-client";
import { useLocale, useTranslations } from "next-intl";
import AddEditForm from "@/components/common/AddEditForm";
import { PageUrls } from "@/lib/pages";

const initialData: CreateWebsiteAdminRequest = {
  first_name: "",
  last_name: "",
  email: "",
  phone: "",
  password: "",
  password_confirmation: "",
  position: "",
  is_active: true,
  role_ids: [],
};

export default function AddWebsiteAdmin() {
  const router = useRouter();
  const locale = useLocale();
  const t = useTranslations("common.dashboard");
  const websiteAdminFields = [
    { key: "first_name", label: t("common.firstName"), type: "text" as const, required: true, section: "basic" as const, placeholder: t("admins.firstNamePlaceholder") },
    { key: "last_name", label: t("common.lastName"), type: "text" as const, required: true, section: "basic" as const, placeholder: t("admins.lastNamePlaceholder") },
    { key: "email", label: t("common.emailAddress"), type: "email" as const, required: true, section: "contact" as const, placeholder: t("admins.emailPlaceholder") },
    { key: "phone", label: t("common.phoneNumber"), type: "tel" as const, section: "contact" as const, placeholder: "+1234567890" },
    { key: "position", label: t("common.position"), type: "text" as const, section: "basic" as const, placeholder: t("admins.positionPlaceholder") },
    { key: "password", label: t("common.password"), type: "password" as const, required: true, section: "security" as const, placeholder: t("admins.passwordPlaceholder") },
    { key: "password_confirmation", label: t("common.confirmPassword"), type: "password" as const, required: true, section: "security" as const, placeholder: t("admins.confirmPasswordPlaceholder") },
    { key: "is_active", label: t("common.active"), type: "switch" as const, section: "security" as const, helperText: t("admins.activeHelp") },
  ];

  const handleSubmit = async (formData: CreateWebsiteAdminRequest & Record<string, unknown>) => {
    const payload: CreateWebsiteAdminRequest = {
      first_name: formData.first_name as string,
      last_name: formData.last_name as string,
      email: formData.email as string,
      phone: (formData.phone as string) || undefined,
      password: formData.password as string,
      password_confirmation: formData.password_confirmation as string,
      position: (formData.position as string) || undefined,
      is_active: formData.is_active as boolean,
      role_ids: Array.isArray(formData.role_ids) ? (formData.role_ids as number[]) : [],
    };
    await WebsiteAdminsService.create(locale, payload);
    router.push(PageUrls.WebsiteDashboard.Admins);
  };

  const handleCancel = () => {
    router.push(PageUrls.WebsiteDashboard.Admins);
  };

  return (
    <AddEditForm
      title={t("admins.addWebsiteAdmin")}
      fields={websiteAdminFields}
      initialData={initialData}
      onSubmit={handleSubmit}
      onCancel={handleCancel}
      submitButtonText={t("admins.add")}
      successMessage={t("admins.created")}
    />
  );
}
