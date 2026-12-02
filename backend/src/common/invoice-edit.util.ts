import { ForbiddenException } from '@nestjs/common';

const MS_PER_DAY = 86_400_000;

function toCalendarDayNumber(value: Date | string): number | null {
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

function formatDateWords(dateStr: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!match) return dateStr;
  const [, y, m, d] = match;
  return new Date(Date.UTC(Number(y), Number(m) - 1, Number(d))).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

/**
 * Ensures invoice/estimation editing is enabled in Settings and, when a start
 * date or day limit is configured, the document calendar date falls within that window.
 */
export async function assertEditableBySettings(
  tx: any,
  documentDate: Date | string,
  documentLabel: string,
): Promise<void> {
  const settings = await tx.settings.findUnique({ where: { id: 1 } });
  if (!settings?.enableInvoiceEdit) {
    throw new ForbiddenException('Invoice editing is disabled in Settings.');
  }

  const docDay = toCalendarDayNumber(documentDate);
  const fromDay = settings.invoiceEditFromDate
    ? toCalendarDayNumber(settings.invoiceEditFromDate)
    : null;
  const toDay = settings.invoiceEditToDate
    ? toCalendarDayNumber(settings.invoiceEditToDate)
    : null;

  if (fromDay !== null || toDay !== null) {
    if (fromDay !== null && toDay !== null) {
      if (docDay === null || docDay < fromDay || docDay > toDay) {
        throw new ForbiddenException(
          `${documentLabel} can only be edited between ${formatDateWords(settings.invoiceEditFromDate)} and ${formatDateWords(settings.invoiceEditToDate)}.`,
        );
      }
      return;
    }
    if (fromDay !== null) {
      if (docDay === null || docDay < fromDay) {
        throw new ForbiddenException(
          `${documentLabel} dated before ${formatDateWords(settings.invoiceEditFromDate)} cannot be edited.`,
        );
      }
      return;
    }
    if (docDay === null || docDay > toDay!) {
      throw new ForbiddenException(
        `${documentLabel} dated after ${formatDateWords(settings.invoiceEditToDate)} cannot be edited.`,
      );
    }
    return;
  }

  const editDays = settings.invoiceEditDays;
  if (editDays == null || editDays <= 0) {
    return;
  }

  const todayDay = toCalendarDayNumber(new Date());
  if (docDay === null || todayDay === null || todayDay - docDay > editDays) {
    throw new ForbiddenException(
      `${documentLabel} can only be edited within ${editDays} days of its date.`,
    );
  }
}

