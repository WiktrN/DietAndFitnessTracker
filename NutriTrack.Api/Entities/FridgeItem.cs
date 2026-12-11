namespace NutriTrack.Api.Entities;

public class FridgeItem
{
    public int Id { get; set; }
    public string Name { get; set; } = string.Empty;
    public string? QuantityInfo { get; set; }
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
}