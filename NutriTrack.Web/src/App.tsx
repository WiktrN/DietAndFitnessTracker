import { useEffect, useState } from 'react';
import { Utensils, ChefHat, Dumbbell, Settings } from 'lucide-react';
import { NutritionTab } from './components/NutritionTab';
import { RecipesTab } from './components/RecipesTab';
import { WorkoutTab } from './components/WorkoutTab';
import {
  SettingsView,
  DEFAULT_MEAL_SLOTS,
  applyAppearanceSettings,
  type MealSlotConfig,
} from './components/SettingsView';
import type { EstimatedAndLoggedMealResponse } from './types/api';

type Tab = 'recipes' | 'nutrition' | 'workout';

const MEAL_SLOTS_STORAGE_KEY = 'nutritrack_meal_slots_v1';

export function App() {
  const [activeTab, setActiveTab] = useState<Tab>('nutrition');
  const [showSettings, setShowSettings] = useState(false);

  const [selectedDate, setSelectedDate] = useState<string>(
    new Date().toISOString().split('T')[0]
  );
  const [nutritionRefreshTrigger, setNutritionRefreshTrigger] = useState(0);
  const [lastAiResult, setLastAiResult] =
    useState<EstimatedAndLoggedMealResponse | null>(null);

  useEffect(() => {
    applyAppearanceSettings();
  }, []);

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
      {/* Górny nagłówek z ikoną zębatki zamiast "Diet & Workout OS" */}
      <header className="border-b border-zinc-900 bg-zinc-950/90 backdrop-blur sticky top-0 z-10">
        <div className="max-w-xl mx-auto px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-amber-500 text-zinc-950 font-black flex items-center justify-center text-sm">
              NT
            </div>
            <span className="font-bold tracking-tight text-white">NutriTrack</span>
          </div>

          <button
            type="button"
            onClick={() => setShowSettings(!showSettings)}
            className={`p-2 rounded-xl border transition ${
              showSettings
                ? 'bg-amber-500 border-amber-500 text-zinc-950'
                : 'bg-zinc-900 hover:bg-zinc-800 border-zinc-800 text-zinc-300 hover:text-amber-400'
            }`}
            title="Ustawienia aplikacji"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Główna treść */}
      <main className="flex-1 max-w-xl w-full mx-auto px-4 py-5 pb-24">
        {showSettings ? (
          <SettingsView
            selectedDate={selectedDate}
            mealSlots={mealSlots}
            onUpdateMealSlots={handleUpdateMealSlots}
            onClose={() => setShowSettings(false)}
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
              />
            )}
            {activeTab === 'workout' && <WorkoutTab />}
          </>
        )}
      </main>

      {/* Dolny pasek nawigacji */}
      <nav className="fixed bottom-0 inset-x-0 bg-zinc-950/95 backdrop-blur border-t border-zinc-800 z-20">
        <div className="max-w-xl mx-auto grid grid-cols-3">
          <button
            onClick={() => {
              setShowSettings(false);
              setActiveTab('recipes');
            }}
            className={`flex flex-col items-center justify-center py-2.5 gap-1 text-xs font-semibold transition ${
              !showSettings && activeTab === 'recipes'
                ? 'text-amber-400'
                : 'text-zinc-500 hover:text-zinc-300'
            }`}
          >
            <ChefHat className="w-5 h-5" />
            <span>Przepisy</span>
          </button>

          <button
            onClick={() => {
              setShowSettings(false);
              setActiveTab('nutrition');
            }}
            className={`flex flex-col items-center justify-center py-2.5 gap-1 text-xs font-semibold transition ${
              !showSettings && activeTab === 'nutrition'
                ? 'text-amber-400'
                : 'text-zinc-500 hover:text-zinc-300'
            }`}
          >
            <Utensils className="w-5 h-5" />
            <span>Jadłospis</span>
          </button>

          <button
            onClick={() => {
              setShowSettings(false);
              setActiveTab('workout');
            }}
            className={`flex flex-col items-center justify-center py-2.5 gap-1 text-xs font-semibold transition ${
              !showSettings && activeTab === 'workout'
                ? 'text-amber-400'
                : 'text-zinc-500 hover:text-zinc-300'
            }`}
          >
            <Dumbbell className="w-5 h-5" />
            <span>Trening</span>
          </button>
        </div>
      </nav>
    </div>
  );
}

export default App;