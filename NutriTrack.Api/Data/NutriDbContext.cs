using Microsoft.EntityFrameworkCore;
using NutriTrack.Api.Entities;

namespace NutriTrack.Api.Data;

public class NutriDbContext : DbContext
{
    public NutriDbContext(DbContextOptions<NutriDbContext> options) : base(options)
    {
    }

    public DbSet<Recipe> Recipes => Set<Recipe>();
    public DbSet<Ingredient> Ingredients => Set<Ingredient>();
    public DbSet<MealLog> MealLogs => Set<MealLog>();
    public DbSet<NutritionGoal> NutritionGoals => Set<NutritionGoal>();
    public DbSet<WorkoutTemplate> WorkoutTemplates => Set<WorkoutTemplate>();
    public DbSet<WorkoutTemplateExercise> WorkoutTemplateExercises => Set<WorkoutTemplateExercise>();
    public DbSet<WorkoutSession> WorkoutSessions => Set<WorkoutSession>();
    public DbSet<ExerciseSetLog> ExerciseSetLogs => Set<ExerciseSetLog>();
    public DbSet<FridgeItem> FridgeItems => Set<FridgeItem>();
}