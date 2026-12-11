using NutriTrack.Api.Dtos;

namespace NutriTrack.Api.Services;

public interface INutritionAiService
{
    Task<EstimatedMealResponseDto?> EstimateMealNutritionAsync(
        string userMealText,
        string? customGroqKey = null,
        string? customTavilyKey = null);

    Task<SuggestMealsResponseDto> SuggestMealsForRemainingMacrosAsync(
        SuggestMealsRequestDto request,
        string? customGroqKey = null);
}