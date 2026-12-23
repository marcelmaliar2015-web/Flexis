using Flexis.Application.Common;
using Flexis.Domain.MailCheck;

namespace Flexis.Application.MailCheck;

public sealed record MailInsightLabelDto(string Slug, string Name, int Count, int PreviousCount);

/// <summary>One time bucket. Start is local wall time ("yyyy-MM-ddTHH:mm") in the requested time zone.</summary>
public sealed record MailInsightBucketDto(
    string Start,
    DateTimeOffset From,
    DateTimeOffset To,
    int Total,
    IReadOnlyDictionary<string, int> Counts);

public sealed record MailInsightsDto(
    string Bucket,
    DateTimeOffset From,
    DateTimeOffset To,
    string TimeZone,
    int Total,
    int PreviousTotal,
    IReadOnlyList<MailInsightLabelDto> Labels,
    IReadOnlyList<MailInsightBucketDto> Series,
    IReadOnlyList<int> HourOfDay,
    IReadOnlyList<int> Weekday,
    DateTimeOffset? FirstRecordedAt);

public sealed record MailListItemDto(
    string Id,
    string ThreadId,
    Guid MailboxId,
    string MailboxEmail,
    string MailboxProvider,
    string Subject,
    string From,
    string Snippet,
    string LabelSlug,
    string LabelName,
    DateTimeOffset At,
    bool ReceivedTimeKnown);

public sealed record MailListDto(IReadOnlyList<MailListItemDto> Items, int Total, int Page, int PageSize);

public sealed record MailMessageViewDto(
    string Id,
    string ThreadId,
    Guid MailboxId,
    string MailboxEmail,
    string MailboxProvider,
    string Subject,
    string From,
    string To,
    string Cc,
    DateTimeOffset? ReceivedAt,
    string Html,
    string Text,
    IReadOnlyList<string> Attachments,
    string? LabelSlug,
    string? LabelName,
    MailInvitation? Invitation = null);

/// <summary>
/// Inbox overview: how many mails Flexis labeled, per label, over time; the labeled-mail list; and a reader
/// that loads one message live from Gmail or Outlook. Counts come from Flexis' own record of labeled mail,
/// so they start when Mail Check started labeling.
/// </summary>
public sealed class MailCheckInsightsService
{
    private static readonly TimeSpan MaxHourRange = TimeSpan.FromDays(31);
    private static readonly TimeSpan MaxDayRange = TimeSpan.FromDays(732);
    private const int MaxPageSize = 100;

    private readonly IMailCheckMessageQuery _messages;
    private readonly IMailConnectionRepository _connections;
    private readonly MailAccessTokenService _mailTokens;
    private readonly IMailMailboxGateway _mailboxes;
    private readonly IMailCheckProcessedMessageRepository _processed;

    public MailCheckInsightsService(
        IMailCheckMessageQuery messages,
        IMailConnectionRepository connections,
        MailAccessTokenService mailTokens,
        IMailMailboxGateway mailboxes,
        IMailCheckProcessedMessageRepository processed)
    {
        _processed = processed;
        _messages = messages;
        _connections = connections;
        _mailTokens = mailTokens;
        _mailboxes = mailboxes;
    }

    public async Task<MailInsightsDto> GetInsightsAsync(
        Guid userId,
        DateTimeOffset from,
        DateTimeOffset to,
        string? bucket,
        string? timeZone,
        Guid? mailboxId,
        CancellationToken cancellationToken)
    {
        if (to <= from)
        {
            throw new ValidationFailedException("The end of the range must be after the start.");
        }

        var zone = ResolveZone(timeZone);
        var size = (bucket ?? "day").Trim().ToLowerInvariant();
        if (size is not ("hour" or "day" or "month"))
        {
            throw new ValidationFailedException("Group by hour, day or month.");
        }

        if (size == "hour" && to - from > MaxHourRange)
        {
            throw new ValidationFailedException("Hourly view covers at most 31 days. Pick a shorter range or group by day.");
        }

        if (size == "day" && to - from > MaxDayRange)
        {
            throw new ValidationFailedException("Daily view covers at most 2 years. Group by month instead.");
        }

        // Start on a whole bucket in the viewer's time zone, so the first bar is never a partial hour, day or month.
        var localFrom = TimeZoneInfo.ConvertTime(from, zone).DateTime;
        from = size switch
        {
            "hour" => ToUtc(new DateTime(localFrom.Year, localFrom.Month, localFrom.Day, localFrom.Hour, 0, 0), zone),
            "day" => ToUtc(localFrom.Date, zone),
            _ => ToUtc(new DateTime(localFrom.Year, localFrom.Month, 1), zone)
        };
        await FillReceivedTimesAsync(userId, cancellationToken);
        var length = to - from;
        var rows = await _messages.ListStatRowsAsync(userId, from - length, to, mailboxId, cancellationToken);
        var current = rows.Where(row => row.At >= from).ToArray();
        var previous = rows.Where(row => row.At < from).ToArray();

        var keys = BucketKeys(from, to, size, zone);
        var series = keys.ToDictionary(key => key.Key, _ => new Dictionary<string, int>(StringComparer.Ordinal));
        var hourOfDay = new int[24];
        var weekday = new int[7];
        foreach (var row in current)
        {
            var local = TimeZoneInfo.ConvertTime(row.At, zone);
            var slug = SlugOf(row.Label);
            var key = BucketKey(local.DateTime, size);
            if (series.TryGetValue(key, out var counts))
            {
                counts[slug] = counts.GetValueOrDefault(slug) + 1;
            }

            hourOfDay[local.Hour]++;
            // Monday first.
            weekday[((int)local.DayOfWeek + 6) % 7]++;
        }

        var currentBySlug = current.GroupBy(row => SlugOf(row.Label)).ToDictionary(group => group.Key, group => group.Count());
        var previousBySlug = previous.GroupBy(row => SlugOf(row.Label)).ToDictionary(group => group.Key, group => group.Count());
        var labels = MailCheckLabelCatalog.All
            .Select(label => MailCheckLabelCatalog.SlugFor(label))
            .Select(slug => new MailInsightLabelDto(
                slug,
                MailCheckLabelCatalog.NameFor(MailCheckLabelCatalog.Parse(slug)),
                currentBySlug.GetValueOrDefault(slug),
                previousBySlug.GetValueOrDefault(slug)))
            .OrderByDescending(item => item.Count)
            .ThenByDescending(item => item.PreviousCount)
            .ThenBy(item => item.Name, StringComparer.Ordinal)
            .ToArray();

        return new MailInsightsDto(
            size,
            from,
            to,
            zone.Id,
            current.Length,
            previous.Length,
            labels,
            keys.Select(key => new MailInsightBucketDto(
                key.Key,
                key.From,
                key.To,
                series[key.Key].Values.Sum(),
                series[key.Key])).ToArray(),
            hourOfDay,
            weekday,
            await _messages.FirstRecordedAtAsync(userId, cancellationToken));
    }

    public async Task<MailListDto> ListMessagesAsync(
        Guid userId,
        DateTimeOffset from,
        DateTimeOffset to,
        Guid? mailboxId,
        string? labelSlug,
        string? search,
        int page,
        int pageSize,
        CancellationToken cancellationToken)
    {
        string? storedLabel = null;
        if (!string.IsNullOrWhiteSpace(labelSlug))
        {
            var label = MailCheckLabelCatalog.ParseSlug(labelSlug)
                ?? throw new ValidationFailedException("Unknown label.");
            storedLabel = label.ToString().ToLowerInvariant();
        }

        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, MaxPageSize);
        var (items, total) = await _messages.ListMessagesAsync(
            userId,
            from,
            to,
            mailboxId,
            storedLabel,
            search,
            (page - 1) * pageSize,
            pageSize,
            cancellationToken);
        var connections = (await _connections.ListByUserIdAsync(userId, cancellationToken))
            .ToDictionary(item => item.Id);
        return new MailListDto(
            items.Select(item =>
            {
                connections.TryGetValue(item.MailConnectionId, out var connection);
                var label = MailCheckLabelCatalog.Parse(item.Label);
                return new MailListItemDto(
                    item.MessageId,
                    item.ThreadId,
                    item.MailConnectionId,
                    connection?.Email ?? string.Empty,
                    connection is null ? string.Empty : MailConnectionService.ToProviderName(connection.Provider),
                    item.Subject,
                    item.FromAddress,
                    item.Snippet,
                    MailCheckLabelCatalog.SlugFor(label),
                    MailCheckLabelCatalog.NameFor(label),
                    item.ReceivedAt ?? item.ProcessedAt,
                    item.ReceivedAt is not null);
            }).ToArray(),
            total,
            page,
            pageSize);
    }

    public async Task<MailMessageViewDto> GetMessageAsync(
        Guid userId,
        Guid mailboxId,
        string messageId,
        CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(messageId))
        {
            throw new ValidationFailedException("Message id is required.");
        }

        var connection = await _connections.GetByIdForUserAsync(userId, mailboxId, cancellationToken)
            ?? throw new NotFoundException("Mailbox was not found.");
        var access = await _mailTokens.GetAccessAsync(userId, mailboxId, cancellationToken);
        var mailbox = _mailboxes.Resolve(access.Provider);
        var record = await _messages.GetAsync(userId, mailboxId, messageId, cancellationToken);
        MailMessageView view;
        try
        {
            view = await mailbox.GetMessageViewAsync(access.AccessToken, messageId, cancellationToken);
        }
        catch (Exception exception) when (MailCheckMailboxErrors.IsMissingMessage(exception))
        {
            // Outlook gives a mail a new id when it moves folder (e.g. deleted, or moved by a rule): find it again.
            var movedId = record is null || record.Subject.Length == 0
                ? null
                : await mailbox.FindMovedMessageIdAsync(
                    access.AccessToken,
                    record.Subject,
                    record.FromAddress,
                    record.ReceivedAt,
                    new HashSet<string>(StringComparer.Ordinal),
                    cancellationToken);
            if (movedId is null)
            {
                throw new NotFoundException(
                    "This mail is no longer in the mailbox. It was deleted for good, or moved somewhere Flexis can't find it.");
            }

            view = await mailbox.GetMessageViewAsync(access.AccessToken, movedId, cancellationToken);
        }

        MailCheckLabel? label = record is null ? null : MailCheckLabelCatalog.Parse(record.Label);
        return new MailMessageViewDto(
            view.Id,
            view.ThreadId,
            mailboxId,
            connection.Email,
            MailConnectionService.ToProviderName(connection.Provider),
            view.Subject,
            view.From,
            view.To,
            view.Cc,
            view.ReceivedAt,
            view.Html,
            view.Text,
            view.Attachments,
            label is { } known ? MailCheckLabelCatalog.SlugFor(known) : null,
            label is { } named ? MailCheckLabelCatalog.NameFor(named) : null,
            view.Invitation);
    }

    private const int ReceivedTimeBatch = 40;

    /// <summary>
    /// Mail labeled before arrival times were kept counts at its labeled time. Fill in the real arrival time from
    /// the mailbox, a small batch per overview load, so the charts become exact without a long first load.
    /// </summary>
    private async Task FillReceivedTimesAsync(Guid userId, CancellationToken cancellationToken)
    {
        var missing = await _processed.ListWithoutReceivedTimeAsync(userId, ReceivedTimeBatch, cancellationToken);
        if (missing.Count == 0)
        {
            return;
        }

        foreach (var group in missing.GroupBy(item => item.MailConnectionId))
        {
            IMailMailbox mailbox;
            string token;
            try
            {
                var access = await _mailTokens.GetAccessAsync(userId, group.Key, cancellationToken);
                mailbox = _mailboxes.Resolve(access.Provider);
                token = access.AccessToken;
            }
            catch (Exception exception) when (exception is not OperationCanceledException)
            {
                continue;
            }

            // Ids already used by a record of this mailbox (including ones claimed earlier in this batch).
            var claimed = new HashSet<string>(group.Select(item => item.MessageId), StringComparer.Ordinal);
            foreach (var item in group)
            {
                try
                {
                    var message = await mailbox.GetMessageAsync(token, item.MessageId, cancellationToken);
                    var at = message.ReceivedAt ?? MailDates.Parse(message.Date);
                    if (at is null)
                    {
                        item.SettleReceivedAtToProcessed();
                    }
                    else
                    {
                        item.Describe(message.ThreadId, string.Empty, string.Empty, message.Snippet, at);
                    }
                }
                catch (Exception exception) when (MailCheckMailboxErrors.IsMissingMessage(exception))
                {
                    await RepairMovedAsync(mailbox, token, item, claimed, cancellationToken);
                }
                catch (Exception exception) when (exception is not OperationCanceledException)
                {
                    // Mailbox busy or token trouble: try again on a later load.
                }
            }
        }

        await _processed.SaveChangesAsync(cancellationToken);
    }

    /// <summary>
    /// Outlook gave the mail a new id when it moved (junk → inbox, or to Deleted Items). Find it by subject and
    /// sender and point the record at the new id; if it is really gone, keep the labeled time.
    /// </summary>
    private async Task RepairMovedAsync(
        IMailMailbox mailbox,
        string token,
        MailCheckProcessedMessage item,
        HashSet<string> claimed,
        CancellationToken cancellationToken)
    {
        try
        {
            var movedId = await mailbox.FindMovedMessageIdAsync(
                token, item.Subject, item.FromAddress, item.ReceivedAt, claimed, cancellationToken);
            if (movedId is not null && movedId != item.MessageId)
            {
                var taken = await _processed.FindExistingAsync(item.MailConnectionId, [movedId], cancellationToken);
                if (taken.Count == 0 && claimed.Add(movedId))
                {
                    var message = await mailbox.GetMessageAsync(token, movedId, cancellationToken);
                    item.ReplaceMessageId(movedId);
                    item.Describe(
                        message.ThreadId,
                        string.Empty,
                        string.Empty,
                        message.Snippet,
                        message.ReceivedAt ?? MailDates.Parse(message.Date) ?? item.ProcessedAt);
                    return;
                }
            }
        }
        catch (Exception exception) when (exception is not OperationCanceledException)
        {
        }

        item.SettleReceivedAtToProcessed();
    }

    private static string SlugOf(string storedLabel) =>
        MailCheckLabelCatalog.SlugFor(MailCheckLabelCatalog.Parse(storedLabel));

    private static TimeZoneInfo ResolveZone(string? timeZone)
    {
        if (string.IsNullOrWhiteSpace(timeZone))
        {
            return TimeZoneInfo.Utc;
        }

        try
        {
            return TimeZoneInfo.FindSystemTimeZoneById(timeZone.Trim());
        }
        catch (Exception exception) when (exception is TimeZoneNotFoundException or InvalidTimeZoneException)
        {
            throw new ValidationFailedException("Unknown time zone.");
        }
    }

    private static string BucketKey(DateTime local, string size) => size switch
    {
        "hour" => new DateTime(local.Year, local.Month, local.Day, local.Hour, 0, 0).ToString("yyyy-MM-ddTHH:mm"),
        "day" => local.Date.ToString("yyyy-MM-ddTHH:mm"),
        _ => new DateTime(local.Year, local.Month, 1).ToString("yyyy-MM-ddTHH:mm")
    };

    /// <summary>Every bucket in the range, including empty ones: local wall-time key plus its UTC bounds.</summary>
    private static List<(string Key, DateTimeOffset From, DateTimeOffset To)> BucketKeys(
        DateTimeOffset from,
        DateTimeOffset to,
        string size,
        TimeZoneInfo zone)
    {
        var keys = new List<(string Key, DateTimeOffset From, DateTimeOffset To)>();
        if (size == "hour")
        {
            // Step in UTC so DST changes neither skip nor double an hour of data.
            var cursor = new DateTimeOffset(from.UtcDateTime.Date.AddHours(from.UtcDateTime.Hour), TimeSpan.Zero);
            for (; cursor < to; cursor = cursor.AddHours(1))
            {
                var key = BucketKey(TimeZoneInfo.ConvertTime(cursor, zone).DateTime, size);
                if (keys.Count > 0 && keys[^1].Key == key)
                {
                    keys[^1] = (key, keys[^1].From, cursor.AddHours(1));
                    continue;
                }

                keys.Add((key, cursor, cursor.AddHours(1)));
            }

            return keys;
        }

        var start = TimeZoneInfo.ConvertTime(from, zone).DateTime;
        var end = TimeZoneInfo.ConvertTime(to.AddTicks(-1), zone).DateTime;
        var day = size == "day" ? start.Date : new DateTime(start.Year, start.Month, 1);
        while (day <= end)
        {
            var next = size == "day" ? day.AddDays(1) : day.AddMonths(1);
            keys.Add((BucketKey(day, size), ToUtc(day, zone), ToUtc(next, zone)));
            day = next;
        }

        return keys;
    }

    private static DateTimeOffset ToUtc(DateTime local, TimeZoneInfo zone)
    {
        var unspecified = DateTime.SpecifyKind(local, DateTimeKind.Unspecified);
        while (zone.IsInvalidTime(unspecified))
        {
            unspecified = unspecified.AddMinutes(30);
        }

        return new DateTimeOffset(TimeZoneInfo.ConvertTimeToUtc(unspecified, zone), TimeSpan.Zero);
    }
}
