namespace Flexis.Application.Google;

/// <summary>The salary range of a listing, read from the "Salary: …" line that fetched JDs start with.</summary>
public static class JobSalary
{
    private const string Prefix = "Salary:";

    /// <summary>
    /// jobright JDs begin with a block of "Label: value" lines (Location, Work model, Salary, …) and a blank line.
    /// Only that block is searched, so a "Salary:" line deep in the job text is never mistaken for it.
    /// </summary>
    public static string FromJd(string? jd) => Fact(jd, Prefix);

    /// <summary>The value of a "Label: value" line in the JD's leading facts block; empty when absent.</summary>
    internal static string Fact(string? jd, string prefix)
    {
        if (string.IsNullOrWhiteSpace(jd))
        {
            return string.Empty;
        }

        foreach (var raw in jd.Split('\n').Take(12))
        {
            var line = raw.Trim();
            if (line.Length == 0)
            {
                break;
            }

            if (line.StartsWith(prefix, StringComparison.OrdinalIgnoreCase))
            {
                return line[prefix.Length..].Trim();
            }
        }

        return string.Empty;
    }
}
