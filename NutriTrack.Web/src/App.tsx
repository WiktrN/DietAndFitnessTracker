import { useEffect, useState } from 'react';
import { Utensils, ChefHat, Dumbbell, Settings, Refrigerator, Smartphone } from 'lucide-react';
import { NutritionTab } from './components/NutritionTab';
import { RecipesTab } from './components/RecipesTab';
import { WorkoutTab } from './components/WorkoutTab';
import { FridgeDrawer } from './components/FridgeDrawer';
import {
  SettingsView,
  DEFAULT_MEAL_SLOTS,
  applyAppearanceSettings,
  type MealSlotConfig,
} from './components/SettingsView';
import { api } from './services/api';
import { translations, useLanguage } from './utils/i18n';
import type { EstimatedAndLoggedMealResponse } from './types/api';

type Tab = 'recipes' | 'nutrition' | 'workout';
type HeaderOverlay = 'none' | 'fridge' | 'settings';

const MEAL_SLOTS_STORAGE_KEY = 'nutritrack_meal_slots_v1';

export function App() {
  const [lang] = useLanguage();
  const t = translations[lang];

  const [activeTab, setActiveTab] = useState<Tab>('nutrition');
  const [activeOverlay, setActiveOverlay] = useState<HeaderOverlay>('none');
  const [fridgeCount, setFridgeCount] = useState(0);

  const [selectedDate, setSelectedDate] = useState<string>(
    new Date().toISOString().split('T')[0]
  );
  const [nutritionRefreshTrigger, setNutritionRefreshTrigger] = useState(0);
  const [lastAiResult, setLastAiResult] =
    useState<EstimatedAndLoggedMealResponse | null>(null);

  useEffect(() => {
    applyAppearanceSettings();
    document.documentElement.lang = lang;
    api
      .getFridgeItems()
      .then((items) => setFridgeCount(items.length))
      .catch(() => {});

    // Próba systemowego zablokowania orientacji na pionową (PWA / Android)
    const orientation = screen?.orientation as { lock?: (mode: string) => Promise<void> };
    if (orientation?.lock) {
      orientation.lock('portrait').catch(() => {});
    }
  }, [lang]);

  const [mealSlots, setMealSlots] = useState<MealSlotConfig[]>(() => {
    try {
      const saved = localStorage.getItem(MEAL_SLOTS_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as MealSlotConfig[];
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {}
    return DEFAULT_MEAL_SLOTS;
  });

  const handleUpdateMealSlots = (next: MealSlotConfig[]) => {
    setMealSlots(next);
    try {
      localStorage.setItem(MEAL_SLOTS_STORAGE_KEY, JSON.stringify(next));
    } catch {}
  };

  return (
    <>
      {/* Nakładka wymuszająca pion na telefonie */}
      <div className="portrait-lock-overlay fixed inset-0 z-[100] bg-zinc-950 text-zinc-100 flex-col items-center justify-center p-6 text-center space-y-4">
        <div className="w-14 h-14 rounded-2xl bg-zinc-900 border border-zinc-800 flex items-center justify-center text-sky-400">
          <Smartphone className="w-7 h-7" />
        </div>
        <div className="space-y-1.5 max-w-xs">
          <h2 className="text-base font-bold text-white">{t.rotateTitle}</h2>
          <p className="text-xs text-zinc-400 leading-relaxed">{t.rotateDesc}</p>
        </div>
      </div>

      {/* Główna aplikacja (tryb pionowy) */}
      <div className="app-shell-container min-h-screen bg-zinc-950 text-zinc-100 flex flex-col">
        <header className="border-b border-zinc-900 bg-zinc-950/90 backdrop-blur sticky top-0 z-10">
          <div className="max-w-xl mx-auto px-4 py-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-zinc-200 text-zinc-950 font-black flex items-center justify-center text-sm">
                NT
              </div>
              <span className="font-bold tracking-tight text-white">NutriTrack</span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setActiveOverlay(activeOverlay === 'fridge' ? 'none' : 'fridge')
                }
                className={`relative p-2 rounded-xl border transition ${
                  activeOverlay === 'fridge'
                    ? 'bg-sky-500 border-sky-500 text-zinc-950'
                    : 'bg-zinc-900 hover:bg-zinc-800 border-zinc-800 text-sky-400 hover:border-sky-500/40'
                }`}
                title={t.fridgeTooltip}
              >
                <Refrigerator className="w-4 h-4" />
                {fridgeCount > 0 && (
                  <span
                    className={`absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full text-[10px] font-black flex items-center justify-center ${
                      activeOverlay === 'fridge'
                        ? 'bg-zinc-950 text-sky-400'
                        : 'bg-sky-500 text-zinc-950'
                    }`}
                  >
                    {fridgeCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() =>
                  setActiveOverlay(activeOverlay === 'settings' ? 'none' : 'settings')
                }
                className={`p-2 rounded-xl border transition ${
                  activeOverlay === 'settings'
                    ? 'bg-zinc-200 border-zinc-200 text-zinc-950'
                    : 'bg-zinc-900 hover:bg-zinc-800 border-zinc-800 text-zinc-300 hover:text-white'
                }`}
                title={t.settingsTooltip}
              >
                <Settings className="w-4 h-4" />
              </button>
            </div>
          </div>
        </header>

        <main className="flex-1 max-w-xl w-full mx-auto px-4 py-5 pb-24">
          {activeOverlay === 'fridge' ? (
            <FridgeDrawer
              open={true}
              onClose={() => setActiveOverlay('none')}
              onItemsChanged={(items) => setFridgeCount(items.length)}
            />
          ) : activeOverlay === 'settings' ? (
            <SettingsView
              selectedDate={selectedDate}
              mealSlots={mealSlots}
              onUpdateMealSlots={handleUpdateMealSlots}
              onClose={() => setActiveOverlay('none')}
              onGoalSaved={() => setNutritionRefreshTrigger((n) => n + 1)}
            />
          ) : (
            <>
              {activeTab === 'recipes' && (
                <RecipesTab
                  selectedDate={selectedDate}
                  mealSlots={mealSlots}
                  onMealLogged={() => {
                    setNutritionRefreshTrigger((n) => n + 1);
                    setActiveTab('nutrition');
                  }}
                />
              )}
              {activeTab === 'nutrition' && (
                <NutritionTab
                  selectedDate={selectedDate}
                  onSelectDate={setSelectedDate}
                  mealSlots={mealSlots}
                  refreshTrigger={nutritionRefreshTrigger}
                  lastAiResult={lastAiResult}
                  setLastAiResult={setLastAiResult}
                  fridgeCount={fridgeCount}
                />
              )}
              {activeTab === 'workout' && <WorkoutTab />}
            </>
          )}
        </main>

        <nav className="fixed bottom-0 inset-x-0 bg-zinc-950/95 backdrop-blur border-t border-zinc-800 z-20">
          <div className="max-w-xl mx-auto grid grid-cols-3">
            <button
              onClick={() => {
                setActiveOverlay('none');
                setActiveTab('recipes');
              }}
              className={`flex flex-col items-center justify-center py-2.5 gap-1 text-xs font-semibold transition ${
                activeOverlay === 'none' && activeTab === 'recipes'
                  ? 'text-amber-400'
                  : 'text-zinc-500 hover:text-zinc-300'
              }`}
            >
              <ChefHat className="w-5 h-5" />
              <span>{t.navRecipes}</span>
            </button>

            <button
              onClick={() => {
                setActiveOverlay('none');
                setActiveTab('nutrition');
              }}
              className={`flex flex-col items-center justify-center py-2.5 gap-1 text-xs font-semibold transition ${
                activeOverlay === 'none' && activeTab === 'nutrition'
                  ? 'text-emerald-400'
                  : 'text-zinc-500 hover:text-zinc-300'
              }`}
            >
              <Utensils className="w-5 h-5" />
              <span>{t.navNutrition}</span>
            </button>

            <button
              onClick={() => {
                setActiveOverlay('none');
                setActiveTab('workout');
              }}
              className={`flex flex-col items-center justify-center py-2.5 gap-1 text-xs font-semibold transition ${
                activeOverlay === 'none' && activeTab === 'workout'
                  ? 'text-sky-400'
                  : 'text-zinc-500 hover:text-zinc-300'
              }`}
            >
              <Dumbbell className="w-5 h-5" />
              <span>{t.navWorkout}</span>
            </button>
          </div>
        </nav>
      </div>
    </>
  );
}

export default App;