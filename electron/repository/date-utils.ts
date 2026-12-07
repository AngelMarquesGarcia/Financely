/** Converts a Date (or ISO string) to a local YYYY-MM-DD string (timezone-stable). */
export function dateToISO(d: Date | unknown): string {
  if (d instanceof Date) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }
  // IPC structured-clone may strip the Date prototype — fall back to string slice
  return String(d).substring(0, 10);
}

/** Parses a YYYY-MM-DD string as a local-midnight Date (timezone-stable). */
export function isoToDate(s: string): Date {
  return new Date(s + 'T00:00:00');
}

/**
 * A periodic movement's first instance date (`YYYY-MM-DD`), as SQL over the row `alias`: its start
 * month, on its day of month, clamped to the month's last day (as PeriodicMovement.expectedDate).
 */
export function firstInstanceSql(alias: string): string {
  const monthStart = `printf('%04d-%02d-01', ${alias}.start_year, ${alias}.start_month + 1)`;
  return `min(date(${monthStart}, '+' || (${alias}.day_of_month - 1) || ' days'),
    date(${monthStart}, '+1 month', '-1 day'))`;
}
