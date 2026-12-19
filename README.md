<div align="center">

# FORGE Snow Equipment

**Find your line. Own the mountain.**

A bilingual ski and snowboard store for Jordan, built on nopCommerce 5.00.2.

[Storefront](#storefront) · [Shopping tools](#shopping-tools) · [Games and rewards](#games-and-rewards) · [Checkout](#checkout-and-admin) · [Run locally](#run-locally)

</div>

![FORGE storefront with a mountain video hero and navigation](docs/screenshots/homepage.webp)

## Storefront

FORGE helps first-time and experienced riders choose equipment, build a complete outfit, and check out in Jordanian dinars (JOD). The responsive theme supports English and right-to-left Arabic.

| Collection | What shoppers can find |
| --- | --- |
| Skis & Snowboards | Beginner and performance skis, ski sets, and snowboards |
| Boots & Bindings | Ski boots, snowboard boots, and bindings |
| Protection & Goggles | Helmets and goggles |
| Clothing & Accessories | Jackets, snow pants, gloves, and accessories |

![The storefront's four gear collections](docs/screenshots/collections.webp)

- **Browse and compare gear.** Search by keyword, model, or SKU. Browse categories and new arrivals, open product pages, select available sizes, and see sale prices and stock. Product cards support quick cart actions where the item’s options allow it.
- **Get ready for the mountain.** The home page combines a video hero with featured gear, a beginner guide, the Size Guide, and the FORGE Journal. Store information and support links are available in the footer.
- **Follow the skiing penguin.** The mascot moves with scrolling. The snowy trail appears ahead and clears behind it. A snowfall sequence at the footer changes the penguin’s mood before it claps and glides across the footer.

| Product page | Penguin finale |
| --- | --- |
| ![Product detail with ski photos, price and cart controls](docs/screenshots/product-page.webp) | ![Skiing penguin, snow and the FORGE footer](docs/screenshots/penguin-finale.webp) |

[Size Guide](docs/screenshots/size-guide.webp) · [FORGE Journal](docs/screenshots/journal.webp) · [Mobile storefront](docs/screenshots/mobile-storefront.webp)

## Shopping tools

### Outfit Studio

On `/build-your-outfit`, choose a jacket, snow pants, helmet, goggles, gloves, and boots. The catalog supports search, sorting, filters, and available product options. The 3D mannequin updates as garments are selected and supports rotation, zoom, and four viewing angles. Garments with matching GLB assets appear on the mannequin. Catalog photos remain available when a matching model or WebGL is unavailable.

The penguin gives budget feedback as the outfit total changes. Shoppers can replace or remove items, save and reopen outfits, share a link, and add selected pieces to the native cart. Guests save on their device and signed-in shoppers can save to their account. The 3D preview shows styling on a standard mannequin. Use the product size options and Size Guide for fit.

![Outfit Studio showing a dressed 3D mannequin, catalog and outfit summary](docs/screenshots/outfit-studio.webp)

### Gear Bundles

On `/gear-bundles`, shoppers can choose the **First Run Kit**, **All-Day Ski Kit**, or **Snow Day Layers**. Each kit lists its products and savings and lets shoppers select required sizes before adding the items to the cart. nopCommerce applies the bundle discount when the full qualifying set is in the cart.

![Three gear bundles with product lists, option selectors and savings](docs/screenshots/gear-bundles.webp)

### FORGE Mountain Guide

The bilingual penguin assistant helps shoppers find catalog products, see photos and prices, and open product pages. Shoppers can also ask to add an item to the cart or wishlist. The assistant confirms the product and any required options before the store updates the cart or wishlist.

Try **“Show me ski goggles under 30 JOD”** or **“Add Ski Goggles Clear to my wishlist.”** The captured storefront uses the Asyntai widget with FORGE catalog and shopping actions. Widget availability and AI answers depend on the configured service.

<img src="docs/screenshots/shopping-assistant.webp" alt="The Mountain Guide confirms a cart and wishlist request and shows the matched product" width="320">

## Games and rewards

| Gear Match | Spin & Win |
| --- | --- |
| ![Gear Match memory game using gear from the store catalog](docs/screenshots/gear-match.webp) | <img src="docs/screenshots/welcome-wheel.webp" alt="FORGE welcome wheel with 5, 8 and 10 percent prizes" width="300"> |

- **Gear Match** (`/gear-match`) is a bilingual product memory game. It tracks time, moves, matched pairs, stars, and a personal best. The results link to matched products and can show a welcome coupon subject to store terms. [View a finished game](docs/screenshots/gear-match-results.webp).
- **Spin & Win** opens on homepage visits and direct storefront entries. Eligible visitors spin for a **5%, 8%, or 10%** discount, and the winning code is applied to their cart. Returning winners see their existing prize. The welcome spin is limited by customer or browser, and the modal stays out of the checkout.

## Checkout and admin

Shoppers can use the cart and wishlist, check out as guests where enabled, or use an account to manage their details and orders. nopCommerce handles taxes, shipping, promotions, payment selection, and order records. The demo store uses JOD and standard shipping within Jordan, with free shipping above the configured threshold.

**PayPal Commerce** is integrated through the nopCommerce payment plugin. The screenshot shows the PayPal Sandbox payment step. Live payments require separate merchant credentials and deployment configuration. Webhook delivery requires a publicly reachable HTTPS endpoint. Keep payment credentials in the admin configuration for the target environment.

![PayPal Sandbox checkout in the Arabic storefront](docs/screenshots/checkout-sandbox.webp)

Use `/Admin` to manage products, categories, attributes, stock, pricing, news, pages, discounts, payment methods, and orders.

## Run locally

The source targets **.NET 10** and includes the FORGE theme, a custom discount requirement plugin, and the 3D assets. Install the .NET 10 SDK and have a database ready for nopCommerce. The FORGE development instance uses SQL Server.

```powershell
git clone https://github.com/taimaafreahat4/nop-commerce-project.git
cd nop-commerce-project/nopCommerce_5.00.2_Source
dotnet dev-certs https --trust
dotnet restore src/NopCommerce.sln
dotnet build src/NopCommerce.sln --no-restore
dotnet run --project src/Presentation/Nop.Web/Nop.Web.csproj --no-build --launch-profile Nop.Web
```

1. Open `https://localhost:59579/` and complete the nopCommerce installer for a fresh database.
2. Select **FoxNetSoft Forge** in the store’s theme settings. Configure English, Arabic, and JOD for the demo experience.
3. Load the FORGE demo catalog and content using the optional seed commands in the [FORGE setup notes](nopCommerce_5.00.2_Source/FORGE-Submission/README-FORGE.md#إعادة-تهيئة-البيانات). Use a dedicated development database. Install **ForgeMinimum** for bundle discount requirements, then restart so the promotion setup can link the rules.
4. Configure the assistant and PayPal Sandbox in the admin panel if you want to exercise those integrations. The signed-in developer or merchant account is for configuration. Use a separate Sandbox buyer at checkout.

## Repository map

| Location | Contents |
| --- | --- |
| [FORGE theme](nopCommerce_5.00.2_Source/src/Presentation/Nop.Web/Themes/Forge) | Storefront views, navigation, styling, and animations |
| [Storefront controllers](nopCommerce_5.00.2_Source/src/Presentation/Nop.Web/Controllers) | Outfit, bundle, wheel, gear game, and assistant flows |
| [Storefront static assets](nopCommerce_5.00.2_Source/src/Presentation/Nop.Web/wwwroot) | Front-end scripts, media, and GLB models |
| [ForgeMinimum](nopCommerce_5.00.2_Source/src/Plugins/Nop.Plugin.DiscountRules.ForgeMinimum) | Discount requirements for complete bundles and minimum cart totals |
| [Project submission](nopCommerce_5.00.2_Source/FORGE-Submission) | Presentation, test report, and implementation notes |

[Project presentation](nopCommerce_5.00.2_Source/FORGE-Submission/FORGE-Presentation.html) · [Outfit Studio details](nopCommerce_5.00.2_Source/FORGE-Submission/OUTFIT-STUDIO.md) · [Test report](nopCommerce_5.00.2_Source/FORGE-Submission/TEST-REPORT.md) · [nopCommerce license](nopCommerce_5.00.2_Source/LICENSE.md)
