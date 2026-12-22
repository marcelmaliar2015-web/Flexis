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

    /// <summary>The body cut to <paramref name="maxChars"/>, or "" when the mail can't be read (deleted, moved,
    /// mailbox disconnected): subject, sender and preview are still enough most of the time.</summary>
    public async Task<string> ReadAsync(
        Guid userId,
        Guid mailConnectionId,
        string messageId,
        int maxChars,
        CancellationToken cancellationToken)
    {
        _known ??= (await _connections.ListByUserIdAsync(userId, cancellationToken)).Select(item => item.Id).ToHashSet();
        if (!_known.Contains(mailConnectionId))
        {
            return string.Empty;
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
                return string.Empty;
            }

            var content = await open.Mailbox.GetMessageAsync(open.Token, messageId, cancellationToken);
            var body = content.Body.Trim();
            return body.Length <= maxChars ? body : body[..maxChars];
        }
        catch (Exception exception) when (exception is not OperationCanceledException)
        {
            return string.Empty;
        }
    }
}
