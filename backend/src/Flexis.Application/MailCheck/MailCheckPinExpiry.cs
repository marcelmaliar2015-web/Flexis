using System.Text.Json;
using Flexis.Domain.MailCheck;

namespace Flexis.Application.MailCheck;

/// <summary>
/// "Delete pinned mail after" per label. Only labels whose action is Pin use it; a mail with that
/// label is moved to trash once it was received longer ago than the chosen time.
/// </summary>
public static class MailCheckPinExpiry
{
    public const int MinSeconds = 1;

    public const int MaxSeconds = 365 * 24 * 60 * 60;

    public static IReadOnlyDictionary<MailCheckLabel, int> Resolve(MailCheckSettings settings)
    {
        return Parse(settings.PinDeleteAfterJson);
    }

    public static IReadOnlyDictionary<MailCheckLabel, int> Parse(string? json)
    {
        var result = new Dictionary<MailCheckLabel, int>();
        if (string.IsNullOrWhiteSpace(json))
        {
            return result;
        }

        try
        {
            var raw = JsonSerializer.Deserialize<Dictionary<string, int>>(json);
            foreach (var (key, seconds) in raw ?? [])
            {
                if (MailCheckLabelCatalog.ParseSlug(key) is MailCheckLabel label && seconds is >= MinSeconds and <= MaxSeconds)
                {
                    result[label] = seconds;
                }
            }
        }
        catch (JsonException)
        {
        }

        return result;
    }

    public static string Serialize(IReadOnlyDictionary<MailCheckLabel, int> seconds)
    {
        var dict = MailCheckLabelCatalog.All
            .Where(seconds.ContainsKey)
            .ToDictionary(MailCheckLabelCatalog.SlugFor, label => seconds[label]);
        return JsonSerializer.Serialize(dict);
    }

    public static IReadOnlyDictionary<string, int> ToSlugMap(IReadOnlyDictionary<MailCheckLabel, int> seconds)
    {
        return MailCheckLabelCatalog.All
            .Where(seconds.ContainsKey)
            .ToDictionary(MailCheckLabelCatalog.SlugFor, label => seconds[label]);
    }

    /// <summary>Only Pin labels keep a time; others are dropped.</summary>
    public static IReadOnlyDictionary<MailCheckLabel, int> ForPinLabels(
        IReadOnlyDictionary<MailCheckLabel, int> seconds,
        IReadOnlyDictionary<MailCheckLabel, MailCheckMailboxAction> rules)
    {
        return seconds
            .Where(pair => rules.TryGetValue(pair.Key, out var action) && action == MailCheckMailboxAction.Pin)
            .ToDictionary(pair => pair.Key, pair => pair.Value);
    }

    /// <summary>"90 seconds", "2 days 3 hours", "1 hour 30 minutes" (largest two units).</summary>
    public static string Describe(int seconds)
    {
        var units = new (int Size, string Name)[] { (86400, "day"), (3600, "hour"), (60, "minute"), (1, "second") };
        var parts = new List<string>();
        var left = seconds;
        foreach (var (size, name) in units)
        {
            var count = left / size;
            if (count > 0)
            {
                parts.Add(count == 1 ? $"1 {name}" : $"{count} {name}s");
                left -= count * size;
            }

            if (parts.Count == 2)
            {
                break;
            }
        }

        return parts.Count == 0 ? "0 seconds" : string.Join(" ", parts);
    }
}
