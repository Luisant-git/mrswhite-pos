import { useState, useEffect, useMemo } from 'react';
import { Calendar, ChevronLeft, ChevronRight, Infinity as InfinityIcon, Check } from 'lucide-react';
import {
  formatEditDateWords,
  getInclusiveCalendarDays,
  getLocalDateStr,
} from '../utils/invoiceEdit';

interface MonthlyEditCalendarProps {
  selectedDate: string | null;
  editDays?: number | null;
  isDirty?: boolean;
  isSaving?: boolean;
  onSelectDate: (dateStr: string) => void;
  onSetUnlimited: () => void;
  onSave?: () => void;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

function parseYearMonth(dateStr: string | null): { year: number; month: number } {
  if (dateStr) {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
    if (match) {
      return { year: Number(match[1]), month: Number(match[2]) - 1 };
    }
  }
  const now = new Date();
  return { year: now.getFullYear(), month: now.getMonth() };
}

/**
 * Interactive monthly calendar for selecting the invoice edit start date or Unlimited mode.
 */
const MonthlyEditCalendar = ({
  selectedDate,
  editDays,
  isDirty = false,
  isSaving = false,
  onSelectDate,
  onSetUnlimited,
  onSave,
}: MonthlyEditCalendarProps) => {
  const todayStr = getLocalDateStr();
  const todayYearMonth = parseYearMonth(todayStr);

  const initialYM = parseYearMonth(selectedDate);
  const [viewYear, setViewYear] = useState<number>(initialYM.year);
  const [viewMonth, setViewMonth] = useState<number>(initialYM.month);

  useEffect(() => {
    if (selectedDate) {
      const ym = parseYearMonth(selectedDate);
      setViewYear(ym.year);
      setViewMonth(ym.month);
    }
  }, [selectedDate]);

  const isUnlimited = !selectedDate && (editDays == null || editDays <= 0);
  const isAtCurrentMonth =
    viewYear > todayYearMonth.year ||
    (viewYear === todayYearMonth.year && viewMonth >= todayYearMonth.month);

  const goToPrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goToNextMonth = () => {
    if (isAtCurrentMonth) return;
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const calendarCells = useMemo(() => {
    const firstDayWeekday = new Date(viewYear, viewMonth, 1).getDay();
    const totalDays = new Date(viewYear, viewMonth + 1, 0).getDate();
    const cells: Array<{ day: number; dateStr: string } | null> = [];

    for (let i = 0; i < firstDayWeekday; i++) {
      cells.push(null);
    }
    for (let day = 1; day <= totalDays; day++) {
      const mStr = String(viewMonth + 1).padStart(2, '0');
      const dStr = String(day).padStart(2, '0');
      cells.push({ day, dateStr: `${viewYear}-${mStr}-${dStr}` });
    }
    return cells;
  }, [viewYear, viewMonth]);

  const inclusiveDays = selectedDate ? getInclusiveCalendarDays(selectedDate, todayStr) : null;

  const handleSelectToday = () => {
    setViewYear(todayYearMonth.year);
    setViewMonth(todayYearMonth.month);
    onSelectDate(todayStr);
  };

  return (
    <div className="bg-[#F8FAFC] border border-[#CBD5E1] rounded-lg p-3 max-w-md">
      {/* Header & Quick Mode Buttons */}
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
        <div className="flex items-center gap-1.5 text-[12px] font-bold text-[#1E293B]">
          <Calendar size={14} className="text-[#2563EB]" />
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

      {/* Clear Date Words Status Banner */}
      <div
        className={`rounded px-2.5 py-1.5 mb-2.5 text-[12px] border ${
          isUnlimited
            ? 'bg-emerald-50 border-emerald-200 text-[#065F46]'
            : 'bg-blue-50 border-blue-200 text-[#1E40AF]'
        }`}
      >
        {selectedDate ? (
          <div>
            <span className="font-bold">
              From {formatEditDateWords(selectedDate)} onwards
            </span>
            <p className="text-[11px] opacity-90 mt-0.5">
              {selectedDate === todayStr
                ? `Only bills dated today (${formatEditDateWords(todayStr)}) can be edited.`
                : `Bills dated ${formatEditDateWords(selectedDate)} to ${formatEditDateWords(todayStr)}${
                    inclusiveDays && inclusiveDays > 0 ? ` (${inclusiveDays} days)` : ''
                  } can be edited.`}
            </p>
          </div>
        ) : editDays && editDays > 0 ? (
          <div>
            <span className="font-bold">Within last {editDays} days</span>
            <p className="text-[11px] opacity-90 mt-0.5">
              Click any date on the monthly calendar below to set a fixed start date, or click Unlimited.
            </p>
          </div>
        ) : (
          <div>
            <span className="font-bold">Unlimited — All dates allowed</span>
            <p className="text-[11px] opacity-90 mt-0.5">
              All past and present bills can be edited, or click a date below to set a start date.
            </p>
          </div>
        )}
      </div>

      {/* Monthly Calendar Card */}
      <div className="bg-white border border-[#E2E8F0] rounded-md p-2.5">
        {/* Month Navigation */}
        <div className="flex items-center justify-between mb-2">
          <button
            type="button"
            onClick={goToPrevMonth}
            aria-label="Previous month"
            className="p-1 rounded hover:bg-[#F1F5F9] text-[#475569] transition-colors"
          >
            <ChevronLeft size={16} />
          </button>

          <span className="text-[13px] font-bold text-[#1E293B]">
            {MONTH_NAMES[viewMonth]} {viewYear}
          </span>

          <button
            type="button"
            onClick={goToNextMonth}
            disabled={isAtCurrentMonth}
            aria-label="Next month"
            className={`p-1 rounded transition-colors ${
              isAtCurrentMonth
                ? 'text-slate-300 cursor-not-allowed'
                : 'hover:bg-[#F1F5F9] text-[#475569]'
            }`}
          >
            <ChevronRight size={16} />
          </button>
        </div>

        {/* Weekday Headers */}
        <div className="grid grid-cols-7 gap-1 mb-1">
          {WEEKDAYS.map((dayName) => (
            <div
              key={dayName}
              className="text-center text-[10px] font-bold uppercase tracking-wide text-[#64748B] py-1"
            >
              {dayName}
            </div>
          ))}
        </div>

        {/* Days Grid */}
        <div className="grid grid-cols-7 gap-1">
          {calendarCells.map((cell, idx) => {
            if (!cell) {
              return <div key={`empty-${idx}`} className="h-8" />;
            }

            const { day, dateStr } = cell;
            const isFuture = dateStr > todayStr;
            const isToday = dateStr === todayStr;
            const isSelected = selectedDate === dateStr;
            const isEditableRange =
              !isFuture && !!selectedDate && dateStr > selectedDate && dateStr <= todayStr;

            let cellClasses =
              'h-8 rounded text-[12px] flex items-center justify-center transition-colors relative ';

            if (isFuture) {
              cellClasses += 'text-slate-300 cursor-not-allowed';
            } else if (isSelected) {
              cellClasses += 'bg-[#2563EB] text-white font-bold shadow-sm';
            } else if (isEditableRange) {
              cellClasses += 'bg-blue-50 text-[#1D4ED8] font-semibold hover:bg-blue-100';
            } else if (isUnlimited) {
              cellClasses +=
                'bg-emerald-50/70 text-[#065F46] font-medium hover:bg-blue-50 hover:text-[#1D4ED8]';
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

        {/* Legend */}
        <div className="flex flex-wrap items-center gap-3 mt-2.5 pt-2 border-t border-[#F1F5F9] text-[10px] text-[#64748B]">
          <span className="flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#2563EB] inline-block" /> Start Date
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-sm bg-blue-100 border border-blue-200 inline-block" /> Editable
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-sm bg-emerald-100 border border-emerald-300 inline-block" /> Unlimited
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-sm ring-1 ring-[#3B82F6] inline-block" /> Today
          </span>
        </div>
      </div>
    </div>
  );
};

export default MonthlyEditCalendar;
