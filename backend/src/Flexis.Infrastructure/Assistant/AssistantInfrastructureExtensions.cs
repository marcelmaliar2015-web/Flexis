using Flexis.Application.Assistant;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;

namespace Flexis.Infrastructure.Assistant;

public static class AssistantInfrastructureExtensions
{
    /// <summary>
    /// Model gateways and the Postgres settings store (table assistant_settings) of the floating assistant (ADR 062).
    /// Replaces the in-memory store AddAssistant() falls back to, whichever of the two is called first.
    /// </summary>
    public static IServiceCollection AddAssistantInfrastructure(this IServiceCollection services)
    {
        services.RemoveAll<IAssistantSettingsStore>();
        services.AddScoped<IAssistantSettingsStore, PostgresAssistantSettingsStore>();
        services.AddHttpClient<ClaudeAssistantGateway>();
        services.AddHttpClient<OpenAiAssistantGateway>();
        services.AddTransient<IAssistantModelGateway>(provider => provider.GetRequiredService<ClaudeAssistantGateway>());
        services.AddTransient<IAssistantModelGateway>(provider => provider.GetRequiredService<OpenAiAssistantGateway>());
        return services;
    }
}
