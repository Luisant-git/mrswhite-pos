const MS_PER_DAY = 86_400_000;

function toCalendarDayNumber(value: string | Date): number | null {
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value.trim())) {
    const [y, m, d] = value.trim().split('-').map(Number);
    return Math.floor(Date.UTC(y, m - 1, d) / MS_PER_DAY);
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return Math.floor(
    Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / MS_PER_DAY,
  );
}

/**
 * Returns local calendar date formatted as YYYY-MM-DD.
 */
export const getLocalDateStr = (date: Date = new Date()): string => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

/**
 * Formats a YYYY-MM-DD date string into readable date words (e.g. "25 November 2026").
 */
export const formatEditDateWords = (dateStr?: string | null): string => {
  if (!dateStr) return '';
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!match) return dateStr;
  const [, y, m, d] = match;
  return new Date(Date.UTC(Number(y), Number(m) - 1, Number(d))).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
};

/**
 * Returns inclusive calendar day count between two YYYY-MM-DD dates.
 */
export const getInclusiveCalendarDays = (fromDateStr: string, toDateStr: string): number | null => {
  const fromDay = toCalendarDayNumber(fromDateStr);
  const toDay = toCalendarDayNumber(toDateStr);
  if (fromDay === null || toDay === null) return null;
  return toDay - fromDay + 1;
};

/**
 * Returns true when invoice editing is enabled in settings and either no start
 * date / day limit is configured or the document calendar date falls within the window.
 */
export const isWithinEditWindow = (
  dateValue?: string | Date | null,
  settings?: {
    enableInvoiceEdit?: boolean;
    invoiceEditDays?: number | null;
    invoiceEditFromDate?: string | null;
    invoiceEditToDate?: string | null;
  } | null,
): boolean => {
  if (!settings?.enableInvoiceEdit) return false;

  const fromDay = settings.invoiceEditFromDate
    ? toCalendarDayNumber(settings.invoiceEditFromDate)
    : null;
  const toDay = settings.invoiceEditToDate
    ? toCalendarDayNumber(settings.invoiceEditToDate)
    : null;

  if (fromDay !== null || toDay !== null) {
    if (!dateValue) return false;
    const docDay = toCalendarDayNumber(dateValue);
    if (docDay === null) return false;
    if (fromDay !== null && docDay < fromDay) return false;
    if (toDay !== null && docDay > toDay) return false;
    return true;
  }

  const rawDays = settings.invoiceEditDays;
  if (rawDays == null || Number(rawDays) <= 0 || Number.isNaN(Number(rawDays))) {
    return true;
  }

  if (!dateValue) return false;
  const docDay = toCalendarDayNumber(dateValue);
  const todayDay = toCalendarDayNumber(new Date());
  if (docDay === null || todayDay === null) return false;

  return todayDay - docDay <= Math.floor(Number(rawDays));
};
