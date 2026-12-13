import { useEffect, useMemo, useState } from 'react';
import {
  Plus,
  Trash2,
  Sparkles,
  Loader2,
  ChevronDown,
  ChevronUp,
  Pencil,
  FileText,
  Calculator,
  Users,
  Tag,
  ArrowUp,
  ArrowDown,
  SlidersHorizontal,
  FolderCog,
  Eye,
  EyeOff,
  FolderPlus,
} from 'lucide-react';
import { api } from '../services/api';
import { translations, useLanguage } from '../utils/i18n';
import { INGREDIENT_UNITS, translateUnit } from '../utils/units';
import type { MealSlotConfig } from './SettingsView';
import type { RecipeResponse } from '../types/api';

const DEFAULT_CATEGORIES = [
  'Śniadania',
  'Obiady',
  'Kolacje',
  'Wyroby słodkie',
  'Przekąski',
];

const STORAGE_KEYS = {
  RECIPE_ORDER: 'FittioMe_recipe_order',
  HIDDEN_CATEGORIES: 'FittioMe_hidden_recipe_categories',
  CUSTOM_CATEGORIES: 'FittioMe_custom_recipe_categories',
};

const MAX_INSTRUCTIONS_LENGTH = 6000;

interface DraftIngredient {
  name: string;
  sectionName: string;
  amount: number;
  unit: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
}

interface IngredientSectionGroup {
  id: string;
  title: string;
  items: DraftIngredient[];
}

interface RecipesTabProps {
  selectedDate: string;
  mealSlots: MealSlotConfig[];
  onMealLogged: () => void;
}

function createEmptyIngredient(sectionName = 'Składniki'): DraftIngredient {
  return {
    name: '',
    sectionName,
    amount: 100,
    unit: 'g',
    calories: 0,
    protein: 0,
    carbs: 0,
    fat: 0,
  };
}

function createSectionId(): string {
  return `sec_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

export function RecipesTab({ selectedDate, mealSlots, onMealLogged }: RecipesTabProps) {
  const [lang] = useLanguage();
  const isEn = lang === 'en';
  const t = translations[lang];

  const mP = isEn ? 'P' : 'B';
  const mC = isEn ? 'C' : 'W';
  const mF = isEn ? 'F' : 'T';

  const translateCategory = (cat: string) => {
    if (!isEn) return cat;
    const lower = cat.toLowerCase();
    if (lower === 'wszystkie') return 'All';
    if (lower === 'śniadania') return 'Breakfasts';
    if (lower === 'obiady') return 'Lunches';
    if (lower === 'kolacje') return 'Dinners';
    if (lower === 'wyroby słodkie') return 'Sweet treats';
    if (lower === 'przekąski') return 'Snacks';
    return cat;
  };

  const translateSlotName = (slot: MealSlotConfig) => {
    if (!isEn) return slot.name.charAt(0).toUpperCase() + slot.name.slice(1);
    const lower = slot.name.toLowerCase();
    if (slot.id === 'sniadanie' || lower === 'śniadanie') return 'Breakfast';
    if (slot.id === 'obiad' || lower === 'obiad') return 'Lunch';
    if (slot.id === 'kolacja' || lower === 'kolacja') return 'Dinner';
    if (slot.id === 'przekaska' || lower === 'przekąska') return 'Snack';
    return slot.name;
  };

  const [recipes, setRecipes] = useState<RecipeResponse[]>([]);
  const [recipeOrderIds, setRecipeOrderIds] = useState<number[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.RECIPE_ORDER);
      return saved ? (JSON.parse(saved) as number[]) : [];
    } catch {
      return [];
    }
  });

  const [hiddenCategories, setHiddenCategories] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.HIDDEN_CATEGORIES);
      return saved ? (JSON.parse(saved) as string[]) : [];
    } catch {
      return [];
    }
  });

  const [customCategories, setCustomCategories] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.CUSTOM_CATEGORIES);
      return saved ? (JSON.parse(saved) as string[]) : [];
    } catch {
      return [];
    }
  });

  const [activeCategory, setActiveCategory] = useState<string>('Wszystkie');
  const [showManageCategories, setShowManageCategories] = useState(false);
  const [manageOrderMode, setManageOrderMode] = useState(false);
  const [expandedRecipeIds, setExpandedRecipeIds] = useState<Record<number, boolean>>({});

  const [showNewCategoryInput, setShowNewCategoryInput] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');

  const [loading, setLoading] = useState(true);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [editingRecipeId, setEditingRecipeId] = useState<number | null>(null);
  const [estimatingIngredients, setEstimatingIngredients] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [showCategoryBox, setShowCategoryBox] = useState(false);
  const [showDescriptionBox, setShowDescriptionBox] = useState(false);
  const [showServingsBox, setShowServingsBox] = useState(false);
  const [showManualMacroBox, setShowManualMacroBox] = useState(false);

  const [name, setName] = useState('');
  const [category, setCategory] = useState('Obiady');
  const [servings, setServings] = useState(1);
  const [instructions, setInstructions] = useState('');
  const [sections, setSections] = useState<IngredientSectionGroup[]>([
    {
      id: createSectionId(),
      title: '',
      items: [createEmptyIngredient('Składniki')],
    },
  ]);

  const [loggingRecipeId, setLoggingRecipeId] = useState<number | null>(null);
  const [targetSlot, setTargetSlot] = useState<string>('Obiad');
  const [logMode, setLogMode] = useState<'portions' | 'grams'>('portions');
  const [targetPortions, setTargetPortions] = useState<number>(1);
  const [targetPlateGrams, setTargetPlateGrams] = useState<number>(250);

  const enabledSlots = useMemo(() => mealSlots.filter((s) => s.enabled), [mealSlots]);

  const allDefinedCategories = useMemo(() => {
    const fromRecipes = recipes.map((r) => r.category).filter(Boolean);
    return Array.from(new Set([...DEFAULT_CATEGORIES, ...customCategories, ...fromRecipes]));
  }, [recipes, customCategories]);

  const visibleCategories = useMemo(() => {
    const hiddenLower = new Set(hiddenCategories.map((c) => c.toLowerCase()));
    return allDefinedCategories.filter((c) => !hiddenLower.has(c.toLowerCase()));
  }, [allDefinedCategories, hiddenCategories]);

  const saveHiddenCategories = (next: string[]) => {
    setHiddenCategories(next);
    localStorage.setItem(STORAGE_KEYS.HIDDEN_CATEGORIES, JSON.stringify(next));
    if (
      activeCategory !== 'Wszystkie' &&
      next.some((c) => c.toLowerCase() === activeCategory.toLowerCase())
    ) {
      setActiveCategory('Wszystkie');
    }
  };

  const saveCustomCategories = (next: string[]) => {
    setCustomCategories(next);
    localStorage.setItem(STORAGE_KEYS.CUSTOM_CATEGORIES, JSON.stringify(next));
  };

  const toggleCategoryVisibility = (cat: string) => {
    const exists = hiddenCategories.some((c) => c.toLowerCase() === cat.toLowerCase());
    if (exists) {
      saveHiddenCategories(
        hiddenCategories.filter((c) => c.toLowerCase() !== cat.toLowerCase())
      );
    } else {
      saveHiddenCategories([...hiddenCategories, cat]);
    }
  };

  const removeCustomCategory = (cat: string) => {
    saveCustomCategories(
      customCategories.filter((c) => c.toLowerCase() !== cat.toLowerCase())
    );
    saveHiddenCategories(
      hiddenCategories.filter((c) => c.toLowerCase() !== cat.toLowerCase())
    );
    if (activeCategory.toLowerCase() === cat.toLowerCase()) {
      setActiveCategory('Wszystkie');
    }
  };

  const loadRecipes = async () => {
    try {
      setLoading(true);
      const data = await api.getRecipes();
      setRecipes(data);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isEn
          ? 'Failed to fetch recipes.'
          : 'Nie udało się pobrać przepisów.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRecipes();
  }, []);

  const orderedRecipes = useMemo(() => {
    if (recipeOrderIds.length === 0) return recipes;
    const indexMap = new Map<number, number>();
    recipeOrderIds.forEach((id, idx) => indexMap.set(id, idx));
    return [...recipes].sort((a, b) => {
      const idxA = indexMap.has(a.id) ? indexMap.get(a.id)! : Number.MAX_SAFE_INTEGER;
      const idxB = indexMap.has(b.id) ? indexMap.get(b.id)! : Number.MAX_SAFE_INTEGER;
      return idxA - idxB;
    });
  }, [recipes, recipeOrderIds]);

  const filteredRecipes = useMemo(() => {
    if (activeCategory === 'Wszystkie') return orderedRecipes;
    return orderedRecipes.filter(
      (r) => r.category.toLowerCase() === activeCategory.toLowerCase()
    );
  }, [orderedRecipes, activeCategory]);

  const moveRecipe = (recipeId: number, direction: -1 | 1) => {
    const currentFullOrder = orderedRecipes.map((r) => r.id);
    const visibleIds = filteredRecipes.map((r) => r.id);
    const visIdx = visibleIds.indexOf(recipeId);
    const targetVisIdx = visIdx + direction;
    if (visIdx === -1 || targetVisIdx < 0 || targetVisIdx >= visibleIds.length) return;

    const targetRecipeId = visibleIds[targetVisIdx];
    const fullIdxA = currentFullOrder.indexOf(recipeId);
    const fullIdxB = currentFullOrder.indexOf(targetRecipeId);
    if (fullIdxA === -1 || fullIdxB === -1) return;

    const updatedOrder = [...currentFullOrder];
    [updatedOrder[fullIdxA], updatedOrder[fullIdxB]] = [
      updatedOrder[fullIdxB],
      updatedOrder[fullIdxA],
    ];
    setRecipeOrderIds(updatedOrder);
    localStorage.setItem(STORAGE_KEYS.RECIPE_ORDER, JSON.stringify(updatedOrder));
  };

  const liveTotals = useMemo(() => {
    const allItems = sections.flatMap((sec) => sec.items);
    const kcal = allItems.reduce((s, i) => s + (Number(i.calories) || 0), 0);
    const p = allItems.reduce((s, i) => s + (Number(i.protein) || 0), 0);
    const c = allItems.reduce((s, i) => s + (Number(i.carbs) || 0), 0);
    const f = allItems.reduce((s, i) => s + (Number(i.fat) || 0), 0);
    const div = Math.max(1, servings);
    return {
      perServingKcal: Math.round(kcal / div),
      perServingP: Math.round((p / div) * 10) / 10,
      perServingC: Math.round((c / div) * 10) / 10,
      perServingF: Math.round((f / div) * 10) / 10,
    };
  }, [sections, servings]);

  const resetForm = () => {
    setEditingRecipeId(null);
    setName('');
    setCategory(
      activeCategory !== 'Wszystkie'
        ? activeCategory
        : visibleCategories[0] ?? 'Obiady'
    );
    setServings(1);
    setInstructions('');
    setSections([
      {
        id: createSectionId(),
        title: '',
        items: [createEmptyIngredient('Składniki')],
      },
    ]);
    setShowCategoryBox(false);
    setShowDescriptionBox(false);
    setShowServingsBox(false);
    setShowManualMacroBox(false);
    setShowNewCategoryInput(false);
  };

  const handleOpenNewForm = () => {
    if (showCreateForm && editingRecipeId === null) {
      setShowCreateForm(false);
      return;
    }
    resetForm();
    setShowCreateForm(true);
  };

  const handleStartEdit = (recipe: RecipeResponse) => {
    setEditingRecipeId(recipe.id);
    setName(recipe.name);
    setCategory(recipe.category || visibleCategories[0] || 'Obiady');
    setServings(Math.max(1, recipe.servings || 1));
    setInstructions(recipe.instructions ?? '');

    if (recipe.ingredients.length > 0) {
      const groupedMap = new Map<string, DraftIngredient[]>();
      recipe.ingredients.forEach((i) => {
        const rawSec = (i.sectionName ?? '').trim();
        const key =
          rawSec && rawSec.toLowerCase() !== 'składniki' && rawSec.toLowerCase() !== 'ingredients'
            ? rawSec
            : '';
        if (!groupedMap.has(key)) {
          groupedMap.set(key, []);
        }
        groupedMap.get(key)!.push({
          name: i.name,
          sectionName: key || 'Składniki',
          amount: i.amountInGrams,
          unit: 'g',
          calories: i.calories,
          protein: i.protein,
          carbs: i.carbs,
          fat: i.fat,
        });
      });

      const rebuiltSections: IngredientSectionGroup[] = Array.from(groupedMap.entries()).map(
        ([secTitle, items]) => ({
          id: createSectionId(),
          title: secTitle,
          items,
        })
      );
      setSections(rebuiltSections);
    } else {
      setSections([
        {
          id: createSectionId(),
          title: '',
          items: [createEmptyIngredient('Składniki')],
        },
      ]);
    }

    setShowCategoryBox(false);
    setShowDescriptionBox(Boolean(recipe.instructions));
    setShowServingsBox((recipe.servings || 1) > 1);
    setShowManualMacroBox(false);
    setShowCreateForm(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleAddCustomCategory = () => {
    const trimmed = newCategoryName.trim().slice(0, 30);
    if (!trimmed) return;
    const next = Array.from(new Set([...customCategories, trimmed]));
    saveCustomCategories(next);
    setCategory(trimmed);
    setNewCategoryName('');
    setShowNewCategoryInput(false);
  };

  const handleEstimateIngredientsWithAi = async () => {
    const filled = sections.flatMap((s) => s.items).filter((i) => i.name.trim().length > 0);
    if (filled.length === 0) {
      setError(
        isEn
          ? 'Enter ingredient names and amounts first.'
          : 'Wpisz najpierw nazwy i ilość składników.'
      );
      return;
    }

    try {
      setEstimatingIngredients(true);
      setError(null);
      const query = filled
        .map((i) => `${i.amount} ${i.unit} ${i.name.trim()}`)
        .join(', ');
      const estimated = await api.estimateMealOnly(query);

      if (estimated.items && estimated.items.length > 0) {
        let aiIdx = 0;
        const updatedSections = sections.map((sec) => ({
          ...sec,
          items: sec.items.map((item) => {
            if (item.name.trim().length > 0 && aiIdx < estimated.items.length) {
              const est = estimated.items[aiIdx++];
              return {
                ...item,
                calories: est.calories,
                protein: est.protein,
                carbs: est.carbs,
                fat: est.fat,
              };
            }
            return item;
          }),
        }));
        setSections(updatedSections);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isEn
          ? 'Failed to estimate macros with AI.'
          : 'Nie udało się wyliczyć makro przez AI.'
      );
    } finally {
      setEstimatingIngredients(false);
    }
  };

  const handleSaveRecipe = async (e: React.FormEvent) => {
    e.preventDefault();

    const flattenedValid = sections.flatMap((sec) => {
      const resolvedSectionName =
        sec.title.trim().slice(0, 50) || (isEn ? 'Ingredients' : 'Składniki');
      return sec.items
        .filter((i) => i.name.trim().length > 0)
        .map((i) => ({
          ...i,
          sectionName: resolvedSectionName,
        }));
    });

    if (!name.trim() || flattenedValid.length === 0) {
      setError(
        isEn
          ? 'Enter a recipe name and at least one ingredient.'
          : 'Podaj nazwę przepisu oraz co najmniej jeden składnik.'
      );
      return;
    }

    const payload = {
      name: name.trim().slice(0, 120),
      category: category.trim() || visibleCategories[0] || 'Obiady',
      servings: Math.min(Math.max(1, servings || 1), 99),
      instructions: instructions.trim().slice(0, MAX_INSTRUCTIONS_LENGTH) || undefined,
      ingredients: flattenedValid.map((i) => ({
        name:
          i.unit !== 'g'
            ? `${i.name.trim()} (${i.amount} ${i.unit})`.slice(0, 60)
            : i.name.trim().slice(0, 60),
        amountInGrams: i.amount,
        calories: i.calories,
        protein: i.protein,
        carbs: i.carbs,
        fat: i.fat,
        sectionName: i.sectionName,
      })),
    };

    try {
      setError(null);
      if (editingRecipeId !== null) {
        await api.updateRecipe(editingRecipeId, payload);
      } else {
        await api.createRecipe(payload);
      }

      resetForm();
      setShowCreateForm(false);
      await loadRecipes();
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

  const openLogBox = (recipe: RecipeResponse) => {
    if (loggingRecipeId === recipe.id) {
      setLoggingRecipeId(null);
      return;
    }
    const lowerCat = recipe.category.toLowerCase();
    const guessedSlot =
      enabledSlots.find((s) => lowerCat.includes(s.name.toLowerCase().slice(0, 4)))?.name ??
      enabledSlots[0]?.name ??
      'Obiad';

    const totalGrams = recipe.ingredients.reduce((s, i) => s + i.amountInGrams, 0);
    setLoggingRecipeId(recipe.id);
    setTargetSlot(guessedSlot);
    setLogMode('portions');
    setTargetPortions(1);
    setTargetPlateGrams(
      totalGrams > 0 ? Math.round(totalGrams / Math.max(1, recipe.servings)) : 250
    );
  };

  const handleConfirmLogRecipe = async (recipe: RecipeResponse) => {
    try {
      await api.logMealFromRecipeCustom(recipe.id, {
        servingsConsumed: logMode === 'portions' ? targetPortions : undefined,
        weightOnPlateGrams: logMode === 'grams' ? targetPlateGrams : undefined,
        date: `${selectedDate}T12:00:00Z`,
        mealCategory: targetSlot,
      });
      setLoggingRecipeId(null);
      onMealLogged();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isEn
          ? 'Failed to add recipe to meal plan.'
          : 'Nie udało się dodać przepisu do dnia.'
      );
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await api.deleteRecipe(id);
      await loadRecipes();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isEn
          ? 'Failed to delete recipe.'
          : 'Nie udało się usunąć przepisu.'
      );
    }
  };

  return (
    <div className="space-y-4">
      {/* Nagłówek i przyciski akcji */}
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-lg font-bold text-white">{t.recipesTitle}</h2>

        <div className="flex items-center gap-1.5">
          {recipes.length > 1 && (
            <button
              type="button"
              onClick={() => setManageOrderMode(!manageOrderMode)}
              className={`inline-flex items-center gap-1 px-2.5 py-2 rounded-xl text-xs font-semibold transition ${
                manageOrderMode
                  ? 'bg-amber-500 text-zinc-950'
                  : 'bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-300'
              }`}
              title={isEn ? 'Reorder recipes' : 'Zmień kolejność przepisów'}
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-amber-400" />
              <span className="hidden sm:inline">{manageOrderMode ? t.doneBtn : t.orderBtn}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowManageCategories(!showManageCategories)}
            className={`inline-flex items-center gap-1 px-2.5 py-2 rounded-xl text-xs font-semibold transition ${
              showManageCategories
                ? 'bg-amber-500 text-zinc-950'
                : 'bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-300'
            }`}
            title={isEn ? 'Manage categories' : 'Zarządzaj kategoriami'}
          >
            <FolderCog className="w-3.5 h-3.5 text-amber-400" />
            <span className="hidden sm:inline">
              {isEn ? 'Categories' : 'Kategorie'}
            </span>
          </button>

          <button
            onClick={handleOpenNewForm}
            className="inline-flex items-center gap-1.5 bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold text-xs px-3.5 py-2 rounded-xl transition"
          >
            <Plus className="w-4 h-4" />
            {t.newRecipe}
          </button>
        </div>
      </div>

      {/* Pasek filtrów kategorii */}
      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {['Wszystkie', ...visibleCategories].map((cat) => (
          <button
            key={cat}
            onClick={() => setActiveCategory(cat)}
            className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition ${
              activeCategory === cat
                ? 'bg-amber-500 text-zinc-950'
                : 'bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-zinc-200'
            }`}
          >
            {translateCategory(cat)}
          </button>
        ))}
      </div>

      {/* PANEL ZARZĄDZANIA KATEGORIAMI */}
      {showManageCategories && (
        <div className="bg-zinc-900 border border-amber-500/30 rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold text-amber-400 uppercase tracking-wider">
              {isEn ? 'Manage recipe categories' : 'Zarządzaj kategoriami przepisów'}
            </h3>
            <button
              type="button"
              onClick={() => setShowManageCategories(false)}
              className="text-xs text-zinc-400 hover:text-white"
            >
              {t.doneBtn}
            </button>
          </div>

          <p className="text-[11px] text-zinc-400">
            {isEn
              ? 'Hide categories you do not use (e.g. Sweet treats or Breakfasts) or add your own.'
              : 'Ukryj kategorie, których nie używasz (np. Wyroby słodkie lub Śniadania), albo dodaj własne.'}
          </p>

          <div className="flex flex-wrap gap-1.5">
            {allDefinedCategories.map((cat) => {
              const isHidden = hiddenCategories.some(
                (h) => h.toLowerCase() === cat.toLowerCase()
              );
              const isCustom = customCategories.some(
                (c) => c.toLowerCase() === cat.toLowerCase()
              );

              return (
                <div
                  key={cat}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-semibold border transition ${
                    isHidden
                      ? 'bg-zinc-950/60 border-zinc-800/60 text-zinc-500 line-through'
                      : 'bg-zinc-950 border-zinc-800 text-zinc-200'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => toggleCategoryVisibility(cat)}
                    className="inline-flex items-center gap-1.5"
                    title={
                      isHidden
                        ? isEn
                          ? 'Show category'
                          : 'Pokaż kategorię'
                        : isEn
                        ? 'Hide category'
                        : 'Ukryj kategorię'
                    }
                  >
                    {isHidden ? (
                      <EyeOff className="w-3.5 h-3.5 text-zinc-500" />
                    ) : (
                      <Eye className="w-3.5 h-3.5 text-amber-400" />
                    )}
                    <span>{translateCategory(cat)}</span>
                  </button>

                  {isCustom && (
                    <button
                      type="button"
                      onClick={() => removeCustomCategory(cat)}
                      className="text-zinc-500 hover:text-red-400 ml-0.5"
                      title={isEn ? 'Delete custom category' : 'Usuń własną kategorię'}
                    >
                      ×
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          <div className="flex gap-2 pt-1">
            <input
              type="text"
              maxLength={30}
              value={newCategoryName}
              onChange={(e) => setNewCategoryName(e.target.value)}
              placeholder={isEn ? 'New category name...' : 'Nazwa nowej kategorii...'}
              className="flex-1 bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-1.5 text-xs text-white focus:outline-none focus:border-amber-500"
            />
            <button
              type="button"
              onClick={handleAddCustomCategory}
              disabled={!newCategoryName.trim()}
              className="bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-zinc-950 font-bold text-xs px-3.5 py-1.5 rounded-xl"
            >
              {isEn ? 'Add' : 'Dodaj'}
            </button>
          </div>
        </div>
      )}

      {error && (
        <div className="bg-red-950/60 border border-red-800 text-red-200 text-xs rounded-2xl p-3">
          {error}
        </div>
      )}

      {/* FORMULARZ TWORZENIA / EDYCJI PRZEPISU */}
      {showCreateForm && (
        <form
          onSubmit={handleSaveRecipe}
          className="bg-zinc-900 border border-amber-500/30 rounded-2xl p-4 space-y-3"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-amber-400">
              {editingRecipeId !== null ? t.editRecipe : t.newRecipe}
            </h3>
            <button
              type="button"
              onClick={() => {
                resetForm();
                setShowCreateForm(false);
              }}
              className="text-xs text-zinc-400 hover:text-white"
            >
              {t.cancel}
            </button>
          </div>

          <input
            type="text"
            maxLength={120}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t.dishNamePlaceholder}
            className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-500"
          />

          <div className="grid grid-cols-4 gap-1.5">
            <button
              type="button"
              onClick={() => setShowCategoryBox(!showCategoryBox)}
              className={`flex items-center justify-center gap-1 py-1.5 px-1 rounded-lg text-[11px] font-semibold border transition truncate ${
                showCategoryBox
                  ? 'bg-amber-500/20 border-amber-500/50 text-amber-300'
                  : 'bg-zinc-950 border-zinc-800 text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Tag className="w-3 h-3 shrink-0" />
              <span className="truncate">{t.categoryBtn}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowDescriptionBox(!showDescriptionBox)}
              className={`flex items-center justify-center gap-1 py-1.5 px-1 rounded-lg text-[11px] font-semibold border transition truncate ${
                showDescriptionBox
                  ? 'bg-amber-500/20 border-amber-500/50 text-amber-300'
                  : 'bg-zinc-950 border-zinc-800 text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <FileText className="w-3 h-3 shrink-0" />
              <span className="truncate">{t.descriptionBtn}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowServingsBox(!showServingsBox)}
              className={`flex items-center justify-center gap-1 py-1.5 px-1 rounded-lg text-[11px] font-semibold border transition truncate ${
                showServingsBox
                  ? 'bg-amber-500/20 border-amber-500/50 text-amber-300'
                  : 'bg-zinc-950 border-zinc-800 text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Users className="w-3 h-3 shrink-0" />
              <span className="truncate">{t.portionsBtn}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowManualMacroBox(!showManualMacroBox)}
              className={`flex items-center justify-center gap-1 py-1.5 px-1 rounded-lg text-[11px] font-semibold border transition truncate ${
                showManualMacroBox
                  ? 'bg-amber-500/20 border-amber-500/50 text-amber-300'
                  : 'bg-zinc-950 border-zinc-800 text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Calculator className="w-3 h-3 shrink-0" />
              <span className="truncate">{isEn ? 'Macro' : 'Makro'}</span>
            </button>
          </div>

          {showCategoryBox && (
            <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-2.5 flex flex-wrap gap-1.5">
              {visibleCategories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition ${
                    category === cat
                      ? 'bg-amber-500 text-zinc-950 border-amber-500'
                      : 'bg-zinc-900 text-zinc-400 border-zinc-800 hover:text-zinc-200'
                  }`}
                >
                  {translateCategory(cat)}
                </button>
              ))}

              {showNewCategoryInput ? (
                <div className="flex items-center gap-1">
                  <input
                    type="text"
                    maxLength={30}
                    value={newCategoryName}
                    onChange={(e) => setNewCategoryName(e.target.value)}
                    placeholder="..."
                    className="w-24 bg-zinc-900 border border-zinc-800 rounded-lg px-2 py-1 text-[11px] text-white"
                  />
                  <button
                    type="button"
                    onClick={handleAddCustomCategory}
                    className="px-2 py-1 bg-amber-500 text-zinc-950 font-bold text-[11px] rounded-lg"
                  >
                    OK
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowNewCategoryInput(true)}
                  className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-zinc-900 border border-dashed border-zinc-700 text-zinc-400 hover:text-amber-400"
                >
                  {t.customCategory}
                </button>
              )}
            </div>
          )}

          {showDescriptionBox && (
            <div className="space-y-1">
              <textarea
                rows={5}
                maxLength={MAX_INSTRUCTIONS_LENGTH}
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                placeholder={t.instructionsPlaceholder}
                className="w-full bg-zinc-950 border border-zinc-800 rounded-xl p-2.5 text-xs text-white leading-relaxed resize-y break-words focus:outline-none focus:border-amber-500"
              />
              <div className="flex justify-end text-[10px] text-zinc-500">
                {instructions.length} / {MAX_INSTRUCTIONS_LENGTH}
              </div>
            </div>
          )}

          {showServingsBox && (
            <div className="flex items-center justify-between bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2">
              <span className="text-xs text-zinc-300">{t.servingsCountLabel}</span>
              <input
                type="number"
                min={1}
                max={99}
                value={servings}
                onChange={(e) => setServings(Math.min(99, Math.max(1, Number(e.target.value))))}
                className="no-spinner w-16 bg-zinc-900 border border-zinc-800 rounded-lg px-2 py-1 text-xs text-center text-white"
              />
            </div>
          )}

          {/* SKŁADNIKI Z PODZIAŁEM NA SEKCJE */}
          <div className="space-y-3 pt-1">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-zinc-300">{t.ingredientsLabel}</span>
              <button
                type="button"
                onClick={() =>
                  setSections((prev) => [
                    ...prev,
                    {
                      id: createSectionId(),
                      title: '',
                      items: [createEmptyIngredient('')],
                    },
                  ])
                }
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-400 hover:text-amber-300 bg-amber-500/10 border border-amber-500/30 px-2.5 py-1 rounded-lg transition"
              >
                <FolderPlus className="w-3.5 h-3.5" />
                <span>{isEn ? '+ Ingredient group' : '+ Sekcja składników'}</span>
              </button>
            </div>

            {sections.map((section, secIdx) => {
              const showSectionHeader = sections.length > 1 || section.title.trim().length > 0;

              return (
                <div
                  key={section.id}
                  className={
                    showSectionHeader
                      ? 'bg-zinc-950/60 border border-zinc-800/90 rounded-xl p-2.5 space-y-2'
                      : 'space-y-2'
                  }
                >
                  {showSectionHeader && (
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        maxLength={50}
                        value={section.title}
                        onChange={(e) => {
                          const val = e.target.value;
                          setSections((prev) =>
                            prev.map((s, idx) =>
                              idx === secIdx ? { ...s, title: val } : s
                            )
                          );
                        }}
                        placeholder={
                          isEn
                            ? `Group #${secIdx + 1} (e.g. Meat, Bechamel sauce, Extras)...`
                            : `Nazwa sekcji #${secIdx + 1} (np. Mięso, Sos beszamelowy, Dodatki)...`
                        }
                        className="flex-1 min-w-0 bg-zinc-900 border border-amber-500/30 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-amber-300 placeholder:text-zinc-500 focus:outline-none focus:border-amber-500"
                      />
                      {sections.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setSections((prev) => prev.filter((_, idx) => idx !== secIdx))
                          }
                          className="p-1.5 text-zinc-500 hover:text-red-400 shrink-0"
                          title={isEn ? 'Remove group' : 'Usuń sekcję'}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  )}

                  {section.items.map((ing, itemIdx) => (
                    <div key={itemIdx} className="space-y-1.5">
                      <div className="bg-zinc-950/60 border border-zinc-800/80 rounded-xl p-2 space-y-1.5 sm:bg-transparent sm:border-0 sm:p-0 sm:space-y-0 sm:flex sm:items-center sm:gap-1.5">
                        <div className="flex items-center gap-1.5 sm:flex-1 sm:order-2">
                          <input
                            type="text"
                            maxLength={60}
                            value={ing.name}
                            onChange={(e) => {
                              const val = e.target.value;
                              setSections((prev) =>
                                prev.map((s, sI) =>
                                  sI === secIdx
                                    ? {
                                        ...s,
                                        items: s.items.map((it, iI) =>
                                          iI === itemIdx ? { ...it, name: val } : it
                                        ),
                                      }
                                    : s
                                )
                              );
                            }}
                            placeholder={t.ingredientPlaceholder}
                            className="flex-1 min-w-0 bg-zinc-950 border border-zinc-800 rounded-xl px-2.5 py-2 text-xs text-white focus:outline-none focus:border-amber-500"
                          />
                          {(section.items.length > 1 || sections.length > 1) && (
                            <button
                              type="button"
                              onClick={() =>
                                setSections((prev) =>
                                  prev
                                    .map((s, sI) =>
                                      sI === secIdx
                                        ? {
                                            ...s,
                                            items: s.items.filter((_, iI) => iI !== itemIdx),
                                          }
                                        : s
                                    )
                                    .filter((s) => s.items.length > 0)
                                )
                              }
                              className="p-1.5 text-zinc-500 hover:text-red-400 shrink-0 sm:hidden"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5 sm:w-44 sm:shrink-0 sm:order-1">
                          <input
                            type="number"
                            min={0}
                            max={99999}
                            step="any"
                            value={ing.amount}
                            onChange={(e) => {
                              const val = Math.min(99999, Math.max(0, Number(e.target.value)));
                              setSections((prev) =>
                                prev.map((s, sI) =>
                                  sI === secIdx
                                    ? {
                                        ...s,
                                        items: s.items.map((it, iI) =>
                                          iI === itemIdx ? { ...it, amount: val } : it
                                        ),
                                      }
                                    : s
                                )
                              );
                            }}
                            className="no-spinner flex-1 min-w-0 bg-zinc-950 border border-zinc-800 rounded-xl px-2 py-2 text-xs text-center text-white focus:outline-none focus:border-amber-500"
                          />
                          <select
                            value={ing.unit}
                            onChange={(e) => {
                              const val = e.target.value;
                              setSections((prev) =>
                                prev.map((s, sI) =>
                                  sI === secIdx
                                    ? {
                                        ...s,
                                        items: s.items.map((it, iI) =>
                                          iI === itemIdx ? { ...it, unit: val } : it
                                        ),
                                      }
                                    : s
                                )
                              );
                            }}
                            className="w-28 sm:w-24 shrink-0 bg-zinc-950 border border-zinc-800 rounded-xl px-2 py-2 text-xs text-zinc-300"
                          >
                            {INGREDIENT_UNITS.map((u) => (
                              <option key={u} value={u}>
                                {translateUnit(u, isEn)}
                              </option>
                            ))}
                          </select>
                        </div>

                        {(section.items.length > 1 || sections.length > 1) && (
                          <button
                            type="button"
                            onClick={() =>
                              setSections((prev) =>
                                prev
                                  .map((s, sI) =>
                                    sI === secIdx
                                      ? {
                                          ...s,
                                          items: s.items.filter((_, iI) => iI !== itemIdx),
                                        }
                                      : s
                                  )
                                  .filter((s) => s.items.length > 0)
                              )
                            }
                            className="hidden sm:flex p-1.5 text-zinc-500 hover:text-red-400 shrink-0 sm:order-3"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>

                      {ing.calories > 0 && !showManualMacroBox && (
                        <p className="text-[10px] text-zinc-400 pl-1">
                          <span className="text-amber-400 font-semibold">{ing.calories} kcal</span>{' '}
                          • {mP}: {ing.protein}g • {mC}: {ing.carbs}g • {mF}: {ing.fat}g
                        </p>
                      )}

                      {showManualMacroBox && (
                        <div className="grid grid-cols-4 gap-1.5 bg-zinc-950 border border-zinc-800/80 rounded-xl p-2 text-center">
                          <div>
                            <span className="block text-[9px] text-zinc-500">Kcal</span>
                            <input
                              type="number"
                              step="any"
                              value={ing.calories}
                              onChange={(e) => {
                                const val = Number(e.target.value);
                                setSections((prev) =>
                                  prev.map((s, sI) =>
                                    sI === secIdx
                                      ? {
                                          ...s,
                                          items: s.items.map((it, iI) =>
                                            iI === itemIdx ? { ...it, calories: val } : it
                                          ),
                                        }
                                      : s
                                  )
                                );
                              }}
                              className="no-spinner w-full bg-zinc-900 border border-zinc-800 rounded-lg py-1 text-xs text-center text-white"
                            />
                          </div>
                          <div>
                            <span className="block text-[9px] text-zinc-500">{mP} (g)</span>
                            <input
                              type="number"
                              step="any"
                              value={ing.protein}
                              onChange={(e) => {
                                const val = Number(e.target.value);
                                setSections((prev) =>
                                  prev.map((s, sI) =>
                                    sI === secIdx
                                      ? {
                                          ...s,
                                          items: s.items.map((it, iI) =>
                                            iI === itemIdx ? { ...it, protein: val } : it
                                          ),
                                        }
                                      : s
                                  )
                                );
                              }}
                              className="no-spinner w-full bg-zinc-900 border border-zinc-800 rounded-lg py-1 text-xs text-center text-white"
                            />
                          </div>
                          <div>
                            <span className="block text-[9px] text-zinc-500">{mC} (g)</span>
                            <input
                              type="number"
                              step="any"
                              value={ing.carbs}
                              onChange={(e) => {
                                const val = Number(e.target.value);
                                setSections((prev) =>
                                  prev.map((s, sI) =>
                                    sI === secIdx
                                      ? {
                                          ...s,
                                          items: s.items.map((it, iI) =>
                                            iI === itemIdx ? { ...it, carbs: val } : it
                                          ),
                                        }
                                      : s
                                  )
                                );
                              }}
                              className="no-spinner w-full bg-zinc-900 border border-zinc-800 rounded-lg py-1 text-xs text-center text-white"
                            />
                          </div>
                          <div>
                            <span className="block text-[9px] text-zinc-500">{mF} (g)</span>
                            <input
                              type="number"
                              step="any"
                              value={ing.fat}
                              onChange={(e) => {
                                const val = Number(e.target.value);
                                setSections((prev) =>
                                  prev.map((s, sI) =>
                                    sI === secIdx
                                      ? {
                                          ...s,
                                          items: s.items.map((it, iI) =>
                                            iI === itemIdx ? { ...it, fat: val } : it
                                          ),
                                        }
                                      : s
                                  )
                                );
                              }}
                              className="no-spinner w-full bg-zinc-900 border border-zinc-800 rounded-lg py-1 text-xs text-center text-white"
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  ))}

                  <button
                    type="button"
                    onClick={() =>
                      setSections((prev) =>
                        prev.map((s, idx) =>
                          idx === secIdx
                            ? {
                                ...s,
                                items: [...s.items, createEmptyIngredient(s.title || 'Składniki')],
                              }
                            : s
                        )
                      )
                    }
                    className="text-xs font-semibold text-amber-400 hover:underline"
                  >
                    {t.addIngredient}
                  </button>
                </div>
              );
            })}
          </div>

          <div className="pt-2 border-t border-zinc-800 text-left text-xs text-zinc-400">
            {t.portionSummaryLabel}{' '}
            <strong className="text-amber-400">{liveTotals.perServingKcal} kcal</strong> • {mP}:{' '}
            <strong className="text-zinc-200">{liveTotals.perServingP}g</strong> • {mC}:{' '}
            <strong className="text-zinc-200">{liveTotals.perServingC}g</strong> • {mF}:{' '}
            <strong className="text-zinc-200">{liveTotals.perServingF}g</strong>
          </div>

          <div className="grid grid-cols-12 gap-2">
            <button
              type="button"
              disabled={estimatingIngredients}
              onClick={handleEstimateIngredientsWithAi}
              className="col-span-4 flex items-center justify-center gap-1 bg-violet-500/15 hover:bg-violet-500/25 border border-violet-500/35 text-violet-300 font-bold text-xs py-2.5 px-2 rounded-xl whitespace-nowrap transition"
            >
              {estimatingIngredients ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
              ) : (
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>{isEn ? 'AI Macro' : 'AI Makro'}</span>
            </button>

            <button
              type="submit"
              className="col-span-8 bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold text-xs py-2.5 px-3 rounded-xl transition"
            >
              {editingRecipeId !== null ? t.saveChanges : t.saveRecipe}
            </button>
          </div>
        </form>
      )}

      {/* LISTA ZAPISANYCH PRZEPISÓW */}
      {loading ? (
        <div className="text-center py-8 text-zinc-500 text-sm">...</div>
      ) : filteredRecipes.length === 0 ? (
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 text-center text-xs text-zinc-500">
          {t.noRecipesInCategory}
        </div>
      ) : (
        <div className="space-y-3">
          {filteredRecipes.map((r, idx) => {
            const isLogOpen = loggingRecipeId === r.id;
            const isDetailsOpen = Boolean(expandedRecipeIds[r.id]);
            const div = Math.max(1, r.servings || 1);
            const kcalPerServing = Math.round(r.totalCalories / div);
            const pPerServing = Math.round((r.totalProtein / div) * 10) / 10;
            const cPerServing = Math.round((r.totalCarbs / div) * 10) / 10;
            const fPerServing = Math.round((r.totalFat / div) * 10) / 10;

            const groupedIngredients = (() => {
              const map = new Map<string, typeof r.ingredients>();
              r.ingredients.forEach((ing) => {
                const raw = (ing.sectionName ?? '').trim();
                const isDefaultLabel =
                  !raw ||
                  raw.toLowerCase() === 'składniki' ||
                  raw.toLowerCase() === 'ingredients';
                const key = isDefaultLabel ? '' : raw;
                if (!map.has(key)) map.set(key, []);
                map.get(key)!.push(ing);
              });
              return Array.from(map.entries());
            })();

            return (
              <div
                key={r.id}
                className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 space-y-2.5 overflow-hidden"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <span className="inline-block text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-400 mb-1">
                      {translateCategory(r.category)} • {r.servings}{' '}
                      {r.servings === 1
                        ? t.portionSingle
                        : r.servings < 5
                        ? t.portionsFew
                        : t.portionsMany}
                    </span>
                    <h3 className="text-base font-bold text-white break-words [overflow-wrap:anywhere]">
                      {r.name}
                    </h3>
                    <p className="text-xs text-zinc-400 mt-0.5">
                      {t.portionSummaryLabel}{' '}
                      <span className="text-amber-400 font-semibold">{kcalPerServing} kcal</span>{' '}
                      • {mP}: {pPerServing}g • {mC}: {cPerServing}g • {mF}: {fPerServing}g
                    </p>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => openLogBox(r)}
                      className={`w-8 h-8 rounded-lg flex items-center justify-center transition ${
                        isLogOpen
                          ? 'bg-emerald-500 text-zinc-950'
                          : 'bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-400'
                      }`}
                      title={t.addToMealPlan}
                    >
                      <Plus className="w-4 h-4 stroke-[2.5]" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleStartEdit(r)}
                      className="p-2 text-zinc-500 hover:text-amber-400 rounded-lg"
                      title={t.editRecipe}
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(r.id)}
                      className="p-2 text-zinc-500 hover:text-red-400 rounded-lg"
                      title={isEn ? 'Delete recipe' : 'Usuń przepis'}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {manageOrderMode && (
                  <div className="flex items-center justify-between pt-1.5 border-t border-zinc-800/80">
                    <span className="text-[11px] text-zinc-400">
                      {isEn ? 'Move position:' : 'Przesuń pozycję:'}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveRecipe(r.id, -1)}
                        className="p-1.5 bg-zinc-800 hover:bg-zinc-700 disabled:opacity-30 rounded-lg text-zinc-200"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === filteredRecipes.length - 1}
                        onClick={() => moveRecipe(r.id, 1)}
                        className="p-1.5 bg-zinc-800 hover:bg-zinc-700 disabled:opacity-30 rounded-lg text-zinc-200"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}

                {isLogOpen && (
                  <div className="bg-zinc-950 border border-emerald-500/30 rounded-xl p-3 space-y-2.5">
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => setLogMode('portions')}
                        className={`flex-1 py-1 rounded-lg text-[11px] font-semibold border transition ${
                          logMode === 'portions'
                            ? 'bg-emerald-500 text-zinc-950 border-emerald-500'
                            : 'bg-zinc-900 text-zinc-400 border-zinc-800'
                        }`}
                      >
                        {t.byPortions}
                      </button>
                      <button
                        type="button"
                        onClick={() => setLogMode('grams')}
                        className={`flex-1 py-1 rounded-lg text-[11px] font-semibold border transition ${
                          logMode === 'grams'
                            ? 'bg-emerald-500 text-zinc-950 border-emerald-500'
                            : 'bg-zinc-900 text-zinc-400 border-zinc-800'
                        }`}
                      >
                        {t.byPlateWeight}
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[10px] text-zinc-400 mb-1">
                          {t.whichMealQuestion}
                        </label>
                        <select
                          value={targetSlot}
                          onChange={(e) => setTargetSlot(e.target.value)}
                          className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-2.5 py-1.5 text-xs text-white"
                        >
                          {enabledSlots.map((slot) => (
                            <option key={slot.id} value={slot.name}>
                              {translateSlotName(slot)}
                            </option>
                          ))}
                        </select>
                      </div>

                      {logMode === 'portions' ? (
                        <div>
                          <label className="block text-[10px] text-zinc-400 mb-1">
                            {t.portionsCount}
                          </label>
                          <select
                            value={targetPortions}
                            onChange={(e) => setTargetPortions(Number(e.target.value))}
                            className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-2.5 py-1.5 text-xs text-white"
                          >
                            <option value={0.5}>0.5</option>
                            <option value={1}>1</option>
                            <option value={1.5}>1.5</option>
                            <option value={2}>2</option>
                            <option value={3}>3</option>
                          </select>
                        </div>
                      ) : (
                        <div>
                          <label className="block text-[10px] text-zinc-400 mb-1">
                            {t.plateWeightGrams}
                          </label>
                          <input
                            type="number"
                            min={1}
                            max={9999}
                            value={targetPlateGrams}
                            onChange={(e) =>
                              setTargetPlateGrams(Math.max(1, Number(e.target.value)))
                            }
                            className="no-spinner w-full bg-zinc-900 border border-zinc-800 rounded-lg px-2.5 py-1.5 text-xs text-white"
                          />
                        </div>
                      )}
                    </div>

                    <div className="flex items-center justify-between pt-1">
                      <span className="text-[11px] text-zinc-400">
                        {logMode === 'portions' ? (
                          <strong className="text-emerald-400">
                            {Math.round(kcalPerServing * targetPortions)} kcal
                          </strong>
                        ) : (
                          <strong className="text-emerald-400">{targetPlateGrams}g</strong>
                        )}
                      </span>

                      <button
                        type="button"
                        onClick={() => handleConfirmLogRecipe(r)}
                        className="bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-bold text-xs px-4 py-1.5 rounded-lg"
                      >
                        {t.confirm} ({selectedDate})
                      </button>
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() =>
                    setExpandedRecipeIds((prev) => ({
                      ...prev,
                      [r.id]: !prev[r.id],
                    }))
                  }
                  className="w-full flex items-center justify-between px-3 py-1.5 bg-zinc-950/70 hover:bg-zinc-800/80 border border-zinc-800/80 rounded-xl text-xs font-semibold text-zinc-300 transition"
                >
                  <span>
                    {isDetailsOpen
                      ? isEn
                        ? 'Hide recipe details'
                        : 'Ukryj szczegóły przepisu'
                      : isEn
                      ? `Recipe details (${r.ingredients.length} ingredients)`
                      : `Szczegóły przepisu (${r.ingredients.length} skł.)`}
                  </span>
                  {isDetailsOpen ? (
                    <ChevronUp className="w-4 h-4 text-amber-400 shrink-0" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-amber-400 shrink-0" />
                  )}
                </button>

                {isDetailsOpen && (
                  <div className="bg-zinc-950/80 border border-zinc-800/80 rounded-xl p-3 space-y-3 overflow-hidden">
                    <div className="space-y-2.5">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                        {isEn ? 'Ingredients' : 'Składniki'}
                      </p>

                      {groupedIngredients.map(([secTitle, items], groupIdx) => (
                        <div key={`${secTitle}_${groupIdx}`} className="space-y-1">
                          {secTitle && (
                            <p className="text-[11px] font-bold text-amber-400 pt-0.5">
                              {secTitle}:
                            </p>
                          )}
                          <ul className="text-xs text-zinc-300 space-y-1">
                            {items.map((i) => (
                              <li
                                key={i.id}
                                className="flex items-start justify-between gap-2"
                              >
                                <span className="break-words [overflow-wrap:anywhere] min-w-0">
                                  {i.name}
                                </span>
                                <span className="text-zinc-500 shrink-0">{i.amountInGrams}g</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      ))}
                    </div>

                    {r.instructions && (
                      <div className="pt-2.5 border-t border-zinc-800/80 space-y-1">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                          {isEn ? 'Instructions' : 'Przygotowanie'}
                        </p>
                        <p className="text-xs text-zinc-300 leading-relaxed whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
                          {r.instructions}
                        </p>
                      </div>
                    )}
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