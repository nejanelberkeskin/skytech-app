/** Internal sales rule. Units of service, NOT the physical seed count. */
export const SALES_UNITS_PER_HECTARE = 5_000;
/** The application stores treated area to two decimals. Invalid / unknown area cannot be sold. */
export function salesCapacity(areaHectares: number | null | undefined): number | null {
  if (typeof areaHectares !== "number" || !Number.isFinite(areaHectares) || areaHectares <= 0) return null;
  const value = Math.round(areaHectares * 100) * (SALES_UNITS_PER_HECTARE / 100);
  return Number.isSafeInteger(value) && value > 0 && value <= 100_000_000 ? value : null;
}
