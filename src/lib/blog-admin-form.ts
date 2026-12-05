export function moveBlogProduct(ids: number[], index: number, step: -1 | 1): number[] {
  const next = index + step;
  if (index < 0 || index >= ids.length || next < 0 || next >= ids.length) return ids;
  const reordered = [...ids];
  [reordered[index], reordered[next]] = [reordered[next], reordered[index]];
  return reordered;
}

export function parseFaqOrder(input: string): number | null | undefined {
  const value = input.trim();
  if (!value) return null;
  const order = Number(value);
  return /^\d+$/.test(value) && Number.isInteger(order) && order <= 2147483647 ? order : undefined;
}
