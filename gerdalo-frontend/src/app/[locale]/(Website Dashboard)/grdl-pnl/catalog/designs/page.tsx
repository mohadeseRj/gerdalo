import CatalogDesignList from '@/components/website-dashboard/catalog/designs/CatalogDesignList';
import panelMessages from "@/dictionaries/fa/panel.json";

export const metadata = { title: panelMessages.catalog_designsPage.title };

export default function Page() {
  return <CatalogDesignList />;
}
