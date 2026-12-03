import type { ReactNode } from "react";
import { Link } from "@/i18n/routing";
import { BreadcrumbHomeIcon } from "@/components/common/BreadcrumbHomeIcon";

type Crumb = { label: ReactNode; href?: string; home?: boolean };

export default function PanelBreadcrumb({
  title, items = [], heading: Heading = "h5",
}: {
  title: ReactNode;
  items?: Crumb[];
  heading?: "h1" | "h5";
}) {
  return (
    <div className="breadcrumb-card">
      <Heading>{title}</Heading>
      {items.length > 0 && (
        <ul className="breadcrumb">
          {items.map(({ label, href, home }, index) => (
            <li key={href ?? index} aria-current={index === items.length - 1 && !href ? "page" : undefined}>
              {href ? <Link href={href}>{home && <BreadcrumbHomeIcon />}{label}</Link> : label}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
