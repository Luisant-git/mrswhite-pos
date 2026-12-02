import { useMemo } from 'react';
import Calendar from 'react-calendar';
import 'react-calendar/dist/Calendar.css';
import { Calendar as CalendarIcon, Infinity as InfinityIcon, Check } from 'lucide-react';
import {
  formatEditDateWords,
  getInclusiveCalendarDays,
  getLocalDateStr,
} from '../utils/invoiceEdit';

interface InvoiceEditCalendarProps {
  selectedDate: string | null;
  editDays?: number | null;
  isDirty?: boolean;
  isSaving?: boolean;
  onSelectDate: (dateStr: string) => void;
  onSetUnlimited: () => void;
  onSave?: () => void;
}

function parseLocalDate(dateStr: string | null): Date | null {
  if (!dateStr) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!match) return null;
  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

/**
 * Invoice edit window selector backed by react-calendar, with Unlimited mode and date wording.
 */
const InvoiceEditCalendar = ({
  selectedDate,
  editDays,
  isDirty = false,
  isSaving = false,
  onSelectDate,
  onSetUnlimited,
  onSave,
}: InvoiceEditCalendarProps) => {
  const todayStr = getLocalDateStr();
  const isUnlimited = !selectedDate && (editDays == null || editDays <= 0);
  const inclusiveDays = selectedDate ? getInclusiveCalendarDays(selectedDate, todayStr) : null;

  const calendarValue = useMemo(() => parseLocalDate(selectedDate), [selectedDate]);
  const maxDate = useMemo(() => new Date(), []);

  return (
    <div className="bg-[#F8FAFC] border border-[#CBD5E1] rounded-lg p-3 w-fit max-w-full">
      {/* Header & Quick Mode Buttons */}
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
        <div className="flex items-center gap-1.5 text-[12px] font-bold text-[#1E293B]">
          <CalendarIcon size={14} className="text-[#2563EB]" />
          <span>Invoice Edit Date Limit</span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onSetUnlimited}
            className={`px-2.5 py-1 rounded text-[11px] font-bold flex items-center gap-1 border transition-colors ${
              isUnlimited
                ? 'bg-[#059669] text-white border-[#059669] shadow-sm'
                : 'bg-white text-[#334155] border-[#CBD5E1] hover:bg-[#F1F5F9]'
            }`}
          >
            <InfinityIcon size={12} />
            Unlimited
          </button>

          <button
            type="button"
            onClick={() => onSelectDate(todayStr)}
            className={`px-2.5 py-1 rounded text-[11px] font-bold border transition-colors ${
              selectedDate === todayStr
                ? 'bg-[#2563EB] text-white border-[#2563EB] shadow-sm'
                : 'bg-white text-[#334155] border-[#CBD5E1] hover:bg-[#F1F5F9]'
            }`}
          >
            Today Only
          </button>

          {isDirty && onSave && (
            <button
              type="button"
              onClick={onSave}
              disabled={isSaving}
              className="px-2.5 py-1 rounded text-[11px] font-bold bg-[#0F172A] hover:bg-[#334155] text-white flex items-center gap-1 transition-colors disabled:opacity-50"
            >
              <Check size={12} />
              {isSaving ? 'Saving...' : 'Save'}
            </button>
          )}
        </div>
      </div>

      {/* Selected Date Words Banner */}
      <div
        className={`rounded px-2.5 py-1.5 mb-2.5 text-[12px] border max-w-[350px] ${
          isUnlimited
            ? 'bg-emerald-50 border-emerald-200 text-[#065F46]'
            : 'bg-blue-50 border-blue-200 text-[#1E40AF]'
        }`}
      >
        {selectedDate ? (
          <span>
            <strong>From {formatEditDateWords(selectedDate)} onwards</strong>
            {' — '}
            {selectedDate === todayStr
              ? `Only today's bills (${formatEditDateWords(todayStr)}) can be edited.`
              : `Bills dated ${formatEditDateWords(selectedDate)} to ${formatEditDateWords(todayStr)}${
                  inclusiveDays && inclusiveDays > 0 ? ` (${inclusiveDays} days)` : ''
                } can be edited.`}
          </span>
        ) : editDays && editDays > 0 ? (
          <span>
            <strong>Within last {editDays} days</strong> — Select a date below or click Unlimited.
          </span>
        ) : (
          <span>
            <strong>Unlimited</strong> — All bills from any date can be edited, or pick a date below.
          </span>
        )}
      </div>

      {/* Official react-calendar */}
      <div className="rounded overflow-hidden border border-[#CBD5E1] bg-white">
        <Calendar
          className="!border-0"
          value={calendarValue}
          maxDate={maxDate}
          onChange={(val) => {
            if (val instanceof Date) {
              onSelectDate(getLocalDateStr(val));
            } else if (Array.isArray(val) && val[0] instanceof Date) {
              onSelectDate(getLocalDateStr(val[0]));
            }
          }}
        />
      </div>
    </div>
  );
};

export default InvoiceEditCalendar;
