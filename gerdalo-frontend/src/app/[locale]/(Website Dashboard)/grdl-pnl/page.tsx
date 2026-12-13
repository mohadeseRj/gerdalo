import { Metadata } from "next";
import AdminDashboardContent from "@/components/website-dashboard/AdminDashboardContent";
import { getTranslations } from "next-intl/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("common.app.dashboard.metadata");
  return { title: t("dashboard") };
}

export default function CmsDashboardPage() {
  return <AdminDashboardContent />;
}
