using System.Globalization;
using System.Net;
using System.Text;
using System.Text.RegularExpressions;

namespace Flexis.Application.JobApplication.Fetch;

/// <summary>
/// Text helpers shared by the engines: HTML to plain text, the standard JD fact header, facts inferred from the
/// posting text (sponsorship, citizenship, clearance, work authorization), and an English check.
/// </summary>
public static partial class FetchText
{
    /// <summary>JDs longer than this are cut (a sheet cell holds 50,000 characters).</summary>
    public const int MaxJdLength = 30_000;

    /// <summary>Plain text from posting HTML (also handles HTML that arrives entity-escaped, as on Greenhouse).</summary>
    public static string HtmlToText(string? html)
    {
        if (string.IsNullOrWhiteSpace(html))
        {
            return string.Empty;
        }

        var text = html.Contains("&lt;", StringComparison.Ordinal) ? WebUtility.HtmlDecode(html) : html;
        text = Regex.Replace(text, @"<\s*(script|style)[^>]*>.*?<\s*/\s*\1\s*>", " ", RegexOptions.IgnoreCase | RegexOptions.Singleline);
        text = Regex.Replace(text, @"<\s*li[^>]*>", "\n- ", RegexOptions.IgnoreCase);
        text = Regex.Replace(text, @"<\s*br\s*/?\s*>", "\n", RegexOptions.IgnoreCase);
        text = Regex.Replace(text, @"<\s*/\s*(p|div|h[1-6]|ul|ol|li|tr|section)\s*>", "\n", RegexOptions.IgnoreCase);
        text = Regex.Replace(text, @"<[^>]+>", string.Empty);
        text = WebUtility.HtmlDecode(text).Replace('\u00a0', ' ');
        var lines = text.Split('\n').Select(line => Regex.Replace(line, @"[ \t\r\f\v]+", " ").Trim());
        var result = new StringBuilder();
        var blank = false;
        foreach (var line in lines)
        {
            if (line.Length == 0 || line == "-")
            {
                blank = result.Length > 0;
                continue;
            }

            if (blank)
            {
                result.AppendLine();
                blank = false;
            }

            result.AppendLine(line);
        }

        return result.ToString().Trim();
    }

    /// <summary>
    /// The JD as Flexis stores it: a fact header ("Location: …", "Posted: yyyy-MM-dd HH:mm:ss" in UTC — the format
    /// Statistics reads), a blank line, then the description.
    /// </summary>
    public static string BuildJd(IEnumerable<(string Label, string? Value)> facts, string description)
    {
        var text = new StringBuilder();
        foreach (var (label, value) in facts)
        {
            var clean = Regex.Replace((value ?? string.Empty).Replace('\n', ' '), @"\s+", " ").Trim();
            if (clean.Length > 0)
            {
                text.Append(label).Append(": ").AppendLine(clean);
            }
        }

        if (description.Length > 0)
        {
            if (text.Length > 0)
            {
                text.AppendLine();
            }

            text.Append(description);
        }

        var jd = text.ToString().Trim();
        return jd.Length > MaxJdLength ? jd[..MaxJdLength] + "…" : jd;
    }

    public static string PostedFact(DateTimeOffset? at) =>
        at?.UtcDateTime.ToString("yyyy-MM-dd HH:mm:ss", CultureInfo.InvariantCulture) ?? string.Empty;

    [GeneratedRegex(@"\b(security clearance|ts/sci|top secret|secret clearance|active clearance|clearance (is )?required|(hold|have|possess|obtain|maintain) (an? )?(active |current )?(government |security )?clearance)\b", RegexOptions.IgnoreCase)]
    private static partial Regex ClearancePattern();

    [GeneratedRegex(@"\b(u\.?s\.? citizenship (is )?required|must be (an? )?(u\.?s\.?|united states) citizens?|(u\.?s\.?|united states) citizens only|requires? (u\.?s\.?|united states) citizenship|only (u\.?s\.?|united states) citizens)", RegexOptions.IgnoreCase)]
    private static partial Regex CitizenPattern();

    [GeneratedRegex(@"\b(no|not|unable to|cannot|can't|can not|won't|will not|do not|does not|without)\b[^.\n]{0,60}?\bsponsor", RegexOptions.IgnoreCase)]
    private static partial Regex NoSponsorshipPattern();

    [GeneratedRegex(@"\b((legally )?(authori[sz]ed|eligible) to work in the (u\.?s\.?|united states)|(u\.?s\.?|united states) work authori[sz]ation|must (reside|live|be located|be based) in the (u\.?s\.?|united states))", RegexOptions.IgnoreCase)]
    private static partial Regex WorkAuthPattern();

    /// <summary>Facts ATS boards don't state as fields, read from the posting text.</summary>
    public static (bool Clearance, bool CitizenOnly, bool NoSponsorship, bool WorkAuth) InferFacts(string text)
    {
        return (
            ClearancePattern().IsMatch(text),
            CitizenPattern().IsMatch(text),
            NoSponsorshipPattern().IsMatch(text),
            WorkAuthPattern().IsMatch(text));
    }

    private static readonly Dictionary<string, HashSet<string>> StopWords = new()
    {
        ["en"] = ["the", "and", "to", "of", "in", "for", "is", "you", "with", "on", "our", "we", "are", "will", "be", "your", "as", "this", "that", "or", "an", "at", "by", "from", "have", "who", "about", "work"],
        ["es"] = ["el", "la", "los", "las", "del", "y", "en", "que", "para", "con", "una", "un", "por", "es", "se", "su", "sus", "como", "más", "nuestro", "nuestra", "experiencia", "trabajo", "equipo", "somos", "buscamos", "y", "al", "lo", "también", "conocimiento", "conocimientos", "beneficios", "desarrollo", "deseable", "empresa", "puesto", "ofrecemos", "requisitos", "funciones"],
        ["pt"] = ["o", "os", "as", "do", "da", "dos", "das", "e", "em", "que", "para", "com", "uma", "um", "por", "é", "seu", "sua", "como", "mais", "nosso", "nossa", "experiência", "trabalho", "você", "não", "equipe", "vaga", "ou", "ao", "na", "no", "nas", "nos", "pela", "pelo", "também", "são", "será", "está", "conhecimento", "conhecimentos", "requisitos", "benefícios", "atividades", "responsabilidades", "desenvolvimento", "desejável", "diferenciais", "atuar", "atuação", "oferecemos", "remoto", "pessoa", "empresa"],
        ["fr"] = ["le", "les", "des", "et", "pour", "avec", "une", "est", "vous", "nous", "dans", "sur", "au", "aux", "votre", "notre", "poste"],
        ["de"] = ["der", "die", "das", "und", "zu", "mit", "für", "ist", "sie", "wir", "ein", "eine", "den", "von", "auf", "bei", "oder", "unser", "ihre"],
    };

    [GeneratedRegex(@"[\p{L}']+")]
    private static partial Regex WordPattern();

    /// <summary>
    /// Best guess of the posting language from common words ("" when there is too little text to tell).
    /// </summary>
    public static string GuessLanguage(string text)
    {
        var scores = LanguageScores(text);
        var total = scores.Values.Sum();
        if (total < 8)
        {
            return string.Empty;
        }

        return scores.OrderByDescending(item => item.Value).ThenBy(item => item.Key == "en" ? 0 : 1).First().Key;
    }

    /// <summary>Common-word hits per language in the first 600 words.</summary>
    private static Dictionary<string, int> LanguageScores(string text)
    {
        var scores = StopWords.Keys.ToDictionary(key => key, _ => 0);
        var words = 0;
        foreach (Match match in WordPattern().Matches(text))
        {
            if (++words > 600)
            {
                break;
            }

            var word = match.Value.ToLowerInvariant();
            foreach (var (language, set) in StopWords)
            {
                if (set.Contains(word))
                {
                    scores[language]++;
                }
            }
        }

        return scores;
    }

    /// <summary>English posting? Trusts a stated language, else guesses from the text; unknown counts as English.</summary>
    public static bool LooksEnglish(string title, string jd, string? statedLanguage)
    {
        if (!string.IsNullOrWhiteSpace(statedLanguage))
        {
            return statedLanguage.StartsWith("en", StringComparison.OrdinalIgnoreCase);
        }

        // "Desenvolvedor(a) Full Stack Pleno", "Ingeniero de Datos": the role itself is advertised in another language.
        if (ForeignTitlePattern().IsMatch(title))
        {
            return false;
        }

        var scores = LanguageScores($"{title}\n{jd}");
        var total = scores.Values.Sum();
        if (total < 8)
        {
            return true;
        }

        var english = scores["en"];
        var other = scores.Where(item => item.Key != "en").Max(item => item.Value);
        // English must lead, and a long Portuguese or Spanish part (a bilingual posting) also counts as not English.
        return english >= other && !(other >= 10 && other * 2 >= english);
    }

    [GeneratedRegex(@"(?<![\p{L}])(desenvolvedor(a|es)?|engenheir[oa]s?|programador(a)?|cientista|arquitet[oa]|analista de|pessoa (desenvolvedora|engenheira|analista|cientista)|pleno|sênior|júnior|estágio|estagiári[oa]|vaga|desarrollador(a)?|ingenier[oa]|científic[oa]|arquitect[oa]|práctica|pasantía)(?![\p{L}])", RegexOptions.IgnoreCase)]
    private static partial Regex ForeignTitlePattern();
}
