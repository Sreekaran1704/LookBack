/** The portrait needs only a month and day. No birth year or time zone. */
export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const MONTH_DAYS = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

export function readBirthday(value: unknown): string | undefined {
  if (typeof value !== 'string' || !/^\d{2}-\d{2}$/.test(value)) return undefined;
  const month = Number(value.slice(0, 2));
  const day = Number(value.slice(3));
  return day > 0 && day <= (MONTH_DAYS[month - 1] ?? 0) ? value : undefined;
}

export function birthdayLabel(value?: string): string | undefined {
  const birthday = readBirthday(value);
  if (!birthday) return undefined;
  return `${MONTHS[Number(birthday.slice(0, 2)) - 1]} ${Number(birthday.slice(3))}`;
}
