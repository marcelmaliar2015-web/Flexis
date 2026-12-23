using Flexis.Application.Groups;
using Flexis.Domain.Groups;
using Flexis.Domain.Users;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Flexis.Infrastructure.Persistence.Postgres.Groups;

internal sealed class GroupConfiguration : IEntityTypeConfiguration<Group>
{
    public void Configure(EntityTypeBuilder<Group> builder)
    {
        builder.ToTable("groups");
        builder.HasKey(group => group.Id);
        builder.Property(group => group.Name).HasMaxLength(100).IsRequired();
        builder.Property(group => group.Slug).HasMaxLength(64).IsRequired();
        builder.Property(group => group.TimeZoneId).HasMaxLength(64).IsRequired();
        builder.Ignore(group => group.IsFlexis);
        builder.HasIndex(group => group.Slug).IsUnique();
    }
}

internal sealed class GroupMembershipConfiguration : IEntityTypeConfiguration<GroupMembership>
{
    public void Configure(EntityTypeBuilder<GroupMembership> builder)
    {
        builder.ToTable("group_memberships");
        builder.HasKey(item => item.Id);
        builder.Property(item => item.Role).HasConversion<string>().HasMaxLength(16);
        builder.Property(item => item.PermissionOverrides).HasMaxLength(2000).IsRequired();
        builder.HasIndex(item => new { item.GroupId, item.UserId }).IsUnique();
        builder.HasIndex(item => item.UserId);
        builder.HasIndex(item => item.CustomRoleId);
        // NO ACTION (checked at the end of the statement), so deleting a group can cascade to both its memberships
        // and its roles; deleting a role still in use is refused (ADR 066).
        builder.HasOne<GroupCustomRole>().WithMany().HasForeignKey(item => item.CustomRoleId).OnDelete(DeleteBehavior.NoAction);
        builder.HasOne<Group>().WithMany().HasForeignKey(item => item.GroupId).OnDelete(DeleteBehavior.Cascade);
        builder.HasOne<User>().WithMany().HasForeignKey(item => item.UserId).OnDelete(DeleteBehavior.Cascade);
    }
}

internal sealed class GroupCustomRoleConfiguration : IEntityTypeConfiguration<GroupCustomRole>
{
    public void Configure(EntityTypeBuilder<GroupCustomRole> builder)
    {
        builder.ToTable("group_roles");
        builder.HasKey(item => item.Id);
        builder.Property(item => item.Name).HasMaxLength(GroupCustomRole.NameMaxLength).IsRequired();
        builder.Property(item => item.NameKey).HasMaxLength(GroupCustomRole.NameMaxLength).IsRequired();
        builder.Property(item => item.Description).HasMaxLength(GroupCustomRole.DescriptionMaxLength).IsRequired();
        builder.Property(item => item.Permissions).HasMaxLength(2000).IsRequired();
        builder.HasIndex(item => new { item.GroupId, item.NameKey }).IsUnique();
        builder.HasOne<Group>().WithMany().HasForeignKey(item => item.GroupId).OnDelete(DeleteBehavior.Cascade);
    }
}

internal sealed class ImpersonationSessionConfiguration : IEntityTypeConfiguration<ImpersonationSession>
{
    public void Configure(EntityTypeBuilder<ImpersonationSession> builder)
    {
        // No foreign keys on purpose: the audit trail outlives deleted users and groups.
        builder.ToTable("impersonation_sessions");
        builder.HasKey(item => item.Id);
        builder.Property(item => item.Ip).HasMaxLength(64).IsRequired();
        builder.Property(item => item.EndReason).HasMaxLength(16).IsRequired();
        builder.HasIndex(item => item.StartedAt);
    }
}

internal sealed class ImpersonationAuditEntryConfiguration : IEntityTypeConfiguration<ImpersonationAuditEntry>
{
    public void Configure(EntityTypeBuilder<ImpersonationAuditEntry> builder)
    {
        builder.ToTable("impersonation_audit_entries");
        builder.HasKey(item => item.Id);
        builder.Property(item => item.Id).UseIdentityAlwaysColumn();
        builder.Property(item => item.Method).HasMaxLength(16).IsRequired();
        builder.Property(item => item.Path).HasMaxLength(400).IsRequired();
        builder.HasIndex(item => new { item.SessionId, item.At });
        builder.HasOne<ImpersonationSession>().WithMany().HasForeignKey(item => item.SessionId).OnDelete(DeleteBehavior.Cascade);
    }
}

internal sealed class GroupRepository : IGroupRepository
{
    private readonly FlexisDbContext _db;

    public GroupRepository(FlexisDbContext db)
    {
        _db = db;
    }

    public Task<Group?> GetAsync(Guid id, CancellationToken cancellationToken) =>
        _db.Groups.FirstOrDefaultAsync(group => group.Id == id, cancellationToken);

    public Task<Group?> GetBySlugAsync(string slug, CancellationToken cancellationToken) =>
        _db.Groups.FirstOrDefaultAsync(group => group.Slug == slug, cancellationToken);

    public async Task<IReadOnlyList<Group>> ListAsync(CancellationToken cancellationToken) =>
        await _db.Groups.OrderBy(group => group.Name).ToListAsync(cancellationToken);

    public async Task AddAsync(Group group, CancellationToken cancellationToken) =>
        await _db.Groups.AddAsync(group, cancellationToken);

    public void Remove(Group group) => _db.Groups.Remove(group);

    public async Task<bool> HasDataAsync(Guid groupId, CancellationToken cancellationToken)
    {
        foreach (var (table, column) in GroupOwnedTables.List(_db))
        {
            // Table and column names come from the EF model, never from input; the id is a parameter.
#pragma warning disable EF1002
            var exists = await _db.Database
                .SqlQueryRaw<bool>($"SELECT EXISTS (SELECT 1 FROM \"{table}\" WHERE \"{column}\" = {{0}}) AS \"Value\"", groupId)
                .SingleAsync(cancellationToken);
#pragma warning restore EF1002
            if (exists)
            {
                return true;
            }
        }

        return false;
    }

    public async Task<IReadOnlyList<GroupMembership>> ListMembershipsForUserAsync(Guid userId, CancellationToken cancellationToken) =>
        await _db.GroupMemberships.Where(item => item.UserId == userId).ToListAsync(cancellationToken);

    public async Task<IReadOnlyList<GroupMembership>> ListMembershipsForGroupAsync(Guid groupId, CancellationToken cancellationToken) =>
        await _db.GroupMemberships.Where(item => item.GroupId == groupId).ToListAsync(cancellationToken);

    public async Task<IReadOnlyList<GroupMembership>> ListAllMembershipsAsync(CancellationToken cancellationToken) =>
        await _db.GroupMemberships.ToListAsync(cancellationToken);

    public Task<GroupMembership?> GetMembershipAsync(Guid groupId, Guid userId, CancellationToken cancellationToken) =>
        _db.GroupMemberships.FirstOrDefaultAsync(item => item.GroupId == groupId && item.UserId == userId, cancellationToken);

    public async Task AddMembershipAsync(GroupMembership membership, CancellationToken cancellationToken) =>
        await _db.GroupMemberships.AddAsync(membership, cancellationToken);

    public void RemoveMembership(GroupMembership membership) => _db.GroupMemberships.Remove(membership);

    public async Task<IReadOnlyList<GroupCustomRole>> ListRolesAsync(Guid groupId, CancellationToken cancellationToken) =>
        await _db.GroupRoles.Where(role => role.GroupId == groupId).OrderBy(role => role.NameKey).ToListAsync(cancellationToken);

    public async Task<IReadOnlyList<GroupCustomRole>> ListRolesByIdsAsync(
        IReadOnlyCollection<Guid> ids,
        CancellationToken cancellationToken) =>
        await _db.GroupRoles.Where(role => ids.Contains(role.Id)).ToListAsync(cancellationToken);

    public Task<GroupCustomRole?> GetRoleAsync(Guid groupId, Guid roleId, CancellationToken cancellationToken) =>
        _db.GroupRoles.FirstOrDefaultAsync(role => role.GroupId == groupId && role.Id == roleId, cancellationToken);

    public async Task AddRoleAsync(GroupCustomRole role, CancellationToken cancellationToken) =>
        await _db.GroupRoles.AddAsync(role, cancellationToken);

    public void RemoveRole(GroupCustomRole role) => _db.GroupRoles.Remove(role);

    public Task SaveChangesAsync(CancellationToken cancellationToken) => _db.SaveChangesAsync(cancellationToken);
}

/// <summary>
/// Tables whose rows belong to a group (ADR 061): every foreign key that points at <c>groups</c>, plus the two older
/// tables that carry the owner id without a foreign key.
/// </summary>
internal static class GroupOwnedTables
{
    private static readonly Type[] WithoutForeignKey =
    [
        typeof(Flexis.Domain.JobApplication.ProfileStatusUnlock),
        typeof(Flexis.Domain.JobApplication.JobFinancialInvoice)
    ];

    public static IReadOnlyList<(string Table, string Column)> List(DbContext db)
    {
        var groupType = db.Model.FindEntityType(typeof(Group))!;
        var keyed = db.Model.GetEntityTypes()
            .SelectMany(type => type.GetForeignKeys())
            .Where(key => key.PrincipalEntityType == groupType)
            .Where(key => key.DeclaringEntityType.ClrType != typeof(GroupMembership)
                && key.DeclaringEntityType.ClrType != typeof(GroupCustomRole)
                && key.DeclaringEntityType.ClrType != typeof(User))
            .Select(key => (key.DeclaringEntityType.GetTableName()!, key.Properties[0].GetColumnName()));
        var unkeyed = WithoutForeignKey
            .Select(type => db.Model.FindEntityType(type)!)
            .Select(type => (type.GetTableName()!, type.FindProperty("UserId")!.GetColumnName()));
        return keyed.Concat(unkeyed)
            .Distinct()
            .OrderBy(item => item.Item1, StringComparer.Ordinal)
            .ToList();
    }
}

internal sealed class ImpersonationRepository : IImpersonationRepository
{
    private readonly FlexisDbContext _db;

    public ImpersonationRepository(FlexisDbContext db)
    {
        _db = db;
    }

    public async Task AddSessionAsync(ImpersonationSession session, CancellationToken cancellationToken) =>
        await _db.ImpersonationSessions.AddAsync(session, cancellationToken);

    public Task<ImpersonationSession?> GetSessionAsync(Guid id, CancellationToken cancellationToken) =>
        _db.ImpersonationSessions.FirstOrDefaultAsync(item => item.Id == id, cancellationToken);

    public async Task<IReadOnlyList<ImpersonationSession>> ListSessionsAsync(int take, CancellationToken cancellationToken) =>
        await _db.ImpersonationSessions.AsNoTracking().OrderByDescending(item => item.StartedAt).Take(take).ToListAsync(cancellationToken);

    public async Task<IReadOnlyDictionary<Guid, int>> CountEntriesAsync(
        IReadOnlyCollection<Guid> sessionIds,
        CancellationToken cancellationToken) =>
        await _db.ImpersonationAuditEntries
            .Where(item => sessionIds.Contains(item.SessionId))
            .GroupBy(item => item.SessionId)
            .Select(group => new { group.Key, Count = group.Count() })
            .ToDictionaryAsync(item => item.Key, item => item.Count, cancellationToken);

    public async Task<IReadOnlyList<ImpersonationAuditEntry>> ListEntriesAsync(Guid sessionId, CancellationToken cancellationToken) =>
        await _db.ImpersonationAuditEntries.AsNoTracking()
            .Where(item => item.SessionId == sessionId)
            .OrderBy(item => item.At)
            .ToListAsync(cancellationToken);

    public async Task AddEntryAsync(ImpersonationAuditEntry entry, CancellationToken cancellationToken) =>
        await _db.ImpersonationAuditEntries.AddAsync(entry, cancellationToken);

    public Task SaveChangesAsync(CancellationToken cancellationToken) => _db.SaveChangesAsync(cancellationToken);
}
