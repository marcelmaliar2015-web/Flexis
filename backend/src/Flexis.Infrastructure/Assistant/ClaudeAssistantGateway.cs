using System.Text.Json;
using Anthropic;
using Anthropic.Exceptions;
using Anthropic.Helpers;
using Anthropic.Models.Beta.Messages;
using Flexis.Application.Assistant;
using Flexis.Domain.Ai;

namespace Flexis.Infrastructure.Assistant;

/// <summary>
/// Ask AI on Claude (official Anthropic SDK, beta Messages API for the server-side refusal fallback): streamed
/// responses, adaptive thinking, a manual tool-use loop. The whole assistant turn (thinking blocks included) is sent
/// back unchanged on the next call.
/// </summary>
internal sealed class ClaudeAssistantGateway : IAssistantModelGateway
{
    private const string FallbackBeta = "server-side-fallback-2026-07-01";

    // Models that accept the server-side refusal fallback ("default" form).
    private static readonly string[] FallbackModelPrefixes =
    [
        "claude-opus-5",
        "claude-sonnet-5-5",
        "claude-sonnet-5-6",
        "claude-fable-5"
    ];

    private readonly HttpClient _http;

    public ClaudeAssistantGateway(HttpClient http)
    {
        _http = http;
    }

    public AiProvider Provider => AiProvider.Anthropic;

    public IAssistantModelSession Start(AssistantModelSessionOptions options)
    {
        var client = new AnthropicClient
        {
            ApiKey = options.ApiKey,
            HttpClient = _http,
            MaxRetries = 2,
            Timeout = TimeSpan.FromSeconds(180)
        };
        return new Session(client, options);
    }

    private sealed class Session : IAssistantModelSession
    {
        private readonly AnthropicClient _client;
        private readonly AssistantModelSessionOptions _options;
        private readonly List<BetaMessageParam> _messages = [];
        private readonly List<BetaToolUnion> _tools;

        public Session(AnthropicClient client, AssistantModelSessionOptions options)
        {
            _client = client;
            _options = options;
            foreach (var message in options.History)
            {
                _messages.Add(message.Role == "assistant"
                    ? new BetaAssistantMessageParam { Content = message.Content }
                    : new BetaUserMessageParam { Content = message.Content });
            }

            _tools = options.Tools
                .Select(tool => (BetaToolUnion)new BetaTool
                {
                    Name = tool.Name,
                    Description = tool.Description,
                    InputSchema = new InputSchema
                    {
                        Properties = tool.Properties.ToDictionary(pair => pair.Key, pair => pair.Value),
                        Required = tool.Required.ToList()
                    },
                    // Streamed request with client tools: inputs stream as generated; the executor validates them.
                    EagerInputStreaming = true
                })
                .ToList();
        }

        public async Task<AssistantModelTurn> NextAsync(Func<string, Task> onText, CancellationToken cancellationToken)
        {
            var parameters = new MessageCreateParams
            {
                Model = _options.Model,
                MaxTokens = _options.MaxOutputTokens + 8192, // room for adaptive thinking on top of the answer
                System = _options.SystemPrompt,
                Messages = _messages.ToList(),
                Tools = _tools,
                Thinking = new BetaThinkingConfigAdaptive(),
                OutputConfig = new BetaOutputConfig { Effort = _options.Detailed ? Effort.Medium : Effort.Low }
            };
            if (FallbackModelPrefixes.Any(prefix => _options.Model.StartsWith(prefix, StringComparison.OrdinalIgnoreCase)))
            {
                // Server-side refusal fallback: a declined request is re-served by the recommended model.
                parameters = parameters with { Betas = [FallbackBeta], Fallbacks = new Default() };
            }

            BetaMessage message;
            try
            {
                var aggregator = new BetaMessageContentAggregator();
                await foreach (var streamEvent in _client.Beta.Messages
                                   .CreateStreaming(parameters, cancellationToken)
                                   .CollectAsync(aggregator)
                                   .WithCancellation(cancellationToken))
                {
                    if (streamEvent.TryPickContentBlockDelta(out var delta) && delta.Delta.TryPickText(out var piece))
                    {
                        await onText(piece.Text);
                    }
                }

                message = aggregator.Message();
            }
            catch (AnthropicUnauthorizedException exception)
            {
                throw new AssistantModelException("key-problem", "Claude rejected the assistant's API key. An admin can check it in Settings → API keys.", exception);
            }
            catch (AnthropicRateLimitException exception)
            {
                throw new AssistantModelException("provider", "Claude is rate limiting this key right now. Try again in a minute.", exception);
            }
            catch (AnthropicServiceException exception)
            {
                var detail = string.IsNullOrWhiteSpace(exception.ApiMessage) ? exception.Message : exception.ApiMessage;
                throw new AssistantModelException("provider", $"Claude could not answer: {detail}", exception);
            }
            catch (AnthropicException exception)
            {
                throw new AssistantModelException("provider", "Could not reach Claude. Try again.", exception);
            }

            // The whole turn goes back unchanged (thinking blocks must not be edited or dropped).
            _messages.Add(new BetaAssistantMessageParam
            {
                Content = message.Content.Select(block => new BetaContentBlockParam(block.Json)).ToList()
            });

            var stop = message.StopReason?.Raw() switch
            {
                "end_turn" or "stop_sequence" => AssistantStopReasons.EndTurn,
                "tool_use" => AssistantStopReasons.ToolUse,
                "max_tokens" => AssistantStopReasons.MaxTokens,
                "refusal" => AssistantStopReasons.Refusal,
                _ => AssistantStopReasons.Other
            };

            // Tool calls run only on a tool_use stop: after max_tokens or a refusal an input may be cut off.
            var calls = stop == AssistantStopReasons.ToolUse
                ? message.Content
                    .Select(block => block.TryPickToolUse(out var use) ? use : null)
                    .OfType<BetaToolUseBlock>()
                    .Select(use => new AssistantToolCall(use.ID, use.Name, JsonSerializer.SerializeToElement(use.Input)))
                    .ToList()
                : [];
            var text = string.Concat(message.Content
                .Select(block => block.TryPickText(out var item) ? item.Text : null)
                .OfType<string>());
            var usage = message.Usage;
            var input = (int)(usage.InputTokens + (usage.CacheReadInputTokens ?? 0) + (usage.CacheCreationInputTokens ?? 0));
            return new AssistantModelTurn(text, calls, stop, input, (int)usage.OutputTokens);
        }

        public void AddToolOutputs(IReadOnlyList<AssistantToolOutput> outputs)
        {
            _messages.Add(new BetaUserMessageParam
            {
                Content = outputs
                    .Select(output => (BetaContentBlockParam)new BetaToolResultBlockParam
                    {
                        ToolUseID = output.CallId,
                        Content = output.Content,
                        IsError = output.IsError
                    })
                    .ToList()
            });
        }
    }
}
