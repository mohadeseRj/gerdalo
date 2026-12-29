"use client";

import TaxonomyManager from "@/components/catalog/TaxonomyManager";
import CollectionTools from "./CollectionTools";
import { adminTaxonomyService, findTaxonomyDesigners } from "@/services/adminTaxonomyService";

export default function AdminTaxonomyManager() {
  return <TaxonomyManager service={adminTaxonomyService} loadDesigners={findTaxonomyDesigners}
    tools={reload => <CollectionTools done={reload} />} />;
}
