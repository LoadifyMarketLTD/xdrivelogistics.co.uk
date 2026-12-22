// All operational times render in UK time so the server and the browser
// produce identical text during hydration.
const TZ = "Europe/London";

const gbp = new Intl.NumberFormat("en-GB", {
  style: "currency",
  currency: "GBP",
  maximumFractionDigits: 0,
});
const gbpExact = new Intl.NumberFormat("en-GB", {
  style: "currency",
  currency: "GBP",
});
const compact = new Intl.NumberFormat("en-GB", {
  notation: "compact",
  maximumFractionDigits: 1,
});
const number = new Intl.NumberFormat("en-GB");
const time = new Intl.DateTimeFormat("en-GB", {
  hour: "2-digit",
  minute: "2-digit",
  timeZone: TZ,
});
const day = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  timeZone: TZ,
});
const dayLong = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  day: "numeric",
  month: "short",
  timeZone: TZ,
});
const dayKey = new Intl.DateTimeFormat("en-CA", {
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  timeZone: TZ,
});

export const formatMoney = (pence: number) => gbp.format(pence / 100);
export const formatMoneyExact = (pence: number) => gbpExact.format(pence / 100);
export const formatCompactMoney = (pence: number) =>
  pence < 1_000_00 ? formatMoney(pence) : `£${compact.format(pence / 100)}`;
export const formatNumber = (n: number) => number.format(n);
export const formatTime = (iso: string) => time.format(new Date(iso));
export const formatDay = (iso: string) => day.format(new Date(iso));
export const formatDayLong = (iso: string) => dayLong.format(new Date(iso));
export const formatDateTime = (iso: string) =>
  `${day.format(new Date(iso))}, ${time.format(new Date(iso))}`;
/** `YYYY-MM-DD` in UK time, for grouping by calendar day. */
export const toDayKey = (iso: string) => dayKey.format(new Date(iso));
export const formatPct = (n: number) => `${n.toFixed(1)}%`;
/** "1 booking", "3 bookings". Pass `plural` for irregular nouns. */
export const plural = (n: number, singular: string, pluralForm = `${singular}s`) => `${number.format(n)} ${n === 1 ? singular : pluralForm}`;

const stamp = new Intl.DateTimeFormat("en-GB", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: TZ,
  timeZoneName: "short",
});
/** Full timestamp with the UK zone name (GMT or BST), for documents. */
export const formatStamp = (iso: string | number | Date) => stamp.format(new Date(iso));
