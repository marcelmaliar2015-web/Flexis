using System.Security.Cryptography;
using System.Text;

namespace Flexis.Application.Desktop;

/// <summary>Random secrets for desktop pairing and their stored form (SHA-256, hex).</summary>
public static class DesktopSecrets
{
    public const string DeviceTokenPrefix = "fxd_";

    // No 0/O, 1/I/L, 2/Z, 5/S, 8/B: easy to read and type.
    private const string UserCodeAlphabet = "ACDEFGHJKMNPQRTUVWXY34679";

    public static string NewDeviceToken() => DeviceTokenPrefix + RandomUrlSafe(32);

    public static string NewDeviceCode() => RandomUrlSafe(32);

    /// <summary>XXXX-XXXX.</summary>
    public static string NewUserCode()
    {
        Span<char> chars = stackalloc char[9];
        for (var index = 0; index < 9; index++)
        {
            chars[index] = index == 4 ? '-' : UserCodeAlphabet[RandomNumberGenerator.GetInt32(UserCodeAlphabet.Length)];
        }

        return new string(chars);
    }

    /// <summary>Upper-cases and adds the dash, so "abcd efgh" and "ABCDEFGH" both work.</summary>
    public static string NormalizeUserCode(string? value)
    {
        var letters = new string((value ?? string.Empty).Where(char.IsLetterOrDigit).Select(char.ToUpperInvariant).ToArray());
        return letters.Length == 8 ? $"{letters[..4]}-{letters[4..]}" : letters;
    }

    public static string Hash(string secret) =>
        Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(secret))).ToLowerInvariant();

    /// <summary>Constant-time comparison of a secret against a stored SHA-256 hex hash.</summary>
    public static bool Matches(string secret, string storedHash)
    {
        if (string.IsNullOrEmpty(secret) || string.IsNullOrEmpty(storedHash))
        {
            return false;
        }

        var actual = Encoding.ASCII.GetBytes(Hash(secret));
        var expected = Encoding.ASCII.GetBytes(storedHash.Trim().ToLowerInvariant());
        return CryptographicOperations.FixedTimeEquals(actual, expected);
    }

    private static string RandomUrlSafe(int bytes) =>
        Convert.ToBase64String(RandomNumberGenerator.GetBytes(bytes)).TrimEnd('=').Replace('+', '-').Replace('/', '_');
}
