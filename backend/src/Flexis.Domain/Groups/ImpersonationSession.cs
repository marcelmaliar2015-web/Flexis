namespace Flexis.Domain.Groups;

/// <summary>A Super Admin viewing the app as another user (ADR 061). Audited, short lived.</summary>
public sealed class ImpersonationSession
{
    private ImpersonationSession()
    {
        Ip = string.Empty;
        EndReason = string.Empty;
    }

    public Guid Id { get; private set; }

    public Guid SuperAdminId { get; private set; }

    public Guid TargetUserId { get; private set; }

    /// <summary>The group the Super Admin chose to view (the target's active group at start).</summary>
    public Guid? GroupId { get; private set; }

    public DateTimeOffset StartedAt { get; private set; }

    public DateTimeOffset ExpiresAt { get; private set; }

    public DateTimeOffset? EndedAt { get; private set; }

    /// <summary>"exit", "expired" or "revoked"; empty while active.</summary>
    public string EndReason { get; private set; }

    public string Ip { get; private set; }

    public static ImpersonationSession Start(
        Guid superAdminId,
        Guid targetUserId,
        Guid? groupId,
        string ip,
        DateTimeOffset now,
        TimeSpan lifetime)
    {
        return new ImpersonationSession
        {
            Id = Guid.NewGuid(),
            SuperAdminId = superAdminId,
            TargetUserId = targetUserId,
            GroupId = groupId,
            StartedAt = now,
            ExpiresAt = now + lifetime,
            Ip = ip.Length > 64 ? ip[..64] : ip,
            EndReason = string.Empty
        };
    }

    public bool IsActive(DateTimeOffset now) => EndedAt is null && now < ExpiresAt;

    public void End(DateTimeOffset now, string reason)
    {
        if (EndedAt is not null)
        {
            return;
        }

        EndedAt = now < ExpiresAt ? now : ExpiresAt;
        EndReason = reason;
    }
}

/// <summary>One state-changing request made while impersonating (no bodies are stored).</summary>
public sealed class ImpersonationAuditEntry
{
    private ImpersonationAuditEntry()
    {
        Method = string.Empty;
        Path = string.Empty;
    }

    public long Id { get; private set; }

    public Guid SessionId { get; private set; }

    public string Method { get; private set; }

    public string Path { get; private set; }

    public int StatusCode { get; private set; }

    public DateTimeOffset At { get; private set; }

    public static ImpersonationAuditEntry Create(Guid sessionId, string method, string path, int statusCode, DateTimeOffset at)
    {
        return new ImpersonationAuditEntry
        {
            SessionId = sessionId,
            Method = method.Length > 16 ? method[..16] : method,
            Path = path.Length > 400 ? path[..400] : path,
            StatusCode = statusCode,
            At = at
        };
    }
}
