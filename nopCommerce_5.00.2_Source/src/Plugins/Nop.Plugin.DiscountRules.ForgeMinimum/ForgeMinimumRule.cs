using Nop.Core.Domain.Orders;
using System.Threading.Tasks;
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
    public ForgeMinimumRule(IShoppingCartService cart, IProductService products, ICurrencyService currencyService)
    { this.cart=cart; this.products=products; this.currencyService=currencyService; }
    public async Task<DiscountRequirementValidationResult> CheckRequirementAsync(DiscountRequirementValidationRequest request)
    {
        if(request.Customer==null) return new DiscountRequirementValidationResult { IsValid=false };
        var items=await cart.GetShoppingCartAsync(request.Customer,ShoppingCartType.ShoppingCart,request.Store?.Id ?? 0);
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
