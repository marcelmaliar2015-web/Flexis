using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;
using System.Text.RegularExpressions;
using Flexis.Application.Common;
using Flexis.Application.MailCheck;
using Flexis.Domain.MailCheck;

namespace Flexis.Infrastructure.Google;

internal sealed class GmailMailboxClient : IMailMailbox
{
    private const string Base = "https://gmail.googleapis.com/gmail/v1/users/me";
    private const int CandidatePageSize = 25;
    private const int LabeledPageSize = 40;
    private const int BodyLimit = 20_000;

    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        PropertyNameCaseInsensitive = true,
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull
    };

    private static string BuildCandidateQuery()
    {
        var excludes = MailCheckMailboxNames.AllLookupNames()
            .Select(name => $"-label:\"{name}\"");
        return string.Join(
            ' ',
            "(in:inbox OR in:spam OR category:updates OR category:promotions OR category:forums OR category:social)",
            "-in:trash -in:draft -in:sent",
            string.Join(' ', excludes));
    }

    private static IEnumerable<string> LookupLabelNames(MailCheckLabel label)
    {
        return MailCheckMailboxNames.LookupNames(label);
    }

    private readonly HttpClient _http;

    public GmailMailboxClient(HttpClient http)
    {
        _http = http;
        _http.Timeout = TimeSpan.FromSeconds(60);
    }

    public async Task<IReadOnlyDictionary<MailCheckLabel, string>> EnsureLabelsAsync(
        string accessToken,
        IReadOnlyCollection<MailCheckLabel> labels,
        CancellationToken cancellationToken)
    {
        var listed = await SendJson<LabelList>(
            accessToken,
            HttpMethod.Get,
            $"{Base}/labels",
            null,
            cancellationToken);
        var byName = (listed.Labels ?? [])
            .Where(item => !string.IsNullOrWhiteSpace(item.Id) && !string.IsNullOrWhiteSpace(item.Name))
            .GroupBy(item => item.Name!, StringComparer.OrdinalIgnoreCase)
            .ToDictionary(group => group.Key, group => group.First().Id!, StringComparer.OrdinalIgnoreCase);
        var map = new Dictionary<MailCheckLabel, string>();
        foreach (var label in labels)
        {
            if (TryResolveExistingLabelId(byName, label, out var existing))
            {
                map[label] = existing;
                continue;
            }

            var name = MailCheckMailboxNames.For(label);
            var created = await SendJson<GmailLabel>(
                accessToken,
                HttpMethod.Post,
                $"{Base}/labels",
                new
                {
                    name,
                    labelListVisibility = "labelShow",
                    messageListVisibility = "show"
                },
                cancellationToken);
            if (string.IsNullOrWhiteSpace(created.Id))
            {
                throw new GoogleOAuthException($"Gmail did not create the {name} label.");
            }

            map[label] = created.Id;
        }

        return map;
    }

    private static bool TryResolveExistingLabelId(
        IReadOnlyDictionary<string, string> byName,
        MailCheckLabel label,
        out string labelId)
    {
        foreach (var name in LookupLabelNames(label))
        {
            if (byName.TryGetValue(name, out var existing) && !string.IsNullOrWhiteSpace(existing))
            {
                labelId = existing;
                return true;
            }
        }

        labelId = string.Empty;
        return false;
    }

    public async Task<MailCandidatePage> ListCandidatesAsync(
        string accessToken,
        string? pageToken,
        CancellationToken cancellationToken)
    {
        var url = $"{Base}/messages?maxResults={CandidatePageSize}&includeSpamTrash=true&q={Uri.EscapeDataString(BuildCandidateQuery())}";
        if (!string.IsNullOrWhiteSpace(pageToken))
        {
            url += $"&pageToken={Uri.EscapeDataString(pageToken)}";
        }

        var listed = await SendJson<MessageList>(accessToken, HttpMethod.Get, url, null, cancellationToken);
        var messageIds = (listed.Messages ?? [])
            .Where(item => !string.IsNullOrWhiteSpace(item.Id))
            .Select(item => item.Id!)
            .ToList();
        var messages = await SortMessageRefsNewestFirst(accessToken, messageIds, cancellationToken);
        return new MailCandidatePage(messages, listed.NextPageToken);
    }

    private async Task<IReadOnlyList<MailMessageRef>> SortMessageRefsNewestFirst(
        string accessToken,
        IReadOnlyList<string> messageIds,
        CancellationToken cancellationToken)
    {
        if (messageIds.Count == 0)
        {
            return [];
        }

        if (messageIds.Count == 1)
        {
            var singleDate = await LoadInternalDateAsync(accessToken, messageIds[0], cancellationToken);
            return [new MailMessageRef(messageIds[0], singleDate.InternalDateMs)];
        }

        var dated = await Task.WhenAll(
            messageIds.Select(id => LoadInternalDateAsync(accessToken, id, cancellationToken)));
        return dated
            .OrderByDescending(item => item.InternalDateMs)
            .ThenByDescending(item => item.Id, StringComparer.Ordinal)
            .Select(item => new MailMessageRef(item.Id, item.InternalDateMs))
            .ToList();
    }

    private async Task<(string Id, long InternalDateMs)> LoadInternalDateAsync(
        string accessToken,
        string messageId,
        CancellationToken cancellationToken)
    {
        var meta = await SendJson<GmailMessage>(
            accessToken,
            HttpMethod.Get,
            $"{Base}/messages/{Uri.EscapeDataString(messageId)}?format=metadata&fields=id,internalDate",
            null,
            cancellationToken);
        var internalDateMs = long.TryParse(meta.InternalDate, out var parsed) ? parsed : 0L;
        return (messageId, internalDateMs);
    }

    public async Task<MailMessageContent> GetMessageAsync(
        string accessToken,
        string messageId,
        CancellationToken cancellationToken)
    {
        var payload = await SendJson<GmailMessage>(
            accessToken,
            HttpMethod.Get,
            $"{Base}/messages/{Uri.EscapeDataString(messageId)}?format=full",
            null,
            cancellationToken);
        var content = ToContent(payload);
        var invitation = await ReadInvitationAsync(accessToken, payload.Id ?? messageId, payload.Payload, cancellationToken);
        return invitation is null ? content : content with { Invitation = invitation };
    }

    private const int InlineImageBudget = 4 * 1024 * 1024;

    /// <summary>Gmail message ids never change, so there is nothing to find.</summary>
    public Task<string?> FindMovedMessageIdAsync(
        string accessToken,
        string subject,
        string from,
        DateTimeOffset? receivedAt,
        IReadOnlySet<string> excludeIds,
        CancellationToken cancellationToken) => Task.FromResult<string?>(null);

    public async Task<MailMessageView> GetMessageViewAsync(
        string accessToken,
        string messageId,
        CancellationToken cancellationToken)
    {
        var payload = await SendJson<GmailMessage>(
            accessToken,
            HttpMethod.Get,
            $"{Base}/messages/{Uri.EscapeDataString(messageId)}?format=full",
            null,
            cancellationToken);
        var headers = payload.Payload?.Headers ?? [];
        var html = FindPart(payload.Payload ?? new GmailPart(), "text/html");
        var text = FindPart(payload.Payload ?? new GmailPart(), "text/plain");
        if (string.IsNullOrWhiteSpace(html) && string.IsNullOrWhiteSpace(text))
        {
            text = payload.Snippet ?? string.Empty;
        }

        var attachments = new List<string>();
        var inline = new List<(string ContentId, string MimeType, string AttachmentId, string? Data)>();
        CollectParts(payload.Payload, attachments, inline);

        // Inline images (cid:) are separate attachments in Gmail; embed them so logos and pictures show.
        var budget = InlineImageBudget;
        foreach (var image in inline)
        {
            if (string.IsNullOrEmpty(html) || !html.Contains($"cid:{image.ContentId}", StringComparison.OrdinalIgnoreCase))
            {
                continue;
            }

            var data = image.Data;
            if (string.IsNullOrEmpty(data))
            {
                try
                {
                    var attachment = await SendJson<GmailBody>(
                        accessToken,
                        HttpMethod.Get,
                        $"{Base}/messages/{Uri.EscapeDataString(messageId)}/attachments/{Uri.EscapeDataString(image.AttachmentId)}",
                        null,
                        cancellationToken);
                    data = attachment.Data;
                }
                catch (GoogleOAuthException)
                {
                    continue;
                }
            }

            if (string.IsNullOrEmpty(data) || data.Length > budget)
            {
                continue;
            }

            budget -= data.Length;
            var base64 = data.Replace('-', '+').Replace('_', '/');
            base64 = base64.PadRight(base64.Length + ((4 - base64.Length % 4) % 4), '=');
            html = html.Replace($"cid:{image.ContentId}", $"data:{image.MimeType};base64,{base64}", StringComparison.OrdinalIgnoreCase);
        }

        return new MailMessageView(
            payload.Id ?? messageId,
            payload.ThreadId ?? string.Empty,
            Header(headers, "Subject"),
            Header(headers, "From"),
            Header(headers, "To"),
            Header(headers, "Cc"),
            long.TryParse(payload.InternalDate, out var ms) && ms > 0 ? DateTimeOffset.FromUnixTimeMilliseconds(ms) : null,
            html,
            text,
            attachments,
            await ReadInvitationAsync(accessToken, payload.Id ?? messageId, payload.Payload, cancellationToken));
    }

    private const int CalendarPartLimit = 1024 * 1024;

    /// <summary>
    /// The invitation in the mail's iCalendar part: the text/calendar alternative Google Calendar, Outlook and most
    /// ATS tools send, or an .ics attachment. Gmail returns small parts inline and larger ones as attachments.
    /// </summary>
    private async Task<MailInvitation?> ReadInvitationAsync(
        string accessToken,
        string messageId,
        GmailPart? root,
        CancellationToken cancellationToken)
    {
        var parts = new List<GmailPart>();
        CollectCalendarParts(root, parts);
        foreach (var part in parts.OrderBy(item => IsCalendarMime(item.MimeType) ? 0 : 1))
        {
            var data = part.Body?.Data;
            if (string.IsNullOrEmpty(data) && !string.IsNullOrEmpty(part.Body?.AttachmentId))
            {
                if (part.Body.Size is > CalendarPartLimit)
                {
                    continue;
                }

                try
                {
                    var attachment = await SendJson<GmailBody>(
                        accessToken,
                        HttpMethod.Get,
                        $"{Base}/messages/{Uri.EscapeDataString(messageId)}/attachments/{Uri.EscapeDataString(part.Body.AttachmentId)}",
                        null,
                        cancellationToken);
                    data = attachment.Data;
                }
                catch (Exception exception) when (exception is GoogleOAuthException or HttpRequestException or System.Text.Json.JsonException
                    || (exception is TaskCanceledException && !cancellationToken.IsCancellationRequested))
                {
                    continue;
                }
            }

            if (IcsInvitationParser.Parse(Decode(data)) is { } invitation)
            {
                return invitation;
            }
        }

        return null;
    }

    private static bool IsCalendarMime(string? mimeType) =>
        string.Equals(mimeType, "text/calendar", StringComparison.OrdinalIgnoreCase);

    private static void CollectCalendarParts(GmailPart? part, List<GmailPart> found)
    {
        if (part is null)
        {
            return;
        }

        if (IsCalendarMime(part.MimeType)
            || string.Equals(part.MimeType, "application/ics", StringComparison.OrdinalIgnoreCase)
            || (part.Filename?.EndsWith(".ics", StringComparison.OrdinalIgnoreCase) ?? false))
        {
            found.Add(part);
        }

        foreach (var child in part.Parts ?? [])
        {
            CollectCalendarParts(child, found);
        }
    }

    private static void CollectParts(
        GmailPart? part,
        List<string> attachments,
        List<(string ContentId, string MimeType, string AttachmentId, string? Data)> inline)
    {
        if (part is null)
        {
            return;
        }

        var contentId = Header(part.Headers ?? [], "Content-ID").Trim().Trim('<', '>');
        var isImage = part.MimeType?.StartsWith("image/", StringComparison.OrdinalIgnoreCase) == true;
        if (isImage && contentId.Length > 0 && (part.Body?.AttachmentId is not null || part.Body?.Data is not null))
        {
            inline.Add((contentId, part.MimeType!, part.Body?.AttachmentId ?? string.Empty, part.Body?.Data));
        }
        else if (!string.IsNullOrWhiteSpace(part.Filename))
        {
            attachments.Add(part.Filename);
        }

        foreach (var child in part.Parts ?? [])
        {
            CollectParts(child, attachments, inline);
        }
    }

    public async Task<string> ApplyLabelAsync(
        string accessToken,
        string messageId,
        string labelId,
        IReadOnlyList<string> currentLabelIds,
        bool gmailStar,
        bool pinAction,
        CancellationToken cancellationToken)
    {
        var add = new List<string> { labelId };
        if (gmailStar && !currentLabelIds.Contains("STARRED", StringComparer.Ordinal))
        {
            add.Add("STARRED");
        }
        var remove = new List<string>();
        if (currentLabelIds.Contains("SPAM", StringComparer.Ordinal))
        {
            remove.Add("SPAM");
            if (!currentLabelIds.Contains("INBOX", StringComparer.Ordinal))
            {
                add.Add("INBOX");
            }
        }

        if (currentLabelIds.Contains("UNREAD", StringComparer.Ordinal))
        {
            remove.Add("UNREAD");
        }

        await SendJson<object>(
            accessToken,
            HttpMethod.Post,
            $"{Base}/messages/{Uri.EscapeDataString(messageId)}/modify",
            new { addLabelIds = add.Distinct(StringComparer.Ordinal).ToArray(), removeLabelIds = remove.ToArray() },
            cancellationToken);
        return messageId;
    }

    public async Task<MailMessageState> GetStateAsync(string accessToken, string messageId, CancellationToken cancellationToken)
    {
        var message = await SendJson<GmailMessage>(
            accessToken,
            HttpMethod.Get,
            $"{Base}/messages/{Uri.EscapeDataString(messageId)}?format=minimal",
            null,
            cancellationToken);
        var labels = message.LabelIds ?? [];
        return new MailMessageState(
            message.Id ?? messageId,
            labels.Contains("STARRED", StringComparer.Ordinal),
            !labels.Contains("UNREAD", StringComparer.Ordinal),
            labels.Contains("TRASH", StringComparer.Ordinal),
            labels);
    }

    public Task SetPinnedAsync(string accessToken, string messageId, bool pinned, CancellationToken cancellationToken) =>
        ModifyAsync(accessToken, messageId, pinned ? ["STARRED"] : [], pinned ? [] : ["STARRED"], cancellationToken);

    public Task SetReadAsync(string accessToken, string messageId, bool read, CancellationToken cancellationToken) =>
        ModifyAsync(accessToken, messageId, read ? [] : ["UNREAD"], read ? ["UNREAD"] : [], cancellationToken);

    public Task SetLabelAsync(
        string accessToken,
        string messageId,
        IReadOnlyCollection<string> removeLabelIds,
        string addLabelId,
        CancellationToken cancellationToken) =>
        ModifyAsync(
            accessToken,
            messageId,
            [addLabelId],
            removeLabelIds.Where(id => !string.Equals(id, addLabelId, StringComparison.Ordinal)).ToArray(),
            cancellationToken);

    public async Task<string> RestoreAsync(string accessToken, string messageId, CancellationToken cancellationToken)
    {
        await SendJson<object>(
            accessToken,
            HttpMethod.Post,
            $"{Base}/messages/{Uri.EscapeDataString(messageId)}/untrash",
            new { },
            cancellationToken);
        return messageId;
    }

    private Task ModifyAsync(
        string accessToken,
        string messageId,
        string[] add,
        string[] remove,
        CancellationToken cancellationToken) =>
        SendJson<object>(
            accessToken,
            HttpMethod.Post,
            $"{Base}/messages/{Uri.EscapeDataString(messageId)}/modify",
            new { addLabelIds = add, removeLabelIds = remove },
            cancellationToken);

    public Task MarkAsReadAsync(
        string accessToken,
        string messageId,
        IReadOnlyList<string> currentLabelIds,
        CancellationToken cancellationToken)
    {
        if (!currentLabelIds.Contains("UNREAD", StringComparer.Ordinal))
        {
            return Task.CompletedTask;
        }

        return SendJson<object>(
            accessToken,
            HttpMethod.Post,
            $"{Base}/messages/{Uri.EscapeDataString(messageId)}/modify",
            new { removeLabelIds = new[] { "UNREAD" } },
            cancellationToken);
    }

    public async Task<string> TrashAsync(string accessToken, string messageId, CancellationToken cancellationToken)
    {
        await SendJson<object>(
            accessToken,
            HttpMethod.Post,
            $"{Base}/messages/{Uri.EscapeDataString(messageId)}/trash",
            null,
            cancellationToken);
        return messageId;
    }

    public async Task CreateDraftReplyAsync(
        string accessToken,
        MailMessageContent message,
        string replyBody,
        CancellationToken cancellationToken)
    {
        var raw = BuildRawReply(message, replyBody);
        await SendJson<GmailDraft>(
            accessToken,
            HttpMethod.Post,
            $"{Base}/drafts",
            new
            {
                message = new
                {
                    threadId = message.ThreadId,
                    raw
                }
            },
            cancellationToken);
    }

    public async Task<MailTrashPage> ListTrashAsync(
        string accessToken,
        string? search,
        int take,
        string? pageToken,
        CancellationToken cancellationToken)
    {
        var url = $"{Base}/messages?maxResults={Math.Clamp(take, 1, 100)}&includeSpamTrash=true&labelIds=TRASH";
        if (!string.IsNullOrWhiteSpace(search))
        {
            url += $"&q={Uri.EscapeDataString(search.Trim())}";
        }

        if (!string.IsNullOrWhiteSpace(pageToken))
        {
            url += $"&pageToken={Uri.EscapeDataString(pageToken)}";
        }

        int? total = null;
        if (string.IsNullOrWhiteSpace(search) && string.IsNullOrWhiteSpace(pageToken))
        {
            var trash = await SendJson<GmailLabelCounts>(accessToken, HttpMethod.Get, $"{Base}/labels/TRASH", null, cancellationToken);
            total = trash.MessagesTotal;
        }

        var listed = await SendJson<MessageList>(accessToken, HttpMethod.Get, url, null, cancellationToken);
        var ids = (listed.Messages ?? [])
            .Select(row => row.Id)
            .Where(id => !string.IsNullOrWhiteSpace(id))
            .Cast<string>()
            .ToList();
        using var gate = new SemaphoreSlim(6);
        var loaded = await Task.WhenAll(ids.Select(async id =>
        {
            await gate.WaitAsync(cancellationToken);
            try
            {
                var payload = await SendJson<GmailMessage>(
                    accessToken,
                    HttpMethod.Get,
                    $"{Base}/messages/{Uri.EscapeDataString(id)}?format=metadata&metadataHeaders=From&metadataHeaders=Subject&metadataHeaders=Date",
                    null,
                    cancellationToken);
                var content = ToContent(payload);
                return new MailTrashedMessage(
                    content.Id,
                    content.ThreadId,
                    content.Subject,
                    content.From,
                    content.ReceivedAt,
                    content.Snippet,
                    content.LabelIds,
                    !content.LabelIds.Contains("UNREAD", StringComparer.Ordinal));
            }
            finally
            {
                gate.Release();
            }
        }));
        return new MailTrashPage(
            loaded.OrderByDescending(item => item.ReceivedAt ?? DateTimeOffset.MinValue).ToList(),
            string.IsNullOrWhiteSpace(listed.NextPageToken) ? null : listed.NextPageToken,
            total);
    }

    public async Task<IReadOnlyList<MailLabeledMessage>> ListLabeledAsync(
        string accessToken,
        IReadOnlyDictionary<MailCheckLabel, string> labels,
        MailCheckLabel? filter,
        CancellationToken cancellationToken,
        DateTimeOffset? receivedBefore = null)
    {
        var wanted = filter is MailCheckLabel one
            ? new[] { one }
            : labels.Keys.ToArray();
        var results = new List<MailLabeledMessage>();
        foreach (var label in wanted)
        {
            if (!labels.TryGetValue(label, out var labelId))
            {
                continue;
            }

            var url = receivedBefore is DateTimeOffset before
                ? $"{Base}/messages?maxResults={LabeledPageSize}&labelIds={Uri.EscapeDataString(labelId)}&q={Uri.EscapeDataString($"before:{before.ToUnixTimeSeconds()}")}"
                : $"{Base}/messages?maxResults={LabeledPageSize}&includeSpamTrash=true&labelIds={Uri.EscapeDataString(labelId)}";
            var listed = await SendJson<MessageList>(accessToken, HttpMethod.Get, url, null, cancellationToken);
            foreach (var row in listed.Messages ?? [])
            {
                if (string.IsNullOrWhiteSpace(row.Id))
                {
                    continue;
                }

                var payload = await SendJson<GmailMessage>(
                    accessToken,
                    HttpMethod.Get,
                    $"{Base}/messages/{Uri.EscapeDataString(row.Id)}?format=metadata&metadataHeaders=From&metadataHeaders=Subject&metadataHeaders=Date",
                    null,
                    cancellationToken);
                var content = ToContent(payload);
                if (MailCheckMessageState.IsTrashed(content))
                {
                    continue;
                }

                results.Add(new MailLabeledMessage(
                    content.Id,
                    content.ThreadId,
                    content.Subject,
                    content.From,
                    content.Date,
                    content.Snippet,
                    label,
                    content.LabelIds.Contains("STARRED", StringComparer.Ordinal)));
            }
        }

        return results
            .OrderByDescending(item => item.Date, StringComparer.Ordinal)
            .ToList();
    }

    private async Task<T> SendJson<T>(
        string accessToken,
        HttpMethod method,
        string url,
        object? body,
        CancellationToken cancellationToken)
    {
        using var request = new HttpRequestMessage(method, url);
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", accessToken);
        if (body is not null)
        {
            request.Content = new StringContent(JsonSerializer.Serialize(body, JsonOptions), Encoding.UTF8, "application/json");
        }

        using var response = await _http.SendAsync(request, cancellationToken);
        var payload = await response.Content.ReadAsStringAsync(cancellationToken);
        if (!response.IsSuccessStatusCode)
        {
            throw new GoogleOAuthException(ReadGoogleError(payload, "Gmail request failed."));
        }

        if (typeof(T) == typeof(object) || string.IsNullOrWhiteSpace(payload))
        {
            return default!;
        }

        return JsonSerializer.Deserialize<T>(payload, JsonOptions)
            ?? throw new GoogleOAuthException("Gmail returned an empty payload.");
    }

    private static MailMessageContent ToContent(GmailMessage payload)
    {
        var headers = payload.Payload?.Headers ?? [];
        var subject = Header(headers, "Subject");
        var from = Header(headers, "From");
        var date = Header(headers, "Date");
        if (string.IsNullOrWhiteSpace(date) && long.TryParse(payload.InternalDate, out var ms))
        {
            date = DateTimeOffset.FromUnixTimeMilliseconds(ms).ToString("u");
        }

        var body = ReadBody(payload.Payload);
        if (string.IsNullOrWhiteSpace(body))
        {
            body = payload.Snippet ?? string.Empty;
        }

        if (body.Length > BodyLimit)
        {
            body = body[..BodyLimit];
        }

        return new MailMessageContent(
            payload.Id ?? string.Empty,
            payload.ThreadId ?? string.Empty,
            subject,
            from,
            date,
            payload.Snippet ?? string.Empty,
            body,
            payload.LabelIds ?? [],
            long.TryParse(payload.InternalDate, out var receivedMs) && receivedMs > 0
                ? DateTimeOffset.FromUnixTimeMilliseconds(receivedMs)
                : null);
    }

    private static string ReadBody(GmailPart? part)
    {
        if (part is null)
        {
            return string.Empty;
        }

        var plain = FindPart(part, "text/plain");
        if (!string.IsNullOrWhiteSpace(plain))
        {
            return plain;
        }

        var html = FindPart(part, "text/html");
        if (!string.IsNullOrWhiteSpace(html))
        {
            return StripHtml(html);
        }

        return Decode(part.Body?.Data);
    }

    private static string FindPart(GmailPart part, string mime)
    {
        if (string.Equals(part.MimeType, mime, StringComparison.OrdinalIgnoreCase))
        {
            var text = Decode(part.Body?.Data);
            if (!string.IsNullOrWhiteSpace(text))
            {
                return text;
            }
        }

        foreach (var child in part.Parts ?? [])
        {
            var nested = FindPart(child, mime);
            if (!string.IsNullOrWhiteSpace(nested))
            {
                return nested;
            }
        }

        return string.Empty;
    }

    private static string Decode(string? data)
    {
        if (string.IsNullOrWhiteSpace(data))
        {
            return string.Empty;
        }

        var padded = data.Replace('-', '+').Replace('_', '/');
        var remainder = padded.Length % 4;
        if (remainder != 0)
        {
            padded = padded.PadRight(padded.Length + (4 - remainder), '=');
        }

        try
        {
            return Encoding.UTF8.GetString(Convert.FromBase64String(padded));
        }
        catch (FormatException)
        {
            return string.Empty;
        }
    }

    private static string StripHtml(string html)
    {
        var withoutTags = Regex.Replace(html, "<[^>]+>", " ");
        return Regex.Replace(withoutTags, @"\s+", " ").Trim();
    }

    private static string Header(IReadOnlyList<GmailHeader> headers, string name)
    {
        return headers.FirstOrDefault(item => string.Equals(item.Name, name, StringComparison.OrdinalIgnoreCase))?.Value
            ?? string.Empty;
    }

    private static string BuildRawReply(MailMessageContent message, string replyBody)
    {
        var to = ExtractEmailAddress(message.From);
        var subject = message.Subject.StartsWith("Re:", StringComparison.OrdinalIgnoreCase)
            ? message.Subject
            : $"Re: {message.Subject}";
        var mime = string.Join(
            "\r\n",
            $"To: {to}",
            $"Subject: {subject}",
            "MIME-Version: 1.0",
            "Content-Type: text/plain; charset=UTF-8",
            "",
            replyBody.Trim());
        return EncodeRaw(mime);
    }

    private static string ExtractEmailAddress(string from)
    {
        var trimmed = from.Trim();
        var start = trimmed.LastIndexOf('<');
        var end = trimmed.LastIndexOf('>');
        if (start >= 0 && end > start)
        {
            return trimmed[(start + 1)..end].Trim();
        }

        return trimmed;
    }

    private static string EncodeRaw(string mime)
    {
        var bytes = Encoding.UTF8.GetBytes(mime);
        return Convert.ToBase64String(bytes)
            .TrimEnd('=')
            .Replace('+', '-')
            .Replace('/', '_');
    }

    private static string ReadGoogleError(string payload, string fallback)
    {
        try
        {
            var error = JsonSerializer.Deserialize<GoogleErrorEnvelope>(payload, JsonOptions);
            if (!string.IsNullOrWhiteSpace(error?.Error?.Message))
            {
                return error.Error.Message;
            }
        }
        catch (JsonException)
        {
        }

        return fallback;
    }

    private sealed class LabelList
    {
        public List<GmailLabel>? Labels { get; set; }
    }

    private sealed class GmailLabelCounts
    {
        public int? MessagesTotal { get; set; }
    }

    private sealed class GmailLabel
    {
        public string? Id { get; set; }

        public string? Name { get; set; }
    }

    private sealed class MessageList
    {
        public List<GmailRef>? Messages { get; set; }

        public string? NextPageToken { get; set; }
    }

    private sealed class GmailRef
    {
        public string? Id { get; set; }
    }

    private sealed class GmailDraft
    {
        public string? Id { get; set; }
    }

    private sealed class GmailMessage
    {
        public string? Id { get; set; }

        public string? ThreadId { get; set; }

        public string? Snippet { get; set; }

        public string? InternalDate { get; set; }

        public List<string>? LabelIds { get; set; }

        public GmailPart? Payload { get; set; }
    }

    private sealed class GmailPart
    {
        public string? MimeType { get; set; }

        public string? Filename { get; set; }

        public List<GmailHeader>? Headers { get; set; }

        public GmailBody? Body { get; set; }

        public List<GmailPart>? Parts { get; set; }
    }

    private sealed class GmailBody
    {
        public string? AttachmentId { get; set; }

        public int? Size { get; set; }

        public string? Data { get; set; }
    }

    private sealed class GmailHeader
    {
        public string? Name { get; set; }

        public string? Value { get; set; }
    }

    private sealed class GoogleErrorEnvelope
    {
        public GoogleErrorBody? Error { get; set; }
    }

    private sealed class GoogleErrorBody
    {
        public string? Message { get; set; }
    }
}
