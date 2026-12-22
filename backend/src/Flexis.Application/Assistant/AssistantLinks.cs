using System.Text;
using System.Text.RegularExpressions;

namespace Flexis.Application.Assistant;

/// <summary>
/// Links in assistant answers (ADR 062): links and job cards come only from tool results. The model never sees job
/// links, so any URL in its text is invented or echoed from the question; it is removed unless it is one of the
/// URLs the tools returned in this answer. Markdown links keep their label and lose the target.
/// </summary>
public static class AssistantLinks
{
    // [label](target) — the target may be anything, including a javascript: or data: URL.
    private static readonly Regex MarkdownLink = new(
        "!?\\[(?<label>[^\\]\\n]{0,300})\\]\\((?<target>(?:[^()\\s]|\\([^()\\s]{0,200}\\)){0,2000})(?:\\s+\"[^\"]*\")?\\)",
        RegexOptions.Compiled | RegexOptions.CultureInvariant);

    // Bare URLs with a scheme or starting with www., and dangerous schemes.
    private static readonly Regex BareUrl = new(
        "(?<![\\w@])(?:(?:https?|ftp|javascript|data|vbscript|file)\\s*:[^\\s<>\"'`\\]\\[)(]*|www\\.[^\\s<>\"'`\\]\\[)(]+)",
        RegexOptions.Compiled | RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);

    // Autolinks and raw HTML anchors.
    private static readonly Regex AngleLink = new(
        "<(?:a\\s[^>]*|(?:https?|mailto|javascript|data):[^>]*)>",
        RegexOptions.Compiled | RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);

    public const string Removed = "(link removed)";

    public static bool IsHttpUrl(string? value)
    {
        return Uri.TryCreate(value?.Trim(), UriKind.Absolute, out var uri)
            && (uri.Scheme == Uri.UriSchemeHttps || uri.Scheme == Uri.UriSchemeHttp);
    }

    /// <summary>Removes every link whose target is not in <paramref name="allowed"/>.</summary>
    public static string Sanitize(string text, IReadOnlySet<string> allowed)
    {
        if (string.IsNullOrEmpty(text))
        {
            return text;
        }

        var result = MarkdownLink.Replace(text, match =>
        {
            var label = match.Groups["label"].Value;
            var target = match.Groups["target"].Value;
            return IsAllowed(target, allowed) ? match.Value : BareUrl.Replace(label, _ => Removed);
        });
        result = AngleLink.Replace(result, string.Empty);
        result = BareUrl.Replace(result, match =>
        {
            var url = match.Value.TrimEnd('.', ',', ';', ':', '!', '?');
            var tail = match.Value[url.Length..];
            return IsAllowed(url, allowed) ? match.Value : Removed + tail;
        });
        return result;
    }

    /// <summary>All http(s) URLs in a text (tests and diagnostics).</summary>
    public static IReadOnlyList<string> FindUrls(string text)
    {
        return BareUrl.Matches(text ?? string.Empty).Select(match => match.Value.TrimEnd('.', ',', ';', ':', '!', '?')).ToList();
    }

    private static bool IsAllowed(string url, IReadOnlySet<string> allowed)
    {
        var value = url.Trim();
        return value.Length > 0 && IsHttpUrl(value) && allowed.Contains(value);
    }
}

/// <summary>
/// Link check for streamed text: holds back the unfinished tail (a word or a markdown link that may still become a
/// URL) and releases the rest already sanitized, so no partial URL ever reaches the browser.
/// </summary>
public sealed class AssistantStreamingLinkGuard
{
    private const int MaxHeldBack = 600;

    private readonly IReadOnlySet<string> _allowed;
    private readonly StringBuilder _pending = new();
    private readonly StringBuilder _all = new();

    public AssistantStreamingLinkGuard(IReadOnlySet<string> allowed)
    {
        _allowed = allowed;
    }

    /// <summary>The whole sanitized answer released so far.</summary>
    public string Text => _all.ToString();

    /// <summary>Adds model text; returns the part that is safe to send now (may be empty).</summary>
    public string Push(string delta)
    {
        _pending.Append(delta);
        var text = _pending.ToString();
        var cut = SafeCut(text);
        if (cut <= 0)
        {
            return string.Empty;
        }

        var ready = AssistantLinks.Sanitize(text[..cut], _allowed);
        _pending.Clear().Append(text[cut..]);
        _all.Append(ready);
        return ready;
    }

    /// <summary>Releases everything that is left at the end of the answer.</summary>
    public string Flush()
    {
        var ready = AssistantLinks.Sanitize(_pending.ToString(), _allowed);
        _pending.Clear();
        _all.Append(ready);
        return ready;
    }

    private static int SafeCut(string text)
    {
        // Keep the last word: "https://exa" may continue.
        var cut = text.Length;
        var lastSpace = text.LastIndexOfAny([' ', '\n', '\t', '\r']);
        cut = lastSpace < 0 ? 0 : lastSpace + 1;

        // Keep an unclosed markdown link "[label](targ" or "[label" together.
        var open = text.LastIndexOf('[');
        if (open >= 0 && open < cut)
        {
            var close = text.IndexOf(')', open);
            var labelEnd = text.IndexOf(']', open);
            var unfinished = labelEnd < 0
                || (labelEnd + 1 < text.Length && text[labelEnd + 1] == '(' && close < 0)
                || labelEnd + 1 == text.Length;
            // "[1]" citations are complete once the bracket closes and something other than "(" follows.
            if (unfinished && text.Length - open <= MaxHeldBack)
            {
                cut = open;
            }
        }

        // Never hold back without bound (a very long token): sanitize what we have.
        if (cut == 0 && text.Length > MaxHeldBack)
        {
            cut = text.Length;
        }

        return cut;
    }
}
