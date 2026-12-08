import { useEffect, useState } from 'react';
import {
  Settings,
  Target,
  Utensils,
  ArrowUp,
  ArrowDown,
  Plus,
  Trash2,
  ArrowLeft,
  CheckCircle2,
  Sun,
  Moon,
  Type,
  Bold,
  Volume2,
  Smartphone,
  KeyRound,
  Eye,
  EyeOff,
  Database,
  AlertTriangle,
  Sliders,
  Save,
  ChevronRight,
  ChefHat,
  Dumbbell,
} from 'lucide-react';
import { api, loadCustomApiKeys, saveCustomApiKeys } from '../services/api';
import {
  loadSoundSettings,
  saveSoundSettings,
  type SoundSettings,
} from '../utils/sound';

export interface MealSlotConfig {
  id: string;
  name: string;
  enabled: boolean;
}

export const DEFAULT_MEAL_SLOTS: MealSlotConfig[] = [
  { id: 'sniadanie', name: 'Śniadanie', enabled: true },
  { id: 'obiad', name: 'Obiad', enabled: true },
  { id: 'kolacja', name: 'Kolacja', enabled: true },
  { id: 'przekaska', name: 'Przekąska', enabled: true },
];

const APPEARANCE_STORAGE_KEY = 'nutritrack_appearance_v1';

export type FontScaleLevel = 'small' | 'normal' | 'large' | 'xlarge';

const FONT_SCALE_STEPS: { id: FontScaleLevel; label: string }[] = [
  { id: 'small', label: 'Mała' },
  { id: 'normal', label: 'Standardowa' },
  { id: 'large', label: 'Duża' },
  { id: 'xlarge', label: 'Bardzo duża' },
];

export interface AppearanceSettings {
  theme: 'dark' | 'light';
  fontScale: FontScaleLevel;
  boldText: boolean;
}

export function loadAppearanceSettings(): AppearanceSettings {
  try {
    const raw = localStorage.getItem(APPEARANCE_STORAGE_KEY);
    if (!raw) return { theme: 'dark', fontScale: 'normal', boldText: false };
    return { theme: 'dark', fontScale: 'normal', boldText: false, ...JSON.parse(raw) };
  } catch {
    return { theme: 'dark', fontScale: 'normal', boldText: false };
  }
}

export function applyAppearanceSettings(settings?: AppearanceSettings) {
  const current = settings ?? loadAppearanceSettings();
  const root = document.documentElement;
  root.setAttribute('data-theme', current.theme);
  root.setAttribute('data-font-scale', current.fontScale);
  root.setAttribute('data-bold-text', String(current.boldText));
}

type SettingsSection = 'macros' | 'meals' | 'appearance' | 'sound' | 'data';

type ClearTarget = {
  key: 'recipes' | 'meal-logs' | 'workouts';
  title: string;
  description: string;
};

interface SettingsViewProps {
  selectedDate: string;
  mealSlots: MealSlotConfig[];
  onUpdateMealSlots: (slots: MealSlotConfig[]) => void;
  onClose: () => void;
  onGoalSaved: () => void;
}

export function SettingsView({
  selectedDate,
  mealSlots,
  onUpdateMealSlots,
  onClose,
  onGoalSaved,
}: SettingsViewProps) {
  const [activeSection, setActiveSection] = useState<SettingsSection | null>(null);

  // 1. Cele makro
  const [goalForm, setGoalForm] = useState({
    targetCalories: 2450,
    targetProtein: 172,
    targetCarbs: 257,
    targetFat: 82,
    effectiveFrom: selectedDate,
  });
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // 2. Posiłki
  const [newSlotName, setNewSlotName] = useState('');

  // 3. Wygląd
  const [appearance, setAppearance] = useState<AppearanceSettings>(() =>
    loadAppearanceSettings()
  );

  // 4. Dźwięk i wibracje
  const [sound, setSound] = useState<SoundSettings>(() => loadSoundSettings());

  // 5. Klucze API i czyszczenie danych
  const [apiKeys, setApiKeys] = useState(() => loadCustomApiKeys());
  const [showGroq, setShowGroq] = useState(false);
  const [showTavily, setShowTavily] = useState(false);
  const [confirmClear, setConfirmClear] = useState<ClearTarget | null>(null);
  const [clearing, setClearing] = useState(false);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3000);
  };

  useEffect(() => {
    api
      .getDailySummary(selectedDate)
      .then((summary) => {
        if (summary.goalProgress) {
          setGoalForm((prev) => ({
            ...prev,
            targetCalories: summary.goalProgress!.targetCalories,
            targetProtein: summary.goalProgress!.targetProtein,
            targetCarbs: summary.goalProgress!.targetCarbs,
            targetFat: summary.goalProgress!.targetFat,
          }));
        }
      })
      .catch(() => {});
  }, [selectedDate]);

  const handleSaveGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setErrorMsg(null);
      await api.setNutritionGoal(goalForm);
      showToast('Zapisano nowy cel makroskładników!');
      onGoalSaved();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Nie udało się zapisać celu.');
    }
  };

  const moveSlot = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= mealSlots.length) return;
    const copy = [...mealSlots];
    const [moved] = copy.splice(index, 1);
    copy.splice(target, 0, moved);
    onUpdateMealSlots(copy);
  };

  const toggleSlot = (id: string) => {
    onUpdateMealSlots(
      mealSlots.map((s) => (s.id === id ? { ...s, enabled: !s.enabled } : s))
    );
  };

  const addCustomSlot = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newSlotName.trim();
    if (!trimmed) return;
    if (mealSlots.some((s) => s.name.toLowerCase() === trimmed.toLowerCase())) return;

    onUpdateMealSlots([
      ...mealSlots,
      { id: `${Date.now()}`, name: trimmed, enabled: true },
    ]);
    setNewSlotName('');
  };

  const removeCustomSlot = (id: string) => {
    if (mealSlots.length <= 1) return;
    onUpdateMealSlots(mealSlots.filter((s) => s.id !== id));
  };

  const updateAppearance = (next: AppearanceSettings) => {
    setAppearance(next);
    localStorage.setItem(APPEARANCE_STORAGE_KEY, JSON.stringify(next));
    applyAppearanceSettings(next);
  };

  const updateSound = (next: SoundSettings) => {
    setSound(next);
    saveSoundSettings(next);
  };

  const handleSaveApiKeys = (e: React.FormEvent) => {
    e.preventDefault();
    saveCustomApiKeys(apiKeys);
    showToast('Zapisano klucze API lokalnie w przeglądarce!');
  };

  const executeClearData = async () => {
    if (!confirmClear) return;
    try {
      setClearing(true);
      setErrorMsg(null);
      if (confirmClear.key === 'recipes') await api.clearRecipes();
      if (confirmClear.key === 'meal-logs') await api.clearMealLogs();
      if (confirmClear.key === 'workouts') await api.clearWorkouts();

      setConfirmClear(null);
      onGoalSaved();
      showToast('Wybrane dane zostały trwale usunięte.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Nie udało się wyczyścić danych.');
    } finally {
      setClearing(false);
    }
  };

  const menuCards: {
    id: SettingsSection;
    title: string;
    subtitle: string;
    icon: React.ReactNode;
  }[] = [
    {
      id: 'macros',
      title: 'Cele makroskładników',
      subtitle: 'Kalorie, białko, węglowodany, tłuszcze i data obowiązywania',
      icon: <Target className="w-5 h-5 text-amber-400" />,
    },
    {
      id: 'meals',
      title: 'Posiłki w Jadłospisie',
      subtitle: 'Widoczność, kolejność oraz własne pory posiłków',
      icon: <Utensils className="w-5 h-5 text-amber-400" />,
    },
    {
      id: 'appearance',
      title: 'Wygląd i dostępność',
      subtitle: 'Motyw jasny lub ciemny, rozmiar czcionki i pogrubienie',
      icon: <Sliders className="w-5 h-5 text-amber-400" />,
    },
    {
      id: 'sound',
      title: 'Dźwięk i wibracje',
      subtitle: 'Powiadomienia o zakończeniu przerwy między seriami',
      icon: <Volume2 className="w-5 h-5 text-amber-400" />,
    },
    {
      id: 'data',
      title: 'Klucze AI i czyszczenie danych',
      subtitle: 'Własne klucze API Groq / Tavily oraz reset zakładek',
      icon: <Database className="w-5 h-5 text-amber-400" />,
    },
  ];

  const currentSectionTitle =
    menuCards.find((c) => c.id === activeSection)?.title ?? 'Ustawienia aplikacji';

  const currentFontIndex = Math.max(
    0,
    FONT_SCALE_STEPS.findIndex((s) => s.id === appearance.fontScale)
  );

  return (
    <div className="space-y-4 pb-10">
      {/* Górny pasek nawigacji Ustawień */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => {
            setErrorMsg(null);
            if (activeSection) {
              setActiveSection(null);
            } else {
              onClose();
            }
          }}
          className="inline-flex items-center gap-1.5 bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-200 font-semibold text-xs px-3 py-2 rounded-xl"
        >
          <ArrowLeft className="w-4 h-4 text-amber-400" />
          {activeSection ? 'Wszystkie ustawienia' : 'Powrót'}
        </button>

        <h2 className="text-sm sm:text-base font-bold text-white flex items-center gap-1.5 truncate">
          <Settings className="w-4 h-4 text-amber-400 shrink-0" />
          <span className="truncate">{currentSectionTitle}</span>
        </h2>
      </div>

      {toastMsg && (
        <div className="bg-emerald-950/60 border border-emerald-700 text-emerald-300 text-xs rounded-xl p-3 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div className="bg-red-950/60 border border-red-800 text-red-200 text-xs rounded-xl p-3">
          {errorMsg}
        </div>
      )}

      {/* --- EKRAN GŁÓWNY USTAWIEŃ: PIONOWE KAFELKI --- */}
      {activeSection === null && (
        <div className="space-y-2.5">
          {menuCards.map((card) => (
            <button
              key={card.id}
              type="button"
              onClick={() => setActiveSection(card.id)}
              className="w-full text-left bg-zinc-900 hover:bg-zinc-800/80 border border-zinc-800 rounded-2xl p-4 flex items-center justify-between gap-3 transition"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/25 flex items-center justify-center shrink-0">
                  {card.icon}
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-white truncate">{card.title}</p>
                  <p className="text-xs text-zinc-400 mt-0.5 line-clamp-1">
                    {card.subtitle}
                  </p>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-zinc-500 shrink-0" />
            </button>
          ))}
        </div>
      )}

      {/* --- PODWIDOK 1: MAKRO --- */}
      {activeSection === 'macros' && (
        <form
          onSubmit={handleSaveGoal}
          className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 space-y-3"
        >
          <div className="flex items-center justify-between flex-wrap gap-2">
            <h3 className="text-sm font-bold text-amber-400 flex items-center gap-1.5">
              <Target className="w-4 h-4" />
              Dzienny cel makroskładników
            </h3>
            <div className="flex items-center gap-1.5 text-xs">
              <span className="text-zinc-400">Od dnia:</span>
              <input
                type="date"
                value={goalForm.effectiveFrom}
                onChange={(e) =>
                  setGoalForm({ ...goalForm, effectiveFrom: e.target.value })
                }
                className="bg-zinc-950 border border-zinc-800 rounded-lg px-2 py-1 text-xs text-zinc-200"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div>
              <label className="block text-xs text-zinc-400 mb-1">Kalorie (kcal)</label>
              <input
                type="number"
                value={goalForm.targetCalories}
                onChange={(e) =>
                  setGoalForm({ ...goalForm, targetCalories: Number(e.target.value) })
                }
                className="no-spinner w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-zinc-400 mb-1">Białko (g)</label>
              <input
                type="number"
                value={goalForm.targetProtein}
                onChange={(e) =>
                  setGoalForm({ ...goalForm, targetProtein: Number(e.target.value) })
                }
                className="no-spinner w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-zinc-400 mb-1">Węgle (g)</label>
              <input
                type="number"
                value={goalForm.targetCarbs}
                onChange={(e) =>
                  setGoalForm({ ...goalForm, targetCarbs: Number(e.target.value) })
                }
                className="no-spinner w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-zinc-400 mb-1">Tłuszcze (g)</label>
              <input
                type="number"
                value={goalForm.targetFat}
                onChange={(e) =>
                  setGoalForm({ ...goalForm, targetFat: Number(e.target.value) })
                }
                className="no-spinner w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-sm text-white"
              />
            </div>
          </div>

          <div className="flex justify-end pt-1">
            <button
              type="submit"
              className="bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold text-xs px-4 py-2 rounded-xl"
            >
              Zapisz cele makro
            </button>
          </div>
        </form>
      )}

      {/* --- PODWIDOK 2: POSIŁKI --- */}
      {activeSection === 'meals' && (
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 space-y-3">
          <div>
            <h3 className="text-sm font-bold text-amber-400 flex items-center gap-1.5">
              <Utensils className="w-4 h-4" />
              Posiłki w zakładce „Jadłospis”
            </h3>
            <p className="text-xs text-zinc-400 mt-1">
              Wybierz, które pory dnia mają być widoczne, ustaw ich kolejność lub dodaj własne
              (np. Drugie śniadanie, Przedtreningowy).
            </p>
          </div>

          <div className="space-y-2">
            {mealSlots.map((slot, idx) => (
              <div
                key={slot.id}
                className="bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2.5 flex items-center justify-between gap-2"
              >
                <label className="flex items-center gap-2.5 cursor-pointer flex-1">
                  <input
                    type="checkbox"
                    checked={slot.enabled}
                    onChange={() => toggleSlot(slot.id)}
                    className="w-4 h-4 accent-amber-500 rounded"
                  />
                  <span
                    className={`text-xs font-semibold ${
                      slot.enabled ? 'text-white' : 'text-zinc-500 line-through'
                    }`}
                  >
                    {slot.name}
                  </span>
                </label>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => moveSlot(idx, -1)}
                    className="p-1.5 bg-zinc-900 hover:bg-zinc-800 disabled:opacity-30 rounded-lg text-zinc-300"
                    title="Przesuń wyżej"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === mealSlots.length - 1}
                    onClick={() => moveSlot(idx, 1)}
                    className="p-1.5 bg-zinc-900 hover:bg-zinc-800 disabled:opacity-30 rounded-lg text-zinc-300"
                    title="Przesuń niżej"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  {mealSlots.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeCustomSlot(slot.id)}
                      className="p-1.5 text-zinc-500 hover:text-red-400 rounded-lg"
                      title="Usuń sekcję"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          <form onSubmit={addCustomSlot} className="flex gap-2 pt-1">
            <input
              type="text"
              value={newSlotName}
              onChange={(e) => setNewSlotName(e.target.value)}
              placeholder="Nazwa nowego posiłku (np. Lunch)"
              className="flex-1 bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-white"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold text-xs px-3.5 py-2 rounded-xl"
            >
              <Plus className="w-4 h-4" />
              Dodaj
            </button>
          </form>
        </div>
      )}

      {/* --- PODWIDOK 3: WYGLĄD --- */}
      {activeSection === 'appearance' && (
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 space-y-5">
          <div>
            <h3 className="text-sm font-bold text-amber-400">Motyw aplikacji</h3>
            <p className="text-xs text-zinc-400">
              Wybierz ciemny lub jasny tryb interfejsu.
            </p>
            <div className="grid grid-cols-2 gap-2 mt-2.5">
              <button
                type="button"
                onClick={() => updateAppearance({ ...appearance, theme: 'dark' })}
                className={`flex items-center justify-center gap-2 py-2.5 rounded-xl text-xs font-bold border transition ${
                  appearance.theme === 'dark'
                    ? 'bg-amber-500 text-zinc-950 border-amber-500'
                    : 'bg-zinc-950 text-zinc-300 border-zinc-800'
                }`}
              >
                <Moon className="w-4 h-4" />
                Ciemny
              </button>
              <button
                type="button"
                onClick={() => updateAppearance({ ...appearance, theme: 'light' })}
                className={`flex items-center justify-center gap-2 py-2.5 rounded-xl text-xs font-bold border transition ${
                  appearance.theme === 'light'
                    ? 'bg-amber-500 text-zinc-950 border-amber-500'
                    : 'bg-zinc-950 text-zinc-300 border-zinc-800'
                }`}
              >
                <Sun className="w-4 h-4" />
                Jasny
              </button>
            </div>
          </div>

          <div className="pt-4 border-t border-zinc-800 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-amber-400 flex items-center gap-1.5">
                <Type className="w-4 h-4" />
                Rozmiar tekstu
              </h3>
              <span className="text-xs font-semibold text-zinc-200 bg-zinc-950 border border-zinc-800 px-2.5 py-1 rounded-lg">
                {FONT_SCALE_STEPS[currentFontIndex].label}
              </span>
            </div>

            <div className="flex items-center gap-3 pt-1">
              <span className="text-xs font-bold text-zinc-400">A</span>
              <input
                type="range"
                min={0}
                max={FONT_SCALE_STEPS.length - 1}
                step={1}
                value={currentFontIndex}
                onChange={(e) => {
                  const idx = Number(e.target.value);
                  updateAppearance({
                    ...appearance,
                    fontScale: FONT_SCALE_STEPS[idx].id,
                  });
                }}
                className="w-full accent-amber-500 cursor-pointer h-2 bg-zinc-800 rounded-lg"
              />
              <span className="text-lg font-bold text-white">A</span>
            </div>

            <div className="flex justify-between text-[11px] text-zinc-500 px-1">
              {FONT_SCALE_STEPS.map((step) => (
                <span
                  key={step.id}
                  className={
                    step.id === appearance.fontScale ? 'text-amber-400 font-semibold' : ''
                  }
                >
                  {step.label}
                </span>
              ))}
            </div>
          </div>

          <div className="pt-4 border-t border-zinc-800 flex items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-white flex items-center gap-1.5">
                <Bold className="w-4 h-4 text-amber-400" />
                Pogrubienie tekstu
              </h3>
              <p className="text-xs text-zinc-400">
                Wzmacnia grubość czcionek w interfejsie.
              </p>
            </div>
            <input
              type="checkbox"
              checked={appearance.boldText}
              onChange={(e) =>
                updateAppearance({ ...appearance, boldText: e.target.checked })
              }
              className="w-5 h-5 accent-amber-500 rounded shrink-0"
            />
          </div>
        </div>
      )}

      {/* --- PODWIDOK 4: DŹWIĘK I WIBRACJE --- */}
      {activeSection === 'sound' && (
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-white flex items-center gap-1.5">
                <Volume2 className="w-4 h-4 text-amber-400" />
                Dźwięk końca przerwy
              </h3>
              <p className="text-xs text-zinc-400">
                Odtwarza dzwonek po odliczeniu czasu przerwy między seriami.
              </p>
            </div>
            <input
              type="checkbox"
              checked={sound.soundEnabled}
              onChange={(e) => updateSound({ ...sound, soundEnabled: e.target.checked })}
              className="w-5 h-5 accent-amber-500 rounded shrink-0"
            />
          </div>

          <div className="pt-3 border-t border-zinc-800 flex items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-white flex items-center gap-1.5">
                <Smartphone className="w-4 h-4 text-amber-400" />
                Wibracje na telefonie
              </h3>
              <p className="text-xs text-zinc-400">
                Wibruje po zakończeniu przerwy (działa w przeglądarce na Androidzie).
              </p>
            </div>
            <input
              type="checkbox"
              checked={sound.vibrationEnabled}
              onChange={(e) =>
                updateSound({ ...sound, vibrationEnabled: e.target.checked })
              }
              className="w-5 h-5 accent-amber-500 rounded shrink-0"
            />
          </div>
        </div>
      )}

      {/* --- PODWIDOK 5: KLUCZE API I CZYSZCZENIE DANYCH --- */}
      {activeSection === 'data' && (
        <div className="space-y-4">
          <form
            onSubmit={handleSaveApiKeys}
            className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 space-y-3"
          >
            <div>
              <h3 className="text-sm font-bold text-amber-400 flex items-center gap-1.5">
                <KeyRound className="w-4 h-4" />
                Klucze API (Groq oraz Tavily)
              </h3>
              <p className="text-xs text-zinc-400 mt-0.5">
                Klucze zapisują się wyłącznie lokalnie w Twojej przeglądarce. Jeśli
                zostawisz puste, aplikacja użyje kluczy z backendu.
              </p>
            </div>

            <div className="space-y-2.5 text-xs">
              <div>
                <label className="block text-zinc-400 mb-1">Klucz API Groq (gsk_...)</label>
                <div className="flex gap-1.5">
                  <input
                    type={showGroq ? 'text' : 'password'}
                    value={apiKeys.groqApiKey}
                    onChange={(e) =>
                      setApiKeys({ ...apiKeys, groqApiKey: e.target.value })
                    }
                    placeholder="Wklej klucz Groq lub zostaw puste..."
                    className="flex-1 bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-white"
                  />
                  <button
                    type="button"
                    onClick={() => setShowGroq(!showGroq)}
                    className="px-3 bg-zinc-950 border border-zinc-800 rounded-xl text-zinc-400 hover:text-white"
                  >
                    {showGroq ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-zinc-400 mb-1">Klucz API Tavily (tvly-...)</label>
                <div className="flex gap-1.5">
                  <input
                    type={showTavily ? 'text' : 'password'}
                    value={apiKeys.tavilyApiKey}
                    onChange={(e) =>
                      setApiKeys({ ...apiKeys, tavilyApiKey: e.target.value })
                    }
                    placeholder="Wklej klucz Tavily lub zostaw puste..."
                    className="flex-1 bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-white"
                  />
                  <button
                    type="button"
                    onClick={() => setShowTavily(!showTavily)}
                    className="px-3 bg-zinc-950 border border-zinc-800 rounded-xl text-zinc-400 hover:text-white"
                  >
                    {showTavily ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>
            </div>

            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-2 bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold text-xs py-2.5 rounded-xl transition"
            >
              <Save className="w-4 h-4" />
              Zapisz klucze API
            </button>
          </form>

          {/* 3 przyciski czyszczenia danych (po 1 dla każdej głównej zakładki) */}
          <div className="bg-zinc-900 border border-red-900/50 rounded-2xl p-4 space-y-3">
            <div>
              <h3 className="text-sm font-bold text-red-400 flex items-center gap-1.5">
                <Database className="w-4 h-4" />
                Czyszczenie danych zakładek
              </h3>
              <p className="text-xs text-zinc-400 mt-0.5">
                Trwałe usunięcie wszystkich danych z wybranej zakładki aplikacji.
              </p>
            </div>

            <div className="space-y-2">
              <button
                type="button"
                onClick={() =>
                  setConfirmClear({
                    key: 'recipes',
                    title: 'Wyczyścić zakładkę „Przepisy”?',
                    description:
                      'Wszystkie zapisane potrawy i ich składniki zostaną trwale usunięte.',
                  })
                }
                className="w-full flex items-center justify-between bg-red-500/10 hover:bg-red-500/20 border border-red-500/30 text-red-300 font-semibold text-xs py-3 px-3.5 rounded-xl transition"
              >
                <span className="flex items-center gap-2">
                  <ChefHat className="w-4 h-4 text-red-400" />
                  Wyczyść Przepisy
                </span>
                <Trash2 className="w-4 h-4 text-red-400" />
              </button>

              <button
                type="button"
                onClick={() =>
                  setConfirmClear({
                    key: 'meal-logs',
                    title: 'Wyczyścić zakładkę „Jadłospis”?',
                    description:
                      'Wszystkie zapisane posiłki, kalorie i historia dni zostaną trwale usunięte.',
                  })
                }
                className="w-full flex items-center justify-between bg-red-500/10 hover:bg-red-500/20 border border-red-500/30 text-red-300 font-semibold text-xs py-3 px-3.5 rounded-xl transition"
              >
                <span className="flex items-center gap-2">
                  <Utensils className="w-4 h-4 text-red-400" />
                  Wyczyść Jadłospis
                </span>
                <Trash2 className="w-4 h-4 text-red-400" />
              </button>

              <button
                type="button"
                onClick={() =>
                  setConfirmClear({
                    key: 'workouts',
                    title: 'Wyczyścić zakładkę „Trening”?',
                    description:
                      'Wszystkie plany treningowe, wykonane sesje oraz serie w historii zostaną trwale usunięte.',
                  })
                }
                className="w-full flex items-center justify-between bg-red-500/10 hover:bg-red-500/20 border border-red-500/30 text-red-300 font-semibold text-xs py-3 px-3.5 rounded-xl transition"
              >
                <span className="flex items-center gap-2">
                  <Dumbbell className="w-4 h-4 text-red-400" />
                  Wyczyść Trening
                </span>
                <Trash2 className="w-4 h-4 text-red-400" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Wycentrowane okno modalne ostrzeżenia przed czyszczeniem danych */}
      {confirmClear && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-zinc-900 border border-red-600/60 rounded-2xl p-5 max-w-sm w-full shadow-2xl space-y-4">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-6 h-6 text-red-400 shrink-0 mt-0.5" />
              <div className="text-xs text-zinc-200 space-y-1.5">
                <p className="font-bold text-sm text-white">{confirmClear.title}</p>
                <p className="text-zinc-400">{confirmClear.description}</p>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={clearing}
                onClick={() => setConfirmClear(null)}
                className="px-4 py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-semibold rounded-xl"
              >
                Anuluj
              </button>
              <button
                type="button"
                disabled={clearing}
                onClick={executeClearData}
                className="px-4 py-2 bg-red-600 hover:bg-red-500 text-white text-xs font-bold rounded-xl"
              >
                {clearing ? 'Usuwanie...' : 'Tak, wyczyść trwale'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}