// Keep invalid input visible for correction, but never include it in selected quantities.
export function validQuantity(value: string, stock: number, purchasable: boolean): boolean {
  return /^\d+$/.test(value) && Number.isSafeInteger(Number(value)) && Number(value) <= stock && (purchasable || Number(value) === 0);
}
