/**
 * Computes the display grand total for an Estimation list/report row.
 * When `estimationShowGst` is enabled, returns the rounded GST-inclusive total
 * even for historical estimations saved with pre-tax `grandTotal`.
 */
export function getEstimationDisplayTotal(est: any, estimationShowGst?: boolean): number {
  const rawGrand = Number(est?.grandTotal || 0);
  if (!estimationShowGst) return rawGrand;

  const subtotal = Number(est?.subtotal || 0);
  const discount = Number(est?.discount || 0);
  const preTaxNet = Math.max(0, subtotal - discount);

  if (Math.abs(rawGrand - preTaxNet) < 0.01 && Array.isArray(est?.items) && est.items.length > 0) {
    const itemsWithGst = est.items.reduce((sum: number, it: any) => {
      const qty = Number(it.quantity) || 0;
      const rate = Number(it.rate) || 0;
      const amt = Number(it.amount || 0);
      const disc = Number(it.discount || 0);
      const gst = Number(it.product?.taxPercent) || 0;
      if (gst <= 0) return sum + amt;
      if (disc === 0) {
        const rateWithGst = Number((rate * (1 + gst / 100)).toFixed(2));
        return sum + Number((qty * rateWithGst).toFixed(2));
      }
      return sum + Number((amt * (1 + gst / 100)).toFixed(2));
    }, 0);
    return Math.max(0, Math.round(itemsWithGst - discount));
  }

  return Math.max(0, Math.round(rawGrand));
}
