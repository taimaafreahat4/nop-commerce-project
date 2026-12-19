# FORGE — Test report

## Catalog and build

- Nop.Web build succeeded with zero errors.
- SQL verification found 4 published categories with 15 published products each.
- All 60 products have a picture mapping. The catalog contains 120 related-product mappings.
- Re-ran the catalog seed and confirmed the counts remained 60 products and 60 picture mappings.
- Product images are generated illustrations, cropped and resized to 1000 × 1000 JPEGs. Some source crops have less native detail than the output dimensions.
- The homepage and chat were reviewed in the local storefront. The site supports Arabic RTL and English.

## Cart and checkout

| Check | Result |
| --- | --- |
| Add three different skis to cart | Passed |
| Add three clothing products with selected sizes | Passed |
| WELCOME10 on a qualifying cart | Accepted |
| SKI20 on a qualifying cart | Accepted |
| SKI20 below 100 JOD | Rejected after correcting the requirement group |
| WINTER15 on clothing | Accepted |
| Automatic boots discount | A 90 JOD boot appeared at 85.5 JOD in the cart |
| Guest checkout | Reached one-page checkout |
| PayPal Sandbox payment and paid order | Not completed. Sandbox credentials and buyer account are needed. |
| Order confirmation and email delivery | Not verified. SMTP and a completed order are needed. |
| Admin authentication | Unauthenticated settings access redirected to login. Authenticated admin operations were not tested. |

## Assistant

The following requests ran against the local catalog fallback. Each product result includes clickable cards. The external model was not called because no API key was supplied.

| Question | First result or response |
| --- | --- |
| I am a beginner, what skis do you recommend? | Beginner Ski Set 145 |
| I want a helmet for my kid | Junior Snow Helmet |
| What is the cheapest snowboard? | Snowboard Basic 148 |
| What coupon codes do you have? | WELCOME10, SKI20 and WINTER15 |
| Show me helmets under 100 | Junior Snow Helmet |
| عندكم قفازات مدفئة؟ | Heated Ski Gloves |
| خوذ تحت 100 | Junior Snow Helmet |
| أريد حذاء تزلج | Junior Ski Boots |
| Show me kids gear | Junior Ski Poles |
| Which coupons are available? | WELCOME10, SKI20 and WINTER15 |

## Remaining checks

- Configure an OpenAI-compatible provider and verify generated responses and failure fallback with your own API key.
- Complete the PayPal Sandbox flow with your own business and buyer test accounts. Check the resulting order and payment status in Admin.
- Configure SMTP and verify order notifications.
- Review the generated product images and replace any that need more photographic detail before a real commercial launch.
