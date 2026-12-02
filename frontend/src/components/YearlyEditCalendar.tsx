import { useState, useEffect, useMemo } from 'react';
import { Calendar, ChevronLeft, ChevronRight, Infinity as InfinityIcon, Check } from 'lucide-react';
import {
  formatEditDateWords,
  getInclusiveCalendarDays,
  getLocalDateStr,
} from '../utils/invoiceEdit';

interface YearlyEditCalendarProps {
  selectedDate: string | null;
  editDays?: number | null;
  isDirty?: boolean;
  isSaving?: boolean;
  onSelectDate: (dateStr: string) => void;
  onSetUnlimited: () => void;
  onSave?: () => void;
}

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

function parseYear(dateStr: string | null, fallbackYear: number): number {
  if (dateStr) {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
    if (match) return Number(match[1]);
  }
  return fallbackYear;
}

/**
 * Simple desktop yearly calendar showing all 12 months for picking an invoice edit start date or Unlimited.
 */
const YearlyEditCalendar = ({
  selectedDate,
  editDays,
  isDirty = false,
  isSaving = false,
  onSelectDate,
  onSetUnlimited,
  onSave,
}: YearlyEditCalendarProps) => {
  const todayStr = getLocalDateStr();
  const currentYear = Number(todayStr.slice(0, 4));

  const [viewYear, setViewYear] = useState<number>(() => parseYear(selectedDate, currentYear));

  useEffect(() => {
    if (selectedDate) {
      setViewYear(parseYear(selectedDate, currentYear));
    }
  }, [selectedDate, currentYear]);

  const isUnlimited = !selectedDate && (editDays == null || editDays <= 0);
  const inclusiveDays = selectedDate ? getInclusiveCalendarDays(selectedDate, todayStr) : null;

  const months = useMemo(() => {
    return MONTH_NAMES.map((name, monthIdx) => {
      const firstDayWeekday = new Date(viewYear, monthIdx, 1).getDay();
      const totalDays = new Date(viewYear, monthIdx + 1, 0).getDate();
      const cells: Array<{ day: number; dateStr: string } | null> = [];

      for (let i = 0; i < firstDayWeekday; i++) {
        cells.push(null);
      }
      for (let day = 1; day <= totalDays; day++) {
        const mStr = String(monthIdx + 1).padStart(2, '0');
        const dStr = String(day).padStart(2, '0');
        cells.push({ day, dateStr: `${viewYear}-${mStr}-${dStr}` });
      }
      return { name, monthIdx, cells };
    });
  }, [viewYear]);

  const handleSelectToday = () => {
    setViewYear(currentYear);
    onSelectDate(todayStr);
  };

  return (
    <div className="bg-[#F8FAFC] border border-[#CBD5E1] rounded-lg p-3 w-full">
      {/* Top Bar: Year Switcher + Quick Actions */}
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
        <div className="flex items-center gap-2">
          <Calendar size={15} className="text-[#2563EB]" />
          <div className="flex items-center bg-white border border-[#CBD5E1] rounded overflow-hidden">
            <button
              type="button"
              onClick={() => setViewYear((y) => y - 1)}
              aria-label="Previous year"
              className="px-2 py-1 hover:bg-[#F1F5F9] text-[#475569] transition-colors"
            >
              <ChevronLeft size={15} />
            </button>
            <span className="px-3 py-1 text-[13px] font-bold text-[#1E293B] border-x border-[#E2E8F0]">
              {viewYear}
            </span>
            <button
              type="button"
              onClick={() => setViewYear((y) => Math.min(currentYear, y + 1))}
              disabled={viewYear >= currentYear}
              aria-label="Next year"
              className={`px-2 py-1 transition-colors ${
                viewYear >= currentYear
                  ? 'text-slate-300 cursor-not-allowed'
                  : 'hover:bg-[#F1F5F9] text-[#475569]'
              }`}
            >
              <ChevronRight size={15} />
            </button>
          </div>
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
            onClick={handleSelectToday}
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

      {/* Selected Date Words Summary */}
      <div
        className={`rounded px-2.5 py-1.5 mb-3 text-[12px] border ${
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
            <strong>Within last {editDays} days</strong> — Select any date below or click Unlimited.
          </span>
        ) : (
          <span>
            <strong>Unlimited</strong> — All bills from any date can be edited, or click a date below to set a start date.
          </span>
        )}
      </div>

      {/* 12-Month Desktop Yearly Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2.5">
        {months.map(({ name, monthIdx, cells }) => (
          <div
            key={monthIdx}
            className="bg-white border border-[#E2E8F0] rounded-md p-2"
          >
            <div className="text-[12px] font-bold text-[#1E293B] text-center mb-1.5">
              {name} {viewYear}
            </div>

            <div className="grid grid-cols-7 gap-0.5 mb-1">
              {WEEKDAYS.map((w) => (
                <div
                  key={w}
                  className="text-center text-[9px] font-bold text-[#64748B] uppercase"
                >
                  {w}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-0.5">
              {cells.map((cell, idx) => {
                if (!cell) {
                  return <div key={`empty-${monthIdx}-${idx}`} className="h-6" />;
                }

                const { day, dateStr } = cell;
                const isFuture = dateStr > todayStr;
                const isToday = dateStr === todayStr;
                const isSelected = selectedDate === dateStr;
                const isEditableRange =
                  !isFuture && !!selectedDate && dateStr > selectedDate && dateStr <= todayStr;

                let cellClasses =
                  'h-6 rounded text-[11px] flex items-center justify-center transition-colors ';

                if (isFuture) {
                  cellClasses += 'text-slate-300 cursor-not-allowed';
                } else if (isSelected) {
                  cellClasses += 'bg-[#2563EB] text-white font-bold shadow-sm';
                } else if (isEditableRange) {
                  cellClasses += 'bg-blue-50 text-[#1D4ED8] font-semibold hover:bg-blue-100';
                } else if (isUnlimited) {
                  cellClasses +=
                    'bg-emerald-50/70 text-[#065F46] hover:bg-blue-50 hover:text-[#1D4ED8]';
                } else {
                  cellClasses += 'text-[#94A3B8] hover:bg-slate-100 hover:text-[#334155]';
                }

                if (isToday && !isSelected) {
                  cellClasses += ' ring-1 ring-[#3B82F6] font-bold';
                }

                return (
                  <button
                    key={dateStr}
                    type="button"
                    disabled={isFuture}
                    onClick={() => onSelectDate(dateStr)}
                    title={
                      isFuture
                        ? `${formatEditDateWords(dateStr)} (Future date)`
                        : `Allow editing from ${formatEditDateWords(dateStr)}`
                    }
                    aria-label={formatEditDateWords(dateStr)}
                    className={cellClasses}
                  >
                    {day}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export default YearlyEditCalendar;
