using System.Globalization;
using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Caching.Memory;
using Nop.Core;
using Nop.Core.Domain.Catalog;
using Nop.Core.Domain.Customers;
using Nop.Core.Domain.Orders;
using Nop.Core.Domain.Security;
using Nop.Core.Domain.Stores;
using Nop.Core.Http;
using Nop.Services.Catalog;
using Nop.Services.Common;
using Nop.Services.Customers;
using Nop.Services.Directory;
using Nop.Services.Html;
using Nop.Services.Localization;
using Nop.Services.Media;
using Nop.Services.Orders;
using Nop.Services.Security;
using Nop.Services.Tax;
using Nop.Web.Factories;
using Nop.Web.Framework.Mvc.Routing;

namespace Nop.Web.Controllers;

[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
public partial class ForgeOutfitController(
    IStoreContext stores, IWorkContext work, ICategoryService categories, IProductService products,
    IProductModelFactory productModels, IProductAttributeService attributes, IProductAttributeParser parser,
    IManufacturerService manufacturers, ILocalizationService localization, INopUrlHelper urls,
    IPictureService pictures, IShoppingCartService cart, ITaxService tax, ICurrencyService currencies, IPriceCalculationService pricing,
    IOrderTotalCalculationService orderTotals, IPermissionService permissions, ICustomerService customers,
    IGenericAttributeService preferences, IHtmlFormatter html, IMemoryCache requests,
    Nop.Services.Discounts.IDiscountService discounts) : BasePublicController
{
    private const string SavedKey = "Forge.SavedOutfits";
    private const int MaxSaved = 12;
    private const ShoppingCartType CartType = ShoppingCartType.ShoppingCart;
    private static readonly JsonSerializerOptions SavedJson = new(JsonSerializerDefaults.Web);

    // These are navigation slots. Store categories and product records are queried at runtime.
    private static readonly (string Key, string Category, string Terms)[] Sections =
    [
        ("jackets", "Clothing & Accessories", @"\b(jackets?|parkas?|shells?)\b|جاكيت|معطف"),
        ("pants", "Clothing & Accessories", @"\b(pants?|trousers?|salopettes?)\b|بنطال|بنطلون"),
        ("helmets", "Protection & Goggles", @"\bhelmets?\b|خوذة|خوذ"),
        ("goggles", "Protection & Goggles", @"\bgoggles?\b|نظارات|نظارة"),
        ("gloves", "Clothing & Accessories", @"\b(gloves?|mittens?)\b|قفاز|كفوف"),
        ("boots", "Boots & Bindings", @"\bboots?\b|حذاء|أحذية"),
    ];

    public record Selection(int ProductId, Dictionary<int, int[]> Options);
    public record SaveRequest(Guid Id, string Name, Selection[] Items);
    public record SavedOutfit(Guid Id, string Name, Selection[] Items, DateTime CreatedAt);
    public record CartRequest(Guid RequestId, Selection[] Items, string Currency, Dictionary<int, decimal> ReviewedPrices);
    private record QuoteLine(Product Product, string Slot, string AttributesXml, decimal Price,
        decimal BeforeDiscount, string Image, Dictionary<int, string[]> Values);

    [HttpGet]
    public IActionResult Index() => View();

    [HttpGet]
    public async Task<IActionResult> Catalog()
    {
        var store = await stores.GetCurrentStoreAsync();
        var customer = await work.GetCurrentCustomerAsync();
        var currency = await work.GetWorkingCurrencyAsync();
        var sources = await GetProductsAsync(store.Id);
        var model = await productModels.PrepareProductOverviewModelsAsync(
            sources.Values.Select(item => item.Product), productThumbPictureSize: 320, prepareSpecificationAttributes: true);
        var result = new List<object>();

        foreach (var overview in model)
        {
            var (product, slot) = sources[overview.Id];
            var price = overview.ProductPrice;
            if (price.HidePrices || !price.PriceValue.HasValue || price.CallForPrice)
                continue;

            var mappings = await attributes.GetProductAttributeMappingsByProductIdAsync(product.Id);
            var controls = new List<object>();
            foreach (var mapping in mappings.Where(m => IsChoice(m.AttributeControlType)))
            {
                var attribute = await attributes.GetProductAttributeByIdAsync(mapping.ProductAttributeId);
                var values = new List<object>();
                foreach (var value in await attributes.GetProductAttributeValuesAsync(mapping.Id))
                    values.Add(new {
                        id = value.Id, label = await localization.GetLocalizedAsync(value, v => v.Name),
                        hex = value.ColorSquaresRgb, selected = value.IsPreSelected
                    });
                controls.Add(new {
                    id = mapping.Id, name = await localization.GetLocalizedAsync(attribute, a => a.Name),
                    required = mapping.IsRequired, multiple = mapping.AttributeControlType is AttributeControlType.Checkboxes or AttributeControlType.ReadonlyCheckboxes,
                    locked = mapping.AttributeControlType == AttributeControlType.ReadonlyCheckboxes,
                    conditional = !string.IsNullOrEmpty(mapping.ConditionAttributeXml), values
                });
            }

            var brandMappings = await manufacturers.GetProductManufacturersByProductIdAsync(product.Id);
            var brand = (await manufacturers.GetManufacturersByIdsAsync(brandMappings.Select(m => m.ManufacturerId).Distinct().ToArray()))
                .FirstOrDefault();
            var outOfStock = product.ManageInventoryMethod == ManageInventoryMethod.ManageStock &&
                product.BackorderMode == BackorderMode.NoBackorders && await products.GetTotalStockQuantityAsync(product) < 1;
            var combinations = await attributes.GetAllProductAttributeCombinationsAsync(product.Id);
            var variants = combinations.Select(variant => new {
                options = mappings.ToDictionary(mapping => mapping.Id, mapping => parser.ParseValues(variant.AttributesXml, mapping.Id)
                    .Select(value => int.TryParse(value, out var id) ? id : 0).Where(id => id > 0).ToArray()),
                available = product.ManageInventoryMethod != ManageInventoryMethod.ManageStockByAttributes ||
                    variant.StockQuantity > 0 || variant.AllowOutOfStockOrders
            });
            result.Add(new {
                id = product.Id, slot, overview.Name, overview.ShortDescription, product.CreatedOnUtc,
                description = html.ConvertHtmlToPlainText(await localization.GetLocalizedAsync(product, p => p.FullDescription),
                    decode: true, replaceAnchorTags: true),
                image = overview.PictureModels.FirstOrDefault()?.ImageUrl, url = await urls.RouteGenericUrlAsync(product),
                price = price.PriceValue, oldPrice = price.OldPriceValue, product.ApprovedRatingSum, product.ApprovedTotalReviews,
                brand = brand is null ? null : await localization.GetLocalizedAsync(brand, b => b.Name),
                available = !outOfStock && !price.DisableBuyButton,
                configurable = SupportsBuilder(product, mappings),
                controls, variants, onlyDefinedCombinations = product.AllowAddingOnlyExistingAttributeCombinations,
                specifications = overview.ProductSpecificationModel.Groups.SelectMany(group => group.Attributes)
                    .Select(spec => new { spec.Name, values = spec.Values.Select(value => value.ValueRaw) }),
            });
        }

        return Json(new { currency = currency.CurrencyCode, signedIn = await customers.IsRegisteredAsync(customer), products = result });
    }

    [HttpPost, ValidateAntiForgeryToken]
    public async Task<IActionResult> Quote([FromBody] Selection selection)
    {
        if (selection is null) return BadRequest();
        var store = await stores.GetCurrentStoreAsync();
        var customer = await work.GetCurrentCustomerAsync();
        var sources = await GetProductsAsync(store.Id);
        var (quote, errors) = await ValidateAsync(selection, sources, store, customer);
        if (quote is null)
            return Json(new { success = false, errors });
        return Json(new { success = true, quote.Price, quote.BeforeDiscount, quote.Image, quote.Values });
    }

    [HttpGet]
    public async Task<IActionResult> Saved()
    {
        var customer = await work.GetCurrentCustomerAsync();
        if (!await customers.IsRegisteredAsync(customer)) return Unauthorized();
        return Json(await ReadSavedAsync(customer, (await stores.GetCurrentStoreAsync()).Id));
    }

    [HttpPost, ValidateAntiForgeryToken]
    public async Task<IActionResult> Save([FromBody] SaveRequest request)
    {
        var customer = await work.GetCurrentCustomerAsync();
        if (!await customers.IsRegisteredAsync(customer)) return Unauthorized();
        if (string.IsNullOrWhiteSpace(request?.Name) || request.Name.Trim().Length > 60 || !ValidSet(request.Items))
            return BadRequest();
        var store = await stores.GetCurrentStoreAsync();
        var sources = await GetProductsAsync(store.Id);
        var pairing = await ValidateSetAsync(request.Items, sources, store, customer);
        if (pairing.Errors.Count > 0)
            return BadRequest(new { errors = pairing.Errors });

        var saved = await ReadSavedAsync(customer, store.Id);
        var previous = saved.FirstOrDefault(item => item.Id == request.Id);
        var entry = new SavedOutfit(previous?.Id ?? Guid.NewGuid(), request.Name.Trim(), request.Items,
            previous?.CreatedAt ?? DateTime.UtcNow);
        saved.RemoveAll(item => item.Id == entry.Id);
        saved.Insert(0, entry);
        await preferences.SaveAttributeAsync(customer, SavedKey, JsonSerializer.Serialize(saved.Take(MaxSaved), SavedJson), store.Id);
        return Json(entry);
    }

    [HttpPost, ValidateAntiForgeryToken]
    public async Task<IActionResult> DeleteSaved(Guid id)
    {
        var customer = await work.GetCurrentCustomerAsync();
        if (!await customers.IsRegisteredAsync(customer)) return Unauthorized();
        var storeId = (await stores.GetCurrentStoreAsync()).Id;
        var saved = await ReadSavedAsync(customer, storeId);
        if (saved.RemoveAll(item => item.Id == id) == 0) return NotFound();
        await preferences.SaveAttributeAsync(customer, SavedKey, JsonSerializer.Serialize(saved, SavedJson), storeId);
        return Ok(new { success = true });
    }

    [HttpPost, ValidateAntiForgeryToken]
    public async Task<IActionResult> AddOutfit([FromBody] CartRequest request)
    {
        if (request is null || request.RequestId == Guid.Empty || !ValidSet(request.Items) ||
            request.ReviewedPrices?.Count != request.Items.Length)
            return BadRequest();
        var store = await stores.GetCurrentStoreAsync();
        var customer = await work.GetCurrentCustomerAsync();
        var workingCurrency = await work.GetWorkingCurrencyAsync();
        var requestKey = ("forge-outfit-cart", customer.Id, store.Id, request.RequestId);
        lock (requests)
        {
            if (requests.TryGetValue(requestKey, out object previous))
                return previous is null ? Conflict(new { busy = true }) : Json(previous);
            requests.Set<object>(requestKey, null, TimeSpan.FromMinutes(5));
        }

        var added = new List<int>();
        var errors = new Dictionary<int, string[]>();
        var updated = new Dictionary<int, decimal>();
        decimal? cartTotal = null;
        try
        {
            var sources = await GetProductsAsync(store.Id);
            var validated = await ValidateSetAsync(request.Items, sources, store, customer);
            errors = validated.Errors;
            foreach (var line in validated.Lines)
            {
                if (request.Currency != workingCurrency.CurrencyCode ||
                    !request.ReviewedPrices.TryGetValue(line.Product.Id, out var reviewed) || line.Price != reviewed)
                    updated[line.Product.Id] = line.Price;
            }
            if (errors.Count == 0 && updated.Count == 0)
            {
                foreach (var line in validated.Lines)
                {
                    var warnings = await cart.AddToCartAsync(customer, line.Product, CartType, store.Id,
                        line.AttributesXml, addRequiredProducts: false);
                    if (warnings.Count == 0) added.Add(line.Product.Id);
                    else errors[line.Product.Id] = warnings.ToArray();
                }
                var nativeCart = await cart.GetShoppingCartAsync(customer, CartType, store.Id);
                var (total, _, _, _, _, _) = await orderTotals.GetShoppingCartTotalAsync(nativeCart);
                if (total.HasValue)
                    cartTotal = await pricing.RoundPriceAsync(
                        await currencies.ConvertFromPrimaryStoreCurrencyAsync(total.Value, workingCurrency), workingCurrency);
            }
        }
        finally
        {
            // Remember successful additions even if a later line or cart calculation fails.
            requests.Set(requestKey, new {
                added, errors, updated, cartTotal, currency = workingCurrency.CurrencyCode,
                cartUrl = Url.RouteUrl(NopRouteNames.General.CART)
            }, TimeSpan.FromMinutes(10));
        }
        return Json(requests.Get(requestKey));
    }

    private async Task<Dictionary<int, (Product Product, string Slot)>> GetProductsAsync(int storeId)
    {
        var result = new Dictionary<int, (Product, string)>();
        var available = await categories.GetAllCategoriesAsync(storeId);
        foreach (var category in available.Where(c => Sections.Any(slot => slot.Category == c.Name)))
        {
            var slots = Sections.Where(slot => slot.Category == category.Name).ToArray();
            var retrieved = await products.SearchProductsAsync(categoryIds: [category.Id], storeId: storeId,
                visibleIndividuallyOnly: true, productType: ProductType.SimpleProduct);
            foreach (var product in retrieved.Where(p => p.Published && !p.Deleted))
            {
                var slot = slots.FirstOrDefault(section => Regex.IsMatch(product.Name, section.Terms, RegexOptions.IgnoreCase));
                if (slot.Key is not null) result.TryAdd(product.Id, (product, slot.Key));
            }
        }
        return result;
    }

    private async Task<(QuoteLine Line, string[] Errors)> ValidateAsync(Selection selection,
        Dictionary<int, (Product Product, string Slot)> sources, Store store, Customer customer)
    {
        var ar = (await work.GetWorkingLanguageAsync()).LanguageCulture.StartsWith("ar");
        if (!sources.TryGetValue(selection.ProductId, out var source) ||
            !await permissions.AuthorizeAsync(StandardPermission.PublicStore.DISPLAY_PRICES))
            return (null, [ar ? "المنتج غير متوفر حاليًا." : "This product is no longer available."]);

        var product = source.Product;
        var mappings = await attributes.GetProductAttributeMappingsByProductIdAsync(product.Id);
        if (!SupportsBuilder(product, mappings))
            return (null, [ar ? "كمّلي خيارات هذا المنتج من صفحته." : "Configure this product on its product page."]);
        if (selection.Options is not null && selection.Options.Keys.Any(key => !mappings.Any(m => m.Id == key)))
            return (null, [ar ? "اختيار سابق لم يعد متوفرًا." : "A previously selected option has changed."]);

        var xml = string.Empty;
        var labels = new Dictionary<int, string[]>();
        foreach (var mapping in mappings)
        {
            var values = await attributes.GetProductAttributeValuesAsync(mapping.Id);
            var selected = mapping.AttributeControlType == AttributeControlType.ReadonlyCheckboxes
                ? values.Where(value => value.IsPreSelected).Select(value => value.Id).ToArray()
                : selection.Options?.GetValueOrDefault(mapping.Id) ?? [];
            var multiple = mapping.AttributeControlType is AttributeControlType.Checkboxes or AttributeControlType.ReadonlyCheckboxes;
            if ((!multiple && selected.Length > 1) || selected.Length > values.Count || selected.Any(id => values.All(v => v.Id != id)))
                return (null, [ar ? "أحد الخيارات المحددة لم يعد متوفرًا." : "One of the selected options is no longer available."]);
            var names = new List<string>();
            foreach (var value in values.Where(value => selected.Contains(value.Id)))
            {
                xml = parser.AddProductAttribute(xml, mapping, value.Id.ToString(CultureInfo.InvariantCulture));
                names.Add(await localization.GetLocalizedAsync(value, v => v.Name));
            }
            if (names.Count > 0) labels[mapping.Id] = names.ToArray();
        }

        foreach (var mapping in mappings.Where(m => !string.IsNullOrEmpty(m.ConditionAttributeXml)))
        {
            if (await parser.IsConditionMetAsync(mapping, xml) != false) continue;
            // The native parser drops controls with conditions that are not met.
            var form = new Microsoft.AspNetCore.Http.FormCollection(
                (selection.Options ?? []).ToDictionary(p => $"product_attribute_{p.Key}",
                    p => new Microsoft.Extensions.Primitives.StringValues((p.Value ?? []).Select(id => id.ToString(CultureInfo.InvariantCulture)).ToArray())));
            var parseErrors = new List<string>();
            xml = await parser.ParseProductAttributesAsync(product, form, parseErrors);
            if (parseErrors.Count > 0) return (null, parseErrors.ToArray());
            break;
        }

        var existing = await cart.GetShoppingCartAsync(customer, CartType, store.Id, product.Id);
        var match = await cart.FindShoppingCartItemInTheCartAsync(existing, CartType, product, xml);
        var warnings = await cart.GetShoppingCartItemWarningsAsync(customer, CartType, product, store.Id, xml, 0,
            quantity: (match?.Quantity ?? 0) + 1, addRequiredProducts: false, shoppingCartItemId: match?.Id ?? 0);
        if (warnings.Count > 0) return (null, warnings.ToArray());

        var currency = await work.GetWorkingCurrencyAsync();
        async Task<decimal> PriceAsync(bool includeDiscounts)
        {
            var (price, _, _) = await cart.GetUnitPriceAsync(product, customer, store, CartType, 1, xml, 0, null, null, includeDiscounts);
            var (withTax, _) = await tax.GetProductPriceAsync(product, price);
            var converted = await currencies.ConvertFromPrimaryStoreCurrencyAsync(withTax, currency);
            return await pricing.RoundPriceAsync(converted, currency);
        }
        var picture = await pictures.GetProductPictureAsync(product, xml);
        var (image, _) = await pictures.GetPictureUrlAsync(picture, 360);
        return (new QuoteLine(product, source.Slot, xml, await PriceAsync(true), await PriceAsync(false), image, labels), []);
    }

    private async Task<(List<QuoteLine> Lines, Dictionary<int, string[]> Errors)> ValidateSetAsync(Selection[] items,
        Dictionary<int, (Product Product, string Slot)> sources, Store store, Customer customer)
    {
        var lines = new List<QuoteLine>();
        var errors = new Dictionary<int, string[]>();
        foreach (var selection in items)
        {
            var (quote, warnings) = await ValidateAsync(selection, sources, store, customer);
            if (quote is null) errors[selection.ProductId] = warnings;
            else if (lines.Any(line => line.Slot == quote.Slot))
                errors[selection.ProductId] = ["Choose one item per outfit category."];
            else lines.Add(quote);
        }
        return (lines, errors);
    }

    private async Task<List<SavedOutfit>> ReadSavedAsync(Customer customer, int storeId)
    {
        var json = await preferences.GetAttributeAsync<string>(customer, SavedKey, storeId);
        return string.IsNullOrWhiteSpace(json) ? [] : JsonSerializer.Deserialize<List<SavedOutfit>>(json, SavedJson) ?? [];
    }

    private static bool ValidSet(Selection[] items) =>
        items is { Length: >= 1 and <= 6 } && items.All(item => item is { ProductId: > 0 }) &&
        items.Select(item => item.ProductId).Distinct().Count() == items.Length;

    private static bool IsChoice(AttributeControlType type) => type is AttributeControlType.DropdownList or
        AttributeControlType.RadioList or AttributeControlType.ColorSquares or AttributeControlType.ImageSquares or
        AttributeControlType.Checkboxes or AttributeControlType.ReadonlyCheckboxes;

    private static bool SupportsBuilder(Product product, IList<ProductAttributeMapping> mappings) =>
        !product.DisableBuyButton && !product.CallForPrice && !product.CustomerEntersPrice &&
        !product.IsGiftCard && !product.IsRental && product.OrderMinimumQuantity <= 1 &&
        string.IsNullOrWhiteSpace(product.AllowedQuantities) && mappings.All(mapping => IsChoice(mapping.AttributeControlType));
}
