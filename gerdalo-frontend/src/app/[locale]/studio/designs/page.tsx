import { getTranslations } from "next-intl/server";
import { AccountGallery } from '@/components/website/editor/Gallery';

export async function generateMetadata() {
  const t = await getTranslations("studio");
  return { title: t("myDesigns") };
}

export default function Page() { return <AccountGallery />; }
