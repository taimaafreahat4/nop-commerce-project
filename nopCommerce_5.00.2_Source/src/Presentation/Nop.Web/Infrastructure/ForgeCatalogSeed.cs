using Microsoft.AspNetCore.Builder;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Nop.Core.Domain.Catalog;
using Nop.Core.Domain.Discounts;
using Nop.Core.Infrastructure;
using Nop.Services.Catalog;
using Nop.Services.Discounts;
using Nop.Services.Media;
using Nop.Services.Seo;

namespace Nop.Web.Infrastructure;

// Opt-in seed runner. Existing catalog entries are preserved and new records use stable SKUs.
public class ForgeSeedStartup : INopStartup
{
    public int Order => 2100;
    public void Configure(IApplicationBuilder application) { }
    public void ConfigureServices(IServiceCollection services, IConfiguration configuration)
    {
        if (Environment.GetEnvironmentVariable("FORGE_SEED") == "1")
            services.AddHostedService<ForgeSeedRunner>();
    }
}

public class ForgeSeedRunner : IHostedService
{
    private readonly IServiceScopeFactory _scopes;
    private readonly IHostApplicationLifetime _lifetime;
    private readonly ILogger<ForgeSeedRunner> _logger;
    public ForgeSeedRunner(IServiceScopeFactory scopes, IHostApplicationLifetime lifetime, ILogger<ForgeSeedRunner> logger)
    { _scopes = scopes; _lifetime = lifetime; _logger = logger; }

    public Task StartAsync(CancellationToken token)
    {
        _lifetime.ApplicationStarted.Register(() => Task.Run(async () =>
        {
            try { await SeedAsync(); _logger.LogInformation("FORGE SEED COMPLETE"); }
            catch (Exception ex) { _logger.LogError(ex, "FORGE SEED FAILED"); }
            finally { _lifetime.StopApplication(); }
        }));
        return Task.CompletedTask;
    }
    public Task StopAsync(CancellationToken token) => Task.CompletedTask;

    private async Task SeedAsync()
    {
        using var scope = _scopes.CreateScope();
        var sp = scope.ServiceProvider;
        var cats = sp.GetRequiredService<ICategoryService>();
        var products = sp.GetRequiredService<IProductService>();
        var pictures = sp.GetRequiredService<IPictureService>();
        var urls = sp.GetRequiredService<IUrlRecordService>();
        var discounts = sp.GetRequiredService<IDiscountService>();
        var root = Path.Combine(AppContext.BaseDirectory, "ForgeImages");
        if (!Directory.Exists(root))
            root = Path.Combine(Directory.GetCurrentDirectory(), "ForgeImages");
        var existing = await cats.GetAllCategoriesAsync(showHidden: true);
        var demoNames = new HashSet<string>(StringComparer.OrdinalIgnoreCase)
        { "Computers","Electronics","Apparel","Desktops","Notebooks","Software","Camera & photo","Cell phones","Others","Shoes","Clothing","Accessories","Digital downloads","Books","Jewelry","Gift Cards" };
        foreach (var cat in existing.Where(c => demoNames.Contains(c.Name) && c.Published))
        { cat.Published = false; cat.ShowOnHomepage = false; await cats.UpdateCategoryAsync(cat); }
        // Only products belonging to the known sample SKUs are unpublished.
        foreach (var sku in DemoSkus.Split(' ', StringSplitOptions.RemoveEmptyEntries))
        {
            var product = await products.GetProductBySkuAsync(sku);
            if (product == null || !product.Published) continue;
            product.Published = false; product.ShowOnHomepage = false;
            await products.UpdateProductAsync(product);
        }
        var categoryIds = new List<int>();
        for (var group = 0; group < 4; group++)
        {
            var name = CategoryNames[group];
            var cat = existing.FirstOrDefault(c => c.Name == name);
            if (cat == null)
            {
                var pic = await pictures.InsertPictureAsync(await File.ReadAllBytesAsync(Path.Combine(root, $"category-{group+1}.jpg")), "image/jpeg", $"forge-category-{group+1}", name, name);
                cat = new Category { Name = name, Description = $"<p>{CategoryDescriptions[group]}</p>", MetaTitle = name + " | FORGE", MetaDescription = CategoryDescriptions[group], PictureId = pic.Id, Published = true, ShowOnHomepage = true, DisplayOrder = group + 1, PageSize = 12, CreatedOnUtc = DateTime.UtcNow, UpdatedOnUtc = DateTime.UtcNow };
                await cats.InsertCategoryAsync(cat);
                await urls.SaveSlugAsync(cat, await urls.ValidateSeNameAsync(cat, "", name, true), 0);
            }
            categoryIds.Add(cat.Id);
            var ids = new List<int>();
            var rows = Catalog[group].Split('\n', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
            for (var i = 0; i < rows.Length; i++)
            {
                var fields = rows[i].Split('|');
                var sku = $"{Prefixes[group]}-{i+1:000}";
                var product = await products.GetProductBySkuAsync(sku);
                if (product == null)
                {
                    var price = decimal.Parse(fields[1], System.Globalization.CultureInfo.InvariantCulture);
                    var nameText = fields[0];
                    var feature = fields[2];
                    var level = fields[3];
                    var shortText = $"{nameText} is designed for {level.ToLowerInvariant()} riders. {feature}.";
                    product = new Product {
                        Name = nameText, Sku = sku, ShortDescription = shortText,
                        FullDescription = $"<p>{shortText}</p><ul><li>{feature}</li><li>Riding level: {level}</li><li>Designed for winter mountain use</li></ul>",
                        MetaTitle = nameText + " | FORGE", MetaDescription = shortText,
                        ProductType = ProductType.SimpleProduct, VisibleIndividually = true, Published = true,
                        ShowOnHomepage = i < 2, MarkAsNew = i == 2 || (group < 2 && i == 3),
                        Price = price, OldPrice = i % 5 == 0 ? Math.Round(price * 1.12m, 2) : 0,
                        ManageInventoryMethod = ManageInventoryMethod.ManageStock, StockQuantity = 15 + i,
                        OrderMinimumQuantity = 1, OrderMaximumQuantity = 10, IsShipEnabled = true,
                        Weight = decimal.Parse(fields[4], System.Globalization.CultureInfo.InvariantCulture),
                        AllowCustomerReviews = true, CreatedOnUtc = DateTime.UtcNow, UpdatedOnUtc = DateTime.UtcNow
                    };
                    await products.InsertProductAsync(product);
                    await urls.SaveSlugAsync(product, await urls.ValidateSeNameAsync(product, "", nameText, true), 0);
                    await cats.InsertProductCategoryAsync(new ProductCategory { ProductId = product.Id, CategoryId = cat.Id, DisplayOrder = i });
                    var pic = await pictures.InsertPictureAsync(await File.ReadAllBytesAsync(Path.Combine(root, $"{Prefixes[group]}-{i+1:000}.jpg")), "image/jpeg", sku.ToLowerInvariant(), nameText, nameText);
                    await products.InsertProductPictureAsync(new ProductPicture { ProductId = product.Id, PictureId = pic.Id, DisplayOrder = 1 });
                }
                ids.Add(product.Id);
            }
            for (var i = 0; i < ids.Count; i++)
            {
                var related = await products.GetRelatedProductsByProductId1Async(ids[i], true);
                for (var offset = 1; offset <= 2; offset++)
                {
                    var other = ids[(i + offset) % ids.Count];
                    if (!related.Any(r => r.ProductId2 == other))
                        await products.InsertRelatedProductAsync(new RelatedProduct { ProductId1 = ids[i], ProductId2 = other, DisplayOrder = offset });
                }
            }
        }
        var allDiscounts = await discounts.GetAllDiscountsAsync();
        async Task<Discount> AddDiscount(string name, string code, decimal amount, bool percent, DiscountType type)
        {
            var d = allDiscounts.FirstOrDefault(x => x.Name == name);
            if (d != null) return d;
            d = new Discount { Name = name, CouponCode = code, RequiresCouponCode = !string.IsNullOrEmpty(code), UsePercentage = percent, DiscountPercentage = percent ? amount : 0, DiscountAmount = percent ? 0 : amount, DiscountType = type, IsActive = true,
                StartDateUtc = string.IsNullOrEmpty(code) ? null : DateTime.UtcNow.Date.AddDays(-1),
                EndDateUtc = string.IsNullOrEmpty(code) ? null : DateTime.UtcNow.Date.AddDays(365),
                DiscountLimitation = string.IsNullOrEmpty(code) ? DiscountLimitationType.Unlimited : DiscountLimitationType.NTimesOnly,
                LimitationTimes = string.IsNullOrEmpty(code) ? 0 : 1000 };
            await discounts.InsertDiscountAsync(d); return d;
        }
        await AddDiscount("FORGE Welcome", "WELCOME10", 10, true, DiscountType.AssignedToOrderTotal);
        await AddDiscount("FORGE Ski 20", "SKI20", 20, false, DiscountType.AssignedToOrderTotal);
        var winter = await AddDiscount("FORGE Winter", "WINTER15", 15, true, DiscountType.AssignedToCategories);
        var boots = await AddDiscount("FORGE Boots", "", 5, true, DiscountType.AssignedToCategories);
        foreach (var pair in new[] { (winter, categoryIds[3]), (boots, categoryIds[1]) })
            if (await cats.GetDiscountAppliedToCategoryAsync(pair.Item2, pair.Item1.Id) == null)
                await cats.InsertDiscountCategoryMappingAsync(new DiscountCategoryMapping { DiscountId = pair.Item1.Id, EntityId = pair.Item2 });
    }
    private static readonly string[] CategoryNames = { "Skis & Snowboards", "Boots & Bindings", "Protection & Goggles", "Clothing & Accessories" };
    private static readonly string[] CategoryDescriptions = { "Explore alpine skis and snowboards for every mountain and riding level.", "Find boots, bindings and poles for a comfortable, responsive setup.", "Shop helmets, goggles and protective layers for winter riding.", "Stay warm and dry with mountain clothing and practical accessories." };
    private static readonly string[] Prefixes = { "SKI", "BTS", "PRT", "CLO" };
    private const string DemoSkus = "COMP_CUST DS_VA3_PC LE_IC_600 AP_MBP_13 AS_551_LP SM_900_PU HP_SPX_UB HP_ESB_15 LE_TX1_CL AD_CS4_PH MS_WIN_8P SF_PRO_11 N5500DS_0 N5500DS_B N5500DS_R LT_MIR_DC APPLE_CAM M8_HTC_5L OM_HTC_BL N_1020_LU A_16_128T SG_24_256B BP_20_WSP TC_78I_UN PT_SPK_SN NK_FRC_RS AD_C80_RS NK_ZSJ_MM NK_TLS_RS WM_OVR_TS CS_TSHIRT LV_511_JN OB_HAT_PR RH_CHK_BL RB_AVR_SG FR_451_RB FIRST_PRP PRIDE_PRJ EG_GEM_NL FL_GIRL_B VS_ENG_RN VG_CR_025 PG_CR_050 PG_CR_100 NIGHT_VSN IF_YOU_WT SCI_FAITH";
    private static readonly string[] Catalog = {
@"Beginner Ski Set 145|125|Forgiving short turns with included bindings|Beginner|4.2
Beginner Ski Set 155|145|Easy edge transitions with included bindings|Beginner|4.5
Alpine Ski Pro 150|235|Responsive piste construction|Advanced|4.1
Alpine Ski Pro 160|255|Stable edge grip on groomed slopes|Advanced|4.6
Alpine Ski Pro 170|275|Long radius carving response|Advanced|4.9
All-Mountain Ski 158|210|Versatile profile for mixed terrain|Intermediate|4.3
All-Mountain Ski 168|230|Balanced flotation and edge control|Intermediate|4.8
Freeride Ski 172|310|Wide platform for soft snow|Advanced|5.1
Race Ski Carbon 165|385|Light carbon reinforced construction|Advanced|4.4
Junior Ski 120|75|Lightweight junior ski profile|Beginner|2.8
Junior Ski 130|85|Easy flex for growing riders|Beginner|3.1
Snowboard Basic 148|135|Forgiving all purpose profile|Beginner|3.2
Snowboard All-Mountain 155|195|Versatile directional shape|Intermediate|3.6
Snowboard Freestyle 158|215|Twin shape for park riding|Intermediate|3.8
Snowboard Powder 162|265|Tapered shape for soft snow|Advanced|4.0",
@"Comfort Ski Boots 70|90|Soft flex for relaxed turns|Beginner|3.4
Comfort Ski Boots 80|105|Comfort liner with adjustable buckles|Beginner|3.6
Performance Ski Boots 90|145|Supportive shell for controlled turns|Intermediate|3.8
Race Ski Boots 110|220|Stiff shell for precise response|Advanced|4.1
Junior Ski Boots|65|Light shell with easy buckles|Beginner|2.2
Snowboard Boots Basic|85|Cushioned liner for first turns|Beginner|2.5
Snowboard Boots Pro|150|Supportive snowboard boot fit|Advanced|2.9
Quick-Lock Ski Bindings|70|Adjustable ski binding system|Beginner|1.8
All-Mountain Bindings|95|Versatile binding for mixed terrain|Intermediate|1.9
Race Bindings|145|Responsive binding for piste use|Advanced|2.1
Junior Bindings|45|Light binding for junior skis|Beginner|1.3
Freestyle Bindings|90|Flexible straps for freestyle riding|Intermediate|1.7
Adjustable Ski Poles|28|Adjustable length for everyday use|Intermediate|0.6
Carbon Ski Poles|65|Light carbon shafts|Advanced|0.5
Junior Ski Poles|18|Light poles for junior riders|Beginner|0.4",
@"Snow Helmet Basic|35|Ventilated shell with padded lining|Beginner|0.5
Snow Helmet Pro|75|Adjustable ventilation and fit dial|Advanced|0.6
Junior Snow Helmet|30|Adjustable fit for junior riders|Beginner|0.4
Helmet With Visor|85|Integrated visor for wind protection|Intermediate|0.7
Ski Goggles Clear|22|Clear lens for low light|Beginner|0.2
Ski Goggles Smoke|30|Tinted lens for bright conditions|Intermediate|0.2
Anti-Fog Goggles Pro|48|Ventilated lens design|Advanced|0.3
UV Protection Goggles|38|Tinted lens for daytime riding|Intermediate|0.2
Neck Warmer|9|Soft fleece neck coverage|Beginner|0.1
Wrist Guards|15|Adjustable wrist support|Beginner|0.3
Knee Protection|20|Padded knee coverage|Intermediate|0.4
Elbow Protection|18|Flexible elbow pads|Intermediate|0.3
Back Protection Vest|55|Padded back coverage|Advanced|0.8
Ski Socks Thermal|12|Cushioned thermal knit|Beginner|0.2
Complete Protection Set|95|Coordinated helmet and protective pads|Beginner|1.8",
@"Waterproof Ski Jacket|75|Weather resistant outer shell|Intermediate|0.8
Premium Ski Jacket|115|Insulated shell with adjustable hood|Advanced|1.0
Snowboard Jacket|85|Relaxed fit for snowboard riding|Intermediate|0.9
Ski Pants Basic|42|Insulated pants with adjustable waist|Beginner|0.6
Ski Pants Pro|75|Weather resistant pants with venting|Advanced|0.8
Snowboard Pants|55|Relaxed fit with reinforced cuffs|Intermediate|0.7
Thermal Base Layer|32|Stretch thermal top and leggings set|Beginner|0.4
Thermal Shirt|18|Close fit moisture managing layer|Beginner|0.2
Thermal Leggings|17|Stretch thermal leg layer|Beginner|0.2
Waterproof Gloves|23|Insulated gloves with adjustable cuffs|Beginner|0.3
Heated Ski Gloves|65|Rechargeable warmth for cold days|Intermediate|0.5
Fleece Hoodie|28|Soft mid layer for winter outings|Beginner|0.5
Winter Beanie|9|Stretch knit winter headwear|Beginner|0.1
Waterproof Backpack|42|Weather resistant storage for mountain days|Intermediate|0.7
Equipment Travel Bag|48|Roomy padded storage for equipment|Beginner|1.2"
    };
}
