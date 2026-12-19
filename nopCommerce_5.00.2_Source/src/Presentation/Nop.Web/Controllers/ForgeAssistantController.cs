using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Caching.Memory;
using Nop.Core;
using Nop.Core.Domain.Security;
using Nop.Services.Catalog;
using Nop.Services.Configuration;
using Nop.Services.Media;
using Nop.Services.Security;
using Nop.Services.Seo;
using Nop.Web.Controllers;

namespace Nop.Web.Controllers;

public class ForgeAssistantController : BasePublicController
{
    private readonly IProductService _products;
    private readonly IProductAttributeService _attributes;
    private readonly ICategoryService _categories;
    private readonly IPictureService _pictures;
    private readonly IUrlRecordService _urls;
    private readonly ISettingService _settings;
    private readonly IEncryptionService _encryption;
    private readonly IStoreContext _store;
    private readonly IMemoryCache _cache;
    public ForgeAssistantController(IProductService products, IProductAttributeService attributes, ICategoryService categories, IPictureService pictures,
        IUrlRecordService urls, ISettingService settings, IEncryptionService encryption, IStoreContext store, IMemoryCache cache)
    { _products=products; _attributes=attributes; _categories=categories; _pictures=pictures; _urls=urls; _settings=settings; _encryption=encryption; _store=store; _cache=cache; }

    public class ChatInput { public string Message { get; set; } public List<string> History { get; set; } }
    [HttpPost, ValidateAntiForgeryToken]
    public async Task<IActionResult> Ask([FromBody] ChatInput input)
    {
        var message = input?.Message?.Trim() ?? "";
        if (message.Length == 0 || message.Length > 500) return BadRequest();
        var ip = HttpContext.Connection.RemoteIpAddress?.ToString() ?? "local";
        var bucket = "forge-chat-" + ip;
        var hits = _cache.GetOrCreate(bucket, entry => { entry.AbsoluteExpirationRelativeToNow=TimeSpan.FromMinutes(1); return new System.Threading.SemaphoreSlim(1); });
        // Separate short lived counter for each minute.
        var countKey = bucket + "-" + DateTimeOffset.UtcNow.ToUnixTimeSeconds()/60;
        await hits.WaitAsync();
        try {
            var count = _cache.Get<int>(countKey);
            if (count >= 20) return StatusCode(429);
            _cache.Set(countKey, count + 1, TimeSpan.FromMinutes(2));
        } finally { hits.Release(); }
        if (!await _settings.GetSettingByKeyAsync("ForgeAssistant.Enabled", true)) return NotFound();
        var store = await _store.GetCurrentStoreAsync();
        var catalog = await _products.SearchProductsAsync(pageSize: 5000, storeId: store.Id, visibleIndividuallyOnly: true);
        var arabic = Regex.IsMatch(message, @"[\u0600-\u06ff]");
        var q = message.ToLowerInvariant();
        var synonyms = new Dictionary<string,string> {
            ["قفاز"]="gloves", ["قفازات"]="gloves", ["مدفئة"]="heated", ["خوذ"]="helmet", ["خوذة"]="helmet",
            ["نظارات"]="goggles", ["مبتدئ"]="beginner", ["اطفال"]="junior", ["أطفال"]="junior", ["طفل"]="junior",
            ["سنو بورد"]="snowboard", ["تزلج"]="ski", ["حذاء"]="boots", ["جاكيت"]="jacket", ["ميزانية"]="budget", ["خصم"]="coupon", ["كوبون"]="coupon",
            ["kids"]="junior", ["children"]="junior", ["kid"]="junior", ["helmets"]="helmet", ["skis"]="ski"
        };
        foreach (var pair in synonyms) q=q.Replace(pair.Key,pair.Value);
        var budget = Regex.Match(q, @"(?:under|below|budget|اقل من|أقل من|ميزانية|تحت)\s*(\d+(?:\.\d+)?)");
        decimal? max = budget.Success && decimal.TryParse(budget.Groups[1].Value, System.Globalization.NumberStyles.Number, System.Globalization.CultureInfo.InvariantCulture, out var n) ? n : null;
        var terms = new[] { "snowboard","ski","helmet","goggles","boots","bindings","poles","gloves","heated","jacket","pants","thermal","junior","beginner","advanced","back","wrist","knee","elbow","backpack","bag","beanie","hoodie","socks" }.Where(t=>q.Contains(t)).ToList();
        var cats = await _categories.GetAllCategoriesAsync(store.Id);
        var mappings = await _categories.GetProductCategoryIdsAsync(catalog.Select(p=>p.Id).ToArray());
        var keywords=Regex.Matches(q,@"[a-z0-9-]{3,}").Select(m=>m.Value).Where(t=>!new[]{"the","what","for","have","show","are","with","best","under","which","you","want","recommend"}.Contains(t)).Distinct().ToList();
        var coupon = q.Contains("coupon") || q.Contains("discount") || q.Contains("قسيم");
        // A board search should exclude clothing and other products that merely mention boards.
        var boardOnly = q.Contains("snowboard") && !new[] { "pants", "jacket", "boots", "bindings", "bag", "gloves", "helmet" }.Any(q.Contains);
        var skiOnly = terms.Contains("ski") && !terms.Contains("snowboard") && !new[] { "boots", "bindings", "poles", "helmet", "goggles", "gloves", "jacket", "pants", "socks", "bag" }.Any(q.Contains);
        var scored = catalog.Where(p=>(!max.HasValue || p.Price <= max.Value)
                && (!boardOnly || p.Name.StartsWith("Snowboard", StringComparison.OrdinalIgnoreCase) && !new[]{"Pants","Boot","Jacket","Bag","Binding"}.Any(t=>p.Name.Contains(t,StringComparison.OrdinalIgnoreCase)))
                && (!skiOnly || p.Name.Contains("Ski", StringComparison.OrdinalIgnoreCase) && !new[]{"Boot","Pole","Jacket","Pant","Glove","Sock","Helmet","Goggle","Bag"}.Any(t=>p.Name.Contains(t,StringComparison.OrdinalIgnoreCase))))
            .Select(p=> new { Product=p, Score=terms.Sum(t=>p.Name.ToLowerInvariant().Contains(t) ? 3 : (p.ShortDescription ?? "").ToLowerInvariant().Contains(t) ? 1 : 0)
                + keywords.Sum(t=>p.Name.Contains(t,StringComparison.OrdinalIgnoreCase) || (p.Sku ?? "").Equals(t,StringComparison.OrdinalIgnoreCase) ? 2 : 0) })
            .Where(x=>x.Score>0).OrderByDescending(x=>x.Score).ThenBy(x=>x.Product.Price).Take(5).ToList();
        if (q.Contains("cheapest") || q.Contains("ارخص") || q.Contains("أرخص")) scored=scored.OrderBy(x=>x.Product.Price).ToList();
        if (coupon) scored.Clear();
        var cards = new List<object>();
        var context = new List<object>();
        foreach (var item in scored)
        {
            var p=item.Product;
            var pics=await _products.GetProductPicturesByProductIdAsync(p.Id);
            var slug=await _urls.GetSeNameAsync(p);
            var image=await _pictures.GetPictureUrlAsync(pics.FirstOrDefault()?.PictureId ?? 0, 160);
            var categoryNames = mappings.TryGetValue(p.Id, out var ids) ? cats.Where(c=>ids.Contains(c.Id)).Select(c=>c.Name).ToArray() : Array.Empty<string>();
            cards.Add(new { id=p.Id, name=p.Name, price=p.Price, url="/"+slug, image });
            var attributes=new List<string>();
            foreach(var mapping in await _attributes.GetProductAttributeMappingsByProductIdAsync(p.Id)) {
                var attribute=await _attributes.GetProductAttributeByIdAsync(mapping.ProductAttributeId);
                var values=await _attributes.GetProductAttributeValuesAsync(mapping.Id);
                attributes.Add($"{attribute?.Name}: {string.Join(", ",values.Select(v=>v.Name))}");
            }
            context.Add(new { id=p.Id, name=p.Name, price=p.Price, oldPrice=p.OldPrice, stock=p.StockQuantity, sku=p.Sku, description=p.ShortDescription, categories=categoryNames, attributes, url="/"+slug });
        }
        var answer = coupon ? (arabic ? "القسائم المتاحة هي WELCOME10 بخصم 10%، وSKI20 بخصم 20 دينارًا للطلبات من 100 دينار، وWINTER15 بخصم 15% على الملابس والإكسسوارات." : "Available codes are WELCOME10 (10%), SKI20 (20 JOD on subtotals of at least 100 JOD), and WINTER15 (15% on clothing and accessories).")
            : cards.Count > 0 ? (arabic ? "هذه منتجات من المتجر قد تناسب طلبك." : "These products match your search.")
            : (arabic ? "ما نوع المعدات وميزانيتك؟ أستطيع البحث في الكتالوج." : "What equipment and budget are you looking for? I can search the catalog.");
        var key = await _settings.GetSettingByKeyAsync("ForgeAssistant.ApiKey", "");
        if (!string.IsNullOrWhiteSpace(key))
        {
            try
            {
                var endpoint=await _settings.GetSettingByKeyAsync("ForgeAssistant.ProviderUrl", "https://api.openai.com/v1/chat/completions");
                var uri=new Uri(endpoint);
                if (uri.Scheme != "https" && !(uri.Scheme == "http" && uri.IsLoopback)) throw new InvalidOperationException();
                var model=await _settings.GetSettingByKeyAsync("ForgeAssistant.Model", "gpt-4o-mini");
                var prompt=await _settings.GetSettingByKeyAsync("ForgeAssistant.SystemPrompt", DefaultPrompt);
                var history=(input.History ?? new List<string>()).TakeLast(6).Select(s=>s.Length>500?s[..500]:s);
                var payload=new { model, messages=new[] { new { role="system", content=prompt + "\nStore data: " + JsonSerializer.Serialize(context) + "\nPublic policies: shipping 3 JOD, free over 50 JOD. Coupons WELCOME10 10%, SKI20 20 JOD on subtotals of at least 100 JOD, WINTER15 15% clothing. Recent messages: " + JsonSerializer.Serialize(history) }, new { role="user", content=message } }, max_tokens=350 };
                using var client=new HttpClient(new HttpClientHandler { AllowAutoRedirect=false }) { Timeout=TimeSpan.FromSeconds(15) };
                client.DefaultRequestHeaders.Authorization=new AuthenticationHeaderValue("Bearer", _encryption.DecryptText(key));
                using var response=await client.PostAsync(uri,new StringContent(JsonSerializer.Serialize(payload),Encoding.UTF8,"application/json"));
                response.EnsureSuccessStatusCode();
                using var json=JsonDocument.Parse(await response.Content.ReadAsStringAsync());
                answer=json.RootElement.GetProperty("choices")[0].GetProperty("message").GetProperty("content").GetString() ?? answer;
            }
            catch { /* Catalog search remains available when the provider is offline. */ }
        }
        return Json(new { answer, cards });
    }
    public const string DefaultPrompt = "You are the FORGE ski store assistant. Answer in the customer's language (Arabic or English). Use only the provided store data. Recommend products by name, price and link. Ask for skill level, height, budget or boot size when needed. Never invent products or prices. Say you do not know when data is missing.";
}
