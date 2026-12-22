using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;

namespace Flexis.Application.Assistant;

public static class AssistantServiceCollectionExtensions
{
    /// <summary>
    /// Floating assistant services (ADR 062). Settings use the in-memory store unless a persistent
    /// <see cref="IAssistantSettingsStore"/> was registered first (Infrastructure's Postgres store, once its table exists).
    /// </summary>
    public static IServiceCollection AddAssistant(this IServiceCollection services)
    {
        services.TryAddSingleton<IAssistantSettingsStore, InMemoryAssistantSettingsStore>();
        services.AddSingleton<AssistantSearchBaseUrlCache>();
        services.AddScoped<IAssistantJobSource, AssistantJobSource>();
        services.AddScoped<AssistantSearchService>();
        services.AddScoped<AssistantSettingsService>();
        services.AddScoped<AssistantChatService>();
        return services;
    }
}
