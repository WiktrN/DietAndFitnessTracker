import type {
  DailyCalendarStatus,
  DailyNutritionSummary,
  EstimatedAndLoggedMealResponse,
  EstimatedItem,
  EstimatedMealResponse,
  FridgeItem,
  MealLogResponse,
  RecipeResponse,
  SetLog,
  SuggestMealsRequest,
  SuggestMealsResponse,
  WorkoutSession,
  WorkoutTemplate,
  LoggingStreakResponse,
} from '../types/api';

const API_BASE_URL = import.meta.env.VITE_API_URL ?? '/api';
const API_KEYS_STORAGE = 'nutritrack_custom_api_keys_v1';

export interface CustomApiKeys {
  groqApiKey: string;
  tavilyApiKey: string;
}

export function loadCustomApiKeys(): CustomApiKeys {
  try {
    const raw = localStorage.getItem(API_KEYS_STORAGE);
    if (!raw) return { groqApiKey: '', tavilyApiKey: '' };
    return { groqApiKey: '', tavilyApiKey: '', ...JSON.parse(raw) };
  } catch {
    return { groqApiKey: '', tavilyApiKey: '' };
  }
}

export function saveCustomApiKeys(keys: CustomApiKeys) {
  localStorage.setItem(API_KEYS_STORAGE, JSON.stringify(keys));
}

function getAiHeaders(): Record<string, string> {
  const keys = loadCustomApiKeys();
  const headers: Record<string, string> = {};
  if (keys.groqApiKey.trim()) headers['X-Groq-Api-Key'] = keys.groqApiKey.trim();
  if (keys.tavilyApiKey.trim()) headers['X-Tavily-Api-Key'] = keys.tavilyApiKey.trim();
  return headers;
}

async function request<T>(endpoint: string, options?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options?.headers ?? {}),
    },
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(errorText || `Błąd serwera (${response.status})`);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return response.json();
}

export const api = {
  // --- DIETA I AI ---
  getDailySummary: (date?: string) =>
    request<DailyNutritionSummary>(`/MealLogs/daily${date ? `?date=${date}` : ''}`),

  getMonthlyCalendarStatus: (year: number, month: number) =>
    request<DailyCalendarStatus[]>(`/MealLogs/monthly-status?year=${year}&month=${month}`),

  estimateMealOnly: (text: string) =>
    request<EstimatedMealResponse>('/Nutrition/estimate', {
      method: 'POST',
      headers: getAiHeaders(),
      body: JSON.stringify({ text }),
    }),

  estimateAndLogMeal: (text: string, date?: string, mealCategory = 'Śniadanie') =>
    request<EstimatedAndLoggedMealResponse>('/Nutrition/estimate-and-log', {
      method: 'POST',
      headers: getAiHeaders(),
      body: JSON.stringify({ text, date: date ?? null, mealCategory }),
    }),

  suggestMeals: (payload: SuggestMealsRequest) =>
    request<SuggestMealsResponse>('/Nutrition/suggest-meals', {
      method: 'POST',
      headers: getAiHeaders(),
      body: JSON.stringify(payload),
    }),

  logManualMeal: (meal: {
    mealName: string;
    totalCalories: number;
    totalProtein: number;
    totalCarbs: number;
    totalFat: number;
    date?: string;
    mealCategory: string;
  }) =>
    request<MealLogResponse>('/MealLogs', {
      method: 'POST',
      body: JSON.stringify(meal),
    }),

  deleteMealLog: (id: number) =>
    request<void>(`/MealLogs/${id}`, { method: 'DELETE' }),

  setNutritionGoal: (goal: {
    targetCalories: number;
    targetProtein: number;
    targetCarbs: number;
    targetFat: number;
    effectiveFrom?: string;
  }) =>
    request('/Goals', {
      method: 'PUT',
      body: JSON.stringify(goal),
    }),

  // --- LODÓWKA ---
  getFridgeItems: () => request<FridgeItem[]>('/Fridge'),

  addFridgeItem: (name: string, quantityInfo?: string) =>
    request<FridgeItem>('/Fridge', {
      method: 'POST',
      body: JSON.stringify({ name, quantityInfo }),
    }),

  updateFridgeItem: (id: number, name: string, quantityInfo?: string) =>
    request<FridgeItem>(`/Fridge/${id}`, {
      method: 'PUT',
      body: JSON.stringify({ name, quantityInfo }),
    }),

  deleteFridgeItem: (id: number) =>
    request<void>(`/Fridge/${id}`, { method: 'DELETE' }),

  // --- PRZEPISY ---
  getRecipes: () => request<RecipeResponse[]>('/Recipes'),

  createRecipe: (recipe: {
    name: string;
    description?: string;
    instructions?: string;
    servings: number;
    category?: string;
    ingredients: {
      name: string;
      amountInGrams: number;
      calories: number;
      protein: number;
      carbs: number;
      fat: number;
      sectionName?: string;
    }[];
  }) =>
    request<RecipeResponse>('/Recipes', {
      method: 'POST',
      body: JSON.stringify(recipe),
    }),

  updateRecipe: (
    id: number,
    recipe: {
      name: string;
      description?: string;
      instructions?: string;
      servings: number;
      category?: string;
      ingredients: {
        name: string;
        amountInGrams: number;
        calories: number;
        protein: number;
        carbs: number;
        fat: number;
        sectionName?: string;
      }[];
    }
  ) =>
    request<RecipeResponse>(`/Recipes/${id}`, {
      method: 'PUT',
      body: JSON.stringify(recipe),
    }),

  createRecipeFromAi: (payload: {
    name: string;
    description?: string;
    instructions?: string;
    servings: number;
    category?: string;
    items: EstimatedItem[];
  }) =>
    request<RecipeResponse>('/Recipes/from-ai', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  deleteRecipe: (id: number) =>
    request<void>(`/Recipes/${id}`, { method: 'DELETE' }),

  logMealFromRecipeCustom: (
    recipeId: number,
    payload: {
      weightOnPlateGrams?: number;
      servingsConsumed?: number;
      date?: string;
      mealCategory: string;
      ingredientOverrides?: { ingredientId: number; customAmountInGrams: number }[];
    }
  ) =>
    request<MealLogResponse>(`/MealLogs/from-recipe-custom/${recipeId}`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // --- TRENINGI ---
  getWorkoutTemplates: () => request<WorkoutTemplate[]>('/WorkoutTemplates'),

  createWorkoutTemplate: (template: {
    name: string;
    description?: string;
    exercises: {
      exerciseName: string;
      orderIndex: number;
      targetSets: number;
      restSeconds: number;
      notes?: string;
      muscleGroup: string;
      exerciseType: 'Strength' | 'Cardio';
    }[];
  }) =>
    request<WorkoutTemplate>('/WorkoutTemplates', {
      method: 'POST',
      body: JSON.stringify(template),
    }),

  updateWorkoutTemplate: (
    id: number,
    template: {
      name: string;
      description?: string;
      exercises: {
        exerciseName: string;
        orderIndex: number;
        targetSets: number;
        restSeconds: number;
        notes?: string;
        muscleGroup: string;
        exerciseType: 'Strength' | 'Cardio';
      }[];
    }
  ) =>
    request<WorkoutTemplate>(`/WorkoutTemplates/${id}`, {
      method: 'PUT',
      body: JSON.stringify(template),
    }),

  deleteWorkoutTemplate: (id: number) =>
    request<void>(`/WorkoutTemplates/${id}`, { method: 'DELETE' }),

  getActiveSession: async (): Promise<WorkoutSession | null> => {
    const now = new Date();
    const sessions = await request<WorkoutSession[]>(
      `/WorkoutSessions/history?year=${now.getFullYear()}&month=${now.getMonth() + 1}&limit=5`
    );
    return sessions.find((s) => !s.finishedAt) ?? null;
  },

  startWorkoutFromTemplate: (templateId: number) =>
    request<WorkoutSession>(`/WorkoutSessions/start/${templateId}`, {
      method: 'POST',
    }),

  updateSet: (setId: number, data: { weightKg: number; reps: number; isCompleted: boolean }) =>
    request<SetLog>(`/WorkoutSessions/sets/${setId}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),

  deleteSet: (setId: number) =>
    request<void>(`/WorkoutSessions/sets/${setId}`, { method: 'DELETE' }),

  addSetToSession: (
    sessionId: number,
    exerciseName: string,
    restSeconds = 120,
    muscleGroup = 'Ogólne',
    exerciseType: 'Strength' | 'Cardio' = 'Strength'
  ) =>
    request<SetLog>(`/WorkoutSessions/${sessionId}/sets`, {
      method: 'POST',
      body: JSON.stringify({ exerciseName, restSeconds, muscleGroup, exerciseType }),
    }),

  removeExerciseFromSession: (sessionId: number, exerciseName: string) =>
    request<void>(
      `/WorkoutSessions/${sessionId}/exercises/${encodeURIComponent(exerciseName)}`,
      { method: 'DELETE' }
    ),

  finishSession: (sessionId: number) =>
    request<WorkoutSession>(`/WorkoutSessions/${sessionId}/finish`, {
      method: 'POST',
    }),

  deleteWorkoutSession: (sessionId: number) =>
    request<void>(`/WorkoutSessions/${sessionId}`, { method: 'DELETE' }),

  getMonthlyWorkoutDates: (year: number, month: number) =>
    request<string[]>(`/WorkoutSessions/monthly-dates?year=${year}&month=${month}`),

  addCompletedSetToHistory: (
    sessionId: number,
    payload: {
      exerciseName: string;
      muscleGroup: string;
      exerciseType: 'Strength' | 'Cardio';
      reps: number;
      weightKg: number;
    }
  ) =>
    request<WorkoutSession>(`/WorkoutSessions/${sessionId}/history-sets`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getWorkoutHistory: (year?: number, month?: number, limit = 30) => {
    const params = new URLSearchParams();
    if (year) params.set('year', String(year));
    if (month) params.set('month', String(month));
    params.set('limit', String(limit));
    return request<WorkoutSession[]>(`/WorkoutSessions/history?${params.toString()}`);
  },

  reorderWorkoutTemplates: (orderedIds: number[]) =>
    request<void>('/WorkoutTemplates/reorder', {
      method: 'PUT',
      body: JSON.stringify(orderedIds),
    }),

  reorderRecipes: (orderedIds: number[]) =>
    request<void>('/Recipes/reorder', {
      method: 'PUT',
      body: JSON.stringify(orderedIds),
    }),

  getLoggingStreak: (referenceDate?: string) => {
    const query = referenceDate ? `?referenceDate=${encodeURIComponent(referenceDate)}` : '';
    return request<LoggingStreakResponse>(`/Nutrition/streak${query}`);
  },

  // --- CZYSZCZENIE I BACKUP JSON ---
  clearMealLogs: () =>
    request<void>('/data/meal-logs', { method: 'DELETE' }),

  clearRecipes: () =>
    request<void>('/data/recipes', { method: 'DELETE' }),

  clearWorkouts: () =>
    request<void>('/data/workouts', { method: 'DELETE' }),

  exportBackup: () =>
    request<unknown>('/data/export'),

  importBackup: (backupData: unknown) =>
    request<void>('/data/import', {
      method: 'POST',
      body: JSON.stringify(backupData),
    }),
};