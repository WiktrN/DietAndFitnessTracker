using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using NutriTrack.Api.Data;
using NutriTrack.Api.Dtos;
using NutriTrack.Api.Entities;
using NutriTrack.Api.Services;

namespace NutriTrack.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
public class NutritionController : ControllerBase
{
    private readonly INutritionAiService _nutritionAiService;
    private readonly NutriDbContext _context;

    public NutritionController(INutritionAiService nutritionAiService, NutriDbContext context)
    {
        _nutritionAiService = nutritionAiService;
        _context = context;
    }

    [HttpPost("estimate")]
    public async Task<ActionResult<EstimatedMealResponseDto>> EstimateMeal(
        [FromBody] EstimateMealRequestDto request,
        [FromHeader(Name = "X-Groq-Api-Key")] string? customGroqKey = null,
        [FromHeader(Name = "X-Tavily-Api-Key")] string? customTavilyKey = null)
    {
        if (string.IsNullOrWhiteSpace(request.Text))
        {
            return BadRequest("Opis posiłku nie może być pusty.");
        }

        var result = await _nutritionAiService.EstimateMealNutritionAsync(
            request.Text,
            customGroqKey,
            customTavilyKey);

        if (result == null)
        {
            return StatusCode(502, "Nie udało się uzyskać poprawnej odpowiedzi z modelu AI.");
        }

        return Ok(result);
    }

    [HttpPost("estimate-and-log")]
    public async Task<ActionResult<EstimatedAndLoggedMealResponseDto>> EstimateAndLogMeal(
        [FromBody] EstimateAndLogRequestDto request,
        [FromHeader(Name = "X-Groq-Api-Key")] string? customGroqKey = null,
        [FromHeader(Name = "X-Tavily-Api-Key")] string? customTavilyKey = null)
    {
        if (string.IsNullOrWhiteSpace(request.Text))
        {
            return BadRequest("Opis posiłku nie może być pusty.");
        }

        var estimate = await _nutritionAiService.EstimateMealNutritionAsync(
            request.Text,
            customGroqKey,
            customTavilyKey);

        if (estimate == null)
        {
            return StatusCode(502, "Nie udało się uzyskać poprawnej odpowiedzi z modelu AI.");
        }

        var targetDate = (request.Date ?? DateTime.UtcNow).Date;

        var mealLog = new MealLog
        {
            Date = targetDate,
            MealCategory = string.IsNullOrWhiteSpace(request.MealCategory)
                ? "Posiłek"
                : request.MealCategory.Trim(),
            MealName = estimate.MealName,
            TotalCalories = estimate.TotalCalories,
            TotalProtein = estimate.TotalProtein,
            TotalCarbs = estimate.TotalCarbs,
            TotalFat = estimate.TotalFat
        };

        _context.MealLogs.Add(mealLog);
        await _context.SaveChangesAsync();

        return Ok(new EstimatedAndLoggedMealResponseDto(
            MealLogId: mealLog.Id,
            Date: mealLog.Date,
            MealCategory: mealLog.MealCategory,
            MealName: mealLog.MealName,
            TotalCalories: mealLog.TotalCalories,
            TotalProtein: mealLog.TotalProtein,
            TotalCarbs: mealLog.TotalCarbs,
            TotalFat: mealLog.TotalFat,
            Items: estimate.Items
        ));
    }

    [HttpPost("suggest-meals")]
    public async Task<ActionResult<SuggestMealsResponseDto>> SuggestMeals(
        [FromBody] SuggestMealsRequestDto request,
        [FromHeader(Name = "X-Groq-Api-Key")] string? customGroqKey = null)
    {
        if (request.Targets == null || request.Targets.Count == 0)
        {
            return BadRequest("Wybierz przynajmniej jedną porę posiłku do uzupełnienia.");
        }

        var result = await _nutritionAiService.SuggestMealsForRemainingMacrosAsync(
            request,
            customGroqKey);

        return Ok(result);
    }

    [HttpGet("streak")]
    public async Task<ActionResult<object>> GetLoggingStreak([FromQuery] DateTime? referenceDate = null)
    {
        var today = (referenceDate ?? DateTime.UtcNow).Date;

        var loggedDates = await _context.MealLogs
            .AsNoTracking()
            .Where(m => m.Date <= today)
            .Select(m => m.Date.Date)
            .Distinct()
            .OrderByDescending(d => d)
            .ToListAsync();

        if (loggedDates.Count == 0)
        {
            return Ok(new { currentStreak = 0, loggedToday = false });
        }

        bool loggedToday = loggedDates[0] == today;
        int streak = 0;
        DateTime expectedDate = loggedToday ? today : today.AddDays(-1);

        foreach (var date in loggedDates)
        {
            if (date == expectedDate)
            {
                streak++;
                expectedDate = expectedDate.AddDays(-1);
            }
            else if (date < expectedDate)
            {
                break;
            }
        }

        return Ok(new { currentStreak = streak, loggedToday });
    }
}