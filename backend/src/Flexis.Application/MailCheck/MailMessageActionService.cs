using System.Diagnostics;
using Flexis.Application.Common;
using Flexis.Domain.MailCheck;

namespace Flexis.Application.MailCheck;

/// <param name="Id">The message id now (Outlook gives a new id when a mail moves to or out of Deleted Items).</param>
public sealed record MailMessageStateDto(
    string Id,
    bool Pinned,
    bool Read,
    bool InTrash,
    string? LabelSlug,
    string? LabelName);

/// <param name="Action">pin, unpin, read, unread, trash, restore or label.</param>
/// <param name="Label">For "label": the new Mail Check label slug.</param>
public sealed record MailMessageActionRequest(string Id, string Action, string? Label);

/// <summary>
/// Actions from the mail reader on one message: pin / unpin (Gmail star, Outlook pin), read / unread, move to trash or
/// back, and change its Mail Check label. Changes go to the mailbox first, then to Flexis' record of the mail (label,
/// id) and the Mail Check action log (source "reader").
/// </summary>
public sealed class MailMessageActionService
{
    private const string Source = "reader";

    private readonly IMailConnectionRepository _connections;
    private readonly MailAccessTokenService _mailTokens;
    private readonly IMailMailboxGateway _mailboxes;
    private readonly IMailCheckProcessedMessageRepository _processed;
    private readonly IMailCheckActionLogRepository _logs;
    private readonly IMailIdTrail _trail;

    public MailMessageActionService(
        IMailConnectionRepository connections,
        MailAccessTokenService mailTokens,
        IMailMailboxGateway mailboxes,
        IMailCheckProcessedMessageRepository processed,
        IMailCheckActionLogRepository logs,
        IMailIdTrail trail)
    {
        _trail = trail;
        _connections = connections;
        _mailTokens = mailTokens;
        _mailboxes = mailboxes;
        _processed = processed;
        _logs = logs;
    }

    public async Task<MailMessageStateDto> GetStateAsync(
        Guid userId,
        Guid mailboxId,
        string messageId,
        CancellationToken cancellationToken)
    {
        var (_, token, mailbox) = await OpenAsync(userId, mailboxId, messageId, cancellationToken);
        var record = await _processed.GetTrackedAsync(userId, mailboxId, messageId, cancellationToken);
        (_, var state, record) = await ResolveAsync(userId, mailboxId, mailbox, token, record, messageId, cancellationToken);
        return ToDto(state, record);
    }

    public async Task<MailMessageStateDto> ActAsync(
        Guid userId,
        Guid mailboxId,
        MailMessageActionRequest request,
        CancellationToken cancellationToken)
    {
        var requestedId = request.Id ?? string.Empty;
        var (connection, token, mailbox) = await OpenAsync(userId, mailboxId, requestedId, cancellationToken);
        var record = await _processed.GetTrackedAsync(userId, mailboxId, requestedId, cancellationToken);
        // The id may be out of date (Outlook re-ids mail that moved folder); act on where the mail is now.
        (var messageId, _, record) = await ResolveAsync(userId, mailboxId, mailbox, token, record, requestedId, cancellationToken);
        MailNeedActionSnapshot.Invalidate(userId);
        var action = (request.Action ?? string.Empty).Trim().ToLowerInvariant();
        var watch = Stopwatch.StartNew();
        var currentId = messageId;
        string logAction;
        string detail;
        MailCheckLabel? logLabel = record is null ? null : MailCheckLabelCatalog.Parse(record.Label);

        switch (action)
        {
            case "pin":
            case "unpin":
                await mailbox.SetPinnedAsync(token, messageId, action == "pin", cancellationToken);
                logAction = action == "pin" ? "pin" : "unpin";
                detail = action == "pin" ? "Pinned from the mail reader" : "Unpinned from the mail reader";
                break;
            case "read":
            case "unread":
                await mailbox.SetReadAsync(token, messageId, action == "read", cancellationToken);
                logAction = action == "read" ? "mark_read" : "mark_unread";
                detail = action == "read" ? "Marked read from the mail reader" : "Marked unread from the mail reader";
                break;
            case "trash":
                currentId = await mailbox.TrashAsync(token, messageId, cancellationToken);
                logAction = "trash";
                detail = "Deleted from the mail reader (moved to trash)";
                break;
            case "restore":
                currentId = await mailbox.RestoreAsync(token, messageId, cancellationToken);
                logAction = "restore";
                detail = "Restored from trash in the mail reader";
                break;
            case "label":
            {
                var label = MailCheckLabelCatalog.ParseSlug(request.Label)
                    ?? throw new ValidationFailedException("Choose a Mail Check label.");
                var ids = await mailbox.EnsureLabelsAsync(token, MailCheckLabelCatalog.All, cancellationToken);
                if (!ids.TryGetValue(label, out var addId))
                {
                    throw new ValidationFailedException($"The {MailCheckLabelCatalog.NameFor(label)} label could not be created in the mailbox.");
                }

                // A mail carries one Mail Check label: take the others off.
                var remove = ids.Where(pair => pair.Key != label).Select(pair => pair.Value).ToArray();
                await mailbox.SetLabelAsync(token, messageId, remove, addId, cancellationToken);
                var before = logLabel is { } old ? MailCheckLabelCatalog.NameFor(old) : "no label";
                if (record is null)
                {
                    record = MailCheckProcessedMessage.Create(userId, mailboxId, messageId, label);
                    await _processed.AddAsync(record, cancellationToken);
                }
                else
                {
                    record.UpdateLabel(label);
                }

                logLabel = label;
                logAction = "relabel";
                detail = $"Label changed from {before} to {MailCheckLabelCatalog.NameFor(label)} in the mail reader";
                break;
            }
            default:
                throw new ValidationFailedException("Action must be pin, unpin, read, unread, trash, restore or label.");
        }

        if (record is not null && !string.Equals(currentId, requestedId, StringComparison.Ordinal))
        {
            record.ReplaceMessageId(currentId);
        }

        await _logs.AddAsync(
            MailCheckActionLog.CreateMessage(
                userId,
                Guid.NewGuid(),
                Source,
                mailboxId,
                connection.Email,
                MailConnectionService.ToProviderName(connection.Provider),
                currentId,
                record?.Subject ?? string.Empty,
                record?.FromAddress ?? string.Empty,
                logAction,
                logLabel is { } logged ? MailCheckLabelCatalog.SlugFor(logged) : string.Empty,
                detail,
                (int)watch.ElapsedMilliseconds),
            cancellationToken);
        await _processed.SaveChangesAsync(cancellationToken); // Same unit of work: saves the record and the log.

        var state = await mailbox.GetStateAsync(token, currentId, cancellationToken);
        return ToDto(state, record);
    }

    /// <summary>
    /// The message's state, and its id now. Outlook gives a mail a new id when it moves folder (deleted, restored,
    /// moved by a rule or by hand), so an id Flexis stored can go stale: then find the mail again by the subject,
    /// sender and time Flexis recorded, as the mail view does.
    /// </summary>
    private async Task<(string Id, MailMessageState State, MailCheckProcessedMessage? Record)> ResolveAsync(
        Guid userId,
        Guid mailboxId,
        IMailMailbox mailbox,
        string token,
        MailCheckProcessedMessage? record,
        string messageId,
        CancellationToken cancellationToken)
    {
        try
        {
            return (messageId, await mailbox.GetStateAsync(token, messageId, cancellationToken), record);
        }
        catch (Exception exception) when (MailCheckMailboxErrors.IsMissingMessage(exception))
        {
            var movedId = await MailIdResolver.FindCurrentIdAsync(mailbox, token, _trail, mailboxId, messageId, record, cancellationToken)
                ?? throw new NotFoundException(
                    "This mail is no longer in the mailbox. It was deleted for good, or moved somewhere Flexis can't find it.");
            record ??= await _processed.GetTrackedAsync(userId, mailboxId, movedId, cancellationToken);
            return (movedId, await mailbox.GetStateAsync(token, movedId, cancellationToken), record);
        }
    }

    private async Task<(MailConnection Connection, string Token, IMailMailbox Mailbox)> OpenAsync(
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
        return (connection, access.AccessToken, _mailboxes.Resolve(access.Provider));
    }

    private static MailMessageStateDto ToDto(MailMessageState state, MailCheckProcessedMessage? record)
    {
        MailCheckLabel? label = record is null ? null : MailCheckLabelCatalog.Parse(record.Label);
        return new MailMessageStateDto(
            state.Id,
            state.Pinned,
            state.Read,
            state.InTrash,
            label is { } known ? MailCheckLabelCatalog.SlugFor(known) : null,
            label is { } named ? MailCheckLabelCatalog.NameFor(named) : null);
    }
}
