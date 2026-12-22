using Flexis.Application.Auth;
using Flexis.Application.Common;
using Flexis.Application.Users;
using Flexis.Domain.Groups;

namespace Flexis.Application.Groups;

/// <summary>Super Admin "View as" (ADR 061): one hour, audited, never for other Super Admins.</summary>
public sealed class ImpersonationService
{
    public static readonly TimeSpan Lifetime = TimeSpan.FromHours(1);

    private readonly IImpersonationRepository _sessions;
    private readonly IUserRepository _users;
    private readonly IGroupRepository _groups;
    private readonly IAccessTokenIssuer _tokens;

    public ImpersonationService(
        IImpersonationRepository sessions,
        IUserRepository users,
        IGroupRepository groups,
        IAccessTokenIssuer tokens)
    {
        _sessions = sessions;
        _users = users;
        _groups = groups;
        _tokens = tokens;
    }

    public async Task<ImpersonationStartDto> StartAsync(
        Guid superAdminId,
        Guid targetUserId,
        StartImpersonationRequest request,
        string ip,
        CancellationToken cancellationToken)
    {
        var admin = await _users.GetByIdAsync(superAdminId, cancellationToken);
        if (admin is null || !admin.IsActive || !admin.IsSuperAdmin)
        {
            throw new ForbiddenException("Only a Super Admin can view the app as another user.");
        }

        if (targetUserId == superAdminId)
        {
            throw new ValidationFailedException("You are already yourself.");
        }

        var target = await _users.GetByIdAsync(targetUserId, cancellationToken)
            ?? throw new NotFoundException("User was not found.");
        if (target.IsSuperAdmin)
        {
            throw new ForbiddenException("A Super Admin cannot be impersonated.");
        }

        if (!target.IsActive)
        {
            throw new ValidationFailedException("This user is inactive. Activate them first.");
        }

        var memberships = await _groups.ListMembershipsForUserAsync(targetUserId, cancellationToken);
        Guid? groupId = null;
        if (request.GroupId is { } requested)
        {
            if (memberships.All(item => item.GroupId != requested))
            {
                throw new ValidationFailedException("This user is not a member of that group.");
            }

            groupId = requested;
        }
        else
        {
            groupId = memberships.FirstOrDefault(item => item.GroupId == target.LastGroupId)?.GroupId
                ?? memberships.OrderBy(item => item.CreatedAt).FirstOrDefault()?.GroupId;
        }

        var session = ImpersonationSession.Start(superAdminId, targetUserId, groupId, ip, DateTimeOffset.UtcNow, Lifetime);
        await _sessions.AddSessionAsync(session, cancellationToken);
        await _sessions.SaveChangesAsync(cancellationToken);
        return new ImpersonationStartDto(_tokens.IssueImpersonation(target, session), session.Id, session.ExpiresAt, groupId);
    }

    public async Task EndAsync(Guid sessionId, string reason, CancellationToken cancellationToken)
    {
        var session = await _sessions.GetSessionAsync(sessionId, cancellationToken);
        if (session is null)
        {
            return;
        }

        session.End(DateTimeOffset.UtcNow, reason);
        await _sessions.SaveChangesAsync(cancellationToken);
    }

    public async Task RecordAsync(
        Guid sessionId,
        string method,
        string path,
        int statusCode,
        CancellationToken cancellationToken)
    {
        await _sessions.AddEntryAsync(
            ImpersonationAuditEntry.Create(sessionId, method, path, statusCode, DateTimeOffset.UtcNow),
            cancellationToken);
        await _sessions.SaveChangesAsync(cancellationToken);
    }

    public async Task<IReadOnlyList<ImpersonationSessionDto>> ListAsync(int take, CancellationToken cancellationToken)
    {
        var now = DateTimeOffset.UtcNow;
        var sessions = await _sessions.ListSessionsAsync(Math.Clamp(take, 1, 500), cancellationToken);
        var userIds = sessions.SelectMany(item => new[] { item.SuperAdminId, item.TargetUserId }).Distinct().ToArray();
        var users = (await _users.ListByIdsAsync(userIds, cancellationToken)).ToDictionary(user => user.Id);
        var groups = (await _groups.ListAsync(cancellationToken)).ToDictionary(group => group.Id);
        var counts = await _sessions.CountEntriesAsync(sessions.Select(item => item.Id).ToArray(), cancellationToken);
        return sessions.Select(item => new ImpersonationSessionDto(
                item.Id,
                item.SuperAdminId,
                users.TryGetValue(item.SuperAdminId, out var admin) ? admin.DisplayName : "Deleted user",
                item.TargetUserId,
                users.TryGetValue(item.TargetUserId, out var target) ? target.DisplayName : "Deleted user",
                item.GroupId,
                item.GroupId is { } groupId && groups.TryGetValue(groupId, out var group) ? group.Name : string.Empty,
                item.StartedAt,
                item.ExpiresAt,
                item.EndedAt ?? (item.IsActive(now) ? null : item.ExpiresAt),
                item.EndedAt is not null ? item.EndReason : item.IsActive(now) ? "active" : "expired",
                item.Ip,
                counts.GetValueOrDefault(item.Id)))
            .ToList();
    }

    public async Task<IReadOnlyList<ImpersonationEntryDto>> ListEntriesAsync(Guid sessionId, CancellationToken cancellationToken)
    {
        return (await _sessions.ListEntriesAsync(sessionId, cancellationToken))
            .Select(item => new ImpersonationEntryDto(item.Method, item.Path, item.StatusCode, item.At))
            .ToList();
    }
}
