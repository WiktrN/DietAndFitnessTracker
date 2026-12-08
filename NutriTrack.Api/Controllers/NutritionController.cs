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
    public async Task<ActionResult<EstimatedMealResponseDto>> EstimateMeal([FromBody] EstimateMealRequestDto dto)
    {
        if (string.IsNullOrWhiteSpace(dto.Text))
        {
            return BadRequest("Opis posiłku nie może być pusty.");
        }

        var customGroqKey = Request.Headers["X-Groq-Api-Key"].FirstOrDefault();
        var customTavilyKey = Request.Headers["X-Tavily-Api-Key"].FirstOrDefault();

        var result = await _nutritionAiService.EstimateMealNutritionAsync(
            dto.Text,
            customGroqKey,
            customTavilyKey);

        if (result == null)
        {
            return StatusCode(500, "Nie udało się przetworzyć posiłku przez AI.");
        }

        return Ok(result);
    }

    [HttpPost("estimate-and-log")]
    public async Task<ActionResult<EstimatedAndLoggedMealResponseDto>> EstimateAndLogMeal([FromBody] EstimateAndLogRequestDto dto)
    {
        if (string.IsNullOrWhiteSpace(dto.Text))
        {
            return BadRequest("Opis posiłku nie może być pusty.");
        }

        var customGroqKey = Request.Headers["X-Groq-Api-Key"].FirstOrDefault();
        var customTavilyKey = Request.Headers["X-Tavily-Api-Key"].FirstOrDefault();

        var estimated = await _nutritionAiService.EstimateMealNutritionAsync(
            dto.Text,
            customGroqKey,
            customTavilyKey);

        if (estimated == null)
        {
            return StatusCode(500, "Nie udało się przetworzyć posiłku przez AI.");
        }

        var category = string.IsNullOrWhiteSpace(dto.MealCategory) ? "Posiłek" : dto.MealCategory.Trim();

        var mealLog = new MealLog
        {
            MealName = estimated.MealName.Trim(),
            TotalCalories = estimated.TotalCalories,
            TotalProtein = estimated.TotalProtein,
            TotalCarbs = estimated.TotalCarbs,
            TotalFat = estimated.TotalFat,
            Date = dto.Date?.ToUniversalTime() ?? DateTime.UtcNow,
            MealCategory = category
        };

        _context.MealLogs.Add(mealLog);
        await _context.SaveChangesAsync();

        var response = new EstimatedAndLoggedMealResponseDto(
            MealLogId: mealLog.Id,
            Date: mealLog.Date,
            MealCategory: mealLog.MealCategory,
            MealName: mealLog.MealName,
            TotalCalories: mealLog.TotalCalories,
            TotalProtein: mealLog.TotalProtein,
            TotalCarbs: mealLog.TotalCarbs,
            TotalFat: mealLog.TotalFat,
            Items: estimated.Items
        );

        return Created($"/api/meallogs/{mealLog.Id}", response);
    }

    [HttpGet("streak")]
    public async Task<ActionResult<object>> GetLoggingStreak([FromQuery] string? referenceDate = null)
    {
        var allDates = await _context.MealLogs
            .AsNoTracking()
            .Select(m => DateOnly.FromDateTime(m.Date))
            .Distinct()
            .ToListAsync();

        var loggedSet = new HashSet<DateOnly>(allDates);
        var today = DateOnly.FromDateTime(DateTime.UtcNow);
        var refDay = DateOnly.TryParse(referenceDate, out var parsed) ? parsed : today;

        // Liczymy ciągłość wstecz od dnia odniesienia (jeśli dziś jeszcze pusto, sprawdzamy od wczoraj)
        var cursor = loggedSet.Contains(refDay) ? refDay : refDay.AddDays(-1);
        int currentStreak = 0;

        while (loggedSet.Contains(cursor))
        {
            currentStreak++;
            cursor = cursor.AddDays(-1);
        }

        // Najdłuższy rekord w historii
        int longestStreak = 0;
        int temp = 0;
        foreach (var d in allDates.OrderBy(x => x))
        {
            if (loggedSet.Contains(d.AddDays(-1)))
                temp++;
            else
                temp = 1;

            if (temp > longestStreak)
                longestStreak = temp;
        }

        return Ok(new
        {
            currentStreak,
            longestStreak,
            totalLoggedDays = loggedSet.Count
        });
    }
}