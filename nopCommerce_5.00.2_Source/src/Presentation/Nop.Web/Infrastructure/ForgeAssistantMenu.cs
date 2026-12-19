using Nop.Services.Events;
using Nop.Services.Security;
using Nop.Web.Framework.Events;
using Nop.Web.Framework.Menu;

namespace Nop.Web.Infrastructure;

public class ForgeAssistantMenu : IConsumer<AdminMenuCreatedEvent>
{
    public Task HandleEventAsync(AdminMenuCreatedEvent message)
    {
        var item = new AdminMenuItem {
            SystemName = "ForgeAssistant",
            Title = "Asyntai AI Chatbot",
            IconClass = "far fa-comments",
            Url = "/Admin/WidgetsAsyntai/Configure",
            PermissionNames = new List<string> { StandardPermission.Configuration.MANAGE_SETTINGS }
        };
        if (!message.RootMenuItem.InsertAfter("Configuration", item))
            message.RootMenuItem.ChildNodes.Add(item);
        return Task.CompletedTask;
    }
}
