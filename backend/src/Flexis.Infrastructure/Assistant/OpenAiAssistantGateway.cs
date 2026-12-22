using System.Net;
using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using Flexis.Application.Assistant;
using Flexis.Domain.Ai;

namespace Flexis.Infrastructure.Assistant;

/// <summary>
/// Ask AI on OpenAI: Chat Completions with function tools, streamed over SSE (raw HTTP, like
/// <see cref="OpenAi.OpenAiClient"/>). The transcript keeps assistant tool calls and tool results in OpenAI's shape.
/// </summary>
internal sealed class OpenAiAssistantGateway : IAssistantModelGateway
{
    private readonly HttpClient _http;

    public OpenAiAssistantGateway(HttpClient http)
    {
        _http = http;
        _http.BaseAddress = new Uri("https://api.openai.com/");
        _http.Timeout = TimeSpan.FromSeconds(180);
    }

    public AiProvider Provider => AiProvider.OpenAi;

    public IAssistantModelSession Start(AssistantModelSessionOptions options) => new Session(_http, options);

    /// <summary>o-series and GPT-5 models reason and take reasoning_effort; they reject temperature.</summary>
    internal static bool IsReasoningModel(string model)
    {
        var name = model.Trim().ToLowerInvariant();
        return name.StartsWith("o1", StringComparison.Ordinal)
            || name.StartsWith("o3", StringComparison.Ordinal)
            || name.StartsWith("o4", StringComparison.Ordinal)
            || name.StartsWith("gpt-5", StringComparison.Ordinal);
    }

    private sealed class Session : IAssistantModelSession
    {
        private readonly HttpClient _http;
        private readonly AssistantModelSessionOptions _options;
        private readonly JsonArray _messages = [];
        private readonly JsonArray _tools = [];

        public Session(HttpClient http, AssistantModelSessionOptions options)
        {
            _http = http;
            _options = options;
            _messages.Add(new JsonObject { ["role"] = "system", ["content"] = options.SystemPrompt });
            foreach (var message in options.History)
            {
                _messages.Add(new JsonObject { ["role"] = message.Role, ["content"] = message.Content });
            }

            foreach (var tool in options.Tools)
            {
                var properties = new JsonObject();
                foreach (var (name, schema) in tool.Properties)
                {
                    properties[name] = JsonNode.Parse(schema.GetRawText());
                }

                _tools.Add(new JsonObject
                {
                    ["type"] = "function",
                    ["function"] = new JsonObject
                    {
                        ["name"] = tool.Name,
                        ["description"] = tool.Description,
                        ["parameters"] = new JsonObject
                        {
                            ["type"] = "object",
                            ["properties"] = properties,
                            ["required"] = new JsonArray(tool.Required.Select(item => (JsonNode)JsonValue.Create(item)!).ToArray())
                        }
                    }
                });
            }
        }

        public async Task<AssistantModelTurn> NextAsync(Func<string, Task> onText, CancellationToken cancellationToken)
        {
            var reasoning = IsReasoningModel(_options.Model);
            var body = new JsonObject
            {
                ["model"] = _options.Model,
                ["messages"] = _messages.DeepClone(),
                ["tools"] = _tools.DeepClone(),
                ["stream"] = true,
                ["stream_options"] = new JsonObject { ["include_usage"] = true },
                ["max_completion_tokens"] = reasoning ? _options.MaxOutputTokens + 8192 : _options.MaxOutputTokens
            };
            if (reasoning)
            {
                body["reasoning_effort"] = _options.Detailed ? "medium" : "low";
            }

            using var request = new HttpRequestMessage(HttpMethod.Post, "v1/chat/completions")
            {
                Content = new StringContent(body.ToJsonString(), Encoding.UTF8, "application/json")
            };
            request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", _options.ApiKey);
            request.Headers.Accept.Add(new MediaTypeWithQualityHeaderValue("text/event-stream"));

            HttpResponseMessage response;
            try
            {
                response = await _http.SendAsync(request, HttpCompletionOption.ResponseHeadersRead, cancellationToken);
            }
            catch (HttpRequestException exception)
            {
                throw new AssistantModelException("provider", "Could not reach OpenAI. Try again.", exception);
            }

            using (response)
            {
                if (!response.IsSuccessStatusCode)
                {
                    throw await ErrorAsync(response, cancellationToken);
                }

                return await ReadStreamAsync(response, onText, cancellationToken);
            }
        }

        public void AddToolOutputs(IReadOnlyList<AssistantToolOutput> outputs)
        {
            foreach (var output in outputs)
            {
                _messages.Add(new JsonObject
                {
                    ["role"] = "tool",
                    ["tool_call_id"] = output.CallId,
                    ["content"] = output.IsError ? $"ERROR: {output.Content}" : output.Content
                });
            }
        }

        private async Task<AssistantModelTurn> ReadStreamAsync(
            HttpResponseMessage response,
            Func<string, Task> onText,
            CancellationToken cancellationToken)
        {
            await using var stream = await response.Content.ReadAsStreamAsync(cancellationToken);
            using var reader = new StreamReader(stream, Encoding.UTF8);
            var text = new StringBuilder();
            var refusal = new StringBuilder();
            var calls = new SortedDictionary<int, (StringBuilder Id, StringBuilder Name, StringBuilder Arguments)>();
            string? finish = null;
            int input = 0, output = 0;

            while (await reader.ReadLineAsync(cancellationToken) is { } line)
            {
                if (!line.StartsWith("data:", StringComparison.Ordinal))
                {
                    continue;
                }

                var data = line[5..].Trim();
                if (data == "[DONE]")
                {
                    break;
                }

                JsonNode? chunk;
                try
                {
                    chunk = JsonNode.Parse(data);
                }
                catch (JsonException)
                {
                    continue;
                }

                if (chunk?["error"] is JsonObject streamError)
                {
                    throw new AssistantModelException("provider", $"OpenAI: {streamError["message"]?.GetValue<string>() ?? "stream failed."}");
                }

                if (chunk?["usage"] is JsonObject usage)
                {
                    input = usage["prompt_tokens"]?.GetValue<int>() ?? input;
                    output = usage["completion_tokens"]?.GetValue<int>() ?? output;
                }

                if (chunk?["choices"] is not JsonArray { Count: > 0 } choices || choices[0] is not JsonObject choice)
                {
                    continue;
                }

                if (choice["finish_reason"] is JsonValue reason && reason.TryGetValue<string>(out var finishReason))
                {
                    finish = finishReason;
                }

                if (choice["delta"] is not JsonObject delta)
                {
                    continue;
                }

                if (delta["content"] is JsonValue content && content.TryGetValue<string>(out var piece) && piece.Length > 0)
                {
                    text.Append(piece);
                    await onText(piece);
                }

                if (delta["refusal"] is JsonValue refused && refused.TryGetValue<string>(out var refusedText))
                {
                    refusal.Append(refusedText);
                }

                if (delta["tool_calls"] is JsonArray toolCalls)
                {
                    foreach (var item in toolCalls.OfType<JsonObject>())
                    {
                        var index = item["index"]?.GetValue<int>() ?? 0;
                        if (!calls.TryGetValue(index, out var call))
                        {
                            call = (new StringBuilder(), new StringBuilder(), new StringBuilder());
                            calls[index] = call;
                        }

                        call.Id.Append(item["id"]?.GetValue<string>());
                        if (item["function"] is JsonObject function)
                        {
                            call.Name.Append(function["name"]?.GetValue<string>());
                            call.Arguments.Append(function["arguments"]?.GetValue<string>());
                        }
                    }
                }
            }

            var stop = refusal.Length > 0 ? AssistantStopReasons.Refusal : finish switch
            {
                "stop" => AssistantStopReasons.EndTurn,
                "tool_calls" => AssistantStopReasons.ToolUse,
                "length" => AssistantStopReasons.MaxTokens,
                "content_filter" => AssistantStopReasons.Refusal,
                _ => calls.Count > 0 ? AssistantStopReasons.ToolUse : AssistantStopReasons.EndTurn
            };

            var assistant = new JsonObject { ["role"] = "assistant", ["content"] = text.Length > 0 ? text.ToString() : null };
            var parsed = new List<AssistantToolCall>();
            if (calls.Count > 0)
            {
                var array = new JsonArray();
                foreach (var (_, call) in calls)
                {
                    var arguments = call.Arguments.Length > 0 ? call.Arguments.ToString() : "{}";
                    array.Add(new JsonObject
                    {
                        ["id"] = call.Id.ToString(),
                        ["type"] = "function",
                        ["function"] = new JsonObject { ["name"] = call.Name.ToString(), ["arguments"] = arguments }
                    });
                    JsonElement inputElement;
                    try
                    {
                        inputElement = JsonDocument.Parse(arguments).RootElement.Clone();
                    }
                    catch (JsonException)
                    {
                        // Invalid JSON: the executor answers with an INVALID_INPUT error so the model can retry.
                        inputElement = JsonSerializer.SerializeToElement(arguments);
                    }

                    parsed.Add(new AssistantToolCall(call.Id.ToString(), call.Name.ToString(), inputElement));
                }

                assistant["tool_calls"] = array;
            }

            _messages.Add(assistant);
            return new AssistantModelTurn(
                text.ToString(),
                stop == AssistantStopReasons.ToolUse ? parsed : [],
                stop,
                input,
                output);
        }

        private static async Task<AssistantModelException> ErrorAsync(HttpResponseMessage response, CancellationToken cancellationToken)
        {
            string? message = null;
            string? code = null;
            try
            {
                var payload = JsonNode.Parse(await response.Content.ReadAsStringAsync(cancellationToken));
                message = payload?["error"]?["message"]?.GetValue<string>();
                code = payload?["error"]?["code"]?.GetValue<string>();
            }
            catch (Exception exception) when (exception is JsonException or InvalidOperationException)
            {
            }

            return response.StatusCode switch
            {
                HttpStatusCode.Unauthorized => new AssistantModelException(
                    "key-problem",
                    "OpenAI rejected the assistant's API key. An admin can check it in Settings → API keys."),
                HttpStatusCode.TooManyRequests when code == "insufficient_quota" => new AssistantModelException(
                    "provider",
                    "The OpenAI account behind this key is out of credit."),
                HttpStatusCode.TooManyRequests => new AssistantModelException(
                    "provider",
                    "OpenAI is rate limiting this key right now. Try again in a minute."),
                _ => new AssistantModelException(
                    "provider",
                    $"OpenAI could not answer: {message ?? $"HTTP {(int)response.StatusCode}"}")
            };
        }
    }
}
