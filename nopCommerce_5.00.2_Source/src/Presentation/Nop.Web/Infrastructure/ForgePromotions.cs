using Nop.Core.Domain.Discounts;
using Nop.Core.Infrastructure;
using Nop.Data;
using Nop.Services.Catalog;
using Nop.Services.Configuration;
using Nop.Services.Directory;
using Nop.Services.Discounts;
using Nop.Services.Plugins;

namespace Nop.Web.Infrastructure;

internal static class ForgePromotions
{
    internal const string Requirement = "DiscountRequirement.ForgeMinimum";
    internal record Bundle(string Key, string Name, string Arabic, string Description, string ArabicDescription,
        decimal SavingJod, string[] Skus)
    {
        public string DiscountName => $"FORGE Bundle · {Name}";
    }

    internal static readonly Bundle[] Bundles =
    [
        new("starter", "First Run Kit", "طقم أول نزلة", "Skis, comfortable boots and a helmet for your first runs.",
            "زلاجات وبوت مريح وخوذة لأول يوم على الثلج.", 20, ["SKI-001", "BTS-001", "PRT-001"]),
        new("comfort", "All-Day Ski Kit", "طقم يوم التزلج", "A longer ski set, adjustable boots and the Pro helmet.",
            "زلاجات أطول وبوت قابل للتعديل وخوذة برو.", 28, ["SKI-002", "BTS-002", "PRT-002"]),
        new("winter", "Snow Day Layers", "طقم ملابس الثلج", "A waterproof jacket, ski pants and gloves in one kit.",
            "جاكيت مقاوم للماء وبنطال تزلج وقفازات بطقم واحد.", 12, ["CLO-001", "CLO-004", "CLO-010"])
    ];

    internal static readonly string[] WheelCodes = ["SNOW5", "SNOW8", "WELCOME10"];
    internal static string RequirementKey(int id) => $"Forge.Bundle.Requirement.{id}";
}

public class ForgePromotionStartup : INopStartup
{
    public int Order => 2102;
    public void Configure(IApplicationBuilder application) { }
    public void ConfigureServices(IServiceCollection services, IConfiguration configuration) =>
        services.AddHostedService<ForgePromotionSetup>();
}

public class ForgePromotionSetup(IServiceScopeFactory scopes, ILogger<ForgePromotionSetup> logger) : IHostedService
{
    public async Task StartAsync(CancellationToken cancellationToken)
    {
        if (!DataSettingsManager.IsDatabaseInstalled())
            return;
        try
        {
            using var scope = scopes.CreateScope();
            var services = scope.ServiceProvider;
            var discounts = services.GetRequiredService<IDiscountService>();
            foreach (var (code, percentage) in new[] { ("SNOW5", 5), ("SNOW8", 8) })
            {
                if ((await discounts.GetAllDiscountsAsync(couponCode: code, showHidden: true, isActive: null))
                    .Any(discount => discount.CouponCode == code))
                    continue;
                await discounts.InsertDiscountAsync(new Discount
                {
                    Name = $"FORGE Spin & Win · {percentage}%",
                    CouponCode = code,
                    RequiresCouponCode = true,
                    UsePercentage = true,
                    DiscountPercentage = percentage,
                    DiscountType = DiscountType.AssignedToOrderTotal,
                    DiscountLimitation = DiscountLimitationType.NTimesPerCustomer,
                    LimitationTimes = 1,
                    IsActive = true
                });
            }

            var plugin = await services.GetRequiredService<IPluginService>()
                .GetPluginDescriptorBySystemNameAsync<IPlugin>(ForgePromotions.Requirement, LoadPluginsMode.InstalledOnly);
            var currencies = services.GetRequiredService<ICurrencyService>();
            var jod = await currencies.GetCurrencyByCodeAsync("JOD");
            if (plugin is null || jod is null)
                return;

            var products = services.GetRequiredService<IProductService>();
            var settings = services.GetRequiredService<ISettingService>();
            foreach (var bundle in ForgePromotions.Bundles)
            {
                var ids = new List<int>();
                foreach (var sku in bundle.Skus)
                {
                    var product = await products.GetProductBySkuAsync(sku);
                    if (product is { Deleted: false })
                        ids.Add(product.Id);
                }
                if (ids.Count != bundle.Skus.Length)
                    continue;
                var discount = (await discounts.GetAllDiscountsAsync(discountName: bundle.DiscountName,
                    showHidden: true, isActive: null)).FirstOrDefault(item => item.Name == bundle.DiscountName);
                var created = discount is null;
                if (created)
                {
                    discount = new Discount
                    {
                        Name = bundle.DiscountName,
                        DiscountAmount = await currencies.ConvertToPrimaryStoreCurrencyAsync(bundle.SavingJod, jod),
                        DiscountType = DiscountType.AssignedToOrderSubTotal,
                        DiscountLimitation = DiscountLimitationType.Unlimited,
                        IsCumulative = true
                    };
                    await discounts.InsertDiscountAsync(discount);
                }
                var rules = await discounts.GetAllDiscountRequirementsAsync(discount.Id);
                var group = rules.FirstOrDefault(item => item.IsGroup && !item.ParentId.HasValue);
                if (group is null)
                {
                    group = new DiscountRequirement
                    {
                        DiscountId = discount.Id, IsGroup = true, InteractionType = RequirementGroupInteractionType.And,
                        DiscountRequirementRuleSystemName = "FORGE bundle products"
                    };
                    await discounts.InsertDiscountRequirementAsync(group);
                }
                var rule = rules.FirstOrDefault(item => item.DiscountRequirementRuleSystemName == ForgePromotions.Requirement);
                if (rule is null)
                {
                    rule = new DiscountRequirement
                    {
                        DiscountId = discount.Id, ParentId = group.Id, DiscountRequirementRuleSystemName = ForgePromotions.Requirement
                    };
                    await discounts.InsertDiscountRequirementAsync(rule);
                }
                var key = ForgePromotions.RequirementKey(rule.Id);
                if (await settings.GetSettingByKeyAsync(key, "") != string.Join(',', ids))
                    await settings.SetSettingAsync(key, string.Join(',', ids));
                if (!created)
                    continue;
                discount.IsActive = true;
                await discounts.UpdateDiscountAsync(discount);
            }
        }
        catch (Exception ex)
        {
            logger.LogError(ex, "FORGE promotions could not be initialized.");
        }
    }

    public Task StopAsync(CancellationToken cancellationToken) => Task.CompletedTask;
}
