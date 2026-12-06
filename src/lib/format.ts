const priceFormatter = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 });
const shortDateFormatter = new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "short" });
const fullDateFormatter = new Intl.DateTimeFormat("ru-RU", {
  day: "numeric",
  month: "long",
  year: "numeric",
});

const DAY_MS = 86_400_000;

const analyticsPercentFormatter = new Intl.NumberFormat("ru-RU", {
  style: "percent",
  maximumFractionDigits: 1,
});

/** Formats the server ratio unchanged; never derives a conversion from counts. */
export function formatAnalyticsPercent(value: number | null | undefined): string {
  return value == null ? "нет данных" : analyticsPercentFormatter.format(value);
}

export function formatNumber(value: number): string {
  return priceFormatter.format(value);
}

/** 1200 -> «1 200 ₽» */
export function formatPrice(value: number): string {
  return `${priceFormatter.format(value)}\u00A0₽`;
}

export function formatPriceRange(min: number, max: number): string {
  return min === max ? formatPrice(min) : `${formatNumber(min)}–${formatPrice(max)}`;
}

export function formatDistance(meters: number): string {
  return meters < 1000
    ? `${Math.round(meters)}\u00a0м`
    : `${(meters / 1000).toLocaleString("ru-RU", { maximumFractionDigits: 1 })}\u00a0км`;
}

/** ISO-дата (или дата-время) -> локальная дата без времени. */
export function parseIsoDate(iso: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(year, month - 1, day);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** «2026-12-31» -> «31 дек» */
export function formatDate(iso: string): string {
  const date = parseIsoDate(iso);
  if (!date) return iso;
  return shortDateFormatter.format(date).replace(".", "");
}

/** «2026-12-31» -> «31 декабря 2026 г.» */
export function formatFullDate(iso: string): string {
  const date = parseIsoDate(iso);
  if (!date) return iso;
  return fullDateFormatter.format(date);
}

/** Сегодняшняя дата в формате YYYY-MM-DD по местному времени. */
export function todayIso(now: Date = new Date()): string {
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

/** Сколько полных дней осталось до конца акции; 0 — последний день, меньше 0 — закончилась. */
export function daysLeft(validTo: string | null, now: Date = new Date()): number | null {
  if (validTo === null) return null;
  const end = parseIsoDate(validTo);
  const today = parseIsoDate(todayIso(now));
  if (!end || !today) return null;
  return Math.round((end.getTime() - today.getTime()) / DAY_MS);
}

export function isExpired(validTo: string | null, now: Date = new Date()): boolean {
  const left = daysLeft(validTo, now);
  return left !== null && left < 0;
}

/** plural(2, ["предложение", "предложения", "предложений"]) -> «предложения» */
export function plural(count: number, forms: readonly [string, string, string]): string {
  const abs = Math.abs(count);
  const mod10 = abs % 10;
  const mod100 = abs % 100;
  if (mod10 === 1 && mod100 !== 11) return forms[0];
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return forms[1];
  return forms[2];
}
