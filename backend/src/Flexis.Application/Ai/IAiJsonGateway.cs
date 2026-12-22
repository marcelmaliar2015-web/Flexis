using System.Text.Json;
using Flexis.Application.MailCheck;
using Flexis.Domain.Ai;

namespace Flexis.Application.Ai;

public sealed record AiJsonRequest(
    string ApiKey,
    string Model,
    string SystemPrompt,
    string UserPrompt,
    IReadOnlyDictionary<string, JsonElement>? Schema,
    int MaxOutputTokens);

/// <summary>Raw model text (expected to hold one JSON object) plus token usage.</summary>
public sealed record AiJsonResult(string Text, OpenAiTokenUsage Usage);

/// <summary>Generates one JSON document with a model. One implementation per <see cref="AiProvider"/>.</summary>
public interface IAiJsonGateway
{
    AiProvider Provider { get; }

    Task<AiJsonResult> GenerateJsonAsync(AiJsonRequest request, CancellationToken cancellationToken);
}
