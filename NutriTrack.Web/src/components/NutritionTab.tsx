import { useEffect, useMemo, useState } from 'react';
import {
  Sparkles,
  Trash2,
  Loader2,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  BookmarkPlus,
  Plus,
  X,
  Flame,
  AlertTriangle,
} from 'lucide-react';
import { api } from '../services/api';
import { UnifiedCalendar, type CalendarDayVariant } from './UnifiedCalendar';
import type { MealSlotConfig } from './SettingsView';
import type {
  DailyCalendarStatus,
  DailyNutritionSummary,
  EstimatedAndLoggedMealResponse,
  LoggingStreakResponse,
} from '../types/api';

const MEAL_UNITS = [
  'g',
  'ml',
  'kg',
  'l',
  'szt.',
  'łyżka',
  'łyżeczka',
  'szklanka',
  'miarka',
  'oz',
  'gal',
] as const;

interface TableMealRow {
  amount: string;
  unit: string;
  productName: string;
}

interface NutritionTabProps {
  selectedDate: string;
  onSelectDate: (date: string) => void;
  mealSlots: MealSlotConfig[];
  refreshTrigger: number;
  lastAiResult: EstimatedAndLoggedMealResponse | null;
  setLastAiResult: (res: EstimatedAndLoggedMealResponse | null) => void;
}

export function NutritionTab({
  selectedDate,
  onSelectDate,
  mealSlots,
  refreshTrigger,
  lastAiResult,
  setLastAiResult,
}: NutritionTabProps) {
  const today = useMemo(() => new Date(), []);
  const todayIso = today.toISOString().split('T')[0];

  const [calendarYear, setCalendarYear] = useState<number>(today.getFullYear());
  const [calendarMonth, setCalendarMonth] = useState<number>(today.getMonth());
  const [showCalendarGrid, setShowCalendarGrid] = useState<boolean>(false);
  const [monthStatuses, setMonthStatuses] = useState<Record<string, DailyCalendarStatus>>({});
  const [streak, setStreak] = useState<LoggingStreakResponse | null>(null);

  const [summary, setSummary] = useState<DailyNutritionSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Aktywny formularz przypisany do konkretnej pory dnia ('ai' lub 'manual')
  const [activeEntryMode, setActiveEntryMode] = useState<{
    category: string;
    mode: 'ai' | 'manual';
  } | null>(null);

  // Tabelaryczny formularz AI + walidacja nieuzupełnionych wierszy
  const [tableRows, setTableRows] = useState<TableMealRow[]>([
    { amount: '', unit: 'g', productName: '' },
  ]);
  const [aiFormError, setAiFormError] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState(false);

  // Zapisywanie ostatniego wyniku AI do przepisów
  const [showSaveAiRecipe, setShowSaveAiRecipe] = useState(false);
  const [aiRecipeName, setAiRecipeName] = useState('');
  const [aiRecipeServings, setAiRecipeServings] = useState(1);
  const [aiRecipeSavedMsg, setAiRecipeSavedMsg] = useState(false);

  // Formularz ręczny (+)
  const [manualForm, setManualForm] = useState({
    mealName: '',
    totalCalories: 0,
    totalProtein: 0,
    totalCarbs: 0,
    totalFat: 0,
  });

  useEffect(() => {
    if (lastAiResult && !aiRecipeName) {
      setAiRecipeName(lastAiResult.mealName);
    }
  }, [lastAiResult]);

  const loadData = async () => {
    try {
      setLoading(true);
      setError(null);
      const [dailyData, statuses, streakData] = await Promise.all([
        api.getDailySummary(selectedDate),
        api
          .getMonthlyCalendarStatus(calendarYear, calendarMonth + 1)
          .catch(() => [] as DailyCalendarStatus[]),
        api.getLoggingStreak(todayIso).catch(() => null),
      ]);
      setSummary(dailyData);
      if (streakData) setStreak(streakData);

      const statusMap: Record<string, DailyCalendarStatus> = {};
      statuses.forEach((s) => {
        statusMap[s.date] = s;
      });
      setMonthStatuses(statusMap);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Nie udało się pobrać danych.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [selectedDate, calendarYear, calendarMonth, refreshTrigger]);

  const shiftDay = (offset: number) => {
    const current = new Date(selectedDate);
    current.setDate(current.getDate() + offset);
    const nextIso = current.toISOString().split('T')[0];
    onSelectDate(nextIso);
    setCalendarYear(current.getFullYear());
    setCalendarMonth(current.getMonth());
  };

  const toggleEntryMode = (category: string, mode: 'ai' | 'manual') => {
    setAiFormError(null);
    if (activeEntryMode?.category === category && activeEntryMode?.mode === mode) {
      setActiveEntryMode(null);
      return;
    }
    setActiveEntryMode({ category, mode });
    if (mode === 'ai') {
      setTableRows([{ amount: '', unit: 'g', productName: '' }]);
    } else {
      setManualForm({
        mealName: '',
        totalCalories: 0,
        totalProtein: 0,
        totalCarbs: 0,
        totalFat: 0,
      });
    }
  };

  const handleAiTableSubmit = async (e: React.FormEvent, category: string) => {
    e.preventDefault();
    setAiFormError(null);

    const emptyRowsCount = tableRows.filter((r) => r.productName.trim() === '').length;
    if (emptyRowsCount > 0) {
      setAiFormError(
        `Masz ${emptyRowsCount} nieuzupełnion${
          emptyRowsCount === 1 ? 'y wiersz' : 'e wiersze'
        } bez nazwy produktu — wpisz nazwę lub usuń pusty wiersz przyciskiem ×.`
      );
      return;
    }

    const combinedText = tableRows
      .map((r) => {
        const amt = r.amount.trim() ? `${r.amount.trim().slice(0, 6)} ${r.unit} ` : '';
        return `${amt}${r.productName.trim().slice(0, 60)}`;
      })
      .join(', ');

    try {
      setAiLoading(true);
      setError(null);
      setAiRecipeSavedMsg(false);
      setShowSaveAiRecipe(false);
      const isoDate = `${selectedDate}T12:00:00Z`;
      const result = await api.estimateAndLogMeal(combinedText, isoDate, category);
      setLastAiResult(result);
      setAiRecipeName(result.mealName);
      setTableRows([{ amount: '', unit: 'g', productName: '' }]);
      setActiveEntryMode(null);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Błąd przetwarzania AI.');
    } finally {
      setAiLoading(false);
    }
  };

  const handleManualSubmit = async (e: React.FormEvent, category: string) => {
    e.preventDefault();
    if (!manualForm.mealName.trim()) return;

    try {
      await api.logManualMeal({
        mealName: manualForm.mealName.trim().slice(0, 60),
        totalCalories: Math.min(Math.max(0, Number(manualForm.totalCalories) || 0), 99999),
        totalProtein: Math.min(Math.max(0, Number(manualForm.totalProtein) || 0), 9999),
        totalCarbs: Math.min(Math.max(0, Number(manualForm.totalCarbs) || 0), 9999),
        totalFat: Math.min(Math.max(0, Number(manualForm.totalFat) || 0), 9999),
        date: `${selectedDate}T12:00:00Z`,
        mealCategory: category,
      });
      setActiveEntryMode(null);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Nie udało się zapisać produktu.');
    }
  };

  const handleSaveAiAsRecipe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lastAiResult || !aiRecipeName.trim()) return;

    try {
      await api.createRecipeFromAi({
        name: aiRecipeName.trim().slice(0, 60),
        servings: Math.min(Math.max(1, aiRecipeServings || 1), 99),
        items: lastAiResult.items,
      });
      setShowSaveAiRecipe(false);
      setAiRecipeSavedMsg(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Nie udało się zapisać przepisu.');
    }
  };

  const handleDeleteMeal = async (id: number) => {
    try {
      await api.deleteMealLog(id);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Nie udało się usunąć posiłku.');
    }
  };

  const progress = summary?.goalProgress;
  const enabledSlots = useMemo(
    () => mealSlots.filter((s) => s.enabled),
    [mealSlots]
  );

  const visibleCategories = useMemo(() => {
    const names = enabledSlots.map((s) => s.name);
    const meals = summary?.meals ?? [];
    meals.forEach((m) => {
      const cat = m.mealCategory?.trim();
      if (cat && !names.some((n) => n.toLowerCase() === cat.toLowerCase())) {
        names.push(cat);
      }
    });
    return names;
  }, [enabledSlots, summary]);

  const getDayVariant = (iso: string): CalendarDayVariant => {
    const status = monthStatuses[iso]?.status;
    if (status === 'OnTarget') return 'ontarget';
    if (status === 'Partial') return 'partial';
    return 'empty';
  };

  return (
    <div className="space-y-4">
      {/* Pasek daty + Seria dni pod rząd (Streak) */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-3 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              onClick={() => shiftDay(-1)}
              className="p-2 bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 rounded-xl text-zinc-300"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              onClick={() => setShowCalendarGrid(!showCalendarGrid)}
              className="px-3 py-1.5 bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 rounded-xl text-sm font-semibold text-amber-400"
            >
              {selectedDate === todayIso ? `Dzisiaj (${selectedDate})` : selectedDate}
            </button>
            <button
              onClick={() => shiftDay(1)}
              className="p-2 bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 rounded-xl text-zinc-300"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            {selectedDate !== todayIso && (
              <button
                onClick={() => {
                  onSelectDate(todayIso);
                  setCalendarYear(today.getFullYear());
                  setCalendarMonth(today.getMonth());
                }}
                className="px-2.5 py-1.5 bg-amber-500/15 text-amber-400 text-xs font-semibold rounded-xl"
              >
                Dziś
              </button>
            )}
          </div>

          {streak && (
            <div
              className="flex items-center gap-1.5 bg-amber-500/15 border border-amber-500/30 text-amber-400 px-3 py-1.5 rounded-xl text-xs font-bold shrink-0"
              title={`Najdłuższa seria: ${streak.longestStreak} dni`}
            >
              <Flame className="w-4 h-4 fill-amber-400/30" />
              <span>
                {streak.currentStreak}{' '}
                {streak.currentStreak === 1 ? 'dzień' : 'dni'}
              </span>
            </div>
          )}
        </div>

        {/* Rozwijany ujednolicony kalendarz */}
        {showCalendarGrid && (
          <div className="pt-2 border-t border-zinc-800">
            <UnifiedCalendar
              year={calendarYear}
              month={calendarMonth}
              onChangeYear={setCalendarYear}
              onChangeMonth={setCalendarMonth}
              selectedDate={selectedDate}
              onSelectDate={(iso) => {
                onSelectDate(iso);
                setShowCalendarGrid(false);
              }}
              getDayVariant={getDayVariant}
              legend={[
                { label: 'Dzisiaj', className: 'ring-1 ring-amber-400' },
                {
                  label: 'Uzupełnione',
                  className: 'bg-sky-500/40 border border-sky-500',
                },
                {
                  label: 'Idealne makro',
                  className: 'bg-emerald-500/40 border border-emerald-500',
                },
              ]}
            />
          </div>
        )}
      </div>

      {error && (
        <div className="bg-red-950/60 border border-red-800 text-red-200 text-xs rounded-2xl p-3">
          {error}
        </div>
      )}

      {/* Karta bilansu dnia */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 space-y-3.5 overflow-hidden">
        <div className="flex items-end justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[11px] uppercase tracking-wider text-zinc-400">Bilans dnia</p>
            <p className="text-2xl sm:text-3xl font-bold text-white mt-0.5 truncate">
              {Math.round(summary?.totalCalories ?? 0)}{' '}
              <span className="text-sm font-normal text-zinc-400">
                {progress ? `/ ${progress.targetCalories} kcal` : 'kcal'}
              </span>
            </p>
          </div>
          {progress && (
            <span
              className={`text-xs font-semibold px-2.5 py-1 rounded-full shrink-0 ${
                progress.remainingCalories >= 0
                  ? 'bg-emerald-500/15 text-emerald-400'
                  : 'bg-red-500/15 text-red-400'
              }`}
            >
              {progress.remainingCalories >= 0
                ? `Zostało ${Math.round(progress.remainingCalories)} kcal`
                : `Nadwyżka ${Math.round(Math.abs(progress.remainingCalories))} kcal`}
            </span>
          )}
        </div>

        {progress && (
          <div className="w-full h-2 bg-zinc-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-amber-400 rounded-full transition-all duration-500"
              style={{ width: `${Math.min(progress.caloriesPercentage, 100)}%` }}
            />
          </div>
        )}

        <div className="grid grid-cols-3 gap-2.5">
          <MacroBox
            label="Białko"
            current={Math.round((summary?.totalProtein ?? 0) * 10) / 10}
            target={progress?.targetProtein}
            percentage={progress?.proteinPercentage}
            color="bg-sky-400"
          />
          <MacroBox
            label="Węgle"
            current={Math.round((summary?.totalCarbs ?? 0) * 10) / 10}
            target={progress?.targetCarbs}
            percentage={progress?.carbsPercentage}
            color="bg-emerald-400"
          />
          <MacroBox
            label="Tłuszcze"
            current={Math.round((summary?.totalFat ?? 0) * 10) / 10}
            target={progress?.targetFat}
            percentage={progress?.fatPercentage}
            color="bg-rose-400"
          />
        </div>
      </div>

      {/* Baner ostatniego posiłku AI */}
      {lastAiResult && (
        <div className="bg-emerald-950/30 border border-emerald-800/50 rounded-2xl p-3.5 space-y-2.5 overflow-hidden">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-emerald-400 text-xs font-semibold min-w-0">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span className="truncate">
                Ostatni posiłek AI ({lastAiResult.mealCategory}): {lastAiResult.mealName}
              </span>
            </div>
            <button
              onClick={() => setLastAiResult(null)}
              className="text-xs text-zinc-400 hover:text-zinc-200 shrink-0"
            >
              Zamknij
            </button>
          </div>

          {aiRecipeSavedMsg ? (
            <p className="text-xs text-emerald-300 font-semibold">
              ✓ Zapisano w zakładce „Przepisy”!
            </p>
          ) : !showSaveAiRecipe ? (
            <button
              type="button"
              onClick={() => setShowSaveAiRecipe(true)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-400 hover:underline"
            >
              <BookmarkPlus className="w-4 h-4" />
              Zapisz ten posiłek jako przepis
            </button>
          ) : (
            <form
              onSubmit={handleSaveAiAsRecipe}
              className="pt-2 border-t border-zinc-800 flex flex-col sm:flex-row gap-2"
            >
              <input
                type="text"
                maxLength={60}
                value={aiRecipeName}
                onChange={(e) => setAiRecipeName(e.target.value)}
                placeholder="Nazwa przepisu (max 60 znaków)"
                className="flex-1 bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-1.5 text-xs text-white"
              />
              <input
                type="number"
                min={1}
                max={99}
                value={aiRecipeServings}
                onChange={(e) =>
                  setAiRecipeServings(Math.min(99, Math.max(1, Number(e.target.value))))
                }
                className="no-spinner w-16 bg-zinc-950 border border-zinc-800 rounded-xl px-2 py-1.5 text-xs text-center text-white"
              />
              <button
                type="submit"
                className="bg-amber-500 hover:bg-amber-400 text-zinc-950 font-semibold text-xs px-3.5 py-1.5 rounded-xl"
              >
                Zapisz przepis
              </button>
            </form>
          )}
        </div>
      )}

      {/* Kafelki posiłków dnia skonfigurowane w Ustawieniach */}
      {loading ? (
        <div className="text-center py-8 text-zinc-500 text-sm">Ładowanie jadłospisu...</div>
      ) : (
        <div className="space-y-3">
          {visibleCategories.map((category) => {
            const items = (summary?.meals ?? []).filter(
              (m) => (m.mealCategory || '').toLowerCase() === category.toLowerCase()
            );
            const calories = Math.round(items.reduce((s, i) => s + i.totalCalories, 0) * 10) / 10;
            const protein = Math.round(items.reduce((s, i) => s + i.totalProtein, 0) * 10) / 10;
            const carbs = Math.round(items.reduce((s, i) => s + i.totalCarbs, 0) * 10) / 10;
            const fat = Math.round(items.reduce((s, i) => s + i.totalFat, 0) * 10) / 10;

            const isAiOpen =
              activeEntryMode?.category === category && activeEntryMode?.mode === 'ai';
            const isManualOpen =
              activeEntryMode?.category === category && activeEntryMode?.mode === 'manual';

            return (
              <div
                key={category}
                className="bg-zinc-900 border border-zinc-800 rounded-2xl overflow-hidden"
              >
                {/* Nagłówek sekcji + przyciski AI i + tej samej wielkości */}
                <div className="p-3.5 flex items-center justify-between gap-2 bg-zinc-900">
                  <div className="min-w-0">
                    <h3 className="text-base font-bold text-white truncate">{category}</h3>
                    <p className="text-xs text-zinc-400 mt-0.5 truncate">
                      <span className="text-amber-400 font-semibold">{calories} kcal</span> • B:{' '}
                      {protein}g • W: {carbs}g • T: {fat}g
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => toggleEntryMode(category, 'ai')}
                      className={`h-9 px-2.5 rounded-xl font-bold text-xs flex items-center justify-center gap-1 transition ${
                        isAiOpen
                          ? 'bg-amber-500 text-zinc-950'
                          : 'bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-400'
                      }`}
                      title={`Dodaj do ${category} przez AI`}
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>AI</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => toggleEntryMode(category, 'manual')}
                      className={`w-9 h-9 rounded-xl font-bold flex items-center justify-center transition ${
                        isManualOpen
                          ? 'bg-zinc-200 text-zinc-950'
                          : 'bg-zinc-800 hover:bg-zinc-700 text-zinc-100'
                      }`}
                      title={`Dodaj ręcznie do ${category}`}
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Formularz AI z walidacją pustych wierszy i szeroką gamą miar */}
                {isAiOpen && (
                  <form
                    onSubmit={(e) => handleAiTableSubmit(e, category)}
                    className="p-3.5 bg-zinc-950/90 border-t border-zinc-800 space-y-2.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-amber-400">
                        Dodaj składniki przez AI → {category}
                      </span>
                      <button
                        type="button"
                        onClick={() => setActiveEntryMode(null)}
                        className="text-zinc-500 hover:text-white"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    {aiFormError && (
                      <div className="bg-red-950/60 border border-red-800 text-red-200 text-xs rounded-xl p-2.5 flex items-center gap-2">
                        <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
                        <span>{aiFormError}</span>
                      </div>
                    )}

                    {tableRows.map((row, idx) => (
                      <div key={idx} className="grid grid-cols-12 gap-1.5 items-center">
                        <div className="col-span-5 flex">
                          <input
                            type="number"
                            inputMode="decimal"
                            min={0}
                            max={99999}
                            step="any"
                            value={row.amount}
                            onChange={(e) => {
                              const copy = [...tableRows];
                              copy[idx].amount = e.target.value.slice(0, 6);
                              setTableRows(copy);
                            }}
                            placeholder="200"
                            className="no-spinner w-full bg-zinc-900 border border-zinc-800 rounded-l-xl px-2 py-2 text-xs text-center text-white focus:outline-none focus:border-amber-500"
                          />
                          <select
                            value={row.unit}
                            onChange={(e) => {
                              const copy = [...tableRows];
                              copy[idx].unit = e.target.value;
                              setTableRows(copy);
                            }}
                            className="bg-zinc-900 border-y border-r border-zinc-800 rounded-r-xl px-1.5 py-2 text-xs text-zinc-300"
                          >
                            {MEAL_UNITS.map((u) => (
                              <option key={u} value={u}>
                                {u}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className={tableRows.length > 1 ? 'col-span-6' : 'col-span-7'}>
                          <input
                            type="text"
                            maxLength={60}
                            value={row.productName}
                            onChange={(e) => {
                              const copy = [...tableRows];
                              copy[idx].productName = e.target.value;
                              setTableRows(copy);
                              if (aiFormError) setAiFormError(null);
                            }}
                            placeholder="Nazwa produktu..."
                            className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-2.5 py-2 text-xs text-zinc-100 focus:outline-none focus:border-amber-500"
                          />
                        </div>

                        {tableRows.length > 1 && (
                          <div className="col-span-1 flex justify-center">
                            <button
                              type="button"
                              onClick={() => {
                                setTableRows(tableRows.filter((_, i) => i !== idx));
                                setAiFormError(null);
                              }}
                              className="p-1 text-zinc-500 hover:text-red-400"
                              title="Usuń wiersz"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                        )}
                      </div>
                    ))}

                    <div className="flex items-center justify-between pt-1">
                      <button
                        type="button"
                        onClick={() =>
                          setTableRows([
                            ...tableRows,
                            { amount: '', unit: 'g', productName: '' },
                          ])
                        }
                        className="text-xs font-semibold text-amber-400 hover:underline"
                      >
                        + Kolejny składnik
                      </button>

                      <button
                        type="submit"
                        disabled={aiLoading}
                        className="inline-flex items-center gap-1.5 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-zinc-950 font-bold text-xs px-4 py-2 rounded-xl"
                      >
                        {aiLoading ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            Liczę...
                          </>
                        ) : (
                          <>
                            <Sparkles className="w-3.5 h-3.5" />
                            Oblicz i zapisz
                          </>
                        )}
                      </button>
                    </div>
                  </form>
                )}

                {/* Formularz ręczny (+) */}
                {isManualOpen && (
                  <form
                    onSubmit={(e) => handleManualSubmit(e, category)}
                    className="p-3.5 bg-zinc-950/90 border-t border-zinc-800 space-y-2.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-zinc-300">
                        Dodaj ręcznie → {category}
                      </span>
                      <button
                        type="button"
                        onClick={() => setActiveEntryMode(null)}
                        className="text-zinc-500 hover:text-white"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    <input
                      type="text"
                      maxLength={60}
                      value={manualForm.mealName}
                      onChange={(e) =>
                        setManualForm({ ...manualForm, mealName: e.target.value })
                      }
                      placeholder="np. Skyr pitny Piątnica 330ml (max 60 znaków)"
                      className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-white"
                    />

                    <div className="grid grid-cols-4 gap-2 text-center">
                      <div>
                        <span className="block text-[10px] text-zinc-500">Kcal</span>
                        <input
                          type="number"
                          inputMode="decimal"
                          min={0}
                          max={99999}
                          step="any"
                          value={manualForm.totalCalories || ''}
                          onChange={(e) =>
                            setManualForm({
                              ...manualForm,
                              totalCalories: Math.min(99999, Math.max(0, Number(e.target.value.slice(0, 6)))),
                            })
                          }
                          className="no-spinner w-full bg-zinc-900 border border-zinc-800 rounded-lg py-1.5 text-xs text-center text-white"
                        />
                      </div>
                      <div>
                        <span className="block text-[10px] text-zinc-500">Białko (g)</span>
                        <input
                          type="number"
                          inputMode="decimal"
                          min={0}
                          max={9999}
                          step="any"
                          value={manualForm.totalProtein || ''}
                          onChange={(e) =>
                            setManualForm({
                              ...manualForm,
                              totalProtein: Math.min(9999, Math.max(0, Number(e.target.value.slice(0, 5)))),
                            })
                          }
                          className="no-spinner w-full bg-zinc-900 border border-zinc-800 rounded-lg py-1.5 text-xs text-center text-white"
                        />
                      </div>
                      <div>
                        <span className="block text-[10px] text-zinc-500">Węgle (g)</span>
                        <input
                          type="number"
                          inputMode="decimal"
                          min={0}
                          max={9999}
                          step="any"
                          value={manualForm.totalCarbs || ''}
                          onChange={(e) =>
                            setManualForm({
                              ...manualForm,
                              totalCarbs: Math.min(9999, Math.max(0, Number(e.target.value.slice(0, 5)))),
                            })
                          }
                          className="no-spinner w-full bg-zinc-900 border border-zinc-800 rounded-lg py-1.5 text-xs text-center text-white"
                        />
                      </div>
                      <div>
                        <span className="block text-[10px] text-zinc-500">Tłuszcz (g)</span>
                        <input
                          type="number"
                          inputMode="decimal"
                          min={0}
                          max={9999}
                          step="any"
                          value={manualForm.totalFat || ''}
                          onChange={(e) =>
                            setManualForm({
                              ...manualForm,
                              totalFat: Math.min(9999, Math.max(0, Number(e.target.value.slice(0, 5)))),
                            })
                          }
                          className="no-spinner w-full bg-zinc-900 border border-zinc-800 rounded-lg py-1.5 text-xs text-center text-white"
                        />
                      </div>
                    </div>

                    <div className="flex justify-end">
                      <button
                        type="submit"
                        className="bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold text-xs px-4 py-2 rounded-xl"
                      >
                        Zapisz w {category}
                      </button>
                    </div>
                  </form>
                )}

                {/* Zapisane produkty w tej porze dnia */}
                {items.length > 0 && (
                  <div className="px-3.5 pb-2.5 pt-1 border-t border-zinc-800/70 divide-y divide-zinc-800/60">
                    {items.map((meal) => (
                      <div
                        key={meal.id}
                        className="py-2 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-medium text-zinc-200 break-words [overflow-wrap:anywhere]">
                            {meal.mealName}
                          </p>
                          <p className="text-[11px] text-zinc-400 truncate">
                            {meal.totalCalories} kcal • B: {meal.totalProtein}g • W:{' '}
                            {meal.totalCarbs}g • T: {meal.totalFat}g
                          </p>
                        </div>
                        <button
                          onClick={() => handleDeleteMeal(meal.id)}
                          className="p-2 text-zinc-500 hover:text-red-400 rounded-lg shrink-0"
                          title="Usuń pozycję"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function MacroBox({
  label,
  current,
  target,
  percentage,
  color,
}: {
  label: string;
  current: number;
  target?: number;
  percentage?: number;
  color: string;
}) {
  return (
    <div className="bg-zinc-950/70 border border-zinc-800/80 rounded-xl p-2.5 space-y-1 min-w-0 overflow-hidden">
      <p className="text-[11px] text-zinc-400">{label}</p>
      <p className="text-xs sm:text-sm font-bold text-zinc-100 truncate">
        {current}g
        {target !== undefined && (
          <span className="text-[11px] font-normal text-zinc-500"> / {target}g</span>
        )}
      </p>
      {percentage !== undefined && (
        <div className="w-full h-1.5 bg-zinc-800 rounded-full overflow-hidden">
          <div
            className={`h-full ${color} rounded-full transition-all duration-500`}
            style={{ width: `${Math.min(percentage, 100)}%` }}
          />
        </div>
      )}
    </div>
  );
}