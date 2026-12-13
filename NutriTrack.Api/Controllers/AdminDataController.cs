using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using NutriTrack.Api.Data;
using NutriTrack.Api.Entities;

namespace NutriTrack.Api.Controllers;

public record FullBackupDto(
    int Version,
    DateTime ExportedAtUtc,
    List<NutritionGoal> NutritionGoals,
    List<MealLog> MealLogs,
    List<Recipe> Recipes,
    List<WorkoutTemplate> WorkoutTemplates,
    List<WorkoutSession> WorkoutSessions,
    List<FridgeItem> FridgeItems
);

[ApiController]
[Route("api/data")]
public class AdminDataController : ControllerBase
{
    private readonly NutriDbContext _db;

    public AdminDataController(NutriDbContext db)
    {
        _db = db;
    }

    [HttpDelete("meal-logs")]
    public async Task<IActionResult> ClearMealLogs()
    {
        await _db.MealLogs.ExecuteDeleteAsync();
        return NoContent();
    }

    [HttpDelete("recipes")]
    public async Task<IActionResult> ClearRecipes()
    {
        // 1. Odpinamy przepisy od wpisów w jadłospisie, żeby nie naruszyć klucza obcego (FK)
        await _db.MealLogs
            .Where(m => m.RecipeId != null)
            .ExecuteUpdateAsync(s => s.SetProperty(m => m.RecipeId, (int?)null));

        // 2. Usuwamy składniki i same przepisy
        await _db.Ingredients.ExecuteDeleteAsync();
        await _db.Recipes.ExecuteDeleteAsync();

        return NoContent();
    }

    [HttpDelete("workouts")]
    public async Task<IActionResult> ClearAllWorkouts()
    {
        await _db.ExerciseSetLogs.ExecuteDeleteAsync();
        await _db.WorkoutSessions.ExecuteDeleteAsync();
        await _db.WorkoutTemplateExercises.ExecuteDeleteAsync();
        await _db.WorkoutTemplates.ExecuteDeleteAsync();
        return NoContent();
    }

    [HttpGet("export")]
    public async Task<ActionResult<FullBackupDto>> ExportAll()
    {
        var goals = await _db.NutritionGoals.AsNoTracking().ToListAsync();
        var meals = await _db.MealLogs.AsNoTracking().ToListAsync();
        var recipes = await _db.Recipes
            .AsNoTracking()
            .Include(r => r.Ingredients)
            .ToListAsync();
        var templates = await _db.WorkoutTemplates
            .AsNoTracking()
            .Include(t => t.Exercises)
            .ToListAsync();
        var sessions = await _db.WorkoutSessions
            .AsNoTracking()
            .Include(s => s.Sets)
            .ToListAsync();
        var fridge = await _db.FridgeItems.AsNoTracking().ToListAsync();

        // Wyzerowanie pętli nawigacyjnych przed serializacją
        foreach (var r in recipes)
            foreach (var i in r.Ingredients)
                i.Recipe = null!;

        foreach (var t in templates)
            foreach (var e in t.Exercises)
                e.WorkoutTemplate = null!;

        foreach (var s in sessions)
        {
            s.WorkoutTemplate = null;
            foreach (var l in s.Sets)
                l.WorkoutSession = null!;
        }

        return Ok(new FullBackupDto(
            Version: 1,
            ExportedAtUtc: DateTime.UtcNow,
            NutritionGoals: goals,
            MealLogs: meals,
            Recipes: recipes,
            WorkoutTemplates: templates,
            WorkoutSessions: sessions,
            FridgeItems: fridge
        ));
    }

    [HttpPost("import")]
    public async Task<IActionResult> ImportAll([FromBody] FullBackupDto backup)
    {
        if (backup == null)
        {
            return BadRequest("Nieprawidłowy plik kopii zapasowej JSON.");
        }

        await using var tx = await _db.Database.BeginTransactionAsync();

        await _db.ExerciseSetLogs.ExecuteDeleteAsync();
        await _db.WorkoutSessions.ExecuteDeleteAsync();
        await _db.WorkoutTemplateExercises.ExecuteDeleteAsync();
        await _db.WorkoutTemplates.ExecuteDeleteAsync();
        await _db.MealLogs.ExecuteDeleteAsync();
        await _db.Ingredients.ExecuteDeleteAsync();
        await _db.Recipes.ExecuteDeleteAsync();
        await _db.NutritionGoals.ExecuteDeleteAsync();
        await _db.FridgeItems.ExecuteDeleteAsync();

        foreach (var g in backup.NutritionGoals ?? new())
        {
            g.Id = 0;
            _db.NutritionGoals.Add(g);
        }

        var templateIdMap = new Dictionary<int, int>();
        foreach (var t in backup.WorkoutTemplates ?? new())
        {
            var oldId = t.Id;
            t.Id = 0;
            foreach (var ex in t.Exercises)
            {
                ex.Id = 0;
                ex.WorkoutTemplateId = 0;
                ex.WorkoutTemplate = null!;
            }
            _db.WorkoutTemplates.Add(t);
            await _db.SaveChangesAsync();
            templateIdMap[oldId] = t.Id;
        }

        foreach (var s in backup.WorkoutSessions ?? new())
        {
            s.Id = 0;
            s.WorkoutTemplate = null;
            if (s.WorkoutTemplateId.HasValue && templateIdMap.TryGetValue(s.WorkoutTemplateId.Value, out var newTplId))
                s.WorkoutTemplateId = newTplId;
            else
                s.WorkoutTemplateId = null;

            foreach (var log in s.Sets)
            {
                log.Id = 0;
                log.WorkoutSessionId = 0;
                log.WorkoutSession = null!;
            }
            _db.WorkoutSessions.Add(s);
        }

        var recipeIdMap = new Dictionary<int, int>();
        foreach (var r in backup.Recipes ?? new())
        {
            var oldId = r.Id;
            r.Id = 0;
            foreach (var ing in r.Ingredients)
            {
                ing.Id = 0;
                ing.RecipeId = 0;
                ing.Recipe = null!;
            }
            _db.Recipes.Add(r);
            await _db.SaveChangesAsync();
            recipeIdMap[oldId] = r.Id;
        }

        foreach (var m in backup.MealLogs ?? new())
        {
            m.Id = 0;
            if (m.RecipeId.HasValue && recipeIdMap.TryGetValue(m.RecipeId.Value, out var newRecId))
                m.RecipeId = newRecId;
            else
                m.RecipeId = null;

            _db.MealLogs.Add(m);
        }

        foreach (var f in backup.FridgeItems ?? new())
        {
            f.Id = 0;
            _db.FridgeItems.Add(f);
        }

        await _db.SaveChangesAsync();
        await tx.CommitAsync();

        return NoContent();
    }
}