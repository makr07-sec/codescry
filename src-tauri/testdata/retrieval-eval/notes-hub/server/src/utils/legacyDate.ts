/**
 * @deprecated Replaced by Intl.DateTimeFormat in the web app. Nothing imports
 * this any more; kept from the first prototype.
 */
export function formatLegacyDate(epochMs: number): string {
  const d = new Date(epochMs);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** @deprecated see formatLegacyDate */
export function parseLegacyDate(text: string): number {
  const [date, time] = text.split(" ");
  const [day, month, year] = date.split(".").map(Number);
  const [hours, minutes] = (time ?? "00:00").split(":").map(Number);
  return new Date(year, month - 1, day, hours, minutes).getTime();
}
