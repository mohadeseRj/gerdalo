import DesignerAuthForm from "@/components/designer/DesignerAuthForm";

export const metadata = { robots: { index: false, follow: false } };

export default function Page() {
  return <DesignerAuthForm register />;
}
