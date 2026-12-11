using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using NutriTrack.Api.Data;
using NutriTrack.Api.Entities;

namespace NutriTrack.Api.Controllers;

public record FridgeItemDto(int Id, string Name, string? QuantityInfo);
public record UpsertFridgeItemRequest(string Name, string? QuantityInfo);

[ApiController]
[Route("api/[controller]")]
public class FridgeController : ControllerBase
{
    private readonly NutriDbContext _context;

    public FridgeController(NutriDbContext context)
    {
        _context = context;
    }

    [HttpGet]
    public async Task<ActionResult<List<FridgeItemDto>>> GetAll()
    {
        var items = await _context.FridgeItems
            .AsNoTracking()
            .OrderByDescending(f => f.Id)
            .Select(f => new FridgeItemDto(f.Id, f.Name, f.QuantityInfo))
            .ToListAsync();

        return Ok(items);
    }

    [HttpPost]
    public async Task<ActionResult<FridgeItemDto>> Add([FromBody] UpsertFridgeItemRequest req)
    {
        if (string.IsNullOrWhiteSpace(req.Name))
        {
            return BadRequest("Podaj nazwę produktu.");
        }

        var item = new FridgeItem
        {
            Name = req.Name.Trim(),
            QuantityInfo = string.IsNullOrWhiteSpace(req.QuantityInfo) ? null : req.QuantityInfo.Trim(),
            UpdatedAt = DateTime.UtcNow
        };

        _context.FridgeItems.Add(item);
        await _context.SaveChangesAsync();

        return Ok(new FridgeItemDto(item.Id, item.Name, item.QuantityInfo));
    }

    [HttpPut("{id:int}")]
    public async Task<ActionResult<FridgeItemDto>> Update(int id, [FromBody] UpsertFridgeItemRequest req)
    {
        var item = await _context.FridgeItems.FindAsync(id);
        if (item == null) return NotFound();

        if (!string.IsNullOrWhiteSpace(req.Name))
        {
            item.Name = req.Name.Trim();
        }
        item.QuantityInfo = string.IsNullOrWhiteSpace(req.QuantityInfo) ? null : req.QuantityInfo.Trim();
        item.UpdatedAt = DateTime.UtcNow;

        await _context.SaveChangesAsync();
        return Ok(new FridgeItemDto(item.Id, item.Name, item.QuantityInfo));
    }

    [HttpDelete("{id:int}")]
    public async Task<IActionResult> Delete(int id)
    {
        var item = await _context.FridgeItems.FindAsync(id);
        if (item == null) return NotFound();

        _context.FridgeItems.Remove(item);
        await _context.SaveChangesAsync();
        return NoContent();
    }
}