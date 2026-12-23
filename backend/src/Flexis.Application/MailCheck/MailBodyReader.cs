using Flexis.Domain.MailCheck;

namespace Flexis.Application.MailCheck;

/// <summary>Reads the body of a processed mail for an AI prompt, reusing one mailbox token per connection.</summary>
public sealed class MailBodyReader
{
    private readonly IMailConnectionRepository _connections;
    private readonly MailAccessTokenService _mailTokens;
    private readonly IMailMailboxGateway _mailboxes;
    private readonly Dictionary<Guid, (IMailMailbox Mailbox, string Token)?> _access = new();
    private HashSet<Guid>? _known;

    public MailBodyReader(
        IMailConnectionRepository connections,
        MailAccessTokenService mailTokens,
        IMailMailboxGateway mailboxes)
    {
        _connections = connections;
        _mailTokens = mailTokens;
        _mailboxes = mailboxes;
    }

    /// <summary>The body cut to <paramref name="maxChars"/> (a calendar invitation's summary first), or "" when
    /// the mail can't be read (deleted, moved, mailbox disconnected): subject, sender and preview are still enough
    /// most of the time.</summary>
    public async Task<string> ReadAsync(
        Guid userId,
        Guid mailConnectionId,
        string messageId,
        int maxChars,
        CancellationToken cancellationToken) =>
        (await ReadMailAsync(userId, mailConnectionId, messageId, maxChars, cancellationToken)).Text;

    /// <summary>Like <see cref="ReadAsync"/>, plus the calendar invitation the mail carries, if any.</summary>
    public async Task<MailBodyRead> ReadMailAsync(
        Guid userId,
        Guid mailConnectionId,
        string messageId,
        int maxChars,
        CancellationToken cancellationToken)
    {
        _known ??= (await _connections.ListByUserIdAsync(userId, cancellationToken)).Select(item => item.Id).ToHashSet();
        if (!_known.Contains(mailConnectionId))
        {
            return MailBodyRead.Empty;
        }

        try
        {
            if (!_access.TryGetValue(mailConnectionId, out var entry))
            {
                var token = await _mailTokens.GetAccessAsync(userId, mailConnectionId, cancellationToken);
                entry = (_mailboxes.Resolve(token.Provider), token.AccessToken);
                _access[mailConnectionId] = entry;
            }

            if (entry is not { } open)
            {
                return MailBodyRead.Empty;
            }

            var content = await open.Mailbox.GetMessageAsync(open.Token, messageId, cancellationToken);
            var body = content.Body.Trim();
            if (content.Invitation is { } invitation)
            {
                body = $"{invitation.Summary()}\n\n{body}";
            }

            return new MailBodyRead(body.Length <= maxChars ? body : body[..maxChars], content.Invitation);
        }
        catch (Exception exception) when (exception is not OperationCanceledException)
        {
            return MailBodyRead.Empty;
        }
    }
}

/// <summary>A mail's text for a prompt and the calendar invitation it carries.</summary>
public sealed record MailBodyRead(string Text, MailInvitation? Invitation)
{
    public static readonly MailBodyRead Empty = new(string.Empty, null);
}
