using Flexis.Application.Users;
using Flexis.Domain.Groups;
using Flexis.Domain.Users;
using Flexis.Infrastructure.Persistence.Postgres;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;

namespace Flexis.Infrastructure.Security;

/// <summary>
/// Fresh installs (ADR 061): group Flexis, the seeded Super Admin (Admin of Flexis) and the seeded User and Viewer
/// members. An existing database is left alone; its groups come from the AddGroups migration.
/// </summary>
public static class UserSeeder
{
    public static async Task SeedIfEmptyAsync(
        IServiceProvider services,
        CancellationToken cancellationToken)
    {
        var db = services.GetRequiredService<FlexisDbContext>();
        if (await db.Users.AnyAsync(cancellationToken))
        {
            return;
        }

        var seed = services.GetRequiredService<IOptions<AuthSeedSettings>>().Value;
        var hasher = services.GetRequiredService<IUserPasswordHasher>();

        var flexis = await db.Groups.FirstOrDefaultAsync(group => group.Slug == Group.FlexisSlug, cancellationToken);
        if (flexis is null)
        {
            flexis = Group.Create(Group.FlexisName, Group.FlexisSlug, string.Empty);
            db.Groups.Add(flexis);
        }

        var admin = User.Create(
            seed.AdminEmail.Trim().ToLowerInvariant(),
            "Flexis Admin",
            hasher.Hash(seed.AdminPassword),
            isSuperAdmin: true);
        var user = User.Create(
            seed.UserEmail.Trim().ToLowerInvariant(),
            "Flexis User",
            hasher.Hash(seed.UserPassword));
        var viewer = User.Create(
            seed.ViewerEmail.Trim().ToLowerInvariant(),
            "Flexis Viewer",
            hasher.Hash(seed.ViewerPassword));
        db.Users.AddRange(admin, user, viewer);
        db.GroupMemberships.AddRange(
            GroupMembership.Create(flexis.Id, admin.Id, GroupRole.Admin),
            GroupMembership.Create(flexis.Id, user.Id, GroupRole.User),
            GroupMembership.Create(flexis.Id, viewer.Id, GroupRole.Viewer));
        foreach (var seeded in new[] { admin, user, viewer })
        {
            seeded.SetLastGroup(flexis.Id);
        }

        await db.SaveChangesAsync(cancellationToken);
    }
}
