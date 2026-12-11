using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using NutriTrack.Api.Data;
using NutriTrack.Api.Dtos;

namespace NutriTrack.Api.Services;

public class OpenAiCompatibleNutritionService : INutritionAiService
{
    private readonly HttpClient _httpClient;
    private readonly IConfiguration _configuration;
    private readonly IProductResearchService _productResearchService;
    private readonly NutriDbContext _db;

    public OpenAiCompatibleNutritionService(
        HttpClient httpClient,
        IConfiguration configuration,
        IProductResearchService productResearchService,
        NutriDbContext db)
    {
        _httpClient = httpClient;
        _configuration = configuration;
        _productResearchService = productResearchService;
        _db = db;
    }

    public async Task<EstimatedMealResponseDto?> EstimateMealNutritionAsync(
        string userMealText,
        string? customGroqKey = null,
        string? customTavilyKey = null)
    {
        var apiKey = !string.IsNullOrWhiteSpace(customGroqKey)
            ? customGroqKey.Trim()
            : _configuration["AiConfig:ApiKey"];
        var baseUrl = _configuration["AiConfig:BaseUrl"] ?? "https://api.groq.com/openai/v1/chat/completions";
        var model = _configuration["AiConfig:Model"] ?? "openai/gpt-oss-120b";

        if (string.IsNullOrWhiteSpace(apiKey))
        {
            throw new InvalidOperationException("Brak klucza API w konfiguracji AiConfig:ApiKey oraz w Ustawieniach.");
        }

        var queries = await ExtractSearchQueriesAsync(userMealText, baseUrl.Trim(), apiKey.Trim(), model.Trim());

        var verifiedLabelsContext = await _productResearchService.GatherNutritionContextAsync(
            userMealText,
            queries,
            customTavilyKey);

        var systemPrompt = @"
Jesteś precyzyjnym kalkulatorem wartości odżywczych i dietetykiem klinicznym.
Analizujesz opis posiłku użytkownika oraz dostarczone dane z etykiet produktów (jeśli zostały znalezione w bazach zewnętrznych).

Zasady obliczeń:
1. Priorytet etykiet:
  - Jeśli w sekcji 'DANE Z ETYKIET' znajdują się wartości na 100g/100ml dla danego produktu, użyj ich jako bazy do obliczeń zamiast ogólnych uśrednień.
  - Jeśli użytkownik podał w opisie konkretną wartość z opakowania (np. '28g białka na opakowanie'), bezwzględnie ją uwzględnij.
2. Obróbka termiczna i moment ważenia:
  - Jeśli produkt był ważony PO obróbce termicznej (po usmażeniu, upieczeniu, ugotowaniu, wyjęciu z airfryera), uwzględnij utratę wody (yield factor ~20-25% dla mięs i frytek) lub wchłonięcie wody (kasze, ryż, makaron).
  - Jeśli podano ważenie PRZED obróbką lub nie podano momentu ważenia, użyj wartości surowego/suchego produktu z etykiety.
3. Nazwa posiłku ('mealName'):
  - Jeśli posiłek ma 1-2 składniki, podaj ich zwięzłą nazwę (np. 'Skyr naturalny + Granola truskawkowa').
  - Jeśli posiłek ma 3 lub więcej składników, nadaj mu krótką, naturalną nazwę całego zestawu/potrawy (maksymalnie 70 znaków), zamiast sklejać wszystkie nazwy plusem.
4. Format JSON:
  - Zwróć WYŁĄCZNIE poprawny obiekt JSON o dokładnie następującej strukturze:
{
  ""mealName"": ""Krótka nazwa całego posiłku"",
  ""items"": [
    {
      ""name"": ""Nazwa składnika wraz z przyjętym wariantem (np. surowy / po usmażeniu)"",
      ""amountInGrams"": 100.0,
      ""calories"": 150.0,
      ""protein"": 20.0,
      ""carbs"": 5.0,
      ""fat"": 5.0
    }
  ]
}";

        var userContent = string.IsNullOrWhiteSpace(verifiedLabelsContext)
            ? $"Wylicz dokładne wartości odżywcze dla posiłku: {userMealText}"
            : $"Posiłek użytkownika: {userMealText}\n\nDANE Z ETYKIET (wartości referencyjne na 100g/100ml):\n{verifiedLabelsContext}";

        var contentText = await SendChatCompletionAsync(
            baseUrl.Trim(),
            apiKey.Trim(),
            model.Trim(),
            systemPrompt,
            userContent);

        if (string.IsNullOrWhiteSpace(contentText))
        {
            return null;
        }

        var parsed = JsonSerializer.Deserialize<EstimatedMealResponseDto>(contentText.Trim(), new JsonSerializerOptions
        {
            PropertyNameCaseInsensitive = true
        });

        if (parsed == null)
        {
            return null;
        }

        var items = parsed.Items ?? new List<EstimatedItemDto>();
        return parsed with
        {
            Items = items,
            TotalCalories = Math.Round(items.Sum(i => i.Calories), 1),
            TotalProtein = Math.Round(items.Sum(i => i.Protein), 1),
            TotalCarbs = Math.Round(items.Sum(i => i.Carbs), 1),
            TotalFat = Math.Round(items.Sum(i => i.Fat), 1)
        };
    }

    public async Task<SuggestMealsResponseDto> SuggestMealsForRemainingMacrosAsync(
        SuggestMealsRequestDto request,
        string? customGroqKey = null)
    {
        var apiKey = !string.IsNullOrWhiteSpace(customGroqKey)
            ? customGroqKey.Trim()
            : _configuration["AiConfig:ApiKey"];
        var baseUrl = _configuration["AiConfig:BaseUrl"] ?? "https://api.groq.com/openai/v1/chat/completions";
        var model = _configuration["AiConfig:Model"] ?? "openai/gpt-oss-120b";

        if (string.IsNullOrWhiteSpace(apiKey))
        {
            throw new InvalidOperationException("Brak klucza API Groq w konfiguracji oraz w Ustawieniach.");
        }

        var fridgeContext = "Brak danych lub wyłączone.";
        if (request.UseFridge)
        {
            var fridgeItems = await _db.FridgeItems.AsNoTracking().ToListAsync();
            fridgeContext = fridgeItems.Count == 0
                ? "Lodówka jest obecnie pusta."
                : string.Join("\n", fridgeItems.Select(f =>
                    $"- {f.Name}{(string.IsNullOrWhiteSpace(f.QuantityInfo) ? "" : $" ({f.QuantityInfo})")}"));
        }

        var recipesContext = "Brak zapisanych przepisów lub wyłączone.";
        if (request.UseSavedRecipes)
        {
            var recipes = await _db.Recipes
                .AsNoTracking()
                .Include(r => r.Ingredients)
                .ToListAsync();

            if (recipes.Count == 0)
            {
                recipesContext = "Użytkownik nie ma jeszcze żadnych zapisanych przepisów.";
            }
            else
            {
                recipesContext = string.Join("\n\n", recipes.Select(r =>
                {
                    var totalKcal = Math.Round(r.Ingredients.Sum(i => i.Calories), 1);
                    var totalP = Math.Round(r.Ingredients.Sum(i => i.Protein), 1);
                    var totalC = Math.Round(r.Ingredients.Sum(i => i.Carbs), 1);
                    var totalF = Math.Round(r.Ingredients.Sum(i => i.Fat), 1);
                    var ings = string.Join(", ", r.Ingredients.Select(i => $"{i.Name} {i.AmountInGrams}g"));
                    return $"Przepis: \"{r.Name}\" (Kategoria: {r.Category}, Porcje: {r.Servings}, Całość: {totalKcal} kcal | B:{totalP}g W:{totalC}g T:{totalF}g)\n  Składniki: {ings}";
                }));
            }
        }

        var targetsText = string.Join("\n", request.Targets.Select(t =>
            $"- Pora posiłku: \"{t.MealCategory}\" -> Cel: ok. {Math.Round(t.TargetCalories)} kcal (Białko: {Math.Round(t.TargetProtein)}g, Węglowodany: {Math.Round(t.TargetCarbs)}g, Tłuszcze: {Math.Round(t.TargetFat)}g)"));

        var systemPrompt = @"
Jesteś praktycznym dietetykiem i kucharzem. Użytkownik potrzebuje zaplanować jeden lub kilka posiłków na resztę dnia, aby domknąć swój cel kaloryczny i makroskładniki.

Zasady dobierania posiłków:
1. Dla KAŻDEJ pory posiłku z sekcji 'DOCELOWE POSIŁKI' wygeneruj dokładnie jedną propozycję dania pasującego charakterem do pory dnia (np. śniadanie na słodko/jajecznie, obiad ciepły z białkiem i węglami, kolacja lżejsza).
2. Priorytet źródeł:
  - Jeśli włączono 'ZAPISANE PRZEPISY UŻYTKOWNIKA' i któryś przepis pasuje do danej pory dnia, możesz go wykorzystać i proporcjonalnie przeskalować gramaturę składników (albo lekko zmodyfikować dodatki), żeby trafić w docelowe kcal i makro! Wtedy ustaw 'sourceType': 'saved_recipe' oraz 'basedOnRecipeName' na dokładną nazwę tego przepisu.
  - Jeśli włączono 'ZAWARTOŚĆ LODÓWKI', maksymalnie wykorzystaj składniki, które użytkownik ma już w domu (ustaw 'sourceType': 'fridge').
  - Jeśli brakuje składników w lodówce lub przepisach, zaproponuj prosty, szybki w przygotowaniu posiłek z łatwo dostępnych produktów ('sourceType': 'new').
3. Precyzja makro:
  - Suma kalorii i makroskładników w 'items' powinna możliwie dokładnie odpowiadać celowi dla danego posiłku (tolerancja ok. +/- 5%).
4. Format odpowiedzi:
  - Zwróć WYŁĄCZNIE poprawny obiekt JSON (bez żadnego wstępu ani komentarzy) o dokładnie takiej strukturze:
{
  ""suggestions"": [
    {
      ""mealCategory"": ""Dokładna nazwa pory posiłku z zapytania"",
      ""mealName"": ""Krótka nazwa posiłku (max 70 znaków)"",
      ""sourceType"": ""saved_recipe | fridge | new"",
      ""basedOnRecipeName"": null,
      ""instructions"": ""Krótki opis przygotowania w 2-3 zdaniach"",
      ""items"": [
        {
          ""name"": ""Nazwa składnika"",
          ""amountInGrams"": 150.0,
          ""calories"": 200.0,
          ""protein"": 25.0,
          ""carbs"": 10.0,
          ""fat"": 5.0
        }
      ]
    }
  ]
}";

        var userPrompt = $@"
DOCELOWE POSIŁKI DO ZAPLANOWANIA:
{targetsText}

ZAWARTOŚĆ LODÓWKI:
{fridgeContext}

ZAPISANE PRZEPISY UŻYTKOWNIKA:
{recipesContext}

DODATKOWE UWAGI UŻYTKOWNIKA:
{(string.IsNullOrWhiteSpace(request.PreferencesNote) ? "Brak" : request.PreferencesNote)}";

        var contentText = await SendChatCompletionAsync(
            baseUrl.Trim(),
            apiKey.Trim(),
            model.Trim(),
            systemPrompt,
            userPrompt);

        if (string.IsNullOrWhiteSpace(contentText))
        {
            throw new InvalidOperationException("Model AI zwrócił pustą odpowiedź. Spróbuj ponownie.");
        }

        SuggestMealsResponseDto? parsed;
        try
        {
            parsed = JsonSerializer.Deserialize<SuggestMealsResponseDto>(contentText.Trim(), new JsonSerializerOptions
            {
                PropertyNameCaseInsensitive = true
            });
        }
        catch (JsonException)
        {
            throw new InvalidOperationException("Model AI zwrócił nieprawidłowy format JSON. Spróbuj ponownie.");
        }

        if (parsed?.Suggestions == null || parsed.Suggestions.Count == 0)
        {
            throw new InvalidOperationException("AI nie wygenerowało żadnej propozycji posiłku. Spróbuj ponownie.");
        }

        var normalized = parsed.Suggestions.Select(s =>
        {
            var items = s.Items ?? new List<EstimatedItemDto>();
            return s with
            {
                Items = items,
                TotalCalories = Math.Round(items.Sum(i => i.Calories), 1),
                TotalProtein = Math.Round(items.Sum(i => i.Protein), 1),
                TotalCarbs = Math.Round(items.Sum(i => i.Carbs), 1),
                TotalFat = Math.Round(items.Sum(i => i.Fat), 1)
            };
        }).ToList();

        return new SuggestMealsResponseDto(normalized);
    }

    private async Task<List<string>> ExtractSearchQueriesAsync(
        string userMealText,
        string baseUrl,
        string apiKey,
        string model)
    {
        var extractionPrompt = @"
Wyodrębnij z opisu posiłku listę nazw konkretnych produktów (wraz z marką, jeśli została podana), aby wyszukać ich tabele wartości odżywczych.
Zwróć WYŁĄCZNIE obiekt JSON w formacie: { ""queries"": [""produkt 1"", ""produkt 2""] }.";

        var responseJson = await SendChatCompletionAsync(
            baseUrl,
            apiKey,
            model,
            extractionPrompt,
            userMealText);

        if (string.IsNullOrWhiteSpace(responseJson))
        {
            return new List<string>();
        }

        try
        {
            using var doc = JsonDocument.Parse(responseJson);
            if (doc.RootElement.TryGetProperty("queries", out var queriesProp) &&
                queriesProp.ValueKind == JsonValueKind.Array)
            {
                return queriesProp.EnumerateArray()
                    .Select(q => q.GetString() ?? string.Empty)
                    .Where(s => !string.IsNullOrWhiteSpace(s))
                    .ToList();
            }
        }
        catch
        {
        }

        return new List<string>();
    }

    private async Task<string?> SendChatCompletionAsync(
        string baseUrl,
        string apiKey,
        string model,
        string systemPrompt,
        string userContent)
    {
        var requestBody = new
        {
            model = model,
            temperature = 0.2,
            max_tokens = 8192,
            reasoning_effort = "low",
            messages = new[]
            {
                new { role = "system", content = systemPrompt },
                new { role = "user", content = userContent }
            }
        };

        using var request = new HttpRequestMessage(HttpMethod.Post, baseUrl)
        {
            Content = new StringContent(JsonSerializer.Serialize(requestBody), Encoding.UTF8, "application/json")
        };

        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", apiKey);

        var response = await _httpClient.SendAsync(request);

        if (!response.IsSuccessStatusCode)
        {
            var errorDetails = await response.Content.ReadAsStringAsync();
            throw new HttpRequestException($"Błąd API AI ({response.StatusCode}): {errorDetails}");
        }

        var responseJson = await response.Content.ReadAsStringAsync();
        using var doc = JsonDocument.Parse(responseJson);

        var messageEl = doc.RootElement
            .GetProperty("choices")[0]
            .GetProperty("message");

        var rawContent = messageEl.TryGetProperty("content", out var contentProp)
            ? contentProp.GetString()
            : null;

        return ExtractJsonObject(rawContent);
    }

    private static string? ExtractJsonObject(string? raw)
    {
        if (string.IsNullOrWhiteSpace(raw))
        {
            return null;
        }

        var trimmed = raw.Trim();

        if (trimmed.StartsWith("```"))
        {
            var firstNewline = trimmed.IndexOf('\n');
            if (firstNewline >= 0)
            {
                trimmed = trimmed[(firstNewline + 1)..];
            }
            if (trimmed.EndsWith("```"))
            {
                trimmed = trimmed[..^3].Trim();
            }
        }

        var start = trimmed.IndexOf('{');
        var end = trimmed.LastIndexOf('}');
        if (start >= 0 && end > start)
        {
            return trimmed[start..(end + 1)];
        }

        return trimmed;
    }
}