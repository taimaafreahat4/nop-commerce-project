using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Caching.Memory;
using Nop.Core.Domain.Catalog;
using Nop.Core.Domain.Discounts;
using Nop.Core.Domain.Orders;
using Nop.Core.Http;
using Nop.Web.Infrastructure;
using Nop.Web.Framework.Mvc.Routing;

namespace Nop.Web.Controllers;

public partial class ForgeOutfitController
{
    public record BundleValue(int Id, string Label);
    public record BundleOption(int Id, string Label, bool Required, BundleValue[] Values);
    public record BundleProduct(int Id, string Name, string Url, string Image, BundleOption[] Options);
    public record BundleCard(string Key, string Name, string Description, decimal Separate, decimal Saving,
        decimal Total, BundleProduct[] Products);
    public record BundlePage(bool Arabic, string Currency, List<BundleCard> Cards);
    public record BundleRequest(string Key, Guid RequestId, Selection[] Items, decimal Total, string Currency);

    [HttpGet]
    public async Task<IActionResult> Bundles()
    {
        var store = await stores.GetCurrentStoreAsync();
        var currency = await work.GetWorkingCurrencyAsync();
        var arabic = (await work.GetWorkingLanguageAsync()).LanguageCulture.StartsWith("ar");
        var cards = new List<BundleCard>();
        var catalog = await BundleProductsAsync(store.Id);
        foreach (var bundle in ForgePromotions.Bundles)
        {
            var matched = BundleItems(bundle, catalog);
            if (matched is null || await BundleDiscountAsync(bundle) is not { } discount)
                continue;

            var display = await productModels.PrepareProductOverviewModelsAsync(matched, productThumbPictureSize: 320);
            if (display.Any(model => model.ProductPrice.DisableBuyButton || model.ProductPrice.HidePrices ||
                !model.ProductPrice.PriceValue.HasValue))
                continue;
            var parts = new List<BundleProduct>();
            foreach (var model in display)
            {
                var product = matched.First(item => item.Id == model.Id);
                var mappings = await attributes.GetProductAttributeMappingsByProductIdAsync(model.Id);
                if (!SupportsBuilder(product, mappings) || mappings.Any(mapping => !string.IsNullOrEmpty(mapping.ConditionAttributeXml)
                    || mapping.AttributeControlType == AttributeControlType.Checkboxes))
                    break;
                var options = new List<BundleOption>();
                foreach (var mapping in mappings.Where(item => item.AttributeControlType != AttributeControlType.ReadonlyCheckboxes))
                {
                    var attribute = await attributes.GetProductAttributeByIdAsync(mapping.ProductAttributeId);
                    var values = await attributes.GetProductAttributeValuesAsync(mapping.Id);
                    var choices = new List<BundleValue>();
                    foreach (var value in values)
                        choices.Add(new(value.Id, await localization.GetLocalizedAsync(value, entity => entity.Name)));
                    options.Add(new(mapping.Id, await localization.GetLocalizedAsync(attribute, entity => entity.Name),
                        mapping.IsRequired, choices.ToArray()));
                }
                parts.Add(new(model.Id, model.Name, await urls.RouteGenericUrlAsync(product),
                    model.PictureModels.FirstOrDefault()?.ImageUrl, options.ToArray()));
            }
            if (parts.Count != matched.Length)
                continue;
            var separate = await pricing.RoundPriceAsync(display.Sum(model => model.ProductPrice.PriceValue.Value), currency);
            var saving = await pricing.RoundPriceAsync(
                await currencies.ConvertFromPrimaryStoreCurrencyAsync(discount.DiscountAmount, currency), currency);
            if (saving <= 0 || saving >= separate)
                continue;
            cards.Add(new(bundle.Key, arabic ? bundle.Arabic : bundle.Name,
                arabic ? bundle.ArabicDescription : bundle.Description, separate, saving, separate - saving, parts.ToArray()));
        }
        return View("Bundles", new BundlePage(arabic, currency.CurrencyCode, cards));
    }

    [HttpPost, ValidateAntiForgeryToken]
    public async Task<IActionResult> AddBundle([FromBody] BundleRequest request)
    {
        if (request is null || request.RequestId == Guid.Empty || !ValidSet(request.Items))
            return BadRequest();
        var bundle = ForgePromotions.Bundles.FirstOrDefault(item => item.Key == request.Key);
        if (bundle is null)
            return NotFound();
        var customer = await work.GetCurrentCustomerAsync();
        var store = await stores.GetCurrentStoreAsync();
        var currency = await work.GetWorkingCurrencyAsync();
        var items = BundleItems(bundle, await BundleProductsAsync(store.Id));
        var discount = await BundleDiscountAsync(bundle);
        if (items is null || discount is null || !items.Select(item => item.Id).ToHashSet().SetEquals(request.Items.Select(item => item.ProductId)))
            return BadRequest();
        var key = ("forge-bundle", customer.Id, store.Id, request.RequestId);
        lock (requests)
        {
            if (requests.TryGetValue(key, out object previous))
                return previous is null ? Conflict() : Json(previous);
            requests.Set<object>(key, null, TimeSpan.FromMinutes(5));
        }

        object response = null;
        var before = new List<(ShoppingCartItem Existing, QuoteLine Line, int Quantity)>();
        try
        {
            var sources = items.ToDictionary(product => product.Id, product => (product, product.Sku));
            var checkedItems = await ValidateSetAsync(request.Items, sources, store, customer);
            var errors = checkedItems.Errors.Values.SelectMany(value => value).ToArray();
            if (errors.Length > 0)
                return Json(response = new { success = false, errors });
            var saving = await pricing.RoundPriceAsync(
                await currencies.ConvertFromPrimaryStoreCurrencyAsync(discount.DiscountAmount, currency), currency);
            var separate = checkedItems.Lines.Sum(line => line.Price);
            var total = Math.Max(0, separate - saving);
            if (request.Currency != currency.CurrencyCode || total != request.Total)
                return Json(response = new { success = false, review = true, total, separate, saving, currency = currency.CurrencyCode });

            foreach (var line in checkedItems.Lines)
            {
                var current = await cart.GetShoppingCartAsync(customer, CartType, store.Id, line.Product.Id);
                var existing = await cart.FindShoppingCartItemInTheCartAsync(current, CartType, line.Product, line.AttributesXml);
                var quantity = existing?.Quantity ?? 0;
                var warnings = await cart.AddToCartAsync(customer, line.Product, CartType, store.Id,
                    line.AttributesXml, addRequiredProducts: false);
                if (warnings.Count > 0)
                    return Json(response = new { success = false, errors = warnings });
                before.Add((existing, line, quantity));
            }
            if (!(await discounts.ValidateDiscountAsync(discount, customer, [])).IsValid)
                return Json(response = new { success = false });
            before.Clear();
            return Json(response = new { success = true, cartUrl = Url.RouteUrl(NopRouteNames.General.CART) });
        }
        finally
        {
            foreach (var (existing, line, quantity) in before)
            {
                if (existing is not null)
                    await cart.UpdateShoppingCartItemAsync(customer, existing.Id, line.AttributesXml, 0, quantity: quantity);
                else
                {
                    var current = await cart.GetShoppingCartAsync(customer, CartType, store.Id, line.Product.Id);
                    var item = await cart.FindShoppingCartItemInTheCartAsync(current, CartType, line.Product, line.AttributesXml);
                    if (item is not null)
                        await cart.DeleteShoppingCartItemAsync(item);
                }
            }
            requests.Set(key, response ?? new { success = false }, TimeSpan.FromMinutes(10));
        }
    }

    private async Task<Dictionary<string, Product>> BundleProductsAsync(int storeId) =>
        (await products.SearchProductsAsync(storeId: storeId, visibleIndividuallyOnly: true, productType: ProductType.SimpleProduct))
            .Where(product => !string.IsNullOrEmpty(product.Sku))
            .GroupBy(product => product.Sku).ToDictionary(group => group.Key, group => group.First());

    private static Product[] BundleItems(ForgePromotions.Bundle bundle, Dictionary<string, Product> catalog)
    {
        var items = bundle.Skus.Select(sku => catalog.GetValueOrDefault(sku)).ToArray();
        return items.All(item => item is not null) ? items : null;
    }

    private async Task<Discount> BundleDiscountAsync(ForgePromotions.Bundle bundle) =>
        (await discounts.GetAllDiscountsAsync(DiscountType.AssignedToOrderSubTotal, discountName: bundle.DiscountName))
            .FirstOrDefault(discount => discount.Name == bundle.DiscountName &&
                !discount.UsePercentage && !discount.RequiresCouponCode && discount.DiscountAmount > 0);
}
