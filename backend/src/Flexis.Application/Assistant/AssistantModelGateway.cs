using System.Text.Json;
using Flexis.Domain.Ai;

namespace Flexis.Application.Assistant;

/// <summary>A tool the model may call: name, description and JSON Schema of its input (an object).</summary>
public sealed record AssistantToolDefinition(
    string Name,
    string Description,
    IReadOnlyDictionary<string, JsonElement> Properties,
    IReadOnlyList<string> Required);

/// <summary>One tool call from the model. <see cref="Input"/> is the parsed argument object (may be invalid).</summary>
public sealed record AssistantToolCall(string Id, string Name, JsonElement Input);

public sealed record AssistantToolOutput(string CallId, string Content, bool IsError);

/// <summary>Normalized stop reasons across providers.</summary>
public static class AssistantStopReasons
{
    public const string EndTurn = "end_turn";
    public const string ToolUse = "tool_use";
    public const string MaxTokens = "max_tokens";
    public const string Refusal = "refusal";
    public const string Other = "other";
}

/// <summary>Result of one model call within the tool loop.</summary>
public sealed record AssistantModelTurn(
    string Text,
    IReadOnlyList<AssistantToolCall> ToolCalls,
    string StopReason,
    int InputTokens,
    int OutputTokens,
    string? Model = null);

/// <param name="History">Earlier user/assistant text messages; the last one is the new user question.</param>
public sealed record AssistantModelSessionOptions(
    string ApiKey,
    string Model,
    string SystemPrompt,
    IReadOnlyList<AssistantToolDefinition> Tools,
    IReadOnlyList<AssistantChatMessageDto> History,
    int MaxOutputTokens,
    bool Detailed);

/// <summary>
/// A provider conversation that owns its own transcript (Claude thinking blocks must be passed back unchanged, so
/// the transcript stays provider-specific). The chat service drives the tool loop through it.
/// </summary>
public interface IAssistantModelSession
{
    /// <summary>Calls the model once. Text arrives through <paramref name="onText"/> as it streams.</summary>
    Task<AssistantModelTurn> NextAsync(Func<string, Task> onText, CancellationToken cancellationToken);

    /// <summary>Answers every tool call of the last turn (one output per call, same order).</summary>
    void AddToolOutputs(IReadOnlyList<AssistantToolOutput> outputs);
}

/// <summary>A streaming, tool-calling chat model. One implementation per <see cref="AiProvider"/>.</summary>
public interface IAssistantModelGateway
{
    AiProvider Provider { get; }

    IAssistantModelSession Start(AssistantModelSessionOptions options);
}

/// <summary>
/// A provider error with a plain-language message. <see cref="Code"/>: key-problem, limit, provider, refusal.
/// </summary>
public sealed class AssistantModelException : Exception
{
    public AssistantModelException(string code, string message, Exception? inner = null)
        : base(message, inner)
    {
        Code = code;
    }

    public string Code { get; }
}
