export const PACK_UNITS = ['ML', 'LTR', 'GM', 'KG', 'PCS'] as const;
export const BULK_UNITS = ['Ltr', 'Kg', 'Ml', 'Gm', 'Pcs'] as const;

export function normalizeUnit(unit?: string | null): string {
  const u = (unit || '').trim().toUpperCase();
  if (['ML', 'MILLILITER', 'MILLILITERS', 'MILLILITRE', 'MILLILITRES'].includes(u)) return 'ML';
  if (['LTR', 'L', 'LITER', 'LITERS', 'LITRE', 'LITRES'].includes(u)) return 'LTR';
  if (['GM', 'G', 'GRAM', 'GRAMS'].includes(u)) return 'GM';
  if (['KG', 'KGS', 'KILOGRAM', 'KILOGRAMS'].includes(u)) return 'KG';
  if (['PCS', 'PC', 'NOS', 'NO', 'BOTTLE', 'BOTTLES', 'BOX', 'BOXES'].includes(u)) return 'PCS';
  return u || 'LTR';
}

export function convertToBatchUnit(packSize: number, packUnit: string, batchUnit: string): number {
  const size = Number(packSize || 0);
  if (size <= 0) return 0;

  const p = normalizeUnit(packUnit);
  const b = normalizeUnit(batchUnit);

  if (p === b) return size;
  if (p === 'ML' && b === 'LTR') return Number((size / 1000).toFixed(6));
  if (p === 'LTR' && b === 'ML') return Number((size * 1000).toFixed(4));
  if (p === 'GM' && b === 'KG') return Number((size / 1000).toFixed(6));
  if (p === 'KG' && b === 'GM') return Number((size * 1000).toFixed(4));

  // Fallback 1:1 when units are from different families (user can still adjust bulkPerUnit manually)
  return size;
}

export function parsePackFromProductName(name?: string | null): {
  packSize: number | '';
  packUnit: string;
  bulkGroupHint: string;
} {
  const raw = (name || '').trim();
  if (!raw) return { packSize: '', packUnit: 'ML', bulkGroupHint: '' };

  const match = raw.match(/(\d+(?:\.\d+)?)\s*(ML|LTR|LITRE|LITER|L|GM|GMS|G|KG|KGS|PCS)\b/i);
  if (!match) {
    return { packSize: '', packUnit: 'ML', bulkGroupHint: raw };
  }

  const packSize = parseFloat(match[1]);
  const packUnit = normalizeUnit(match[2]);
  const bulkGroupHint = raw.replace(match[0], '').replace(/[-_]+$/, '').trim();

  return {
    packSize: isNaN(packSize) ? '' : packSize,
    packUnit,
    bulkGroupHint: bulkGroupHint || raw,
  };
}
