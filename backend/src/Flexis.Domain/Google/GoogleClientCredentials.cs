namespace Flexis.Domain.Google;

public sealed class GoogleClientCredentials
{
    private GoogleClientCredentials()
    {
        Label = string.Empty;
        ClientId = string.Empty;
        ClientSecretProtected = string.Empty;
    }

    public Guid Id { get; private set; }

    /// <summary>The group whose connections use this client (ADR 061). Groups without clients fall back to Flexis's.</summary>
    public Guid GroupId { get; private set; }

    public string Label { get; private set; }

    public string ClientId { get; private set; }

    public string ClientSecretProtected { get; private set; }

    public int Priority { get; private set; }

    public DateTimeOffset UpdatedAt { get; private set; }

    public static GoogleClientCredentials Create(
        Guid groupId,
        string label,
        string clientId,
        string clientSecretProtected,
        int priority)
    {
        return new GoogleClientCredentials
        {
            Id = Guid.NewGuid(),
            GroupId = groupId,
            Label = label,
            ClientId = clientId,
            ClientSecretProtected = clientSecretProtected,
            Priority = priority,
            UpdatedAt = DateTimeOffset.UtcNow
        };
    }

    public void Replace(string label, string clientId, string clientSecretProtected)
    {
        Label = label;
        ClientId = clientId;
        ClientSecretProtected = clientSecretProtected;
        UpdatedAt = DateTimeOffset.UtcNow;
    }

    public void SetPriority(int priority)
    {
        Priority = priority;
        UpdatedAt = DateTimeOffset.UtcNow;
    }
}
