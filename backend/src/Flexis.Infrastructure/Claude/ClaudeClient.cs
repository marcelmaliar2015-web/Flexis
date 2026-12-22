using Flexis.Domain.Ai;
using System.Text.Json;
using System.Text.RegularExpressions;
using Anthropic;
using Anthropic.Exceptions;
using Anthropic.Models.Beta.Messages;
using Anthropic.Models.Models;
using Flexis.Application.Ai;
using Flexis.Application.Common;
using Flexis.Application.MailCheck;
using Flexis.Domain.MailCheck;

namespace Flexis.Infrastructure.Claude;

/// <summary>Claude API client (official Anthropic SDK): Mail Check classification and JSON generation.</summary>
internal sealed class ClaudeClient : IMailClassifierGateway, IAiJsonGateway
{
    private const int MaxOutputTokens = 4096;
    private const string FallbackBeta = "server-side-fallback-2026-07-01";

    // Models that accept the server-side refusal fallback ("default" form).
    private static readonly string[] FallbackModelPrefixes =
    [
        "claude-opus-5",
        "claude-sonnet-5-5",
        "claude-fable-5"
    ];

    private static readonly JsonSerializerOptions JsonOptions = new() { PropertyNameCaseInsensitive = true };

    private readonly HttpClient _http;

    public ClaudeClient(HttpClient http)
    {
        _http = http;
    }

    public AiProvider Provider => AiProvider.Anthropic;

    public async Task<IReadOnlyList<OpenAiModelInfo>> ListModelsAsync(string apiKey, CancellationToken cancellationToken)
    {
        var client = CreateClient(apiKey);
        var models = new List<OpenAiModelInfo>();
        try
        {
            var page = await client.Models.List(new ModelListParams { Limit = 1000 }, cancellationToken);
            for (var pages = 0; pages < 10; pages++)
            {
                models.AddRange(page.Items
                    .Where(item => item.ID.StartsWith("claude-", StringComparison.OrdinalIgnoreCase))
                    .Select(item => new OpenAiModelInfo(item.ID)));
                if (!page.HasNext())
                {
                    break;
                }

                page = await page.Next(cancellationToken);
            }
        }
        catch (AnthropicException exception)
        {
            throw new ValidationFailedException(Describe(exception, "Could not list Claude models."));
        }

        return models.DistinctBy(item => item.Id, StringComparer.OrdinalIgnoreCase).ToList();
    }

    public async Task<MailCheckClassification> ClassifyAsync(
        string apiKey,
        string model,
        string classifierPrompt,
        string mailText,
        CancellationToken cancellationToken)
    {
        var prompt = string.IsNullOrWhiteSpace(classifierPrompt)
            ? MailCheckClassifierPrompt.Default
            : classifierPrompt.Trim();
        var client = CreateClient(apiKey);

        // Request shapes, richest first. A 400 steps down one shape, so older models that
        // reject effort or structured outputs still classify. Bounded: at most three calls.
        var shapes = new[]
        {
            new Shape(UseEffort: true, UseSchema: true),
            new Shape(UseEffort: false, UseSchema: true),
            new Shape(UseEffort: false, UseSchema: false)
        };

        AnthropicException? last = null;
        foreach (var shape in shapes)
        {
            BetaMessage response;
            try
            {
                response = await client.Beta.Messages.Create(BuildRequest(model, prompt, mailText, shape), cancellationToken);
            }
            catch (AnthropicBadRequestException exception)
            {
                last = exception;
                continue;
            }
            catch (AnthropicException exception)
            {
                throw new ValidationFailedException(Describe(exception, "Claude request failed."));
            }

            var usage = ReadUsage(response.Usage);
            if (string.Equals(response.StopReason?.Raw(), "refusal", StringComparison.Ordinal))
            {
                throw new ValidationFailedException("Claude declined to classify this mail.");
            }

            var text = string.Concat(response.Content
                .Select(block => block.Value)
                .OfType<BetaTextBlock>()
                .Select(block => block.Text));
            if (string.IsNullOrWhiteSpace(text))
            {
                throw new ValidationFailedException("Claude returned an empty classification.");
            }

            return new MailCheckClassification(MailCheckLabelCatalog.Parse(ReadLabel(text)), usage);
        }

        throw new ValidationFailedException(Describe(last, "Claude rejected the classification request."));
    }

    public async Task<AiJsonResult> GenerateJsonAsync(AiJsonRequest request, CancellationToken cancellationToken)
    {
        var client = CreateClient(request.ApiKey, TimeSpan.FromSeconds(600));
        var useFallback = FallbackModelPrefixes.Any(prefix => request.Model.StartsWith(prefix, StringComparison.OrdinalIgnoreCase));
        List<BetaMessageParam> messages = [new BetaUserMessageParam { Content = request.UserPrompt }];
        var plain = BuildBase(request.Model, request.SystemPrompt, messages, useFallback, request.MaxOutputTokens);

        // Structured output first; a 400 (model or schema not supported) retries once as plain JSON-in-text.
        var attempts = request.Schema is null
            ? new[] { plain }
            : new[]
            {
                plain with { OutputConfig = new BetaOutputConfig { Format = new BetaJsonOutputFormat { Schema = request.Schema } } },
                plain
            };
        AnthropicException? last = null;
        foreach (var attempt in attempts)
        {
            BetaMessage response;
            try
            {
                response = await client.Beta.Messages.Create(attempt, cancellationToken);
            }
            catch (AnthropicBadRequestException exception)
            {
                last = exception;
                continue;
            }
            catch (AnthropicException exception)
            {
                throw new ValidationFailedException(Describe(exception, "Claude request failed."));
            }

            var usage = ReadUsage(response.Usage);
            var stop = response.StopReason?.Raw();
            if (string.Equals(stop, "refusal", StringComparison.Ordinal))
            {
                throw new ValidationFailedException("Claude declined this request.");
            }

            if (string.Equals(stop, "max_tokens", StringComparison.Ordinal))
            {
                throw new ValidationFailedException($"Claude used the whole output limit ({request.MaxOutputTokens:N0} tokens, thinking included) before it finished the reply. Try again; if it keeps happening, shorten the prompt's rules or pick another model.");
            }

            var text = string.Concat(response.Content
                .Select(block => block.Value)
                .OfType<BetaTextBlock>()
                .Select(block => block.Text));
            if (string.IsNullOrWhiteSpace(text))
            {
                throw new ValidationFailedException("Claude returned an empty reply.");
            }

            return new AiJsonResult(text, usage);
        }

        throw new ValidationFailedException(Describe(last, "Claude rejected the request."));
    }

    private AnthropicClient CreateClient(string apiKey, TimeSpan? timeout = null)
    {
        return new AnthropicClient
        {
            ApiKey = apiKey,
            HttpClient = _http,
            MaxRetries = 2,
            Timeout = timeout ?? TimeSpan.FromSeconds(120)
        };
    }

    private static MessageCreateParams BuildRequest(string model, string prompt, string mailText, Shape shape)
    {
        BetaOutputConfig? outputConfig = shape switch
        {
            { UseEffort: true, UseSchema: true } => new BetaOutputConfig
            {
                Effort = Effort.Low,
                Format = new BetaJsonOutputFormat { Schema = LabelSchema }
            },
            { UseSchema: true } => new BetaOutputConfig { Format = new BetaJsonOutputFormat { Schema = LabelSchema } },
            { UseEffort: true } => new BetaOutputConfig { Effort = Effort.Low },
            _ => null
        };

        var useFallback = FallbackModelPrefixes.Any(prefix => model.StartsWith(prefix, StringComparison.OrdinalIgnoreCase));
        List<BetaMessageParam> messages = [new BetaUserMessageParam { Content = mailText }];
        var request = BuildBase(model, prompt, messages, useFallback);
        return outputConfig is null ? request : request with { OutputConfig = outputConfig };
    }

    private static MessageCreateParams BuildBase(
        string model,
        string prompt,
        List<BetaMessageParam> messages,
        bool useFallback,
        int maxTokens = MaxOutputTokens)
    {
        if (useFallback)
        {
            // Server-side refusal fallback: a declined request is re-served by the recommended model.
            return new MessageCreateParams
            {
                Model = model,
                MaxTokens = maxTokens,
                System = prompt,
                Messages = messages,
                Betas = [FallbackBeta],
                Fallbacks = new Default()
            };
        }

        return new MessageCreateParams
        {
            Model = model,
            MaxTokens = maxTokens,
            System = prompt,
            Messages = messages
        };
    }

    private static readonly IReadOnlyDictionary<string, JsonElement> LabelSchema = BuildLabelSchema();

    private static IReadOnlyDictionary<string, JsonElement> BuildLabelSchema()
    {
        var slugs = MailCheckLabelCatalog.All.Select(MailCheckLabelCatalog.SlugFor).ToArray();
        var schema = new
        {
            type = "object",
            properties = new { label = new { type = "string", @enum = slugs } },
            required = new[] { "label" },
            additionalProperties = false
        };
        var json = JsonSerializer.Serialize(schema);
        return JsonSerializer.Deserialize<Dictionary<string, JsonElement>>(json)!;
    }

    private static OpenAiTokenUsage ReadUsage(BetaUsage? usage)
    {
        if (usage is null)
        {
            return OpenAiTokenUsage.Empty;
        }

        var prompt = (int)(usage.InputTokens
            + (usage.CacheReadInputTokens ?? 0)
            + (usage.CacheCreationInputTokens ?? 0));
        var completion = (int)usage.OutputTokens;
        return new OpenAiTokenUsage(prompt, completion, prompt + completion);
    }

    private static string? ReadLabel(string text)
    {
        var trimmed = text.Trim();
        var match = Regex.Match(trimmed, "\\{[\\s\\S]*\\}");
        var json = match.Success ? match.Value : trimmed;
        try
        {
            return JsonSerializer.Deserialize<LabelPayload>(json, JsonOptions)?.Label;
        }
        catch (JsonException)
        {
            return null;
        }
    }

    private static string Describe(AnthropicException? exception, string fallback)
    {
        return exception switch
        {
            AnthropicUnauthorizedException => "Claude API key was rejected. Check the key on Mail Check Settings.",
            AnthropicRateLimitException => "Claude rate limit reached. Try again shortly.",
            AnthropicServiceException { ApiMessage: { Length: > 0 } message } => $"Claude: {message}",
            null => fallback,
            _ => string.IsNullOrWhiteSpace(exception.Message) ? fallback : exception.Message
        };
    }

    private readonly record struct Shape(bool UseEffort, bool UseSchema);

    private sealed class LabelPayload
    {
        public string? Label { get; set; }
    }
}
