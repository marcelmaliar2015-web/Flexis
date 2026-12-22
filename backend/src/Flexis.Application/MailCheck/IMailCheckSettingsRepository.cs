using Flexis.Domain.MailCheck;

namespace Flexis.Application.MailCheck;

public interface IMailCheckSettingsRepository
{
    Task<MailCheckSettings?> GetByUserIdAsync(Guid userId, CancellationToken cancellationToken);

    Task<IReadOnlyList<Guid>> ListAutoCheckEligibleUserIdsAsync(CancellationToken cancellationToken);

    Task ReloadAsync(MailCheckSettings settings, CancellationToken cancellationToken);

    Task AddAsync(MailCheckSettings settings, CancellationToken cancellationToken);

    /// <summary>The group's settings row, created on first use; safe when two requests create it at once.</summary>
    Task<MailCheckSettings> GetOrCreateAsync(Guid userId, CancellationToken cancellationToken);

    Task SaveChangesAsync(CancellationToken cancellationToken);
}
