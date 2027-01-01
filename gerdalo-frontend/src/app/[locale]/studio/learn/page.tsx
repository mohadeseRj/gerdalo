import { Button, Stack, Typography } from "@mui/material";
import { getLocale, getTranslations } from "next-intl/server";
import { PanelFormCard } from "@/components/panel/PanelForm";
import PrintTemplate from "@/components/designer/PrintTemplate";
import { studioAccess } from "@/lib/studio-session";
import { sellerGuide } from "@/services/sellerService";
import { call, studio, type Options } from "@/services/studioWorks";
import { useTranslations } from "next-intl";

export async function generateMetadata() {
  const t = await getTranslations("studio");
  return { title: t("learn") };
}

export default async function Page() {
  const interfaceText = useTranslations("common.interfaceLabels");
  const access = await studioAccess();
  const t = await getTranslations("studio");
  const [guide, options] = await Promise.all([
    sellerGuide(await getLocale()),
    access === "full" ? call<Options>(studio + "/options", undefined, "GET") : null,
  ]);
  const lessons = guide.guide?.lessons ?? [];
  return <Stack spacing={2}>
    <Typography component="h1" variant="h5">{t("learn")}</Typography>
    {!lessons.length && <Typography>{t("noTutorials")}</Typography>}
    {lessons.map((lesson, i) => <PanelFormCard key={i}>
      <Typography variant="h6">{lesson.title}</Typography>
      <Typography sx={{ whiteSpace: "pre-wrap" }}>{lesson.description}</Typography>
      <Button href={lesson.url} target="_blank" rel={interfaceText("linkRelation")}>{t("openTutorial")}</Button>
    </PanelFormCard>)}
    {options?.models.map(model => <PanelFormCard key={model.id}>
      <Typography variant="h6">{model.name}</Typography>
      {model.areas?.map((area, i) => <PrintTemplate key={i} model={model.id} area={area} index={i} />)}
    </PanelFormCard>)}
  </Stack>;
}
