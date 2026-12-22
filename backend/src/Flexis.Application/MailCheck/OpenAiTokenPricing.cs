namespace Flexis.Application.MailCheck;

public static class OpenAiTokenPricing
{
    private static readonly Rate DefaultRate = new(0.15m, 0.60m);

    private static readonly (string Prefix, Rate Rate)[] Rates =
    [
        ("gpt-5.6-luna", new Rate(0.20m, 1.20m)),
        ("gpt-5.6-terra", new Rate(2.00m, 12.00m)),
        ("gpt-5.6-sol", new Rate(4.00m, 20.00m)),
        ("gpt-5.4-nano", new Rate(0.20m, 1.25m)),
        ("gpt-5.4-mini", new Rate(0.75m, 4.50m)),
        ("gpt-5.4", new Rate(2.50m, 15.00m)),
        ("gpt-5-nano", new Rate(0.05m, 0.40m)),
        ("gpt-5-mini", new Rate(0.25m, 2.00m)),
        ("gpt-5", new Rate(1.25m, 10.00m)),
        ("gpt-4.1-nano", new Rate(0.10m, 0.40m)),
        ("gpt-4.1-mini", new Rate(0.40m, 1.60m)),
        ("gpt-4.1", new Rate(2.00m, 8.00m)),
        ("gpt-4o-mini", new Rate(0.15m, 0.60m)),
        ("gpt-4o", new Rate(2.50m, 10.00m)),
        ("o4-mini", new Rate(1.10m, 4.40m)),
        ("o3-mini", new Rate(1.10m, 4.40m)),
        ("o3", new Rate(2.00m, 8.00m)),
        ("o1-mini", new Rate(1.10m, 4.40m)),
        ("o1", new Rate(15.00m, 60.00m)),
        ("claude-mythos-5-2", new Rate(8.00m, 40.00m)),
        ("claude-mythos-5-1", new Rate(10.00m, 50.00m)),
        ("claude-mythos-5", new Rate(10.00m, 50.00m)),
        ("claude-fable-5-2", new Rate(8.00m, 40.00m)),
        ("claude-fable-5-1", new Rate(10.00m, 50.00m)),
        ("claude-fable-5", new Rate(10.00m, 50.00m)),
        ("claude-opus-5-5", new Rate(4.00m, 20.00m)),
        ("claude-opus-5", new Rate(5.00m, 25.00m)),
        ("claude-opus-4", new Rate(5.00m, 25.00m)),
        ("claude-opus-4-1", new Rate(15.00m, 75.00m)),
        ("claude-opus-4-0", new Rate(15.00m, 75.00m)),
        ("claude-opus-4-2025", new Rate(15.00m, 75.00m)),
        ("claude-3-opus", new Rate(15.00m, 75.00m)),
        ("claude-sonnet-4-6", new Rate(3.00m, 15.00m)),
        ("claude-sonnet-5", new Rate(2.00m, 10.00m)),
        ("claude-sonnet-4", new Rate(3.00m, 15.00m)),
        ("claude-haiku-5-5", new Rate(0.10m, 0.50m, LongContextFrom: 100_000, LongInputPerMillion: 0.50m, LongOutputPerMillion: 2.50m)),
        ("claude-haiku-4", new Rate(1.00m, 5.00m)),
        ("claude-3-7-sonnet", new Rate(3.00m, 15.00m)),
        ("claude-3-5-sonnet", new Rate(3.00m, 15.00m)),
        ("claude-3-5-haiku", new Rate(0.80m, 4.00m)),
        ("claude-3-haiku", new Rate(0.25m, 1.25m))
    ];

    public static decimal EstimateUsd(string model, int promptTokens, int completionTokens)
    {
        var rate = RateFor(model) ?? DefaultRate;
        var longContext = rate.LongContextFrom is { } from && promptTokens > from;
        var inputRate = longContext ? rate.LongInputPerMillion!.Value : rate.InputPerMillion;
        var outputRate = longContext ? rate.LongOutputPerMillion!.Value : rate.OutputPerMillion;
        var input = Math.Max(0, promptTokens) / 1_000_000m * inputRate;
        var output = Math.Max(0, completionTokens) / 1_000_000m * outputRate;
        return decimal.Round(input + output, 8, MidpointRounding.AwayFromZero);
    }

    /// <summary>List price per 1M tokens, or null when Flexis has no price for this model.</summary>
    public static ModelPrice? PriceFor(string model)
    {
        if (RateFor(model) is not { } rate)
        {
            return null;
        }

        var note = rate.LongContextFrom is { } from
            ? $"Requests over {from / 1000}K input tokens: ${rate.LongInputPerMillion:0.##} / ${rate.LongOutputPerMillion:0.##}"
            : null;
        return new ModelPrice(rate.InputPerMillion, rate.OutputPerMillion, note);
    }

    public sealed record ModelPrice(decimal InputPerMillion, decimal OutputPerMillion, string? Note);

    private static Rate? RateFor(string model)
    {
        var name = model.Trim().ToLowerInvariant();
        string? bestPrefix = null;
        Rate? bestRate = null;
        foreach (var entry in Rates)
        {
            if (!name.StartsWith(entry.Prefix, StringComparison.Ordinal))
            {
                continue;
            }

            if (bestPrefix is null || entry.Prefix.Length > bestPrefix.Length)
            {
                bestPrefix = entry.Prefix;
                bestRate = entry.Rate;
            }
        }

        return bestRate;
    }

    private readonly record struct Rate(
        decimal InputPerMillion,
        decimal OutputPerMillion,
        int? LongContextFrom = null,
        decimal? LongInputPerMillion = null,
        decimal? LongOutputPerMillion = null);
}
