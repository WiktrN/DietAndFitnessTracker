using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using NutriTrack.Api.Data;

namespace NutriTrack.Api.Controllers
{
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
    }
}