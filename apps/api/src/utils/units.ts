export function isKgOrLitreUnit(unit: string): boolean {
  const u = (unit || '').trim().toLowerCase();
  return ['kg', 'kgs', 'kilogram', 'kilograms', 'l', 'lt', 'ltr', 'litre', 'litres', 'liter', 'liters'].includes(u);
}

export function isSmallBaseUnit(unit: string): boolean {
  const u = (unit || '').trim().toLowerCase();
  return ['g', 'gm', 'gms', 'gram', 'grams', 'ml', 'millilitre', 'milliliter'].includes(u);
}

export function isPacketUnit(unit: string): boolean {
  const u = (unit || '').trim().toLowerCase();
  return ['packet', 'packets', 'pkt', 'pkts', 'bunch', 'bunches'].includes(u);
}

/**
 * Normalizes a recipe qty_per_portion to match the ingredient's stock unit.
 * Example: a recipe seeded as 200 (grams) on an ingredient switched to KG -> 0.2 KG.
 */
export function normalizeQtyForStockUnit(qtyPerPortion: number, stockUnit: string): number {
  const qty = Number(qtyPerPortion || 0);
  if (qty <= 0) return 0;
  if (isKgOrLitreUnit(stockUnit) && qty >= 5) {
    return Math.round((qty / 1000) * 10000) / 10000;
  }
  if (isPacketUnit(stockUnit) && qty >= 5) {
    return Math.round((qty / 100) * 10000) / 10000;
  }
  return qty;
}
