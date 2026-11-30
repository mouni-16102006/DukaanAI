/**
 * Authoritative monetary and numeric helpers.
 * All currency values are stored and calculated in integer paise (1 INR = 100 paise)
 * to prevent floating-point drift in financial ledgers.
 */

export function rupeesToPaise(rupees) {
  if (rupees === null || rupees === undefined || Number.isNaN(Number(rupees))) {
    return 0;
  }
  return Math.round(Number(rupees) * 100);
}

export function paiseToRupees(paise) {
  if (!Number.isFinite(Number(paise))) return 0;
  return Number((Number(paise) / 100).toFixed(2));
}

export function formatINR(paise, symbol = '₹') {
  const rupees = paiseToRupees(paise);
  const hasFraction = Math.abs(paise % 100) !== 0;
  const formatted = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: hasFraction ? 2 : 0,
    maximumFractionDigits: hasFraction ? 2 : 0,
  }).format(rupees);
  return `${symbol}${formatted}`;
}

export function roundQty(qty) {
  return Number(Number(qty).toFixed(3));
}

export function assertPositiveFinite(value, label) {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) {
    throw new Error(`${label} must be a positive number.`);
  }
  return num;
}

export function assertNonNegativeFinite(value, label) {
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) {
    throw new Error(`${label} cannot be negative.`);
  }
  return num;
}
