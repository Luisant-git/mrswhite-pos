export const calcDiscountPercent = (
  discount: number | string | null | undefined,
  baseAmount: number | string | null | undefined,
): number => {
  const disc = Number(discount) || 0;
  const base = Number(baseAmount) || 0;
  if (disc <= 0 || base <= 0) return 0;
  return Number(((disc / base) * 100).toFixed(2));
};

export const formatDiscountText = (
  discount: number | string | null | undefined,
  baseAmount: number | string | null | undefined,
  formatFn?: (val: number) => string,
): string => {
  const disc = Number(discount) || 0;
  const pct = calcDiscountPercent(disc, baseAmount);
  const amtText = formatFn ? formatFn(disc) : disc.toFixed(2);
  return pct > 0 ? `${amtText} (${pct}%)` : amtText;
};
