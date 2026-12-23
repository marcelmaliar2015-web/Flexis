using System.Text.RegularExpressions;

namespace Flexis.Application.JobApplication.Fetch;

/// <summary>A location a preset can target: a country or a region (a set of ISO country codes).</summary>
public sealed record FetchLocationOption(string Key, string Label, string Kind, IReadOnlyList<string> Countries);

/// <summary>
/// Location catalog for presets and a resolver that turns provider location text ("Remote - US",
/// "São Paulo, Brazil", "LATAM", "Anywhere") into ISO country codes or "worldwide".
/// </summary>
public static partial class FetchLocations
{
    private static readonly string[] Latam =
        ["MX", "BR", "AR", "CO", "CL", "PE", "UY", "PY", "BO", "EC", "VE", "CR", "PA", "GT", "HN", "SV", "NI", "DO"];

    private static readonly string[] Europe =
    [
        "GB", "IE", "DE", "FR", "ES", "PT", "IT", "NL", "BE", "LU", "CH", "AT", "PL", "CZ", "SK", "HU", "RO", "BG",
        "GR", "HR", "SI", "RS", "UA", "SE", "NO", "DK", "FI", "EE", "LV", "LT", "IS", "AL", "AD", "MT", "CY", "BA",
        "ME", "MK", "MD"
    ];

    private static readonly string[] Apac =
        ["IN", "PK", "BD", "LK", "PH", "VN", "TH", "MY", "SG", "ID", "CN", "HK", "TW", "JP", "KR", "AU", "NZ"];

    public static readonly IReadOnlyList<FetchLocationOption> Options =
    [
        new("us", "United States", "country", ["US"]),
        new("ca", "Canada", "country", ["CA"]),
        new("latam", "Latin America", "region", Latam),
        new("mx", "Mexico", "country", ["MX"]),
        new("br", "Brazil", "country", ["BR"]),
        new("ar", "Argentina", "country", ["AR"]),
        new("co", "Colombia", "country", ["CO"]),
        new("cl", "Chile", "country", ["CL"]),
        new("uk", "United Kingdom", "country", ["GB"]),
        new("europe", "Europe", "region", Europe),
        new("apac", "Asia-Pacific", "region", Apac),
        new("in", "India", "country", ["IN"]),
    ];

    public static FetchLocationOption? Find(string key) =>
        Options.FirstOrDefault(option => string.Equals(option.Key, key, StringComparison.OrdinalIgnoreCase));

    public static HashSet<string> Countries(IEnumerable<string> keys) =>
        new(keys.Select(Find).Where(option => option is not null).SelectMany(option => option!.Countries), StringComparer.Ordinal);

    /// <summary>Country name or alias → ISO code. Matched as whole words, case-insensitive.</summary>
    private static readonly Dictionary<string, string> Names = new(StringComparer.OrdinalIgnoreCase)
    {
        ["united states"] = "US", ["united states of america"] = "US", ["usa"] = "US", ["u.s."] = "US", ["u.s.a."] = "US",
        ["canada"] = "CA", ["mexico"] = "MX", ["méxico"] = "MX", ["brazil"] = "BR", ["brasil"] = "BR",
        ["argentina"] = "AR", ["colombia"] = "CO", ["chile"] = "CL", ["peru"] = "PE", ["perú"] = "PE",
        ["uruguay"] = "UY", ["paraguay"] = "PY", ["bolivia"] = "BO", ["ecuador"] = "EC", ["venezuela"] = "VE",
        ["costa rica"] = "CR", ["panama"] = "PA", ["panamá"] = "PA", ["guatemala"] = "GT", ["honduras"] = "HN",
        ["el salvador"] = "SV", ["nicaragua"] = "NI", ["dominican republic"] = "DO",
        ["united kingdom"] = "GB", ["uk"] = "GB", ["england"] = "GB", ["scotland"] = "GB", ["wales"] = "GB",
        ["great britain"] = "GB", ["ireland"] = "IE", ["germany"] = "DE", ["deutschland"] = "DE", ["france"] = "FR",
        ["spain"] = "ES", ["portugal"] = "PT", ["italy"] = "IT", ["netherlands"] = "NL", ["the netherlands"] = "NL",
        ["belgium"] = "BE", ["luxembourg"] = "LU", ["switzerland"] = "CH", ["austria"] = "AT", ["poland"] = "PL",
        ["czech republic"] = "CZ", ["czechia"] = "CZ", ["slovakia"] = "SK", ["hungary"] = "HU", ["romania"] = "RO",
        ["bulgaria"] = "BG", ["greece"] = "GR", ["croatia"] = "HR", ["slovenia"] = "SI", ["serbia"] = "RS",
        ["ukraine"] = "UA", ["sweden"] = "SE", ["norway"] = "NO", ["denmark"] = "DK", ["finland"] = "FI",
        ["estonia"] = "EE", ["latvia"] = "LV", ["lithuania"] = "LT", ["iceland"] = "IS", ["albania"] = "AL",
        ["andorra"] = "AD", ["malta"] = "MT", ["cyprus"] = "CY", ["bosnia and herzegovina"] = "BA", ["montenegro"] = "ME",
        ["north macedonia"] = "MK", ["moldova"] = "MD", ["turkey"] = "TR", ["türkiye"] = "TR", ["israel"] = "IL",
        ["united arab emirates"] = "AE", ["uae"] = "AE", ["saudi arabia"] = "SA", ["egypt"] = "EG",
        ["south africa"] = "ZA", ["nigeria"] = "NG", ["kenya"] = "KE", ["morocco"] = "MA",
        ["india"] = "IN", ["pakistan"] = "PK", ["bangladesh"] = "BD", ["sri lanka"] = "LK", ["philippines"] = "PH",
        ["vietnam"] = "VN", ["viet nam"] = "VN", ["thailand"] = "TH", ["malaysia"] = "MY", ["singapore"] = "SG",
        ["indonesia"] = "ID", ["china"] = "CN", ["hong kong"] = "HK", ["taiwan"] = "TW", ["japan"] = "JP",
        ["south korea"] = "KR", ["korea"] = "KR", ["australia"] = "AU", ["new zealand"] = "NZ",
        // Cities common on ATS boards.
        ["san francisco"] = "US", ["new york"] = "US", ["nyc"] = "US", ["seattle"] = "US", ["austin"] = "US",
        ["boston"] = "US", ["chicago"] = "US", ["los angeles"] = "US", ["denver"] = "US", ["atlanta"] = "US",
        ["toronto"] = "CA", ["vancouver"] = "CA", ["montreal"] = "CA", ["london"] = "GB", ["dublin"] = "IE",
        ["berlin"] = "DE", ["munich"] = "DE", ["paris"] = "FR", ["amsterdam"] = "NL", ["madrid"] = "ES",
        ["barcelona"] = "ES", ["lisbon"] = "PT", ["warsaw"] = "PL", ["tel aviv"] = "IL", ["bengaluru"] = "IN",
        ["bangalore"] = "IN", ["hyderabad"] = "IN", ["pune"] = "IN", ["sydney"] = "AU", ["melbourne"] = "AU",
        ["tokyo"] = "JP", ["mexico city"] = "MX", ["são paulo"] = "BR", ["sao paulo"] = "BR",
        ["buenos aires"] = "AR", ["bogotá"] = "CO", ["bogota"] = "CO", ["medellín"] = "CO", ["medellin"] = "CO",
        ["santiago"] = "CL", ["lima"] = "PE", ["montevideo"] = "UY",
    };

    private static readonly string[] UsStates =
    [
        "Alabama", "Alaska", "Arizona", "Arkansas", "California", "Colorado", "Connecticut", "Delaware", "Florida",
        "Georgia", "Hawaii", "Idaho", "Illinois", "Indiana", "Iowa", "Kansas", "Kentucky", "Louisiana", "Maine",
        "Maryland", "Massachusetts", "Michigan", "Minnesota", "Mississippi", "Missouri", "Montana", "Nebraska",
        "Nevada", "New Hampshire", "New Jersey", "New Mexico", "North Carolina", "North Dakota", "Ohio", "Oklahoma",
        "Oregon", "Pennsylvania", "Rhode Island", "South Carolina", "South Dakota", "Tennessee", "Texas", "Utah",
        "Vermont", "Virginia", "Washington DC", "West Virginia", "Wisconsin", "Wyoming"
    ];

    private static readonly Dictionary<string, string[]> Regions = new(StringComparer.OrdinalIgnoreCase)
    {
        ["latam"] = Latam, ["latin america"] = Latam, ["south america"] = Latam, ["central america"] = Latam,
        ["americas"] = ["US", "CA", .. Latam], ["north america"] = ["US", "CA", "MX"],
        ["europe"] = Europe, ["emea"] = Europe, ["eu"] = Europe, ["european union"] = Europe,
        ["apac"] = Apac, ["asia"] = Apac, ["asia pacific"] = Apac, ["asia-pacific"] = Apac,
    };

    private static readonly Regex NamePattern = BuildPattern(Names.Keys.Concat(Regions.Keys).Concat(UsStates));

    /// <summary>"Austin, TX" / "Remote, CA" — a U.S. state code after a comma (CA here means California).</summary>
    [GeneratedRegex(@",\s*(AL|AK|AZ|AR|CA|CO|CT|DE|FL|GA|HI|ID|IL|IN|IA|KS|KY|LA|ME|MD|MA|MI|MN|MS|MO|MT|NE|NV|NH|NJ|NM|NY|NC|ND|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VT|VA|WA|WV|WI|WY|DC)\b")]
    private static partial Regex StateCode();

    /// <summary>"US" / "USA" written in capitals (lower-case "us" is a pronoun).</summary>
    [GeneratedRegex(@"(?<![A-Za-z])(US|USA|U\.S\.)(?![A-Za-z])")]
    private static partial Regex UsCode();

    [GeneratedRegex(@"\b(worldwide|anywhere|global(ly)?|work from anywhere|fully distributed|all countries|any country|any location)\b", RegexOptions.IgnoreCase)]
    private static partial Regex WorldwidePattern();

    /// <summary>Resolves one or more provider location texts.</summary>
    public static FetchLocation Resolve(params string?[] texts)
    {
        var countries = new HashSet<string>(StringComparer.Ordinal);
        var worldwide = false;
        var parts = new List<string>();
        foreach (var raw in texts)
        {
            var text = (raw ?? string.Empty).Trim();
            if (text.Length == 0)
            {
                continue;
            }

            parts.Add(text);
            if (WorldwidePattern().IsMatch(text))
            {
                worldwide = true;
            }

            foreach (Match match in NamePattern.Matches(text))
            {
                var name = match.Value;
                if (Names.TryGetValue(name, out var code))
                {
                    countries.Add(code);
                }
                else if (Regions.TryGetValue(name, out var region))
                {
                    countries.UnionWith(region);
                }
                else
                {
                    countries.Add("US");
                }
            }

            if (StateCode().IsMatch(text) || UsCode().IsMatch(text))
            {
                countries.Add("US");
            }
        }

        return new FetchLocation(countries, worldwide && countries.Count == 0, string.Join(" · ", parts.Distinct()));
    }

    /// <summary>Adds ISO codes a provider states directly (Lever "country").</summary>
    public static FetchLocation WithCodes(FetchLocation location, IEnumerable<string?> codes)
    {
        var countries = new HashSet<string>(location.Countries, StringComparer.Ordinal);
        foreach (var code in codes)
        {
            if (code is { Length: 2 })
            {
                countries.Add(code.ToUpperInvariant() == "UK" ? "GB" : code.ToUpperInvariant());
            }
        }

        return location with { Countries = countries, Worldwide = location.Worldwide && countries.Count == 0 };
    }

    private static Regex BuildPattern(IEnumerable<string> names)
    {
        var alternatives = string.Join("|", names
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .OrderByDescending(name => name.Length)
            .Select(Regex.Escape));
        return new Regex(
            $@"(?<![\p{{L}}\p{{N}}])(?:{alternatives})(?![\p{{L}}\p{{N}}])",
            RegexOptions.IgnoreCase | RegexOptions.CultureInvariant | RegexOptions.Compiled);
    }
}
