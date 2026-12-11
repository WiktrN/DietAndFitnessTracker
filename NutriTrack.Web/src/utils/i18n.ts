import { useEffect, useState } from 'react';

export type AppLanguage = 'pl' | 'en';

const STORAGE_KEY = 'nutritrack_language_v1';
const EVENT_NAME = 'nutritrack:language-changed';

export function getAppLanguage(): AppLanguage {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'en' || saved === 'pl') return saved;
  } catch {}
  return 'pl';
}

export function setAppLanguage(lang: AppLanguage): void {
  try {
    localStorage.setItem(STORAGE_KEY, lang);
    document.documentElement.lang = lang;
    window.dispatchEvent(new Event(EVENT_NAME));
  } catch {}
}

export function useLanguage(): [AppLanguage, (lang: AppLanguage) => void] {
  const [lang, setLangState] = useState<AppLanguage>(getAppLanguage);

  useEffect(() => {
    const handler = () => setLangState(getAppLanguage());
    window.addEventListener(EVENT_NAME, handler);
    return () => window.removeEventListener(EVENT_NAME, handler);
  }, []);

  return [lang, setAppLanguage];
}

export const translations = {
  pl: {
    // Nawigacja i nagłówek
    navRecipes: 'Przepisy',
    navNutrition: 'Jadłospis',
    navWorkout: 'Trening',
    fridgeTooltip: 'Moja lodówka i spiżarnia',
    settingsTooltip: 'Ustawienia aplikacji',
    rotateTitle: 'Obróć telefon do pionu',
    rotateDesc: 'Aplikacja NutriTrack jest zaprojektowana do wygodnej obsługi jedną ręką w trybie pionowym.',

    // Jadłospis
    today: 'Dziś',
    daySingle: 'dzień',
    daysPlural: 'dni',
    dailyBalance: 'Bilans dnia',
    remaining: 'Zostało',
    surplus: 'Nadwyżka',
    goalReached: 'Cel osiągnięty',
    protein: 'Białko',
    carbs: 'Węgle',
    fat: 'Tłuszcze',
    openAiAdvisor: 'Dobierz posiłki AI do pozostałego makro',
    closeAiAdvisor: 'Zamknij doradcę AI',
    useFridge: 'Użyj produktów z lodówki',
    useRecipes: 'Użyj moich przepisów',
    noItemsHint: '(brak)',
    preferencesPlaceholder: 'Preferencje (opcjonalnie): np. na szybko, bez smażenia...',
    generate: 'Generuj',
    generating: 'Generuję...',
    addToSlot: 'Dodaj do',
    inMealPlan: 'W jadłospisie',
    saveRecipe: 'Zapisz przepis',
    recipeSaved: 'Zapisano przepis',
    recipeBtn: 'Przepis',
    addManually: 'Dodaj ręcznie',
    addIngredient: '+ Kolejny składnik',
    calculateAndSave: 'Oblicz i zapisz',
    calculating: 'Liczę...',
    saveIn: 'Zapisz w',
    portions: 'Porcje',
    portionSingle: 'porcja',
    portionsFew: 'porcje',
    portionsMany: 'porcji',

    // Przepisy
    recipesTitle: 'Przepisy',
    newRecipe: 'Nowy przepis',
    editRecipe: 'Edytuj przepis',
    cancel: 'Anuluj',
    dishNamePlaceholder: 'Nazwa potrawy...',
    categoryBtn: 'Kategoria',
    descriptionBtn: 'Opis',
    portionsBtn: 'Porcje',
    manualMacroBtn: 'Ręczne makro',
    instructionsPlaceholder: 'Sposób przygotowania potrawy...',
    servingsCountLabel: 'Liczba porcji w całym przepisie:',
    ingredientsLabel: 'Składniki',
    ingredientPlaceholder: 'Składnik (np. ryż basmati)...',
    customCategory: '+ Własna',
    portionSummaryLabel: '1 porcja:',
    calculateMacroAi: 'Oblicz makro AI',
    saveChanges: 'Zapisz zmiany',
    noRecipesInCategory: 'Brak przepisów w wybranej kategorii.',
    addToMealPlan: 'Dodaj do jadłospisu',
    byPortions: 'Według porcji',
    byPlateWeight: 'Waga na talerzu (g)',
    whichMealQuestion: 'Do którego posiłku?',
    portionsCount: 'Liczba porcji',
    plateWeightGrams: 'Waga porcji (g)',
    confirm: 'Zatwierdź',

    // Trening
    workoutPlansTitle: 'Plany treningowe',
    workoutHistoryTitle: 'Historia treningów',
    orderBtn: 'Kolejność',
    doneBtn: 'Gotowe',
    historyBtn: 'Historia',
    newPlanBtn: 'Nowy plan',
    planNamePlaceholder: 'Nazwa planu...',
    exerciseNamePlaceholder: 'Nazwa ćwiczenia...',
    optionalNotePlaceholder: 'Opcjonalna notatka...',
    addExerciseBtn: '+ Kolejne ćwiczenie',
    savePlanBtn: 'Zapisz plan',
    updatePlanBtn: 'Zaktualizuj plan',
    startWorkoutBtn: 'Rozpocznij trening',
    finishWorkoutBtn: 'Zakończ trening',
    finishEditBtn: 'Zakończ edycję',
    addExerciseDuringBtn: 'Dodaj ćwiczenie',
    editSetsBtn: 'Edytuj serie',
    addSetBtn: 'Dodaj serię',
    prevCol: 'Poprzednio',
    repsCol: 'Powt.',
    weightCol: 'Ciężar (kg)',
    timeCol: 'Czas (m)',
    inclineCol: 'Nachyl. %',
    distanceCol: 'Dystans (km)',
    exercisesCount: 'Ćwiczenia',
    hideExercises: 'Ukryj ćwiczenia',
    editPlan: 'Edytuj plan',
    deletePlan: 'Usuń plan',

    // Ustawienia
    backBtn: 'Powrót',
    settingsTitle: 'Ustawienia aplikacji',
    languageSection: 'Język interfejsu',
    saveSettingsBtn: 'Zapisz ustawienia',
  },
  en: {
    // Navigation & header
    navRecipes: 'Recipes',
    navNutrition: 'Meal Plan',
    navWorkout: 'Workout',
    fridgeTooltip: 'My fridge & pantry',
    settingsTooltip: 'App settings',
    rotateTitle: 'Rotate device to portrait',
    rotateDesc: 'NutriTrack is designed for comfortable one-handed use in portrait orientation.',

    // Nutrition
    today: 'Today',
    daySingle: 'day',
    daysPlural: 'days',
    dailyBalance: 'Daily balance',
    remaining: 'Remaining',
    surplus: 'Surplus',
    goalReached: 'Goal reached',
    protein: 'Protein',
    carbs: 'Carbs',
    fat: 'Fat',
    openAiAdvisor: 'Suggest AI meals for remaining macros',
    closeAiAdvisor: 'Close AI advisor',
    useFridge: 'Use items from fridge',
    useRecipes: 'Use my saved recipes',
    noItemsHint: '(empty)',
    preferencesPlaceholder: 'Preferences (optional): e.g. quick meal, no frying...',
    generate: 'Generate',
    generating: 'Generating...',
    addToSlot: 'Add to',
    inMealPlan: 'Logged',
    saveRecipe: 'Save recipe',
    recipeSaved: 'Recipe saved',
    recipeBtn: 'Recipe',
    addManually: 'Add manually',
    addIngredient: '+ Add ingredient',
    calculateAndSave: 'Calculate & save',
    calculating: 'Calculating...',
    saveIn: 'Save in',
    portions: 'Servings',
    portionSingle: 'serving',
    portionsFew: 'servings',
    portionsMany: 'servings',

    // Recipes
    recipesTitle: 'Recipes',
    newRecipe: 'New recipe',
    editRecipe: 'Edit recipe',
    cancel: 'Cancel',
    dishNamePlaceholder: 'Dish name...',
    categoryBtn: 'Category',
    descriptionBtn: 'Notes',
    portionsBtn: 'Servings',
    manualMacroBtn: 'Manual macro',
    instructionsPlaceholder: 'Preparation steps...',
    servingsCountLabel: 'Number of servings in recipe:',
    ingredientsLabel: 'Ingredients',
    ingredientPlaceholder: 'Ingredient (e.g. basmati rice)...',
    customCategory: '+ Custom',
    portionSummaryLabel: '1 serving:',
    calculateMacroAi: 'Calculate AI macro',
    saveChanges: 'Save changes',
    noRecipesInCategory: 'No recipes in the selected category.',
    addToMealPlan: 'Add to meal plan',
    byPortions: 'By servings',
    byPlateWeight: 'Plate weight (g)',
    whichMealQuestion: 'Which meal?',
    portionsCount: 'Servings',
    plateWeightGrams: 'Portion weight (g)',
    confirm: 'Confirm',

    // Workout
    workoutPlansTitle: 'Workout plans',
    workoutHistoryTitle: 'Workout history',
    orderBtn: 'Reorder',
    doneBtn: 'Done',
    historyBtn: 'History',
    newPlanBtn: 'New plan',
    planNamePlaceholder: 'Plan name...',
    exerciseNamePlaceholder: 'Exercise name...',
    optionalNotePlaceholder: 'Optional note...',
    addExerciseBtn: '+ Add exercise',
    savePlanBtn: 'Save plan',
    updatePlanBtn: 'Update plan',
    startWorkoutBtn: 'Start workout',
    finishWorkoutBtn: 'Finish workout',
    finishEditBtn: 'Finish editing',
    addExerciseDuringBtn: 'Add exercise',
    editSetsBtn: 'Edit sets',
    addSetBtn: 'Add set',
    prevCol: 'Previous',
    repsCol: 'Reps',
    weightCol: 'Weight (kg)',
    timeCol: 'Time (m)',
    inclineCol: 'Incline %',
    distanceCol: 'Distance (km)',
    exercisesCount: 'Exercises',
    hideExercises: 'Hide exercises',
    editPlan: 'Edit plan',
    deletePlan: 'Delete plan',

    // Settings
    backBtn: 'Back',
    settingsTitle: 'App settings',
    languageSection: 'Interface language',
    saveSettingsBtn: 'Save settings',
  },
} as const;