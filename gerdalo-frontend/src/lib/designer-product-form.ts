import type { ModelOption } from "../services/designerWorkflowService";

export const productSteps = ["type", "design", "models", "share", "texts", "review"] as const;

export function stepForProductField(field: string): number {
  if (field === "product_type") return 0;
  if (field === "design_version_id" || field === "file") return 1;
  if (field.startsWith("model_ids")) return 2;
  if (field === "share_toman") return 3;
  if (field.startsWith("translations") || field.startsWith("attributes")) return 4;
  return 5;
}

export function estimatedProductPrices(models: ModelOption[], selected: number[], share: number | null) {
  if (share === null || !Number.isSafeInteger(share) || share < 0) return [];
  return models.filter(model => selected.includes(model.id)).flatMap(model => model.variants.map(variant => ({
    id: variant.id, label: `${model.name} · ${variant.name}`,
    base: variant.base_price_toman, total: variant.base_price_toman + share,
  }))).filter(price => Number.isSafeInteger(price.total));
}
