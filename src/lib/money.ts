// The API sends money as decimal strings with up to six places. Work in whole millionths
// so that no amount is ever rounded. Same rules as the app's own money helper.

export const ONE = 1_000_000;

/** "0.00125" → 1250. null for anything that is not a plain, non-negative amount. */
export function toMicros(text: string): number | null {
  const match = /^(\d{1,9})(?:\.(\d{1,6}))?$/.exec(text.trim());
  if (!match) return null;
  return Number(match[1]) * ONE + Number((match[2] ?? '').padEnd(6, '0'));
}

/** Like toMicros, but for amounts from the API, which may be negative and are always valid. */
export function micros(text: string): number {
  return text.startsWith('-') ? -(toMicros(text.slice(1)) ?? 0) : (toMicros(text) ?? 0);
}

/** 1250 → "0.00125", the way the API writes it. */
export function fromMicros(value: number): string {
  const abs = Math.abs(value);
  const fraction = String(abs % ONE).padStart(6, '0').replace(/0+$/, '');
  return (value < 0 ? '-' : '') + Math.floor(abs / ONE) + (fraction && '.' + fraction);
}

/** A share in basis points (7000 = 70%), rounded down like the API does. */
export function bps(value: number, share: number): number {
  return Math.floor((value * share) / 10_000);
}

/** How much NxC pays for something in dollars. Rounded up, never down, like the API does. */
export function nxcFor(dollars: number, price: number): number {
  return Number((BigInt(dollars) * BigInt(ONE) + BigInt(price) - 1n) / BigInt(price));
}

/** "1234.5" → "1,234.50". Keeps every decimal the amount has, and at least two. */
export function amount(text: string): string {
  const value = micros(text);
  const abs = Math.abs(value);
  const fraction = String(abs % ONE).padStart(6, '0').replace(/0+$/, '').padEnd(2, '0');
  return (value < 0 ? '−' : '') + Math.floor(abs / ONE).toLocaleString('en-US') + '.' + fraction;
}

/** For headline figures: two decimals, unless that would hide a small amount. */
export function short(text: string): string {
  const value = micros(text);
  if (value !== 0 && Math.abs(value) < ONE / 10) return amount(text);
  return (value / ONE).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).replace('-', '−');
}

/** 3000 → "30%", 1250 → "12.5%". */
export function percent(share: number): string {
  return `${share / 100}%`;
}
