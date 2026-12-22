export const ATTENDANCE_STATUSES = ["present", "absent", "late", "excused"] as const;
export type AttendanceStatus = (typeof ATTENDANCE_STATUSES)[number];
export type AttendanceTotals = Record<AttendanceStatus, number>;

/** The school's calendar date. The server clock is UTC, which is a day behind Lagos around midnight. */
export function schoolToday(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(now);
}

export function isDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const time = Date.parse(`${value}T00:00:00Z`);
  return !Number.isNaN(time) && new Date(time).toISOString().startsWith(value);
}

export function totals(records: { status: AttendanceStatus }[]): AttendanceTotals {
  const sum: AttendanceTotals = { present: 0, absent: 0, late: 0, excused: 0 };
  for (const record of records) sum[record.status] += 1;
  return sum;
}
