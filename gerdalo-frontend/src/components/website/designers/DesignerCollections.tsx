import type { PublicDesigner } from "@/services/designerDirectoryService";
import CollectionCards from "@/components/website/collections/CollectionCards";

export default function DesignerCollections({ collections }: { collections: PublicDesigner["collections"] }) {
  return <CollectionCards collections={collections} />;
}
