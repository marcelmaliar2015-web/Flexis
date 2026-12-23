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
        return CleanPermissions(overrides, null).Areas;
    }

    /// <summary>Validated area levels and tab caps from a request (unknown tabs are a 400).</summary>
    public static PermissionSet CleanPermissions(
        IReadOnlyDictionary<PermissionArea, AccessLevel>? areas,
        IReadOnlyDictionary<string, AccessLevel>? tabs)
    {
        return PermissionSet.TryCreate(areas, tabs, out var error)
            ?? throw new ValidationFailedException(error ?? "Permissions are not valid.");
    }

    /// <summary>Built-in role, or Custom with its id (ADR 066).</summary>
    public static void EnsureRole(GroupRole role, Guid? customRoleId)
    {
        EnsureRole(role);
        if (role == GroupRole.Custom && customRoleId is null)
        {
            throw new ValidationFailedException("Choose which custom role to give.");
        }
    }

    /// <summary>2 to 40 characters, not a built-in role's name (ADR 066). Uniqueness is checked by the service.</summary>
    public static string NormalizeRoleName(string? name)
    {
        var trimmed = string.Join(' ', (name ?? string.Empty).Split(' ', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries));
        if (trimmed.Length < GroupCustomRole.NameMinLength || trimmed.Length > GroupCustomRole.NameMaxLength)
        {
            throw new ValidationFailedException(
                $"Role name must be {GroupCustomRole.NameMinLength} to {GroupCustomRole.NameMaxLength} characters.");
        }

        if (trimmed.Any(char.IsControl))
        {
            throw new ValidationFailedException("Role name cannot contain control characters.");
        }

        if (ReservedRoleNames.Contains(trimmed))
        {
            throw new ValidationFailedException($"\"{trimmed}\" is a built-in role name. Choose another name.");
        }

        return trimmed;
    }

    public static string NormalizeRoleDescription(string? description)
    {
        var trimmed = description?.Trim() ?? string.Empty;
        if (trimmed.Length > GroupCustomRole.DescriptionMaxLength)
        {
            throw new ValidationFailedException(
                $"Role description must be at most {GroupCustomRole.DescriptionMaxLength} characters.");
        }

        return trimmed;
    }

    private static readonly HashSet<string> ReservedRoleNames = new(StringComparer.OrdinalIgnoreCase)
    {
        nameof(GroupRole.Admin),
        nameof(GroupRole.User),
        nameof(GroupRole.Viewer),
        nameof(GroupRole.Custom),
        "Super Admin",
        "SuperAdmin"
    };
}
