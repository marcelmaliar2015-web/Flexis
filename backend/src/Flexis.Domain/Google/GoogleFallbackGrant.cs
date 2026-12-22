namespace Flexis.Domain.Google;

public sealed class GoogleFallbackGrant
{
    private GoogleFallbackGrant()
    {
        RefreshTokenProtected = string.Empty;
        AccessTokenProtected = string.Empty;
    }

    public Guid Id { get; private set; }

    public Guid GoogleConnectionId { get; private set; }

    public Guid GoogleClientCredentialId { get; private set; }

    public string RefreshTokenProtected { get; private set; }

    public string AccessTokenProtected { get; private set; }

    public DateTimeOffset AccessTokenExpiresAt { get; private set; }

    public DateTimeOffset LinkedAt { get; private set; }

    public static GoogleFallbackGrant Create(
        Guid googleConnectionId,
        Guid googleClientCredentialId,
        string refreshTokenProtected,
        string accessTokenProtected,
        DateTimeOffset accessTokenExpiresAt)
    {
        return new GoogleFallbackGrant
        {
            Id = Guid.NewGuid(),
            GoogleConnectionId = googleConnectionId,
            GoogleClientCredentialId = googleClientCredentialId,
            RefreshTokenProtected = refreshTokenProtected,
            AccessTokenProtected = accessTokenProtected,
            AccessTokenExpiresAt = accessTokenExpiresAt,
            LinkedAt = DateTimeOffset.UtcNow
        };
    }

    public void ReplaceCredentials(
        string refreshTokenProtected,
        string accessTokenProtected,
        DateTimeOffset accessTokenExpiresAt)
    {
        RefreshTokenProtected = refreshTokenProtected;
        AccessTokenProtected = accessTokenProtected;
        AccessTokenExpiresAt = accessTokenExpiresAt;
        LinkedAt = DateTimeOffset.UtcNow;
    }

    public void ReplaceAccessToken(string accessTokenProtected, DateTimeOffset accessTokenExpiresAt)
    {
        AccessTokenProtected = accessTokenProtected;
        AccessTokenExpiresAt = accessTokenExpiresAt;
    }
}
