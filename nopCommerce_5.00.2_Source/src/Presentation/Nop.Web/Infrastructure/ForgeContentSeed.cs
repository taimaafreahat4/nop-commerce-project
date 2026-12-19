using Microsoft.AspNetCore.Builder;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Nop.Core.Domain;
using Nop.Core.Domain.Topics;
using Nop.Core.Infrastructure;
using Nop.Services.Configuration;
using Nop.Services.Seo;
using Nop.Services.Shipping;
using Nop.Services.Stores;
using Nop.Services.Topics;
using Nop.Services.Directory;
using Nop.Services.Catalog;
using Nop.Core.Domain.Catalog;
using Nop.Core.Domain.Discounts;
using Nop.Services.Discounts;
using Nop.Services.Plugins;
using Nop.Services.Localization;

namespace Nop.Web.Infrastructure;

public class ForgeContentStartup : INopStartup
{
    public int Order => 2101;
    public void Configure(IApplicationBuilder application) { }
    public void ConfigureServices(IServiceCollection services, IConfiguration configuration)
    {
        if (Environment.GetEnvironmentVariable("FORGE_CONTENT_SEED") == "1")
            services.AddHostedService<ForgeContentRunner>();
    }
}

public class ForgeContentRunner : IHostedService
{
    private readonly IServiceScopeFactory scopes;
    private readonly IHostApplicationLifetime lifetime;
    private readonly ILogger<ForgeContentRunner> logger;
    public ForgeContentRunner(IServiceScopeFactory scopes, IHostApplicationLifetime lifetime, ILogger<ForgeContentRunner> logger)
    { this.scopes=scopes; this.lifetime=lifetime; this.logger=logger; }
    public Task StartAsync(CancellationToken token)
    {
        lifetime.ApplicationStarted.Register(()=>Task.Run(async ()=>{
            try { await Run(); logger.LogInformation("FORGE CONTENT COMPLETE"); }
            catch(Exception e) { logger.LogError(e,"FORGE CONTENT FAILED"); }
            finally { lifetime.StopApplication(); }
        }));
        return Task.CompletedTask;
    }
    public Task StopAsync(CancellationToken token) => Task.CompletedTask;
    private async Task Run()
    {
        using var scope=scopes.CreateScope();
        var sp=scope.ServiceProvider;
        var settings=sp.GetRequiredService<ISettingService>();
        if(Environment.GetEnvironmentVariable("FORGE_RULE_INSTALL")=="1") {
            var plugins=sp.GetRequiredService<IPluginService>();
            const string systemName="DiscountRequirement.ForgeMinimum";
            var descriptor=await plugins.GetPluginDescriptorBySystemNameAsync<IPlugin>(systemName,LoadPluginsMode.All);
            if(descriptor==null) throw new InvalidOperationException("FORGE discount plugin was not discovered");
            if(!descriptor.Installed) {
                await plugins.PreparePluginToInstallAsync(systemName,checkDependencies:false);
                logger.LogInformation("FORGE plugin queued. Restart before running the rule seed again.");
                return;
            }
            var discounts=sp.GetRequiredService<IDiscountService>();
            var discount=(await discounts.GetAllDiscountsAsync()).First(d=>d.CouponCode=="SKI20");
            var requirements=await discounts.GetAllDiscountRequirementsAsync(discount.Id);
            var group=requirements.FirstOrDefault(r=>r.IsGroup && !r.ParentId.HasValue);
            if(group==null) {
                group=new DiscountRequirement { DiscountId=discount.Id, IsGroup=true, InteractionType=RequirementGroupInteractionType.And, DiscountRequirementRuleSystemName="FORGE requirements" };
                await discounts.InsertDiscountRequirementAsync(group);
            }
            var rule=requirements.FirstOrDefault(r=>r.DiscountRequirementRuleSystemName==systemName);
            if(rule==null)
                await discounts.InsertDiscountRequirementAsync(new DiscountRequirement { DiscountId=discount.Id, ParentId=group.Id, DiscountRequirementRuleSystemName=systemName });
            else if(rule.ParentId!=group.Id) {
                rule.ParentId=group.Id;
                await discounts.UpdateDiscountRequirementAsync(rule);
            }
            return;
        }
        var stores=sp.GetRequiredService<IStoreService>();
        foreach(var store in await stores.GetAllStoresAsync())
        {
            store.Name="FORGE";
            store.DefaultTitle="FORGE | Ski & Snowboard Gear";
            store.HomepageTitle="FORGE | Ski & Snowboard Gear";
            store.HomepageDescription="Explore ski equipment, snowboards and winter apparel at FORGE.";
            await stores.UpdateStoreAsync(store);
        }
        await settings.SetSettingAsync("ThemeForgeSettings.ShowCtaBand",false);
        await settings.SetSettingAsync("ThemeForgeSettings.TopBarText","Ski & snowboard equipment");
        await settings.SetSettingAsync("ThemeForgeSettings.ShowUspBar",false);
        await settings.SetSettingAsync("ThemeForgeSettings.ShowPaymentIcons",false);
        await settings.SetSettingAsync("NewsSettings.ShowNewsOnMainPage",true);
        await settings.SetSettingAsync("NewsSettings.MainPageNewsCount",3);
        await settings.SetSettingAsync("ShippingSettings.FreeShippingOverXEnabled",true);
        await settings.SetSettingAsync("ShippingSettings.FreeShippingOverXValue",50m);
        await settings.SetSettingAsync("ShippingSettings.AllowPickupInStore",false);
        await settings.SetSettingAsync("OrderSettings.AnonymousCheckoutAllowed",true);
        var currencies=sp.GetRequiredService<ICurrencyService>();
        var currencyList=await currencies.GetAllCurrenciesAsync(true);
        var jod=currencyList.First(c=>c.CurrencyCode=="JOD");
        jod.Rate=1; jod.Published=true; await currencies.UpdateCurrencyAsync(jod);
        var usd=currencyList.FirstOrDefault(c=>c.CurrencyCode=="USD");
        if(usd!=null) { usd.Published=false; await currencies.UpdateCurrencyAsync(usd); }
        await settings.SetSettingAsync("CurrencySettings.PrimaryStoreCurrencyId",jod.Id);
        var products=sp.GetRequiredService<IProductService>();
        var attributes=sp.GetRequiredService<IProductAttributeService>();
        var tags=sp.GetRequiredService<IProductTagService>();
        var size=(await attributes.GetAllProductAttributesAsync("Size")).FirstOrDefault(a=>a.Name=="Size");
        if(size==null) { size=new ProductAttribute { Name="Size" }; await attributes.InsertProductAttributeAsync(size); }
        for(int group=0;group<4;group++) for(int i=1;i<=15;i++) {
            var prefix=new[]{"SKI","BTS","PRT","CLO"}[group];
            var p=await products.GetProductBySkuAsync($"{prefix}-{i:000}");
            if(p==null) continue;
            if(!(await tags.GetAllProductTagsByProductIdAsync(p.Id)).Any()) {
                var productTags=new List<string>{"winter",group==0?"ski":group==1?"equipment":group==2?"protection":"apparel"};
                if(p.Name.Contains("Snowboard")) productTags.Add("snowboard");
                if(p.Name.Contains("Junior")) productTags.Add("junior");
                await tags.UpdateProductTagsAsync(p,productTags.ToArray());
            }
            bool isBoot=group==1 && i<=7;
            bool isClothing=group==3 && (i<=12);
            bool isHelmet=group==2 && i<=4;
            if(!(isBoot || isClothing || isHelmet) || (await attributes.GetProductAttributeMappingsByProductIdAsync(p.Id)).Any()) continue;
            var mapping=new ProductAttributeMapping { ProductId=p.Id, ProductAttributeId=size.Id, IsRequired=true, AttributeControlType=AttributeControlType.DropdownList };
            await attributes.InsertProductAttributeMappingAsync(mapping);
            var sizes=isBoot ? (p.Name.Contains("Junior") ? new[]{"EU 30","EU 32","EU 34","EU 36"} : new[]{"EU 38","EU 40","EU 42","EU 44","EU 46"}) : new[]{"S","M","L","XL"};
            for(int index=0;index<sizes.Length;index++)
                await attributes.InsertProductAttributeValueAsync(new ProductAttributeValue { ProductAttributeMappingId=mapping.Id, Name=sizes[index], AttributeValueType=AttributeValueType.Simple, DisplayOrder=index, IsPreSelected=index==0 });
        }
        var methods=sp.GetRequiredService<IShippingMethodsService>();
        var method=(await methods.GetAllShippingMethodsAsync()).FirstOrDefault(m=>m.Name=="Standard delivery");
        if(method==null) {
            method=new Nop.Core.Domain.Shipping.ShippingMethod { Name="Standard delivery", Description="Standard shipping for winter equipment", DisplayOrder=1 };
            await methods.InsertShippingMethodAsync(method);
        }
        var serviceType=Type.GetType("Nop.Plugin.Shipping.FixedByWeightByTotal.Services.IShippingByWeightByTotalService, Nop.Plugin.Shipping.FixedByWeightByTotal");
        var recordType=Type.GetType("Nop.Plugin.Shipping.FixedByWeightByTotal.Domain.ShippingByWeightByTotalRecord, Nop.Plugin.Shipping.FixedByWeightByTotal");
        if(serviceType!=null && recordType!=null) {
            var service=sp.GetRequiredService(serviceType);
            var find=serviceType.GetMethods().Single(m=>m.Name=="FindRecordsAsync" && m.GetParameters().Length==10);
            var recordsTask=(Task)find.Invoke(service,new object[]{method.Id,0,0,0,0,"",null,null,0,int.MaxValue});
            await recordsTask;
            var records=(System.Collections.IEnumerable)recordsTask.GetType().GetProperty("Result").GetValue(recordsTask);
            if(!records.Cast<object>().Any()) {
                var record=Activator.CreateInstance(recordType);
                foreach(var pair in new Dictionary<string,object> { ["ShippingMethodId"]=method.Id, ["WeightFrom"]=0m, ["WeightTo"]=1000000m, ["OrderSubtotalFrom"]=0m, ["OrderSubtotalTo"]=1000000m, ["AdditionalFixedCost"]=3m })
                    recordType.GetProperty(pair.Key).SetValue(record,pair.Value);
                await (Task)serviceType.GetMethod("InsertShippingByWeightRecordAsync").Invoke(service,new[]{record});
            }
        }
        var topics=sp.GetRequiredService<ITopicService>();
        var urls=sp.GetRequiredService<IUrlRecordService>();
        var existing=await topics.GetAllTopicsAsync(0,true,true);
        var content=new Dictionary<string,(string title,string body)> {
            ["AboutUs"]=("About FORGE","FORGE is a specialist ski and snowboard equipment store. We bring together equipment, protection and winter apparel for riders of every level."),
            ["ShippingInfo"]=("Shipping & returns","Standard delivery costs 3 JOD. Orders above 50 JOD qualify for free shipping. Contact the store before returning unused equipment in its original packaging."),
            ["ConditionsOfUse"]=("Conditions of use","Product availability and prices are shown in the store. Orders are confirmed after checkout. Contact FORGE if you need help with an order."),
            ["PrivacyInfo"]=("Privacy notice","FORGE uses information provided at checkout to process and deliver orders. Contact the store with questions about your personal information."),
            ["HomepageText"]=("Welcome to FORGE","Explore equipment for your next mountain adventure."),
            ["ContactUs"]=("Contact FORGE","For product sizing, delivery or order questions, use the contact form."),
            ["SizeGuide"]=("Size guide","<p>Choose ski length based on height, ability and terrain. Beginners often prefer a shorter ski. Measure boot size using foot length in centimeters and check the product fit before ordering.</p><p>For helmets, measure around the widest part of your head. Clothing should allow comfortable movement over a thermal layer.</p>"),
            ["LoginRegistrationInfo"]=("Your FORGE account","Sign in to review your orders and saved addresses, or create an account for future purchases."),
            ["CheckoutAsGuestOrRegister"]=("Continue to checkout","You can continue as a guest or sign in to your FORGE account."),
            ["PageNotFound"]=("Page not found","This page is unavailable. Browse the FORGE catalog or use search to find your equipment."),
            ["ApplyVendor"]=("Supplier enquiries","Contact FORGE to discuss supplying winter equipment."),
            ["VendorTermsOfService"]=("Supplier terms","Contact FORGE for supplier terms before submitting an application.")
        };
        var arabicContent=new Dictionary<string,(string title,string body)> {
            ["AboutUs"]=("عن FORGE","متجر متخصص بمعدات التزلج وألواح التزلج وملابس الشتاء لمختلف المستويات."),
            ["ShippingInfo"]=("الشحن والإرجاع","تكلفة الشحن القياسي 3 دنانير، والشحن مجاني للطلبات التي تتجاوز 50 ديناراً. تواصل معنا قبل إرجاع معدات غير مستخدمة في تغليفها الأصلي."),
            ["ConditionsOfUse"]=("شروط الاستخدام","تظهر الأسعار وتوفر المنتجات في المتجر. يتم تأكيد الطلب بعد إتمام الدفع. تواصل معنا للمساعدة في طلبك."),
            ["PrivacyInfo"]=("سياسة الخصوصية","نستخدم بيانات الطلب لمعالجة الطلب وتوصيله. تواصل مع FORGE لأي استفسار عن بياناتك."),
            ["HomepageText"]=("أهلاً بك في FORGE","اكتشف معدات رحلتك القادمة إلى الجبل."),
            ["ContactUs"]=("اتصل بـ FORGE","استخدم نموذج التواصل للاستفسار عن المقاسات أو الشحن أو الطلبات."),
            ["SizeGuide"]=("دليل المقاسات","اختر طول معدات التزلج حسب طولك ومستواك وطبيعة المسار. قس طول القدم بالسنتيمتر ومحيط الرأس لاختيار الحذاء والخوذة."),
            ["LoginRegistrationInfo"]=("حساب FORGE","سجل الدخول لمراجعة طلباتك وعناوينك أو أنشئ حساباً للمشتريات القادمة."),
            ["CheckoutAsGuestOrRegister"]=("متابعة الدفع","يمكنك المتابعة كضيف أو تسجيل الدخول إلى حساب FORGE."),
            ["PageNotFound"]=("الصفحة غير موجودة","هذه الصفحة غير متاحة. تصفح الكتالوج أو استخدم البحث."),
            ["ApplyVendor"]=("استفسارات الموردين","تواصل مع FORGE لمناقشة توريد معدات الشتاء."),
            ["VendorTermsOfService"]=("شروط الموردين","تواصل مع FORGE للحصول على شروط الموردين قبل تقديم الطلب.")
        };
        var localized=sp.GetRequiredService<ILocalizedEntityService>();
        foreach(var entry in content) {
            var topic=existing.FirstOrDefault(t=>t.SystemName==entry.Key);
            if(topic==null) {
                topic=new Topic { SystemName=entry.Key, Title=entry.Value.title, Body="<p>"+entry.Value.body+"</p>", Published=true, IncludeInSitemap=true };
                await topics.InsertTopicAsync(topic);
                await urls.SaveSlugAsync(topic,await urls.ValidateSeNameAsync(topic,"",entry.Key,true),0);
            } else {
                topic.Title=entry.Value.title; topic.Body="<div>"+entry.Value.body+"</div>";
                await topics.UpdateTopicAsync(topic);
            }
            if(arabicContent.TryGetValue(entry.Key,out var ar)) {
                await localized.SaveLocalizedValueAsync(topic,t=>t.Title,ar.title,2);
                await localized.SaveLocalizedValueAsync(topic,t=>t.Body,"<p>"+ar.body+"</p>",2);
            }
        }
        var newsType=Type.GetType("Nop.Plugin.Misc.News.Services.NewsService, Nop.Plugin.Misc.News");
        var itemType=Type.GetType("Nop.Plugin.Misc.News.Domain.NewsItem, Nop.Plugin.Misc.News");
        if(newsType!=null && itemType!=null && sp.GetService(newsType) is object news) {
            var task=(Task)newsType.GetMethod("GetAllNewsAsync").Invoke(news,new object[]{0,0,0,int.MaxValue,true,null});
            await task;
            var items=((System.Collections.IEnumerable)task.GetType().GetProperty("Result").GetValue(task)).Cast<object>().ToList();
            foreach(var item in items) {
                var title=(string)itemType.GetProperty("Title").GetValue(item);
                if(title.Contains("nopCommerce",StringComparison.OrdinalIgnoreCase) || title=="New online store is open!") {
                    itemType.GetProperty("Published").SetValue(item,false);
                    await (Task)newsType.GetMethod("UpdateNewsAsync").Invoke(news,new[]{item});
                }
            }
            foreach(var article in new[] {
                ("Winter Season Is Here","Explore the new collection of skis, snowboards and winter layers."),
                ("How To Choose Your First Ski Size","Start with your height and ability. A shorter ski is often easier to turn while learning."),
                ("Getting Ready for the Mountain","Check your helmet fit, goggles and gloves before your next day on the slopes.")
            }) {
                if(items.Any(x=>(string)itemType.GetProperty("Title").GetValue(x)==article.Item1)) continue;
                var item=Activator.CreateInstance(itemType);
                foreach(var pair in new Dictionary<string,object> { ["Title"]=article.Item1, ["Short"]=article.Item2, ["Full"]="<p>"+article.Item2+"</p>", ["Published"]=true, ["LanguageId"]=1, ["CreatedOnUtc"]=DateTime.UtcNow })
                    itemType.GetProperty(pair.Key).SetValue(item,pair.Value);
                await (Task)newsType.GetMethod("InsertNewsAsync").Invoke(news,new[]{item});
                var id=(int)itemType.GetProperty("Id").GetValue(item);
                var slug=await urls.ValidateSeNameAsync(id,"NewsItem","",article.Item1,true);
                var save=typeof(IUrlRecordService).GetMethod("SaveSlugAsync").MakeGenericMethod(itemType);
                await (Task)save.Invoke(urls,new object[]{item,slug,1});
            }
            foreach(var article in new[] {
                ("موسم الشتاء يبدأ الآن","اكتشف مجموعتنا من ألواح التزلج والملابس الشتوية.","winter-season-ar"),
                ("كيف تختار طول لوح التزلج الأول","ابدأ بطولك ومستواك عند اختيار معدات التزلج.","first-ski-size-ar"),
                ("استعد ليوم على الجبل","تحقق من ملاءمة الخوذة والنظارات والقفازات قبل الانطلاق.","mountain-ready-ar")
            }) {
                if(items.Any(x=>(string)itemType.GetProperty("Title").GetValue(x)==article.Item1)) continue;
                var item=Activator.CreateInstance(itemType);
                foreach(var pair in new Dictionary<string,object> { ["Title"]=article.Item1, ["Short"]=article.Item2, ["Full"]="<p>"+article.Item2+"</p>", ["Published"]=true, ["LanguageId"]=2, ["CreatedOnUtc"]=DateTime.UtcNow })
                    itemType.GetProperty(pair.Key).SetValue(item,pair.Value);
                await (Task)newsType.GetMethod("InsertNewsAsync").Invoke(news,new[]{item});
                var save=typeof(IUrlRecordService).GetMethod("SaveSlugAsync").MakeGenericMethod(itemType);
                await (Task)save.Invoke(urls,new object[]{item,article.Item3,2});
            }
        }
    }
}
