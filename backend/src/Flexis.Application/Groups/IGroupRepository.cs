using Flexis.Domain.Groups;

namespace Flexis.Application.Groups;

public interface IGroupRepository
{
    Task<Group?> GetAsync(Guid id, CancellationToken cancellationToken);

    Task<Group?> GetBySlugAsync(string slug, CancellationToken cancellationToken);

    Task<IReadOnlyList<Group>> ListAsync(CancellationToken cancellationToken);

    Task AddAsync(Group group, CancellationToken cancellationToken);

    void Remove(Group group);

    /// <summary>Whether any work data row (any table owned by groups) belongs to the group.</summary>
    Task<bool> HasDataAsync(Guid groupId, CancellationToken cancellationToken);

    Task<IReadOnlyList<GroupMembership>> ListMembershipsForUserAsync(Guid userId, CancellationToken cancellationToken);

    Task<IReadOnlyList<GroupMembership>> ListMembershipsForGroupAsync(Guid groupId, CancellationToken cancellationToken);

    Task<IReadOnlyList<GroupMembership>> ListAllMembershipsAsync(CancellationToken cancellationToken);

    Task<GroupMembership?> GetMembershipAsync(Guid groupId, Guid userId, CancellationToken cancellationToken);

    Task AddMembershipAsync(GroupMembership membership, CancellationToken cancellationToken);

    void RemoveMembership(GroupMembership membership);

    /// <summary>Custom roles of a group (ADR 066), by name.</summary>
    Task<IReadOnlyList<GroupCustomRole>> ListRolesAsync(Guid groupId, CancellationToken cancellationToken);

    Task<IReadOnlyList<GroupCustomRole>> ListRolesByIdsAsync(IReadOnlyCollection<Guid> ids, CancellationToken cancellationToken);

    Task<GroupCustomRole?> GetRoleAsync(Guid groupId, Guid roleId, CancellationToken cancellationToken);

    Task AddRoleAsync(GroupCustomRole role, CancellationToken cancellationToken);

    void RemoveRole(GroupCustomRole role);

    Task SaveChangesAsync(CancellationToken cancellationToken);
}

public interface IImpersonationRepository
{
    Task AddSessionAsync(ImpersonationSession session, CancellationToken cancellationToken);

    Task<ImpersonationSession?> GetSessionAsync(Guid id, CancellationToken cancellationToken);

    /// <summary>Newest first.</summary>
    Task<IReadOnlyList<ImpersonationSession>> ListSessionsAsync(int take, CancellationToken cancellationToken);

    Task<IReadOnlyDictionary<Guid, int>> CountEntriesAsync(IReadOnlyCollection<Guid> sessionIds, CancellationToken cancellationToken);

    /// <summary>Oldest first.</summary>
    Task<IReadOnlyList<ImpersonationAuditEntry>> ListEntriesAsync(Guid sessionId, CancellationToken cancellationToken);

    Task AddEntryAsync(ImpersonationAuditEntry entry, CancellationToken cancellationToken);

    Task SaveChangesAsync(CancellationToken cancellationToken);
}
