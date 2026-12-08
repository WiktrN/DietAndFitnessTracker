import { useMemo } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

const MONTHS_PL = [
  'Styczeń', 'Luty', 'Marzec', 'Kwiecień', 'Maj', 'Czerwiec',
  'Lipiec', 'Sierpień', 'Wrzesień', 'Październik', 'Listopad', 'Grudzień',
];

const WEEKDAYS_PL = ['Pon', 'Wt', 'Śr', 'Czw', 'Pt', 'Sob', 'Nie'];

export type CalendarDayVariant = 'empty' | 'partial' | 'ontarget' | 'trained';

interface UnifiedCalendarProps {
  year: number;
  month: number; // 0-11
  onChangeYear: (year: number) => void;
  onChangeMonth: (month: number) => void;
  selectedDate: string | null;
  onSelectDate: (iso: string) => void;
  getDayVariant: (iso: string) => CalendarDayVariant;
  legend?: { label: string; className: string }[];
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
  const today = useMemo(() => new Date(), []);
  const todayIso = today.toISOString().split('T')[0];

  // Dynamiczny zakres lat: w 2027 sam doda się 2028, w 2028 doda się 2029 itd.
  const availableYears = useMemo(() => {
    const currentYear = new Date().getFullYear();
    const maxYear = Math.max(currentYear + 1, 2027);
    const list: number[] = [];
    for (let y = 2026; y <= maxYear; y++) list.push(y);
    return list;
  }, []);

  const shiftMonth = (dir: -1 | 1) => {
    const nextMonth = month + dir;
    if (nextMonth < 0) {
      if (year > availableYears[0]) {
        onChangeYear(year - 1);
        onChangeMonth(11);
      }
    } else if (nextMonth > 11) {
      if (year < availableYears[availableYears.length - 1]) {
        onChangeYear(year + 1);
        onChangeMonth(0);
      }
    } else {
      onChangeMonth(nextMonth);
    }
  };

  const calendarCells = useMemo(() => {
    const firstDayOfMonth = new Date(year, month, 1);
    const startOffset = (firstDayOfMonth.getDay() + 6) % 7;
    const totalDays = new Date(year, month + 1, 0).getDate();

    const cells: Array<{ dayNum: number; iso: string } | null> = [];
    for (let i = 0; i < startOffset; i++) {
      cells.push(null);
    }
    for (let d = 1; d <= totalDays; d++) {
      const iso = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      cells.push({ dayNum: d, iso });
    }
    while (cells.length < 42) {
      cells.push(null);
    }
    return cells;
  }, [year, month]);

  return (
    <div className="space-y-3">
      {/* Nawigacja < Miesiąc > + Wybór roku */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 bg-zinc-950 border border-zinc-800 rounded-xl p-1">
          <button
            type="button"
            onClick={() => shiftMonth(-1)}
            className="p-1.5 hover:bg-zinc-800 rounded-lg text-zinc-300 transition"
            title="Poprzedni miesiąc"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="min-w-[96px] text-center text-xs font-bold text-white px-1">
            {MONTHS_PL[month]}
          </span>
          <button
            type="button"
            onClick={() => shiftMonth(1)}
            className="p-1.5 hover:bg-zinc-800 rounded-lg text-zinc-300 transition"
            title="Następny miesiąc"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <select
          value={year}
          onChange={(e) => onChangeYear(Number(e.target.value))}
          className="bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-xs font-bold text-amber-400 focus:outline-none focus:border-amber-500"
        >
          {availableYears.map((yr) => (
            <option key={yr} value={yr}>
              Rok {yr}
            </option>
          ))}
        </select>
      </div>

      {/* Nagłówki dni tygodnia (Pon - Nie) */}
      <div className="grid grid-cols-7 gap-1.5 pt-1 text-center">
        {WEEKDAYS_PL.map((wd) => (
          <div key={wd} className="text-[10px] font-bold uppercase text-zinc-500">
            {wd}
          </div>
        ))}
      </div>

      {/* Stateczna siatka 6 tygodni (42 kafelki) */}
      <div className="grid grid-cols-7 gap-1.5">
        {calendarCells.map((cell, idx) => {
          if (!cell) {
            return <div key={`empty-${idx}`} className="h-9" />;
          }

          const { dayNum, iso } = cell;
          const variant = getDayVariant(iso);
          const isSelected = iso === selectedDate;
          const isToday = iso === todayIso;

          let style = 'bg-zinc-950/70 text-zinc-400 hover:bg-zinc-800';
          if (variant === 'ontarget' || variant === 'trained') {
            style = 'bg-emerald-500/25 border border-emerald-500/60 text-emerald-300';
          } else if (variant === 'partial') {
            style = 'bg-sky-500/20 border border-sky-500/50 text-sky-300';
          }

          if (isSelected) {
            style += ' ring-2 ring-amber-400';
          } else if (isToday) {
            style += ' ring-1 ring-amber-400/80 font-extrabold text-amber-300';
          }

          return (
            <button
              key={iso}
              type="button"
              onClick={() => onSelectDate(iso)}
              title={isSelected ? 'Kliknij ponownie, aby odznaczyć dzień' : undefined}
              className={`relative h-9 rounded-lg text-xs font-semibold flex items-center justify-center transition ${style}`}
            >
              {dayNum}
              {isToday && (
                <span className="absolute bottom-1 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-amber-400" />
              )}
            </button>
          );
        })}
      </div>

      {/* Legenda */}
      {legend && (
        <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] text-zinc-400">
          {legend.map((item) => (
            <span key={item.label} className="flex items-center gap-1">
              <span className={`w-2.5 h-2.5 rounded-sm inline-block ${item.className}`} />
              {item.label}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}