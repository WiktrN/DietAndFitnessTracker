import { useEffect, useState } from 'react';
import { Utensils, ChefHat, Dumbbell, Settings, Refrigerator } from 'lucide-react';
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
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col">
      <header className="border-b border-zinc-900 bg-zinc-950/90 backdrop-blur sticky top-0 z-10">
        <div className="max-w-xl mx-auto px-4 py-3 flex items-center justify-between">
          {/* Logo FittioMe: połówka jabłka (odżywianie) + napięty biceps (trening) */}
          <button
            type="button"
            onClick={() => {
              setActiveOverlay('none');
              setActiveTab('nutrition');
            }}
            className="flex items-center gap-2.5 text-left group"
          >
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-500/20 to-amber-500/20 border border-emerald-500/40 flex items-center justify-center shadow-sm group-hover:border-emerald-400/70 transition">
              <svg
                viewBox="0 0 36 36"
                className="w-6 h-6"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
              >
                {/* Listek jabłka */}
                <path
                  d="M16 8.5C16 5.8 18.4 4 21 4C21 6.7 18.6 8.5 16 8.5Z"
                  fill="#34D399"
                />
                {/* Lewa strona: jabłko */}
                <path
                  d="M16.5 10.5C13 9.5 8.5 11.5 8.5 17.5C8.5 23.5 12.5 29.5 16.5 29.5"
                  stroke="#34D399"
                  strokeWidth="2.6"
                  strokeLinecap="round"
                />
                {/* Prawa strona: napięty biceps */}
                <path
                  d="M16.5 29.5C21.5 29.5 27.5 26.5 27.5 21C27.5 18 25.5 16.5 23.5 17C24 14.5 22.5 12.5 20.5 12.5C18.8 12.5 17.8 13.8 18.2 15.5L21 18.5"
                  stroke="#FBBF24"
                  strokeWidth="2.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </div>
            <span className="text-base font-extrabold tracking-tight text-white">
              Fittio<span className="text-emerald-400">Me</span>
            </span>
          </button>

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
                  ? 'bg-amber-500 border-amber-500 text-zinc-950'
                  : 'bg-zinc-900 hover:bg-zinc-800 border-zinc-800 text-amber-400 hover:border-amber-500/40'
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
  );
}

export default App;