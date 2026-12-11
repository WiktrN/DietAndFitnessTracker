namespace NutriTrack.Api.Dtos;

public record EstimateMealRequestDto(string Text);

public record EstimatedItemDto(
    string Name,
    double AmountInGrams,
    double Calories,
    double Protein,
    double Carbs,
    double Fat
);

public record EstimatedMealResponseDto(
    string MealName,
    double TotalCalories,
    double TotalProtein,
    double TotalCarbs,
    double TotalFat,
    List<EstimatedItemDto> Items
);

public record EstimateAndLogRequestDto(
    string Text,
    DateTime? Date = null,
    string MealCategory = "Posiłek"
);

public record EstimatedAndLoggedMealResponseDto(
    int MealLogId,
    DateTime Date,
    string MealCategory,
    string MealName,
    double TotalCalories,
    double TotalProtein,
    double TotalCarbs,
    double TotalFat,
    List<EstimatedItemDto> Items
);

// --- DORADCA POSIŁKÓW AI (UZUPEŁNIANIE BRAKUJĄCEGO MAKRO) ---

public record MealSlotTargetDto(
    string MealCategory,
    double TargetCalories,
    double TargetProtein,
    double TargetCarbs,
    double TargetFat
);

public record SuggestMealsRequestDto(
    List<MealSlotTargetDto> Targets,
    bool UseFridge = true,
    bool UseSavedRecipes = true,
    string? PreferencesNote = null
);

public record SuggestedMealDto(
    string MealCategory,
    string MealName,
    string SourceType, // "saved_recipe" | "fridge" | "new"
    string? BasedOnRecipeName,
    string? Instructions,
    double TotalCalories,
    double TotalProtein,
    double TotalCarbs,
    double TotalFat,
    List<EstimatedItemDto> Items
);

public record SuggestMealsResponseDto(
    List<SuggestedMealDto> Suggestions
);