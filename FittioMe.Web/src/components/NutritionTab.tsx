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
  Minus,
  X,
  Flame,
  AlertTriangle,
  Wand2,
  Refrigerator,
  CalendarPlus,
  BookOpen,
  Check,
} from 'lucide-react';
import { api } from '../services/api';
import { UnifiedCalendar, type CalendarDayVariant } from './UnifiedCalendar';
import { translations, useLanguage } from '../utils/i18n';
import { INGREDIENT_UNITS, translateUnit } from '../utils/units';
import type { MealSlotConfig } from './SettingsView';
import type {
  DailyCalendarStatus,
  DailyNutritionSummary,
  EstimatedAndLoggedMealResponse,
  LoggingStreakResponse,
  RecipeResponse,
  SuggestedMeal,
} from '../types/api';

const RECIPE_CATEGORIES = [
  'Śniadania',
  'Obiady',
  'Kolacje',
  'Wyroby słodkie',
  'Przekąski',
];

function mapMealSlotToRecipeCategory(mealCategory: string): string {
  const lower = mealCategory.trim().toLowerCase();
  if (lower.includes('śniad')) return 'Śniadania';
  if (lower.includes('obiad')) return 'Obiady';
  if (lower.includes('kolac')) return 'Kolacje';
  if (lower.includes('przek') || lower.includes('deser') || lower.includes('słod')) {
    return 'Przekąski';
  }
  return 'Obiady';
}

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
  fridgeCount: number;
}

export function NutritionTab({
  selectedDate,
  onSelectDate,
  mealSlots,
  refreshTrigger,
  lastAiResult,
  setLastAiResult,
  fridgeCount,
}: NutritionTabProps) {
  const [lang] = useLanguage();
  const isEn = lang === 'en';
  const t = translations[lang];

  const mP = isEn ? 'P' : 'B';
  const mC = isEn ? 'C' : 'W';
  const mF = isEn ? 'F' : 'T';

  const formatSlotLabel = (name: string) => {
    const trimmed = name.trim();
    const lower = trimmed.toLowerCase();
    if (isEn) {
      if (lower === 'śniadanie') return 'Breakfast';
      if (lower === 'obiad') return 'Lunch';
      if (lower === 'kolacja') return 'Dinner';
      if (lower === 'przekąska') return 'Snack';
    }
    return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
  };

  const translateRecipeCategory = (cat: string) => {
    if (!isEn) return cat;
    const lower = cat.toLowerCase();
    if (lower === 'śniadania') return 'Breakfasts';
    if (lower === 'obiady') return 'Lunches';
    if (lower === 'kolacje') return 'Dinners';
    if (lower === 'wyroby słodkie') return 'Sweet treats';
    if (lower === 'przekąski') return 'Snacks';
    return cat;
  };

  const today = useMemo(() => new Date(), []);
  const todayIso = today.toISOString().split('T')[0];

  const [calendarYear, setCalendarYear] = useState<number>(today.getFullYear());
  const [calendarMonth, setCalendarMonth] = useState<number>(today.getMonth());
  const [showCalendarGrid, setShowCalendarGrid] = useState<boolean>(false);
  const [monthStatuses, setMonthStatuses] = useState<Record<string, DailyCalendarStatus>>({});
  const [streak, setStreak] = useState<LoggingStreakResponse | null>(null);
  const [savedRecipes, setSavedRecipes] = useState<RecipeResponse[]>([]);

  const [summary, setSummary] = useState<DailyNutritionSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [activeEntryMode, setActiveEntryMode] = useState<{
    category: string;
    mode: 'ai' | 'manual';
  } | null>(null);

  const [tableRows, setTableRows] = useState<TableMealRow[]>([
    { amount: '', unit: 'g', productName: '' },
  ]);
  const [aiFormError, setAiFormError] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState(false);

  const [showSaveAiRecipe, setShowSaveAiRecipe] = useState(false);
  const [aiRecipeName, setAiRecipeName] = useState('');
  const [aiRecipeCategory, setAiRecipeCategory] = useState('Śniadania');
  const [aiRecipeServings, setAiRecipeServings] = useState(1);
  const [aiRecipeSavedMsg, setAiRecipeSavedMsg] = useState(false);

  const [showMealAdvisor, setShowMealAdvisor] = useState(false);
  const [selectedAdvisorSlots, setSelectedAdvisorSlots] = useState<string[]>([]);
  const [slotPercentages, setSlotPercentages] = useState<Record<string, number>>({});
  const [advisorUseFridge, setAdvisorUseFridge] = useState(false);
  const [advisorUseRecipes, setAdvisorUseRecipes] = useState(false);
  const [advisorNote, setAdvisorNote] = useState('');
  const [advisorLoading, setAdvisorLoading] = useState(false);
  const [advisorSuggestions, setAdvisorSuggestions] = useState<SuggestedMeal[]>([]);
  const [loggingSuggestionIdx, setLoggingSuggestionIdx] = useState<Record<number, boolean>>({});
  const [savedSuggestionRecipeIdx, setSavedSuggestionRecipeIdx] = useState<Record<number, boolean>>({});

  const [manualForm, setManualForm] = useState({
    mealName: '',
    totalCalories: 0,
    totalProtein: 0,
    totalCarbs: 0,
    totalFat: 0,
  });

  useEffect(() => {
    if (lastAiResult) {
      setAiRecipeName(lastAiResult.mealName.slice(0, 120));
      setAiRecipeCategory(mapMealSlotToRecipeCategory(lastAiResult.mealCategory));
    }
  }, [lastAiResult]);

  useEffect(() => {
    setAdvisorUseFridge(fridgeCount > 0);
  }, [fridgeCount]);

  useEffect(() => {
    setAdvisorUseRecipes(savedRecipes.length > 0);
  }, [savedRecipes.length]);

  const loadData = async () => {
    try {
      setLoading(true);
      setError(null);
      const [dailyData, statuses, streakData, recipes] = await Promise.all([
        api.getDailySummary(selectedDate),
        api
          .getMonthlyCalendarStatus(calendarYear, calendarMonth + 1)
          .catch(() => [] as DailyCalendarStatus[]),
        api.getLoggingStreak(todayIso).catch(() => null),
        api.getRecipes().catch(() => [] as RecipeResponse[]),
      ]);
      setSummary(dailyData);
      setSavedRecipes(recipes);
      if (streakData) setStreak(streakData);

      const statusMap: Record<string, DailyCalendarStatus> = {};
      statuses.forEach((s) => {
        statusMap[s.date] = s;
      });
      setMonthStatuses(statusMap);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isEn
          ? 'Failed to load data.'
          : 'Nie udało się pobrać danych.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [selectedDate, calendarYear, calendarMonth, refreshTrigger]);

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

  const distributeEvenly = (slots: string[]): Record<string, number> => {
    const count = slots.length;
    if (count === 0) return {};
    const base = Math.floor(100 / count / 5) * 5;
    let remainder = 100 - base * count;
    const result: Record<string, number> = {};
    slots.forEach((s) => {
      const add = remainder >= 5 ? 5 : remainder;
      result[s] = base + add;
      remainder -= add;
    });
    return result;
  };

  const openMealAdvisor = () => {
    const nextOpen = !showMealAdvisor;
    setShowMealAdvisor(nextOpen);
    if (nextOpen) {
      const meals = summary?.meals ?? [];
      const emptySlots = enabledSlots
        .map((s) => s.name)
        .filter(
          (slotName) =>
            !meals.some((m) => (m.mealCategory || '').toLowerCase() === slotName.toLowerCase())
        );

      const initialSelected =
        emptySlots.length > 0 ? emptySlots : enabledSlots.map((s) => s.name).slice(0, 1);
      setSelectedAdvisorSlots(initialSelected);
      setSlotPercentages(distributeEvenly(initialSelected));
      setAdvisorUseFridge(fridgeCount > 0);
      setAdvisorUseRecipes(savedRecipes.length > 0);
      setAdvisorSuggestions([]);
      setLoggingSuggestionIdx({});
      setSavedSuggestionRecipeIdx({});
    }
  };

  const toggleAdvisorSlot = (slotName: string) => {
    setSelectedAdvisorSlots((prev) => {
      const next = prev.includes(slotName)
        ? prev.length === 1
          ? prev
          : prev.filter((s) => s !== slotName)
        : [...prev, slotName];
      setSlotPercentages(distributeEvenly(next));
      return next;
    });
  };

  const adjustSlotPercentage = (slotName: string, delta: number) => {
    if (selectedAdvisorSlots.length <= 1) return;

    setSlotPercentages((prev) => {
      const current = prev[slotName] ?? 50;
      const maxAllowed = 100 - (selectedAdvisorSlots.length - 1) * 5;
      const nextVal = Math.min(maxAllowed, Math.max(5, current + delta));
      const actualDelta = nextVal - current;
      if (actualDelta === 0) return prev;

      const copy = { ...prev, [slotName]: nextVal };
      const others = selectedAdvisorSlots.filter((s) => s !== slotName);

      let remainingToBalance = -actualDelta;
      let guard = 0;
      while (remainingToBalance !== 0 && guard < 40) {
        const target = others[guard % others.length];
        const step = remainingToBalance > 0 ? 5 : -5;
        const candidate = (copy[target] ?? 5) + step;
        if (candidate >= 5 && candidate <= maxAllowed) {
          copy[target] = candidate;
          remainingToBalance -= step;
        }
        guard++;
      }
      return copy;
    });
  };

  const computedSlotTargets = useMemo(() => {
    const remKcal = Math.max(0, Math.round(progress?.remainingCalories ?? 0));
    const remP = Math.max(0, progress?.remainingProtein ?? 0);
    const remC = Math.max(0, progress?.remainingCarbs ?? 0);
    const remF = Math.max(0, progress?.remainingFat ?? 0);

    return selectedAdvisorSlots.map((slot) => {
      const pct =
        selectedAdvisorSlots.length === 1 ? 100 : slotPercentages[slot] ?? 50;
      const share = pct / 100;
      return {
        mealCategory: slot,
        sharePct: pct,
        targetCalories: Math.round(remKcal * share),
        targetProtein: Math.round(remP * share * 10) / 10,
        targetCarbs: Math.round(remC * share * 10) / 10,
        targetFat: Math.round(remF * share * 10) / 10,
      };
    });
  }, [selectedAdvisorSlots, slotPercentages, progress]);

  const handleGenerateSuggestions = async () => {
    if (computedSlotTargets.length === 0) return;

    try {
      setAdvisorLoading(true);
      setError(null);
      setLoggingSuggestionIdx({});
      setSavedSuggestionRecipeIdx({});

      const response = await api.suggestMeals({
        targets: computedSlotTargets.map((tItem) => ({
          mealCategory: tItem.mealCategory,
          targetCalories: tItem.targetCalories,
          targetProtein: tItem.targetProtein,
          targetCarbs: tItem.targetCarbs,
          targetFat: tItem.targetFat,
        })),
        useFridge: fridgeCount > 0 && advisorUseFridge,
        useSavedRecipes: savedRecipes.length > 0 && advisorUseRecipes,
        preferencesNote: advisorNote.trim() || undefined,
      });

      const list = response?.suggestions ?? [];
      if (list.length === 0) {
        setError(
          isEn
            ? 'AI did not return any meal suggestions. Try again.'
            : 'AI nie zwróciło żadnej propozycji posiłku. Spróbuj ponownie.'
        );
      }
      setAdvisorSuggestions(list);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isEn
          ? 'Failed to generate meal suggestions.'
          : 'Nie udało się wygenerować propozycji posiłków.'
      );
    } finally {
      setAdvisorLoading(false);
    }
  };

  const isSuggestionCurrentlyLogged = (sug: SuggestedMeal): boolean => {
    const meals = summary?.meals ?? [];
    const targetName = sug.mealName.slice(0, 120).trim().toLowerCase();
    const targetCat = sug.mealCategory.trim().toLowerCase();
    return meals.some(
      (m) =>
        m.mealName.trim().toLowerCase() === targetName &&
        (m.mealCategory || '').trim().toLowerCase() === targetCat
    );
  };

  const handleLogSuggestedMeal = async (suggestion: SuggestedMeal, idx: number) => {
    try {
      setLoggingSuggestionIdx((prev) => ({ ...prev, [idx]: true }));
      await api.logManualMeal({
        mealName: suggestion.mealName.slice(0, 120),
        totalCalories: suggestion.totalCalories,
        totalProtein: suggestion.totalProtein,
        totalCarbs: suggestion.totalCarbs,
        totalFat: suggestion.totalFat,
        date: `${selectedDate}T12:00:00Z`,
        mealCategory: suggestion.mealCategory,
      });
      await loadData();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isEn
          ? 'Failed to log meal.'
          : 'Nie udało się zapisać posiłku w jadłospisie.'
      );
    } finally {
      setLoggingSuggestionIdx((prev) => ({ ...prev, [idx]: false }));
    }
  };

  const handleSaveSuggestedAsRecipe = async (suggestion: SuggestedMeal, idx: number) => {
    try {
      await api.createRecipeFromAi({
        name: suggestion.mealName.slice(0, 120),
        instructions: suggestion.instructions ?? undefined,
        servings: 1,
        category: mapMealSlotToRecipeCategory(suggestion.mealCategory),
        items: suggestion.items,
      });
      setSavedSuggestionRecipeIdx((prev) => ({ ...prev, [idx]: true }));
      await loadData();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isEn
          ? 'Failed to save recipe.'
          : 'Nie udało się zapisać przepisu.'
      );
    }
  };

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
    } else if (mode === 'manual') {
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
        isEn
          ? `You have ${emptyRowsCount} empty row(s) without a product name.`
          : `Masz ${emptyRowsCount} nieuzupełnion${
              emptyRowsCount === 1 ? 'y wiersz' : 'e wiersze'
            } bez nazwy produktu.`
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
      setAiRecipeName(result.mealName.slice(0, 120));
      setAiRecipeCategory(mapMealSlotToRecipeCategory(category));
      setTableRows([{ amount: '', unit: 'g', productName: '' }]);
      setActiveEntryMode(null);
      await loadData();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isEn
          ? 'AI processing error.'
          : 'Błąd przetwarzania AI.'
      );
    } finally {
      setAiLoading(false);
    }
  };

  const handleManualSubmit = async (e: React.FormEvent, category: string) => {
    e.preventDefault();
    if (!manualForm.mealName.trim()) return;

    try {
      await api.logManualMeal({
        mealName: manualForm.mealName.trim().slice(0, 120),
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
      setError(
        err instanceof Error
          ? err.message
          : isEn
          ? 'Failed to save item.'
          : 'Nie udało się zapisać produktu.'
      );
    }
  };

  const handleSaveAiAsRecipe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lastAiResult || !aiRecipeName.trim()) return;

    try {
      await api.createRecipeFromAi({
        name: aiRecipeName.trim().slice(0, 120),
        servings: Math.min(Math.max(1, aiRecipeServings || 1), 99),
        category: aiRecipeCategory,
        items: lastAiResult.items,
      });
      setShowSaveAiRecipe(false);
      setAiRecipeSavedMsg(true);
      await loadData();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isEn
          ? 'Failed to save recipe.'
          : 'Nie udało się zapisać przepisu.'
      );
    }
  };

  const handleDeleteMeal = async (id: number) => {
    try {
      await api.deleteMealLog(id);
      await loadData();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isEn
          ? 'Failed to delete meal.'
          : 'Nie udało się usunąć posiłku.'
      );
    }
  };

  const getDayVariant = (iso: string): CalendarDayVariant => {
    const status = monthStatuses[iso]?.status;
    if (status === 'OnTarget') return 'ontarget';
    if (status === 'Partial') return 'partial';
    return 'empty';
  };

  const hasFridgeItems = fridgeCount > 0;
  const hasSavedRecipes = savedRecipes.length > 0;
  const isTodaySelected = selectedDate === todayIso;
  const roundedRemainingCalories = progress ? Math.round(progress.remainingCalories) : 0;

  const isOver = Boolean(progress) && roundedRemainingCalories < 0;
  const isExact = Boolean(progress) && roundedRemainingCalories === 0;

  return (
    <div className="space-y-4">
      <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-3 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => shiftDay(-1)}
              className="p-2 bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 rounded-xl text-zinc-300 shrink-0"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              onClick={() => setShowCalendarGrid(!showCalendarGrid)}
              className={`w-[116px] justify-center py-1.5 bg-zinc-950 hover:bg-zinc-800 border rounded-xl text-sm font-semibold inline-flex items-center transition shrink-0 ${
                isTodaySelected
                  ? 'border-emerald-500/60 text-emerald-400'
                  : 'border-zinc-800 text-zinc-200'
              }`}
            >
              <span>{selectedDate}</span>
            </button>
            <button
              onClick={() => shiftDay(1)}
              className="p-2 bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 rounded-xl text-zinc-300 shrink-0"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            {!isTodaySelected && (
              <button
                onClick={() => {
                  onSelectDate(todayIso);
                  setCalendarYear(today.getFullYear());
                  setCalendarMonth(today.getMonth());
                }}
                className="px-2.5 py-1.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-semibold rounded-xl transition shrink-0"
              >
                {t.today}
              </button>
            )}
          </div>

          {streak && (
            <div
              className="flex items-center gap-1.5 bg-amber-500/15 border border-amber-500/30 text-amber-400 px-3 py-1.5 rounded-xl text-xs font-bold shrink-0"
              title={`Max: ${streak.longestStreak}`}
            >
              <Flame className="w-4 h-4 fill-amber-400/30" />
              <span>
                {streak.currentStreak}{' '}
                {streak.currentStreak === 1 ? t.daySingle : t.daysPlural}
              </span>
            </div>
          )}
        </div>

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
                { label: t.today, className: 'ring-1 ring-emerald-400' },
                {
                  label: 'Partial',
                  className: 'bg-sky-500/40 border border-sky-500',
                },
                {
                  label: 'On target',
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

      <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 space-y-3.5 overflow-hidden">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[11px] uppercase tracking-wider font-semibold text-zinc-400">
              {t.dailyBalance}
            </p>
            <div className="flex items-baseline gap-2 mt-0.5 flex-wrap">
              <span className="text-2xl font-extrabold text-white">
                {Math.round(summary?.totalCalories ?? 0)}
              </span>
              {progress && (
                <span className="text-xs text-zinc-400">
                  / {progress.targetCalories} kcal
                </span>
              )}
            </div>
          </div>

          {progress && (
            <span
              className={`text-xs font-semibold px-3 py-1 rounded-full shrink-0 ${
                isOver
                  ? 'bg-red-500/15 text-red-400'
                  : isExact
                  ? 'bg-emerald-500/15 text-emerald-400'
                  : 'bg-zinc-800 text-zinc-200'
              }`}
            >
              {isOver
                ? `${t.surplus} ${Math.abs(roundedRemainingCalories)} kcal`
                : isExact
                ? t.goalReached
                : `${t.remaining} ${roundedRemainingCalories} kcal`}
            </span>
          )}
        </div>

        {progress && (
          <div className="w-full h-2.5 bg-zinc-800 rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-500 ${
                isOver ? 'bg-red-400' : 'bg-emerald-400'
              }`}
              style={{ width: `${Math.min(progress.caloriesPercentage, 100)}%` }}
            />
          </div>
        )}

        <div className="grid grid-cols-3 gap-2">
          <MacroCompactCard
            label={t.protein}
            current={Math.round((summary?.totalProtein ?? 0) * 10) / 10}
            target={progress?.targetProtein}
            percentage={progress?.proteinPercentage}
            color="bg-sky-400"
          />
          <MacroCompactCard
            label={t.carbs}
            current={Math.round((summary?.totalCarbs ?? 0) * 10) / 10}
            target={progress?.targetCarbs}
            percentage={progress?.carbsPercentage}
            color="bg-emerald-400"
          />
          <MacroCompactCard
            label={t.fat}
            current={Math.round((summary?.totalFat ?? 0) * 10) / 10}
            target={progress?.targetFat}
            percentage={progress?.fatPercentage}
            color="bg-rose-400"
          />
        </div>

        {progress && (roundedRemainingCalories > 50 || showMealAdvisor) && (
          <button
            type="button"
            onClick={openMealAdvisor}
            className={`w-full flex items-center justify-center gap-2 py-2.5 rounded-xl text-xs font-bold border transition ${
              showMealAdvisor
                ? 'bg-zinc-800 text-zinc-200 border-zinc-700 hover:bg-zinc-700'
                : 'bg-violet-500/15 hover:bg-violet-500/25 border-violet-500/35 text-violet-300'
            }`}
          >
            {showMealAdvisor ? (
              <>
                <X className="w-3.5 h-3.5" />
                <span>{t.closeAiAdvisor}</span>
              </>
            ) : (
              <>
                <Wand2 className="w-3.5 h-3.5" />
                <span>{t.openAiAdvisor}</span>
              </>
            )}
          </button>
        )}

        {showMealAdvisor && progress && (
          <div className="pt-3.5 border-t border-zinc-800 space-y-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {enabledSlots.map((slot) => {
                const selected = selectedAdvisorSlots.includes(slot.name);
                return (
                  <button
                    key={slot.id}
                    type="button"
                    onClick={() => toggleAdvisorSlot(slot.name)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition ${
                      selected
                        ? 'bg-violet-500 text-white border-violet-500'
                        : 'bg-zinc-950 text-zinc-400 border-zinc-800 hover:text-zinc-200'
                    }`}
                  >
                    {formatSlotLabel(slot.name)}
                  </button>
                );
              })}
            </div>

            <div className="bg-zinc-950/90 border border-zinc-800 rounded-xl p-3 space-y-2.5">
              {computedSlotTargets.map((target) => (
                <div
                  key={target.mealCategory}
                  className="flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-zinc-100 truncate">
                      {formatSlotLabel(target.mealCategory)}
                    </p>
                    <p className="text-[11px] text-zinc-400">
                      <strong className="text-violet-300">{target.targetCalories} kcal</strong> •{' '}
                      {mP}: {target.targetProtein}g • {mC}: {target.targetCarbs}g • {mF}:{' '}
                      {target.targetFat}g
                    </p>
                  </div>

                  {computedSlotTargets.length > 1 && (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => adjustSlotPercentage(target.mealCategory, -5)}
                        className="w-8 h-8 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-200 flex items-center justify-center active:scale-95 transition"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>

                      <span className="w-11 text-center text-xs font-extrabold text-violet-300">
                        {target.sharePct}%
                      </span>

                      <button
                        type="button"
                        onClick={() => adjustSlotPercentage(target.mealCategory, 5)}
                        className="w-8 h-8 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-200 flex items-center justify-center active:scale-95 transition"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={!hasFridgeItems}
                onClick={() => setAdvisorUseFridge(!advisorUseFridge)}
                className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border text-xs font-semibold transition ${
                  !hasFridgeItems
                    ? 'bg-zinc-950/50 border-zinc-800/60 text-zinc-600 cursor-not-allowed'
                    : advisorUseFridge
                    ? 'bg-sky-500/15 border-sky-500/40 text-sky-300'
                    : 'bg-zinc-950 border-zinc-800 text-zinc-400'
                }`}
              >
                <span className="flex items-center gap-1.5 truncate">
                  <Refrigerator className="w-4 h-4 shrink-0" />
                  <span className="truncate">
                    {isEn ? 'Fridge' : 'Lodówka'} {!hasFridgeItems ? t.noItemsHint : `(${fridgeCount})`}
                  </span>
                </span>
                {hasFridgeItems && advisorUseFridge && (
                  <Check className="w-4 h-4 text-sky-400 shrink-0" />
                )}
              </button>

              <button
                type="button"
                disabled={!hasSavedRecipes}
                onClick={() => setAdvisorUseRecipes(!advisorUseRecipes)}
                className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border text-xs font-semibold transition ${
                  !hasSavedRecipes
                    ? 'bg-zinc-950/50 border-zinc-800/60 text-zinc-600 cursor-not-allowed'
                    : advisorUseRecipes
                    ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                    : 'bg-zinc-950 border-zinc-800 text-zinc-400'
                }`}
              >
                <span className="flex items-center gap-1.5 truncate">
                  <BookOpen className="w-4 h-4 shrink-0" />
                  <span className="truncate">
                    {t.navRecipes} {!hasSavedRecipes ? t.noItemsHint : `(${savedRecipes.length})`}
                  </span>
                </span>
                {hasSavedRecipes && advisorUseRecipes && (
                  <Check className="w-4 h-4 text-amber-400 shrink-0" />
                )}
              </button>
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                maxLength={120}
                value={advisorNote}
                onChange={(e) => setAdvisorNote(e.target.value)}
                placeholder={t.preferencesPlaceholder}
                className="flex-1 min-w-0 bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:border-violet-500"
              />
              <button
                type="button"
                disabled={advisorLoading}
                onClick={handleGenerateSuggestions}
                className="inline-flex items-center justify-center gap-1.5 bg-violet-500 hover:bg-violet-400 disabled:opacity-50 text-white font-bold text-xs px-4 py-2.5 rounded-xl shrink-0 transition"
              >
                {advisorLoading ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>{t.generating}</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>{t.generate}</span>
                  </>
                )}
              </button>
            </div>

            {advisorSuggestions.length > 0 && (
              <div className="space-y-2.5 pt-1">
                {advisorSuggestions.map((sug, idx) => {
                  const alreadyLogged = isSuggestionCurrentlyLogged(sug);
                  const isLoggingNow = Boolean(loggingSuggestionIdx[idx]);

                  return (
                    <div
                      key={idx}
                      className="bg-zinc-950 border border-zinc-800 rounded-xl p-3 space-y-2 text-xs"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="text-[10px] uppercase tracking-wider font-bold text-violet-400">
                            {formatSlotLabel(sug.mealCategory)}
                          </span>
                          <h4 className="font-bold text-white text-sm mt-0.5">{sug.mealName}</h4>
                        </div>
                        <span className="text-xs font-bold text-emerald-400 shrink-0">
                          {sug.totalCalories} kcal
                        </span>
                      </div>

                      <p className="text-[11px] text-zinc-400">
                        {mP}: <strong className="text-zinc-200">{sug.totalProtein}g</strong> • {mC}:{' '}
                        <strong className="text-zinc-200">{sug.totalCarbs}g</strong> • {mF}:{' '}
                        <strong className="text-zinc-200">{sug.totalFat}g</strong>
                      </p>

                      <ul className="space-y-0.5 text-zinc-400 pl-3.5 list-disc">
                        {(sug.items ?? []).map((item, iIdx) => (
                          <li key={iIdx}>
                            {item.name} —{' '}
                            <strong className="text-zinc-200">{item.amountInGrams}g</strong> (
                            {item.calories} kcal)
                          </li>
                        ))}
                      </ul>

                      {sug.instructions && (
                        <p className="text-zinc-400 italic leading-relaxed border-t border-zinc-800/80 pt-1.5">
                          {sug.instructions}
                        </p>
                      )}

                      <div className="grid grid-cols-2 gap-2 pt-1">
                        <button
                          type="button"
                          disabled={alreadyLogged || isLoggingNow}
                          onClick={() => handleLogSuggestedMeal(sug, idx)}
                          className="flex items-center justify-center gap-1.5 bg-emerald-500 hover:bg-emerald-400 disabled:bg-emerald-950/70 disabled:text-emerald-400 text-zinc-950 font-bold py-2 rounded-lg transition"
                        >
                          <CalendarPlus className="w-3.5 h-3.5" />
                          {alreadyLogged
                            ? t.inMealPlan
                            : `${t.addToSlot}: ${formatSlotLabel(sug.mealCategory)}`}
                        </button>

                        <button
                          type="button"
                          disabled={savedSuggestionRecipeIdx[idx]}
                          onClick={() => handleSaveSuggestedAsRecipe(sug, idx)}
                          className="flex items-center justify-center gap-1.5 bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 disabled:text-amber-400 text-zinc-200 font-semibold py-2 rounded-lg transition"
                        >
                          <BookmarkPlus className="w-3.5 h-3.5 text-amber-400" />
                          {savedSuggestionRecipeIdx[idx] ? t.recipeSaved : t.saveRecipe}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {lastAiResult && (
        <div className="bg-violet-950/30 border border-violet-800/50 rounded-2xl p-3.5 space-y-2.5 overflow-hidden">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-violet-300 text-xs font-semibold min-w-0">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span className="truncate">
                {formatSlotLabel(lastAiResult.mealCategory)}: {lastAiResult.mealName}
              </span>
            </div>
            <button
              onClick={() => setLastAiResult(null)}
              className="text-xs text-zinc-400 hover:text-zinc-200 shrink-0"
            >
              ×
            </button>
          </div>

          {aiRecipeSavedMsg ? (
            <p className="text-xs text-amber-300 font-semibold">
              ✓ {t.recipeSaved} ({translateRecipeCategory(aiRecipeCategory)})
            </p>
          ) : !showSaveAiRecipe ? (
            <button
              type="button"
              onClick={() => setShowSaveAiRecipe(true)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-400 hover:underline"
            >
              <BookmarkPlus className="w-4 h-4" />
              {t.saveRecipe}
            </button>
          ) : (
            <form
              onSubmit={handleSaveAiAsRecipe}
              className="pt-2.5 border-t border-zinc-800 space-y-2.5"
            >
              <input
                type="text"
                maxLength={120}
                value={aiRecipeName}
                onChange={(e) => setAiRecipeName(e.target.value)}
                placeholder={t.dishNamePlaceholder}
                className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-1.5 text-xs text-white"
              />

              <div className="grid grid-cols-12 gap-2 items-end">
                <div className="col-span-6">
                  <select
                    value={aiRecipeCategory}
                    onChange={(e) => setAiRecipeCategory(e.target.value)}
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-2.5 py-1.5 text-xs text-white"
                  >
                    {RECIPE_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {translateRecipeCategory(cat)}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="col-span-3">
                  <input
                    type="number"
                    min={1}
                    max={99}
                    value={aiRecipeServings}
                    onChange={(e) =>
                      setAiRecipeServings(Math.min(99, Math.max(1, Number(e.target.value))))
                    }
                    className="no-spinner w-full bg-zinc-950 border border-zinc-800 rounded-xl px-2 py-1.5 text-xs text-center text-white"
                  />
                </div>

                <div className="col-span-3">
                  <button
                    type="submit"
                    className="w-full bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold text-xs py-1.5 rounded-xl"
                  >
                    OK
                  </button>
                </div>
              </div>
            </form>
          )}
        </div>
      )}

      {loading ? (
        <div className="text-center py-8 text-zinc-500 text-sm">...</div>
      ) : (
        <div className="space-y-3">
          {visibleCategories.map((category) => {
            const displayCategory = formatSlotLabel(category);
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
                <div className="p-3.5 flex items-center justify-between gap-2 bg-zinc-900">
                  <div className="min-w-0">
                    <h3 className="text-base font-bold text-white truncate">{displayCategory}</h3>
                    <p className="text-xs text-zinc-400 mt-0.5 truncate">
                      <span className="text-emerald-400 font-semibold">{calories} kcal</span> •{' '}
                      {mP}: {protein}g • {mC}: {carbs}g • {mF}: {fat}g
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => toggleEntryMode(category, 'ai')}
                      className={`h-9 px-2.5 rounded-xl font-bold text-xs flex items-center justify-center gap-1 transition ${
                        isAiOpen
                          ? 'bg-violet-500 text-white'
                          : 'bg-violet-500/15 hover:bg-violet-500/25 border border-violet-500/35 text-violet-300'
                      }`}
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>AI</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => toggleEntryMode(category, 'manual')}
                      className={`w-9 h-9 rounded-xl font-bold flex items-center justify-center transition ${
                        isManualOpen
                          ? 'bg-emerald-500 text-zinc-950'
                          : 'bg-zinc-800 hover:bg-zinc-700 text-zinc-100'
                      }`}
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {isAiOpen && (
                  <form
                    onSubmit={(e) => handleAiTableSubmit(e, category)}
                    className="p-3.5 bg-zinc-950/90 border-t border-zinc-800 space-y-2.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-violet-300">
                        AI → {displayCategory}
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
                      <div
                        key={idx}
                        className="bg-zinc-900/60 border border-zinc-800/80 rounded-xl p-2 space-y-1.5 sm:bg-transparent sm:border-0 sm:p-0 sm:space-y-0 sm:flex sm:items-center sm:gap-1.5"
                      >
                        <div className="flex items-center gap-1.5 sm:flex-1 sm:order-2">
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
                            placeholder={t.ingredientPlaceholder}
                            className="flex-1 min-w-0 bg-zinc-900 border border-zinc-800 rounded-xl px-2.5 py-2 text-xs text-zinc-100 focus:outline-none focus:border-violet-500"
                          />
                          {tableRows.length > 1 && (
                            <button
                              type="button"
                              onClick={() => {
                                setTableRows(tableRows.filter((_, i) => i !== idx));
                                setAiFormError(null);
                              }}
                              className="p-1.5 text-zinc-500 hover:text-red-400 shrink-0 sm:hidden"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5 sm:w-44 sm:shrink-0 sm:order-1">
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
                            className="no-spinner flex-1 min-w-0 bg-zinc-900 border border-zinc-800 rounded-xl px-2.5 py-2 text-xs text-center text-white focus:outline-none focus:border-violet-500"
                          />
                          <select
                            value={row.unit}
                            onChange={(e) => {
                              const copy = [...tableRows];
                              copy[idx].unit = e.target.value;
                              setTableRows(copy);
                            }}
                            className="w-28 sm:w-24 shrink-0 bg-zinc-900 border border-zinc-800 rounded-xl px-2 py-2 text-xs text-zinc-300"
                          >
                            {INGREDIENT_UNITS.map((u) => (
                              <option key={u} value={u}>
                                {translateUnit(u, isEn)}
                              </option>
                            ))}
                          </select>
                        </div>

                        {tableRows.length > 1 && (
                          <button
                            type="button"
                            onClick={() => {
                              setTableRows(tableRows.filter((_, i) => i !== idx));
                              setAiFormError(null);
                            }}
                            className="hidden sm:flex p-1 text-zinc-500 hover:text-red-400 shrink-0 sm:order-3"
                          >
                            <X className="w-4 h-4" />
                          </button>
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
                        className="text-xs font-semibold text-violet-300 hover:underline"
                      >
                        {t.addIngredient}
                      </button>

                      <button
                        type="submit"
                        disabled={aiLoading}
                        className="inline-flex items-center gap-1.5 bg-violet-500 hover:bg-violet-400 disabled:opacity-50 text-white font-bold text-xs px-4 py-2 rounded-xl"
                      >
                        {aiLoading ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            {t.calculating}
                          </>
                        ) : (
                          <>
                            <Sparkles className="w-3.5 h-3.5" />
                            {t.calculateAndSave}
                          </>
                        )}
                      </button>
                    </div>
                  </form>
                )}

                {isManualOpen && (
                  <form
                    onSubmit={(e) => handleManualSubmit(e, category)}
                    className="p-3.5 bg-zinc-950/90 border-t border-zinc-800 space-y-2.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-emerald-400">
                        {t.addManually} → {displayCategory}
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
                      maxLength={120}
                      value={manualForm.mealName}
                      onChange={(e) =>
                        setManualForm({ ...manualForm, mealName: e.target.value })
                      }
                      placeholder={t.dishNamePlaceholder}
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
                              totalCalories: Math.min(
                                99999,
                                Math.max(0, Number(e.target.value.slice(0, 6)))
                              ),
                            })
                          }
                          className="no-spinner w-full bg-zinc-900 border border-zinc-800 rounded-lg py-1.5 text-xs text-center text-white"
                        />
                      </div>
                      <div>
                        <span className="block text-[10px] text-zinc-500">{t.protein} (g)</span>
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
                              totalProtein: Math.min(
                                9999,
                                Math.max(0, Number(e.target.value.slice(0, 5)))
                              ),
                            })
                          }
                          className="no-spinner w-full bg-zinc-900 border border-zinc-800 rounded-lg py-1.5 text-xs text-center text-white"
                        />
                      </div>
                      <div>
                        <span className="block text-[10px] text-zinc-500">{t.carbs} (g)</span>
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
                              totalCarbs: Math.min(
                                9999,
                                Math.max(0, Number(e.target.value.slice(0, 5)))
                              ),
                            })
                          }
                          className="no-spinner w-full bg-zinc-900 border border-zinc-800 rounded-lg py-1.5 text-xs text-center text-white"
                        />
                      </div>
                      <div>
                        <span className="block text-[10px] text-zinc-500">{t.fat} (g)</span>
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
                              totalFat: Math.min(
                                9999,
                                Math.max(0, Number(e.target.value.slice(0, 5)))
                              ),
                            })
                          }
                          className="no-spinner w-full bg-zinc-900 border border-zinc-800 rounded-lg py-1.5 text-xs text-center text-white"
                        />
                      </div>
                    </div>

                    <div className="flex justify-end">
                      <button
                        type="submit"
                        className="bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-bold text-xs px-4 py-2 rounded-xl"
                      >
                        {t.saveIn} {displayCategory}
                      </button>
                    </div>
                  </form>
                )}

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
                            {meal.totalCalories} kcal • {mP}: {meal.totalProtein}g • {mC}:{' '}
                            {meal.totalCarbs}g • {mF}: {meal.totalFat}g
                          </p>
                        </div>
                        <button
                          onClick={() => handleDeleteMeal(meal.id)}
                          className="p-2 text-zinc-500 hover:text-red-400 rounded-lg shrink-0"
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

function MacroCompactCard({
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
    <div className="bg-zinc-950/70 border border-zinc-800/80 rounded-xl px-2.5 py-2 space-y-1">
      <div className="flex items-center justify-between text-[11px]">
        <span className="text-zinc-400">{label}</span>
        <span className="font-bold text-zinc-100">{current}g</span>
      </div>
      {target !== undefined && (
        <p className="text-[10px] text-zinc-500 text-right">/ {target}g</p>
      )}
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