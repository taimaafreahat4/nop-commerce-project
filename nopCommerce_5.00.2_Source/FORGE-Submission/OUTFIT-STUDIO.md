# FORGE Outfit Studio

## Feature

Build Your Ski Outfit is a dedicated page in the FORGE storefront. The homepage and store navigation link to it. The page works in Arabic and English and brings together a searchable catalog, a skier mannequin wearing the selected pieces, and an outfit summary. Shoppers can choose one piece in each of six categories, edit or swap pieces, save or share the result, and buy any number of selected pieces.

The budget meter uses the selected products’ current prices. Over budget, the FORGE penguin shows the difference and offers lower-priced replacements when the catalog has them. The shopper chooses whether to swap each piece. Recommendations also suggest pieces for empty categories. They use category relationships and price, with the catalog’s availability and the shopper’s budget.

## Project files

| Change | File |
| --- | --- |
| Added | `src/Presentation/Nop.Web/Controllers/ForgeOutfitController.cs` |
| Added | `src/Presentation/Nop.Web/Views/ForgeOutfit/Index.cshtml` |
| Added | `src/Presentation/Nop.Web/wwwroot/forge-outfit/studio.css` |
| Added | `src/Presentation/Nop.Web/wwwroot/forge-outfit/studio.js` |
| Added | `src/Presentation/Nop.Web/wwwroot/forge-outfit/try-on.js` |
| Added | `src/Presentation/Nop.Web/wwwroot/forge-outfit/skier-model.webp` |
| Modified | `src/Presentation/Nop.Web/Infrastructure/RouteProvider.cs` |
| Modified | `src/Presentation/Nop.Web/Themes/Forge/Views/Home/Index.cshtml` |
| Modified | `src/Presentation/Nop.Web/Themes/Forge/Views/Shared/_Header.cshtml` |

## Catalog and nopCommerce services

The controller queries the store’s published, individually visible catalog through `ICategoryService` and `IProductService`. `IProductModelFactory` supplies storefront prices, thumbnail images and specifications. `IPictureService` resolves pictures for selected variant combinations. `IProductAttributeService` and `IProductAttributeParser` supply actual values and create native attribute selections for the cart. `IManufacturerService`, `ILocalizationService`, `IHtmlFormatter` and the working store and customer contexts supply brand, localized product data and storefront settings.

Returned data includes the product ID, name, short description and plain-text description, thumbnail, product URL, builder category, published availability, buy-button restrictions, size or color mappings where present, variant combinations and availability, actual prices, compare-at prices, creation date, review totals and specifications. The working currency is supplied by nopCommerce and was JOD in the tested store.

| Outfit section | Store category | Products on the tested catalog |
| --- | --- | ---: |
| Jackets | Clothing & Accessories | 3 |
| Snow Pants | Clothing & Accessories | 3 |
| Helmets | Protection & Goggles | 4 |
| Goggles | Protection & Goggles | 4 |
| Gloves | Clothing & Accessories | 2 |
| Boots | Boots & Bindings | 7 |
| **Total** | | **23** |

The mapping uses existing category names and type terms in product names. Products matching those rules appear on the next catalog load. The page includes a catalog search, sorting by price, date or rating, and filters for price, availability and the option or brand data available in each result set.

## Routes

The paths below follow nopCommerce’s configured language prefix.

| Method | Route | Purpose |
| --- | --- | --- |
| GET | `/build-your-outfit` | Outfit Studio |
| GET | `/build-your-outfit/catalog` | Current storefront products and options |
| POST | `/build-your-outfit/quote` | Validate an option selection and calculate its current price |
| POST | `/build-your-outfit/cart` | Validate and add the selected pieces to the current cart |
| GET | `/build-your-outfit/saved` | List outfits belonging to the signed-in customer |
| POST | `/build-your-outfit/saved/save` | Create or update an outfit |
| POST | `/build-your-outfit/saved/{id}/delete` | Delete an owned outfit |

## Cart and checkout

The review step presents the selected pieces, option values and current total. The server checks the selections against current product visibility, prices, requirements and stock. It rejects the submission for review if any price has changed before additions start. Once validated, it adds each piece through `IShoppingCartService` with native attributes and reports the results per product if a cart operation fails. Request identifiers help prevent repeated submissions. Prices and cart totals use `ITaxService`, `ICurrencyService`, `IPriceCalculationService` and `IOrderTotalCalculationService` alongside the cart pricing methods.

The success panel links to the native cart, which opens the existing checkout. Shipping, taxes, order discounts, payment methods and order confirmation are handled by that checkout.

## Saved outfits and database

Registered customers can name, list, reopen, edit and delete outfits. `IGenericAttributeService` uses the existing customer and store records, with up to 12 outfits per customer and store. Guests use browser storage. There are no new tables or migrations. Stored outfits keep the item and option IDs and the creation date. Reopening validates the selections and prices again.

The share URL carries the public product and option IDs in its fragment. The recipient’s session resolves the items and prices. The URL works for recipients with access to the storefront serving it.

## Verification and limits

- Nop.Web built with zero errors and warnings. Browser JavaScript passed syntax checking.
- The local browser test loaded six categories and 23 live products, verified a catalog image, searched and filtered by a real size, and opened or restored an outfit in desktop, tablet and mobile layouts.
- A 25 JOD budget with Waterproof Ski Jacket and Waterproof Gloves, both in size S, showed 98 JOD and retained both items. The test replaced the jacket with Premium Ski Jacket, confirmed the cheaper jacket was suggested, and checked progress when the jacket was removed.
- A guest named, saved and reopened that outfit. A second browser session opened its share URL. The guest access check for account storage passed. Signed-in outfit persistence still needs an account session check.
- The server rejected a missing required size and returned updated prices for a stale review. The ordinary purchase path added both real products with their size selections to the native cart and reached the one-page checkout.
- The test ended at checkout. PayPal capture and order confirmation were outside the run.
- The browser fits the actual catalog photos to a photorealistic skier model and updates the layers as shoppers add, swap or remove pieces. The jacket follows the model’s collar, shoulders and sleeves. Open-face helmets expose the model’s face within the shell, and trousers layer over the boot cuffs. The visual check covered all 23 current products, partial outfits with open-face and visored helmets, and complete outfits on desktop and mobile. It is a 2D styling preview on a standard model. Use the size guide for fit and measurements.
- This catalog provides size options. Color swatches and the color filter appear when product color data supports them. Products requiring custom text, file uploads or special purchase controls open their regular product pages.
