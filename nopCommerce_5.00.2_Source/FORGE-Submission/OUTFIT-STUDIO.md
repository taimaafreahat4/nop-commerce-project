# FORGE Outfit Studio

## Feature

Build Your Ski Outfit is a dedicated page in the FORGE storefront, reached from the homepage. The page works in Arabic and English and brings together a searchable catalog, an interactive 3D fitting room and an outfit summary. Shoppers can choose one piece in each of six categories, edit or swap pieces, save or share the result, and buy any number of selected pieces.

The budget meter uses the selected products’ current prices. Over budget, the FORGE penguin shows the difference and offers lower-priced replacements when the catalog has them. The shopper chooses whether to swap each piece. Recommendations also suggest pieces for empty categories. They use category relationships and price, with the catalog’s availability and the shopper’s budget.

## Project files

| Change | File |
| --- | --- |
| Added | `src/Presentation/Nop.Web/Controllers/ForgeOutfitController.cs` |
| Added | `src/Presentation/Nop.Web/Views/ForgeOutfit/Index.cshtml` |
| Added | `src/Presentation/Nop.Web/wwwroot/forge-outfit/studio.css` |
| Added | `src/Presentation/Nop.Web/wwwroot/forge-outfit/studio.js` |
| Added | `src/Presentation/Nop.Web/wwwroot/forge-outfit/fitting-room.js` and `fitting-avatar.js` |
| Added | `src/Presentation/Nop.Web/wwwroot/forge-outfit/garments/catalog.json`, 23 fitted GLBs and the vendored Three.js runtime |
| Added | `src/Presentation/Nop.Web/wwwroot/forge-outfit/skier-model.webp` for the WebGL fallback |
| Added | `FORGE-Submission/author_fitting_garments.py` to regenerate the fitted assets |
| Modified | `src/Presentation/Nop.Web.Framework/Infrastructure/Extensions/ApplicationBuilderExtensions.cs` to serve GLBs with their model media type |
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
- The 3D room shows a rigged, standard-size mannequin with orbit, four views and zoom. Selected products without matched 3D assets appear as catalog photos in the selection strip and summary. WebGL fallback keeps catalog and purchasing actions available.
- This catalog provides size options. Color swatches and the color filter appear when product color data supports them. Products requiring custom text, file uploads or special purchase controls open their regular product pages.

## 3D garment delivery

All 23 current outfit products have their own GLB. The garments use true mesh geometry, weighted to the fixed-pose shared rig, with physical volume and modeled details such as cuffs, pockets, helmet openings, straps and buckles. Their design and colors are based on the store's product photos. They share the standard mannequin dimensions. Real-world fit, materials and hidden construction details require manufacturer measurements or reference meshes. The fitting room labels these models as styling previews, and size choices still use the actual store catalog.

Run `python FORGE-Submission/author_fitting_garments.py` from the source root to regenerate the current GLBs and manifest. The script pairs each product ID with its current URL slug to avoid accidentally showing a model on a different product after a catalog migration. The three jacket and three pants meshes share the model’s rig and use separate style-specific geometry and materials. The manifest lists where garment coverage can hide the mannequin’s underlying base layers.

1. Fit the garment mesh to the `forge-ski-a1` rest pose defined by the joint names and world coordinates in `fitting-avatar.js`. Use meter units, Y up, +Z forward and the soles near Y = 0. Keep the mesh and inverse bind matrices in the same coordinate system. For rigid gear, assign its parts to the corresponding joint with 100% weight.
2. Model sleeves, hems, cuffs, soles and helmet openings with clearance from the body and from adjacent equipment. Bake folds, normals and roughness into optimized PBR assets. Use self-contained GLB with embedded textures. The runtime accepts uncompressed glTF 2.0 meshes and standard material maps.
3. Put each GLB beside `garments/catalog.json`. Add a list of records under the real product ID. A record contains `slot`, `file` and the product's `slug`. An optional `options` dictionary maps nopCommerce attribute-mapping IDs to their value IDs for a variant-specific mesh. Omit it when the asset is the shared styling preview for the product. The optional `hide` array hides fully covered mannequin regions named `torso`, `arms`, `hands`, `legs`, `feet` or `head`.
4. Open the product in the fitting room and review front, back and both sides with adjacent garments equipped. The loader rejects meshes using a different skeleton or inverse bind pose. Garments load on selection and their GPU resources are released when replaced or removed.

The fitting room uses Three.js 0.187.0. Its local bundle contains the renderer, GLTFLoader and OrbitControls. The adjacent MIT license identifies the third-party code.
