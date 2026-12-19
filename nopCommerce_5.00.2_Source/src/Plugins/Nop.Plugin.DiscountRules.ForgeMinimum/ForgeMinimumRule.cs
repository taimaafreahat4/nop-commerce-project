using Nop.Core.Domain.Orders;
using Nop.Core.Domain.Discounts;
using Nop.Core.Infrastructure;
using System.Threading.Tasks;
using Nop.Services.Configuration;
using Nop.Services.Discounts;
using Nop.Services.Orders;
using Nop.Services.Catalog;
using Nop.Services.Directory;
using Nop.Services.Plugins;

namespace Nop.Plugin.DiscountRules.ForgeMinimum;

public class ForgeMinimumRule : BasePlugin, IDiscountRequirementRule
{
    private readonly IShoppingCartService cart;
    private readonly IProductService products;
    private readonly ICurrencyService currencyService;
    private readonly ISettingService settings;
    public ForgeMinimumRule(IShoppingCartService cart, IProductService products, ICurrencyService currencyService,
        ISettingService settings)
    { this.cart=cart; this.products=products; this.currencyService=currencyService; this.settings=settings; }
    public async Task<DiscountRequirementValidationResult> CheckRequirementAsync(DiscountRequirementValidationRequest request)
    {
        if(request.Customer==null) return new DiscountRequirementValidationResult { IsValid=false };
        var items=await cart.GetShoppingCartAsync(request.Customer,ShoppingCartType.ShoppingCart,request.Store?.Id ?? 0);
        var discountService = EngineContext.Current.Resolve<IDiscountService>();
        var requirement = await discountService.GetDiscountRequirementByIdAsync(request.DiscountRequirementId);
        var discount = requirement is null ? null : await discountService.GetDiscountByIdAsync(requirement.DiscountId);
        if (discount?.DiscountType == DiscountType.AssignedToOrderSubTotal)
        {
            var configured = await settings.GetSettingByKeyAsync($"Forge.Bundle.Requirement.{request.DiscountRequirementId}", "");
            var required = configured.Split(',', StringSplitOptions.RemoveEmptyEntries)
                .Select(value => int.TryParse(value, out var id) ? id : 0).Distinct().ToArray();
            return new DiscountRequirementValidationResult
            {
                IsValid = required.Length >= 2 && required.All(id => id > 0 && items.Any(item => item.ProductId == id))
            };
        }
        decimal subtotal=0;
        foreach(var item in items) {
            var product=await products.GetProductByIdAsync(item.ProductId);
            if(product!=null) subtotal+=product.Price*item.Quantity;
        }
        // SKI20 promises customers a threshold of 100 JOD regardless of the store's payment currency.
        var jordanianDinar = await currencyService.GetCurrencyByCodeAsync("JOD");
        if (jordanianDinar == null) return new DiscountRequirementValidationResult { IsValid=false };
        var minimum = await currencyService.ConvertToPrimaryStoreCurrencyAsync(100m, jordanianDinar);
        return new DiscountRequirementValidationResult { IsValid=subtotal>=minimum };
    }
    public string GetConfigurationUrl(int discountId, int? discountRequirementId) => null;
}
