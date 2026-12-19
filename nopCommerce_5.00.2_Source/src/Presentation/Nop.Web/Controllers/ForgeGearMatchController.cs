using Nop.Core;
using Nop.Core.Domain.Catalog;
using Nop.Core.Domain.Discounts;
using Nop.Services.Catalog;
using Nop.Services.Discounts;
using Nop.Services.Seo;
using Nop.Web.Factories;
using Nop.Web.Framework.Mvc.Routing;
using Microsoft.AspNetCore.Mvc;

namespace Nop.Web.Controllers;

public class ForgeGearMatchController(
    IStoreContext storeContext,
    IWorkContext workContext,
    IProductService productService,
    IUrlRecordService urlRecords,
    INopUrlHelper urls,
    IProductModelFactory productModels,
    IDiscountService discounts) : BasePublicController
{
    private static readonly (string Slug, string Arabic)[] Deck =
    [
        ("winter-beanie", "قبعة شتوية"),
        ("waterproof-backpack", "حقيبة ظهر مقاومة للماء"),
        ("equipment-travel-bag", "حقيبة سفر للمعدات"),
        ("snow-helmet-pro", "خوذة ثلج برو"),
        ("waterproof-ski-jacket", "جاكيت تزلج مقاوم للماء"),
        ("comfort-ski-boots-80", "حذاء تزلج كومفورت 80"),
        ("comfort-ski-boots-70", "حذاء تزلج كومفورت 70"),
        ("beginner-ski-set-145", "طقم تزلج للمبتدئين 145"),
        ("heated-ski-gloves", "قفازات تزلج مدفأة"),
        ("fleece-hoodie", "هودي فليس")
    ];

    public record GearCard(int Id, string En, string Ar, string Url, string Image, string Price);
    public record GameModel(bool Arabic, List<GearCard> Products, string Coupon);

    [HttpGet]
    [ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
    public async Task<IActionResult> Index()
    {
        var store = await storeContext.GetCurrentStoreAsync();
        var language = await workContext.GetWorkingLanguageAsync();
        var catalog = await productService.SearchProductsAsync(storeId: store.Id,
            visibleIndividuallyOnly: true, productType: ProductType.SimpleProduct);
        var byId = catalog.ToDictionary(product => product.Id);
        var selected = new Dictionary<int, (Product Product, string Arabic)>();
        foreach (var (slug, arabic) in Deck)
        {
            var record = await urlRecords.GetBySlugAsync(slug);
            if (record?.EntityName == nameof(Product) && byId.TryGetValue(record.EntityId, out var product))
                selected.TryAdd(product.Id, (product, arabic));
        }

        // Keep the board playable when a curated product is unpublished.
        foreach (var product in catalog.Where(product => !selected.ContainsKey(product.Id)).Take(Deck.Length - selected.Count))
            selected.Add(product.Id, (product, null));

        var cards = new List<GearCard>();
        var models = await productModels.PrepareProductOverviewModelsAsync(
            selected.Values.Select(item => item.Product), productThumbPictureSize: 320);
        foreach (var model in models)
        {
            var (product, arabic) = selected[model.Id];
            cards.Add(new GearCard(model.Id, product.Name, arabic ?? model.Name,
                await urls.RouteGenericUrlAsync(product), model.PictureModels.FirstOrDefault()?.ImageUrl,
                model.ProductPrice.HidePrices ? null : model.ProductPrice.Price));
        }

        return View(new GameModel(language.LanguageCulture.StartsWith("ar"), cards, await GetRewardAsync()));
    }

    private async Task<string> GetRewardAsync()
    {
        var customer = await workContext.GetCurrentCustomerAsync();
        foreach (var code in new[] { "FORGE10", "WELCOME10" })
        {
            var candidates = await discounts.GetAllDiscountsAsync(couponCode: code);
            foreach (var discount in candidates.Where(discount => discount.RequiresCouponCode &&
                discount.UsePercentage && discount.DiscountPercentage == 10 &&
                discount.DiscountType is DiscountType.AssignedToOrderTotal or DiscountType.AssignedToOrderSubTotal))
            {
                if ((await discounts.ValidateDiscountAsync(discount, customer, [code])).IsValid)
                    return discount.CouponCode;
            }
        }

        return null;
    }
}
