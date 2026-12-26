"use client";

import { useEffect, useState } from "react";
import { useRouter } from "@/lib/router";
import { WebsiteAdminsService } from "@/services/websiteAdminsService";
import { RolesService } from "@/services/rolesService";
import type { CreateWebsiteAdminRequest } from "@/types/websiteAdmin";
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
  const [roleOptions, setRoleOptions] = useState<{ value: number; label: string }[]>([]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await RolesService.list(locale, { per_page: 100 });
        if (cancelled) return;
        setRoleOptions(
          res.data.data.map((role) => ({
            value: role.id,
            label: role.display_name,
          }))
        );
      } catch {
        // Role picker stays empty if list fails
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [locale]);

  const websiteAdminFields = [
    { key: "first_name", label: t("common.firstName"), type: "text" as const, required: true, section: "basic" as const, placeholder: t("admins.firstNamePlaceholder") },
    { key: "last_name", label: t("common.lastName"), type: "text" as const, required: true, section: "basic" as const, placeholder: t("admins.lastNamePlaceholder") },
    { key: "email", label: t("common.emailAddress"), type: "email" as const, required: false, section: "contact" as const, placeholder: t("admins.emailPlaceholder") },
    { key: "phone", label: t("common.phoneNumber"), type: "tel" as const, required: true, section: "contact" as const, placeholder: "09..." },
    { key: "position", label: t("common.position"), type: "text" as const, section: "basic" as const, placeholder: t("admins.positionPlaceholder") },
    { key: "role_ids", label: t("admins.roles"), type: "multiselect" as const, section: "basic" as const, options: roleOptions, helperText: t("admins.rolesHelp") },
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
      role_ids: Array.isArray(formData.role_ids) ? (formData.role_ids as number[]).map(Number) : [],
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
