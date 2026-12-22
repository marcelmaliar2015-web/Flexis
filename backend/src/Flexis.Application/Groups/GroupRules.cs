using System.Text;
using Flexis.Application.Common;
using Flexis.Domain.Groups;

namespace Flexis.Application.Groups;

public static class GroupRules
{
    public static string NormalizeName(string? name)
    {
        var trimmed = name?.Trim() ?? string.Empty;
        if (trimmed.Length is 0 or > 100)
        {
            throw new ValidationFailedException("Group name is required and must be at most 100 characters.");
        }

        return trimmed;
    }

    /// <summary>"Acme Talent" → "acme-talent".</summary>
    public static string Slugify(string name)
    {
        var builder = new StringBuilder();
        foreach (var ch in name.Trim().ToLowerInvariant())
        {
            if (char.IsAsciiLetterOrDigit(ch))
            {
                builder.Append(ch);
            }
            else if (builder.Length > 0 && builder[^1] != '-')
            {
                builder.Append('-');
            }
        }

        var slug = builder.ToString().Trim('-');
        if (slug.Length > 60)
        {
            slug = slug[..60].Trim('-');
        }

        return slug.Length == 0 ? "group" : slug;
    }

    public static void EnsureRole(GroupRole role)
    {
        if (!Enum.IsDefined(role))
        {
            throw new ValidationFailedException("Role is not valid.");
        }
    }

    public static IReadOnlyDictionary<PermissionArea, AccessLevel> CleanOverrides(
        IReadOnlyDictionary<PermissionArea, AccessLevel>? overrides)
    {
        if (overrides is null)
        {
            return new Dictionary<PermissionArea, AccessLevel>();
        }

        foreach (var pair in overrides)
        {
            if (!Enum.IsDefined(pair.Key) || !Enum.IsDefined(pair.Value))
            {
                throw new ValidationFailedException("Permission area or level is not valid.");
            }
        }

        return overrides;
    }
}
