import { getTranslations } from "next-intl/server";
import DesignRequests from "@/components/website/design/DesignRequests";


export async function generateMetadata() {
  const t = await getTranslations("studio");
  return { title: t("designRequests") };
}

export default function DesignRequestsPage() {
  return <DesignRequests />;
}
