using Microsoft.AspNetCore.Mvc;
using Nop.Core;
using Nop.Core.Domain.Discounts;
using Nop.Core.Http;
using Nop.Services.Common;
using Nop.Services.Customers;
using Nop.Services.Discounts;
using Nop.Web.Infrastructure;
using Nop.Web.Framework.Mvc.Routing;

namespace Nop.Web.Controllers;

[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
public class ForgeWheelController(IWorkContext work, IStoreContext stores, IGenericAttributeService attributes,
    ICustomerService customers, IDiscountService discounts) : BasePublicController
{
    private const string Award = "Forge.WheelAward";
    private static readonly SemaphoreSlim[] Locks = Enumerable.Range(0, 32).Select(_ => new SemaphoreSlim(1)).ToArray();

    [HttpGet]
    public async Task<IActionResult> Status()
    {
        var store = await stores.GetCurrentStoreAsync();
        var customer = await work.GetCurrentCustomerAsync();
        var code = await attributes.GetAttributeAsync<string>(customer, Award, store.Id);
        var claimed = Request.Cookies.ContainsKey($"forge-wheel-{store.Id}") || !string.IsNullOrEmpty(code);
        var prizes = await PrizesAsync(customer);
        var previous = string.IsNullOrEmpty(code) ? null :
            (await discounts.GetAllDiscountsAsync(couponCode: code, showHidden: true, isActive: null))
            .FirstOrDefault(discount => discount.CouponCode == code);
        var applied = !string.IsNullOrEmpty(code) &&
            (await customers.ParseAppliedDiscountCouponCodesAsync(customer)).Contains(code, StringComparer.OrdinalIgnoreCase);
        return Json(new
        {
            claimed,
            eligible = !claimed && prizes.Count > 0,
            prizes = prizes.Select(discount => discount.DiscountPercentage),
            award = string.IsNullOrEmpty(code) ? null : new { code, percentage = previous?.DiscountPercentage, applied }
        });
    }

    [HttpPost, ValidateAntiForgeryToken]
    public async Task<IActionResult> Spin()
    {
        var store = await stores.GetCurrentStoreAsync();
        var customer = await work.GetCurrentCustomerAsync();
        var browser = $"forge-wheel-{store.Id}";
        var gate = Locks[customer.Id % Locks.Length];
        await gate.WaitAsync();
        try
        {
            var existing = await attributes.GetAttributeAsync<string>(customer, Award, store.Id);
            if (!string.IsNullOrEmpty(existing) || Request.Cookies.ContainsKey(browser))
                return Conflict();
            var prizes = await PrizesAsync(customer);
            if (prizes.Count == 0)
                return BadRequest();
            var winner = prizes[Random.Shared.Next(prizes.Count)];
            await customers.ApplyDiscountCouponCodeAsync(customer, winner.CouponCode);
            await attributes.SaveAttributeAsync(customer, Award, winner.CouponCode, store.Id);
            Response.Cookies.Append(browser, "1", new CookieOptions
            {
                HttpOnly = true, Secure = Request.IsHttps, SameSite = SameSiteMode.Lax,
                MaxAge = TimeSpan.FromDays(365), Path = Request.PathBase.HasValue ? Request.PathBase.Value : "/"
            });
            return Json(new { code = winner.CouponCode, percentage = winner.DiscountPercentage,
                cart = Url.RouteUrl(NopRouteNames.General.CART) });
        }
        finally
        {
            gate.Release();
        }
    }

    private async Task<List<Discount>> PrizesAsync(Nop.Core.Domain.Customers.Customer customer)
    {
        var prizes = new List<Discount>();
        foreach (var code in ForgePromotions.WheelCodes)
        {
            var discount = (await discounts.GetAllDiscountsAsync(DiscountType.AssignedToOrderTotal, couponCode: code))
                .FirstOrDefault(item => item.CouponCode == code && item.RequiresCouponCode &&
                    item.UsePercentage && item.DiscountPercentage > 0);
            if (discount is not null && (await discounts.ValidateDiscountAsync(discount, customer, [code])).IsValid)
                prizes.Add(discount);
        }
        return prizes;
    }
}
