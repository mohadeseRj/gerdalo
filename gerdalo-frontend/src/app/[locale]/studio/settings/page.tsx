import StudioDenied from "@/components/designer/StudioDenied";
import { Stack } from "@mui/material";
import { getTranslations } from "next-intl/server";
import StopRequest from "@/components/designer/earnings/StopRequest";
import AcceptsToggle from "@/components/designer/jobs/AcceptsToggle";
import DesignerAvatarForm from "@/components/designer/settings/DesignerAvatarForm";
import DesignerProfileForm from "@/components/designer/settings/DesignerProfileForm";
import PanelBreadcrumb from "@/components/panel/PanelBreadcrumb";
import { PanelFormCard } from "@/components/panel/PanelForm";
import { studioAccess } from "@/lib/studio-session";
import { getDesignerProfile, type DesignerLanguage } from "@/services/designerService";

export default async function Page() {
  if (await studioAccess() !== "full") return <StudioDenied />;
  const t = await getTranslations("designer");
  const data = await getDesignerProfile();
  const languages: DesignerLanguage[] = [
    { code: "fa", name: t("languages.fa"), direction: "rtl" },
    { code: "en", name: t("languages.en"), direction: "ltr" },
  ];
  return (
    <Stack spacing={2}>
      <PanelBreadcrumb title={t("settings")} heading="h1"
        items={[{ href: "/studio/", label: t("dashboard"), home: true }, { label: t("settings") }]} />
      <PanelFormCard><DesignerProfileForm key={data.version} initial={data} languages={languages} /></PanelFormCard>
      <PanelFormCard><AcceptsToggle /></PanelFormCard>
      <PanelFormCard><DesignerAvatarForm initial={data.avatar} /></PanelFormCard>
      <PanelFormCard><StopRequest /></PanelFormCard>
    </Stack>
  );
}
