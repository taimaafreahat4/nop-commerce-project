# FORGE Ski & Snowboard Gear

متجر nopCommerce لأدوات التزلج، مع واجهة FORGE وقائمة منتجات ومساعد تسوق.

## التشغيل

المشروع الأصلي المعدّل موجود في `C:\Users\user\Downloads\nopCommerce_5.00.2_Source`. قاعدة البيانات المحلية المستخدمة هي `nopcommerce` على SQL Server المحلي.

افتح `src\NopCommerce.sln` في Visual Studio، واختر `Nop.Web` كمشروع التشغيل، ثم شغّله. النسخة الحالية متاحة على [https://localhost:59681/](https://localhost:59681/). قبل تشغيل نسخة أخرى، أوقف نسخة التحقق عبر إدارة المهام بعد التأكد من أن سطر أوامرها يشير إلى `work\forge-build\Nop.Web.dll`، أو أوقفها من أداة التشغيل التي أطلقتها. أوقف جلسة Visual Studio القديمة وأعد البناء لقراءة التعديلات.

بديل PowerShell من مجلد المشروع

```powershell
dotnet run --project .\src\Presentation\Nop.Web --no-launch-profile --urls https://localhost:59681
```

استخدم شهادة تطوير موثوقة للمتصفح إذا لزم الأمر. إعداد اتصال قاعدة البيانات في `src\Presentation\Nop.Web\App_Data\appsettings.json`. احتفظ بنسخة احتياطية قبل أي تعديل جماعي. النسخة التي أخذت قبل التعديل موجودة في مجلد SQL Server Backup باسم `nopcommerce-before-forge-20261217.bak`.

## إدارة المتجر

ادخل إلى [لوحة الإدارة](https://localhost:59681/Admin). المنتجات والتصنيفات من Catalog، العملاء من Customers، الطلبات من Sales > Orders، والقسائم من Promotions > Discounts. الأخبار من Content management > News والصفحات من Topics. الصور والأسعار والمخزون وخيارات المقاس قابلة للتعديل من صفحة المنتج.

## المساعد

افتح FORGE Shopping Assistant في قائمة الإدارة أو [صفحة الإعداد](https://localhost:59681/Admin/ForgeAssistantAdmin/Configure). فعّل المساعد، وأدخل عنوان endpoint متوافق مع OpenAI مثل `https://api.openai.com/v1/chat/completions` واسم النموذج ومفتاحك، ثم احفظ. المفتاح محفوظ مشفراً على الخادم. تجنب مشاركة المفتاح أو إضافته إلى الكود.

يرسل الخادم معلومات المنتجات المطابقة للمزوّد عند إعداد المفتاح، وقد تترتب رسوم على استخدام API. عند غياب المفتاح أو تعطل المزوّد، يعمل البحث المحلي في الكتالوج ويعرض بطاقات منتجات قابلة للنقر. راجع تقرير الاختبار للفرق بين اختبار البحث المحلي واختبار النموذج الخارجي.

## الدفع

من Configuration > PayPal Commerce > Configuration، فعّل **Use sandbox**، واختر **Capture**، وأدخل Client ID وSecret وMerchant ID لتطبيق التاجر التجريبي من [PayPal Developer Dashboard](https://developer.paypal.com/dashboard/). أدخل البيانات في لوحة إدارة نسختك المحلية. عند الدفع استخدم حساب مشتري من نوع Personal ضمن Sandbox.

لتجربة الدفع على الجهاز نفسه، شغّل المشروع في وضع Development عبر HTTPS واضبط رابط المتجر في Configuration > Stores ليطابق عنوان التشغيل المحلي. استخدم زر PayPal العادي في صفحة الدفع، وأوقف Apple Pay وGoogle Pay وحقول البطاقات والطرق البديلة وVault في هذا الاختبار. تم التحقق من الوصول من سلة FORGE إلى صفحة المشتري في PayPal Sandbox. بعد موافقة المشتري، راجع حالة الطلب في **Sales > Orders**. إشعارات الدفع التلقائية تحتاج رابطاً عاماً للإضافة وإعداد Webhook.

الدفع كضيف متاح. الشحن القياسي 3 JOD ومجاني للطلبات فوق 50 JOD. موفر الضرائب معطّل لهذا العرض. إعداد البريد وإرسال الإشعارات يحتاجان حساب SMTP صالحاً من Configuration > Email accounts.

## القسائم

| الرمز | الخصم |
| --- | --- |
| WELCOME10 | 10% من إجمالي الطلب |
| SKI20 | 20 JOD عند بلوغ إجمالي المنتجات 100 JOD |
| WINTER15 | 15% على منتجات Clothing & Accessories |
| بدون رمز | 5% تلقائياً على Boots & Bindings |

القسائم الثلاث صالحة لمدة سنة من إنشاء القسائم، بحد 1000 استخدام لكل قسيمة. يمكن تعديل التواريخ والحدود من لوحة الإدارة.

قاعدة SKI20 في إضافة `DiscountRules.ForgeMinimum`. تعرض nopCommerce الخصم التصنيفي على عناصر الفئة المعنية.

## إعادة تهيئة البيانات

التهيئة اختيارية وتستهدف قاعدة البيانات المحددة في المشروع. انسخ القاعدة احتياطياً أولاً، وأوقف أي نسخة أخرى من المتجر قبل التشغيل. إعادة التشغيل تحفظ المنتجات الموجودة ذات SKU نفسه، وتعيد ضبط بعض إعدادات المتجر والمحتوى عند تشغيل content seed.

```powershell
$env:FORGE_SEED='1'
dotnet run --project .\src\Presentation\Nop.Web
Remove-Item Env:FORGE_SEED

$env:FORGE_CONTENT_SEED='1'
dotnet run --project .\src\Presentation\Nop.Web
Remove-Item Env:FORGE_CONTENT_SEED
```

تتوقف نسخة التهيئة تلقائياً بعد العمل. يظهر `FORGE SEED COMPLETE` أو `FORGE CONTENT COMPLETE` عند النجاح. لتثبيت قاعدة SKI20 على قاعدة جديدة، شغّل مع `FORGE_CONTENT_SEED=1` و`FORGE_RULE_INSTALL=1` مرتين متتاليتين، ثم أزل المتغيرين. التشغيل الأول يضع الإضافة في قائمة التثبيت والثاني يربط الشرط بالقسيمة. يجب تشغيل تهيئة الكتالوج أولاً.

## ملفات المشروع

تعديلات الواجهة في `Themes\Forge`، والصور في `ForgeImages`، والمساعد في `Controllers\ForgeAssistantController.cs` و`Areas\Admin\Controllers\ForgeAssistantAdminController.cs` و`wwwroot\forge-assistant`. أدوات التهيئة في `Infrastructure\ForgeCatalogSeed.cs` و`Infrastructure\ForgeContentSeed.cs` تحت Nop.Web.

يتوفر [عرض FORGE بصيغة HTML](FORGE-Presentation.html) باللغة الإنجليزية. نزّل الملف وافتحه في المتصفح. يتوفر أيضاً العرض بصيغة PowerPoint في `FORGE-Presentation.pptx` وتقرير الاختبار في `TEST-REPORT.md`.
