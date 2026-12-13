import { useMemo } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useLanguage } from '../utils/i18n';

const MONTHS_PL = [
  'Styczeń',
  'Luty',
  'Marzec',
  'Kwiecień',
  'Maj',
  'Czerwiec',
  'Lipiec',
  'Sierpień',
  'Wrzesień',
  'Październik',
  'Listopad',
  'Grudzień',
];

const MONTHS_EN = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const WEEKDAYS_PL = ['PON', 'WT', 'ŚR', 'CZW', 'PT', 'SOB', 'NIE'];
const WEEKDAYS_EN = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];

export type CalendarDayVariant = 'ontarget' | 'partial' | 'trained' | 'empty';

export interface CalendarLegendItem {
  label: string;
  className: string;
}

interface UnifiedCalendarProps {
  year: number;
  month: number;
  onChangeYear: (year: number) => void;
  onChangeMonth: (month: number) => void;
  selectedDate: string | null;
  onSelectDate: (isoDate: string) => void;
  getDayVariant: (isoDate: string) => CalendarDayVariant;
  legend?: CalendarLegendItem[];
}

export function UnifiedCalendar({
  year,
  month,
  onChangeYear,
  onChangeMonth,
  selectedDate,
  onSelectDate,
  getDayVariant,
  legend,
}: UnifiedCalendarProps) {
  const [lang] = useLanguage();
  const isEn = lang === 'en';
  const monthsList = isEn ? MONTHS_EN : MONTHS_PL;
  const weekdaysList = isEn ? WEEKDAYS_EN : WEEKDAYS_PL;

  const today = useMemo(() => new Date(), []);
  const todayIso = today.toISOString().split('T')[0];

  const yearOptions = useMemo(() => {
    const currentYear = today.getFullYear();
    const list: number[] = [];
    for (let y = currentYear - 5; y <= currentYear + 2; y++) {
      list.push(y);
    }
    return list;
  }, [today]);

  const calendarDays = useMemo(() => {
    const firstDay = new Date(year, month, 1);
    const startOffset = (firstDay.getDay() + 6) % 7;
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    const cells: Array<{ iso: string | null; dayNumber: number | null }> = [];
    for (let i = 0; i < startOffset; i++) {
      cells.push({ iso: null, dayNumber: null });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const m = String(month + 1).padStart(2, '0');
      const dayStr = String(d).padStart(2, '0');
      cells.push({ iso: `${year}-${m}-${dayStr}`, dayNumber: d });
    }
    return cells;
  }, [year, month]);

  const shiftMonth = (offset: number) => {
    const next = new Date(year, month + offset, 1);
    onChangeYear(next.getFullYear());
    onChangeMonth(next.getMonth());
  };

  return (
    <div className="space-y-3">
      {/* Pasek wyboru miesiąca i roku */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1 bg-zinc-950 border border-zinc-800 rounded-xl p-1">
          <button
            type="button"
            onClick={() => shiftMonth(-1)}
            className="p-1.5 hover:bg-zinc-800 rounded-lg text-zinc-400 hover:text-white transition"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="text-xs font-bold text-zinc-100 w-24 text-center">
            {monthsList[month]}
          </span>
          <button
            type="button"
            onClick={() => shiftMonth(1)}
            className="p-1.5 hover:bg-zinc-800 rounded-lg text-zinc-400 hover:text-white transition"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <select
          value={year}
          onChange={(e) => onChangeYear(Number(e.target.value))}
          className="bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-xs font-bold text-amber-400 focus:outline-none focus:border-amber-500"
        >
          {yearOptions.map((y) => (
            <option key={y} value={y}>
              {isEn ? `Year ${y}` : `Rok ${y}`}
            </option>
          ))}
        </select>
      </div>

      {/* Nagłówki dni tygodnia */}
      <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-semibold text-zinc-500">
        {weekdaysList.map((d) => (
          <div key={d}>{d}</div>
        ))}
      </div>

      {/* Siatka dni miesiąca */}
      <div className="grid grid-cols-7 gap-1.5">
        {calendarDays.map((cell, idx) => {
          if (!cell.iso || !cell.dayNumber) {
            return <div key={`empty-${idx}`} className="h-9" />;
          }

          const isSelected = cell.iso === selectedDate;
          const isToday = cell.iso === todayIso;
          const variant = getDayVariant(cell.iso);

          let cellStyle =
            'bg-zinc-950 border border-zinc-800/80 text-zinc-400 hover:border-zinc-700';

          if (variant === 'ontarget' || variant === 'trained') {
            cellStyle =
              'bg-emerald-500/20 border border-emerald-500/50 text-emerald-300 font-bold';
          } else if (variant === 'partial') {
            cellStyle = 'bg-sky-500/20 border border-sky-500/50 text-sky-300 font-bold';
          }

          if (isSelected) {
            cellStyle += ' ring-2 ring-amber-400 text-white';
          } else if (isToday) {
            cellStyle += ' ring-1 ring-sky-400';
          }

          return (
            <button
              key={cell.iso}
              type="button"
              onClick={() => onSelectDate(cell.iso!)}
              className={`h-9 rounded-xl text-xs flex flex-col items-center justify-center relative transition ${cellStyle}`}
            >
              <span>{cell.dayNumber}</span>
              {isToday && (
                <span className="w-1 h-1 rounded-full bg-amber-400 absolute bottom-1" />
              )}
            </button>
          );
        })}
      </div>

      {/* Legenda */}
      {legend && legend.length > 0 && (
        <div className="flex items-center flex-wrap gap-4 pt-1 text-[11px] text-zinc-400">
          {legend.map((item) => (
            <span key={item.label} className="flex items-center gap-1.5">
              <span className={`w-2.5 h-2.5 rounded-full inline-block ${item.className}`} />
              {item.label}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}