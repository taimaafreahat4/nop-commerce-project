using Microsoft.AspNetCore.Mvc;
using Nop.Core.Domain.Security;
using Nop.Services.Configuration;
using Nop.Services.Security;
using Nop.Web.Areas.Admin.Controllers;
using Nop.Web.Framework.Mvc.Filters;
using Nop.Web.Framework.Security;

namespace Nop.Web.Areas.Admin.Controllers;

public class ForgeAssistantAdminController : BaseAdminController
{
    private readonly ISettingService _settings;
    private readonly IEncryptionService _encryption;
    public ForgeAssistantAdminController(ISettingService settings, IEncryptionService encryption)
    { _settings=settings; _encryption=encryption; }
    public class Model
    {
        public bool Enabled { get; set; }
        public string ProviderUrl { get; set; }
        public string ModelName { get; set; }
        public string SystemPrompt { get; set; }
        public string ApiKey { get; set; }
        public bool HasKey { get; set; }
    }
    [CheckPermission(StandardPermission.Configuration.MANAGE_SETTINGS)]
    public async Task<IActionResult> Configure()
    {
        var model=new Model {
            Enabled=await _settings.GetSettingByKeyAsync("ForgeAssistant.Enabled",true),
            ProviderUrl=await _settings.GetSettingByKeyAsync("ForgeAssistant.ProviderUrl","https://api.openai.com/v1/chat/completions"),
            ModelName=await _settings.GetSettingByKeyAsync("ForgeAssistant.Model","gpt-4o-mini"),
            SystemPrompt=await _settings.GetSettingByKeyAsync("ForgeAssistant.SystemPrompt",Nop.Web.Controllers.ForgeAssistantController.DefaultPrompt),
            HasKey=!string.IsNullOrEmpty(await _settings.GetSettingByKeyAsync("ForgeAssistant.ApiKey",""))
        };
        return View("~/Areas/Admin/Views/ForgeAssistantAdmin/Configure.cshtml",model);
    }
    [HttpPost, CheckPermission(StandardPermission.Configuration.MANAGE_SETTINGS)]
    public async Task<IActionResult> Configure(Model model)
    {
        if (!Uri.TryCreate(model.ProviderUrl,UriKind.Absolute,out var uri) ||
            (uri.Scheme!="https" && !(uri.Scheme=="http" && uri.IsLoopback))) return BadRequest("Use HTTPS or a local provider URL.");
        await _settings.SetSettingAsync("ForgeAssistant.Enabled",model.Enabled);
        await _settings.SetSettingAsync("ForgeAssistant.ProviderUrl",model.ProviderUrl);
        await _settings.SetSettingAsync("ForgeAssistant.Model",model.ModelName ?? "gpt-4o-mini");
        await _settings.SetSettingAsync("ForgeAssistant.SystemPrompt",model.SystemPrompt ?? Nop.Web.Controllers.ForgeAssistantController.DefaultPrompt);
        if (!string.IsNullOrWhiteSpace(model.ApiKey))
            await _settings.SetSettingAsync("ForgeAssistant.ApiKey",_encryption.EncryptText(model.ApiKey.Trim()));
        return RedirectToAction(nameof(Configure));
    }
}
