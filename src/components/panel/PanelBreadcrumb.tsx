import type { ReactNode } from "react";
import Typography from "@mui/material/Typography";
import { Link } from "@/i18n/routing";
import { BreadcrumbHomeIcon } from "@/components/common/BreadcrumbHomeIcon";

type Crumb = { label: ReactNode; href?: string; home?: boolean };

export default function PanelBreadcrumb({
  title, items = [], heading = "h5",
}: {
  title: ReactNode;
  items?: Crumb[];
  heading?: "h1" | "h5";
}) {
  return (
    <div className="breadcrumb-card">
      {heading === "h1" ? <Typography component="h1" variant="h5">{title}</Typography> : <h5>{title}</h5>}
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
