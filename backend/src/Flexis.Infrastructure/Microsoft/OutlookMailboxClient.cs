using System.Globalization;
using System.Net;
using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;
using System.Text.RegularExpressions;
using Flexis.Application.Common;
using Flexis.Application.MailCheck;
using Flexis.Domain.MailCheck;

namespace Flexis.Infrastructure.Microsoft;

internal sealed class OutlookMailboxClient : IMailMailbox
{
    private const string GraphBase = "https://graph.microsoft.com/v1.0";
    private const int CandidatePageSize = 25;
    private const int LabeledPageSize = 40;
    private const int BodyLimit = 20_000;
    private const string OutlookPinPropertyId1 = "SystemTime 0x0F01";
    private const string OutlookPinPropertyId2 = "SystemTime 0x0F02";
    private const string OutlookPinPropertyValue = "4500-09-01T00:00:00Z";

    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        PropertyNameCaseInsensitive = true,
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull
    };

    private readonly HttpClient _http;
    private HashSet<string>? _cachedExcludedFolderIds;

    public OutlookMailboxClient(HttpClient http)
    {
        _http = http;
        _http.Timeout = TimeSpan.FromSeconds(60);
    }

    public async Task<IReadOnlyDictionary<MailCheckLabel, string>> EnsureLabelsAsync(
        string accessToken,
        IReadOnlyCollection<MailCheckLabel> labels,
        CancellationToken cancellationToken)
    {
        var listed = await SendJson<CategoryList>(
            accessToken,
            HttpMethod.Get,
            $"{GraphBase}/me/outlook/masterCategories",
            null,
            cancellationToken);
        var byName = (listed.Value ?? [])
            .Where(item => !string.IsNullOrWhiteSpace(item.DisplayName))
            .GroupBy(item => item.DisplayName!, StringComparer.OrdinalIgnoreCase)
            .ToDictionary(group => group.Key, group => group.Key, StringComparer.OrdinalIgnoreCase);
        var map = new Dictionary<MailCheckLabel, string>();
        foreach (var label in labels)
        {
            if (TryResolveExistingCategory(byName, label, out var existing))
            {
                map[label] = existing;
                continue;
            }

            var name = MailCheckMailboxNames.For(label);
            await SendJson<object>(
                accessToken,
                HttpMethod.Post,
                $"{GraphBase}/me/outlook/masterCategories",
                new { displayName = name, color = "preset0" },
                cancellationToken);
            map[label] = name;
        }

        return map;
    }

    private static bool TryResolveExistingCategory(
        IReadOnlyDictionary<string, string> byName,
        MailCheckLabel label,
        out string categoryName)
    {
        foreach (var name in MailCheckMailboxNames.LookupNames(label))
        {
            if (byName.TryGetValue(name, out var existing) && !string.IsNullOrWhiteSpace(existing))
            {
                categoryName = existing;
                return true;
            }
        }

        categoryName = string.Empty;
        return false;
    }

    public async Task<MailCandidatePage> ListCandidatesAsync(
        string accessToken,
        string? pageToken,
        CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(pageToken))
        {
            _cachedExcludedFolderIds = null;
        }

        _cachedExcludedFolderIds ??= await GetExcludedFolderIdsAsync(accessToken, cancellationToken);
        var url = string.IsNullOrWhiteSpace(pageToken)
            ? $"{GraphBase}/me/messages?$top={CandidatePageSize}&$orderby=receivedDateTime desc&$select=id,categories,receivedDateTime,parentFolderId&$filter=isDraft eq false"
            : pageToken;
        return await FetchCandidatePageAsync(accessToken, url, _cachedExcludedFolderIds, cancellationToken);
    }

    private async Task<HashSet<string>> GetExcludedFolderIdsAsync(
        string accessToken,
        CancellationToken cancellationToken)
    {
        var excluded = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        foreach (var folderName in new[] { "sentitems", "deleteditems", "drafts", "archive", "outbox" })
        {
            var folder = await SendJson<GraphFolder>(
                accessToken,
                HttpMethod.Get,
                $"{GraphBase}/me/mailFolders/{folderName}?$select=id",
                null,
                cancellationToken);
            if (!string.IsNullOrWhiteSpace(folder.Id))
            {
                excluded.Add(folder.Id);
            }
        }

        return excluded;
    }

    public async Task<MailMessageContent> GetMessageAsync(
        string accessToken,
        string messageId,
        CancellationToken cancellationToken)
    {
        var payload = await SendJson<GraphMessage>(
            accessToken,
            HttpMethod.Get,
            $"{GraphBase}/me/messages/{Uri.EscapeDataString(messageId)}?$select=id,conversationId,subject,from,receivedDateTime,bodyPreview,body,categories,flag,parentFolderId,hasAttachments",
            null,
            cancellationToken);
        var labels = payload.Categories?.ToList() ?? [];
        var junkFolderId = await GetJunkFolderIdAsync(accessToken, cancellationToken);
        if (!string.IsNullOrWhiteSpace(junkFolderId)
            && string.Equals(payload.ParentFolderId, junkFolderId, StringComparison.Ordinal))
        {
            labels.Add("junkemail");
        }

        var deletedFolderId = await GetDeletedFolderIdAsync(accessToken, cancellationToken);
        if (!string.IsNullOrWhiteSpace(deletedFolderId)
            && string.Equals(payload.ParentFolderId, deletedFolderId, StringComparison.Ordinal))
        {
            labels.Add("TRASH");
        }

        var content = ToContent(payload, labels);
        var invitation = await ReadInvitationAsync(
            accessToken,
            payload.Id ?? messageId,
            payload.ODataType,
            payload.HasAttachments == true,
            payload.Body?.Content,
            null,
            cancellationToken);
        return invitation is null ? content : content with { Invitation = invitation };
    }

    private const int InlineImageBudget = 4 * 1024 * 1024;

    public async Task<string?> FindMovedMessageIdAsync(
        string accessToken,
        string subject,
        string from,
        DateTimeOffset? receivedAt,
        IReadOnlySet<string> excludeIds,
        CancellationToken cancellationToken)
    {
        var sender = ExtractAddress(from);
        string url;
        if (receivedAt is { } at)
        {
            var start = at.UtcDateTime.AddSeconds(-2).ToString("yyyy-MM-ddTHH:mm:ssZ");
            var end = at.UtcDateTime.AddSeconds(2).ToString("yyyy-MM-ddTHH:mm:ssZ");
            url = $"{GraphBase}/me/messages?$top=10&$select=id,subject,from,receivedDateTime&$filter=receivedDateTime ge {start} and receivedDateTime le {end}";
        }
        else if (!string.IsNullOrWhiteSpace(subject))
        {
            // No arrival time on record: look up the exact subject, then match the sender.
            var escaped = subject.Trim().Replace("'", "''");
            url = $"{GraphBase}/me/messages?$top=25&$select=id,subject,from,receivedDateTime&$filter={Uri.EscapeDataString($"subject eq '{escaped}'")}";
        }
        else
        {
            return null;
        }

        MessageList list;
        try
        {
            list = await SendJson<MessageList>(accessToken, HttpMethod.Get, url, null, cancellationToken);
        }
        catch (MicrosoftOAuthException)
        {
            return null;
        }

        return (list.Value ?? [])
            .Where(item => string.Equals((item.Subject ?? string.Empty).Trim(), subject.Trim(), StringComparison.Ordinal))
            .Where(item => sender.Length == 0
                || string.Equals(item.From?.EmailAddress?.Address, sender, StringComparison.OrdinalIgnoreCase))
            .OrderBy(item => item.ReceivedDateTime, StringComparer.Ordinal)
            .Select(item => item.Id)
            .FirstOrDefault(id => !string.IsNullOrEmpty(id) && !excludeIds.Contains(id));
    }

    private static string ExtractAddress(string from)
    {
        var start = from.LastIndexOf('<');
        var end = from.LastIndexOf('>');
        return start >= 0 && end > start ? from[(start + 1)..end].Trim() : from.Trim();
    }

    public async Task<MailMessageView> GetMessageViewAsync(
        string accessToken,
        string messageId,
        CancellationToken cancellationToken)
    {
        var payload = await SendJson<GraphViewMessage>(
            accessToken,
            HttpMethod.Get,
            $"{GraphBase}/me/messages/{Uri.EscapeDataString(messageId)}?$select=id,conversationId,subject,from,toRecipients,ccRecipients,receivedDateTime,body,bodyPreview,hasAttachments",
            null,
            cancellationToken);
        var isHtml = string.Equals(payload.Body?.ContentType, "html", StringComparison.OrdinalIgnoreCase);
        var html = isHtml ? payload.Body?.Content ?? string.Empty : string.Empty;
        var text = isHtml ? string.Empty : payload.Body?.Content ?? payload.BodyPreview ?? string.Empty;
        var attachments = new List<string>();
        List<GraphAttachment>? listedAttachments = null;
        if (payload.HasAttachments == true || html.Contains("cid:", StringComparison.OrdinalIgnoreCase))
        {
            try
            {
                var list = await SendJson<GraphAttachmentList>(
                    accessToken,
                    HttpMethod.Get,
                    $"{GraphBase}/me/messages/{Uri.EscapeDataString(messageId)}/attachments?$select=id,name,contentType,isInline,size",
                    null,
                    cancellationToken);
                listedAttachments = list.Value ?? [];
                var budget = InlineImageBudget;
                foreach (var item in list.Value ?? [])
                {
                    if (item.IsInline != true || !html.Contains("cid:", StringComparison.OrdinalIgnoreCase))
                    {
                        if (!string.IsNullOrWhiteSpace(item.Name) && item.IsInline != true)
                        {
                            attachments.Add(item.Name);
                        }

                        continue;
                    }

                    if (item.Size is > 0 && item.Size > budget)
                    {
                        continue;
                    }

                    // Inline images (cid:) need the bytes, which the list does not return.
                    var full = await SendJson<GraphAttachment>(
                        accessToken,
                        HttpMethod.Get,
                        $"{GraphBase}/me/messages/{Uri.EscapeDataString(messageId)}/attachments/{Uri.EscapeDataString(item.Id ?? string.Empty)}",
                        null,
                        cancellationToken);
                    if (string.IsNullOrEmpty(full.ContentBytes) || string.IsNullOrEmpty(full.ContentId)
                        || full.ContentBytes.Length > budget)
                    {
                        continue;
                    }

                    budget -= full.ContentBytes.Length;
                    html = html.Replace(
                        $"cid:{full.ContentId.Trim('<', '>')}",
                        $"data:{full.ContentType ?? "image/png"};base64,{full.ContentBytes}",
                        StringComparison.OrdinalIgnoreCase);
                }
            }
            catch (MicrosoftOAuthException)
            {
                // Attachments are a nice-to-have; the message still shows without them.
            }
        }

        return new MailMessageView(
            payload.Id ?? messageId,
            payload.ConversationId ?? string.Empty,
            payload.Subject ?? string.Empty,
            FormatAddress(payload.From?.EmailAddress),
            string.Join(", ", (payload.ToRecipients ?? []).Select(item => FormatAddress(item.EmailAddress))),
            string.Join(", ", (payload.CcRecipients ?? []).Select(item => FormatAddress(item.EmailAddress))),
            DateTimeOffset.TryParse(payload.ReceivedDateTime, out var received) ? received : null,
            html,
            text,
            attachments,
            await ReadInvitationAsync(
                accessToken,
                payload.Id ?? messageId,
                payload.ODataType,
                payload.HasAttachments == true,
                isHtml ? html : text,
                listedAttachments,
                cancellationToken));
    }

    private const long CalendarAttachmentLimit = 1024 * 1024;

    /// <summary>
    /// The invitation a mail carries. Outlook turns meeting invitations into event messages: read the meeting from
    /// Graph (its own event when it still exists). Other mail may carry an .ics attachment, which is parsed.
    /// </summary>
    private async Task<MailInvitation?> ReadInvitationAsync(
        string accessToken,
        string messageId,
        string? odataType,
        bool hasAttachments,
        string? body,
        IReadOnlyList<GraphAttachment>? listedAttachments,
        CancellationToken cancellationToken)
    {
        if (odataType?.Contains("eventMessage", StringComparison.OrdinalIgnoreCase) == true)
        {
            try
            {
                // The meeting message's own fields (start, end, location, type) need only Mail scopes. Expanding its
                // calendar event would need Calendars.Read, which Flexis does not request: Graph answers 403.
                var eventMessage = await SendJson<GraphEventMessage>(
                    accessToken,
                    HttpMethod.Get,
                    $"{GraphBase}/me/messages/{Uri.EscapeDataString(messageId)}",
                    null,
                    cancellationToken);
                if (FromEventMessage(eventMessage, body) is { } structured)
                {
                    return structured;
                }
            }
            catch (Exception exception) when (exception is MicrosoftOAuthException or HttpRequestException or JsonException
                || (exception is TaskCanceledException && !cancellationToken.IsCancellationRequested))
            {
                // Fall through to an .ics attachment, if any.
            }
        }

        if (!hasAttachments)
        {
            return null;
        }

        try
        {
            listedAttachments ??= (await SendJson<GraphAttachmentList>(
                accessToken,
                HttpMethod.Get,
                $"{GraphBase}/me/messages/{Uri.EscapeDataString(messageId)}/attachments?$select=id,name,contentType,isInline,size",
                null,
                cancellationToken)).Value ?? [];
            foreach (var item in listedAttachments)
            {
                var isCalendar = string.Equals(item.ContentType, "text/calendar", StringComparison.OrdinalIgnoreCase)
                    || string.Equals(item.ContentType, "application/ics", StringComparison.OrdinalIgnoreCase)
                    || (item.Name?.EndsWith(".ics", StringComparison.OrdinalIgnoreCase) ?? false);
                if (!isCalendar || string.IsNullOrEmpty(item.Id) || item.Size is > CalendarAttachmentLimit)
                {
                    continue;
                }

                var full = await SendJson<GraphAttachment>(
                    accessToken,
                    HttpMethod.Get,
                    $"{GraphBase}/me/messages/{Uri.EscapeDataString(messageId)}/attachments/{Uri.EscapeDataString(item.Id)}",
                    null,
                    cancellationToken);
                if (string.IsNullOrEmpty(full.ContentBytes))
                {
                    continue;
                }

                string ics;
                try
                {
                    ics = Encoding.UTF8.GetString(Convert.FromBase64String(full.ContentBytes));
                }
                catch (FormatException)
                {
                    continue;
                }

                if (IcsInvitationParser.Parse(ics) is { } parsed)
                {
                    return parsed;
                }
            }
        }
        catch (Exception exception) when (exception is MicrosoftOAuthException or HttpRequestException or JsonException
            || (exception is TaskCanceledException && !cancellationToken.IsCancellationRequested))
        {
            // The invitation is a nice-to-have; the message still shows without it.
        }

        return null;
    }

    private static MailInvitation? FromEventMessage(GraphEventMessage message, string? body)
    {
        var calendarEvent = message.Event;
        if (calendarEvent is null && message.StartDateTime is null && string.IsNullOrEmpty(message.MeetingMessageType))
        {
            return null;
        }

        var method = message.MeetingMessageType switch
        {
            "meetingRequest" => MailInvitationMethods.Request,
            "meetingCancelled" => MailInvitationMethods.Cancel,
            "meetingAccepted" or "meetingTenativelyAccepted" or "meetingTentativelyAccepted" or "meetingDeclined" =>
                MailInvitationMethods.Reply,
            _ => MailInvitationMethods.Unknown,
        };
        if (calendarEvent?.IsCancelled == true)
        {
            method = MailInvitationMethods.Cancel;
        }

        var allDay = calendarEvent?.IsAllDay ?? message.IsAllDay ?? false;
        var start = GraphTime(calendarEvent?.Start ?? message.StartDateTime, allDay);
        var end = GraphTime(calendarEvent?.End ?? message.EndDateTime, allDay);
        var originalZone = MailInvitationTime.FindZone(calendarEvent?.OriginalStartTimeZone ?? message.StartDateTime?.TimeZone);
        var location = calendarEvent?.Location?.DisplayName ?? message.Location?.DisplayName;
        location = string.IsNullOrWhiteSpace(location) ? null : location.Trim();
        var meetingUrl = MailMeetingLinks.Find(
            calendarEvent?.OnlineMeeting?.JoinUrl,
            calendarEvent?.OnlineMeetingUrl,
            location,
            calendarEvent?.BodyPreview,
            string.IsNullOrEmpty(body) ? null : WebUtility.HtmlDecode(body));
        var organizerAddress = calendarEvent?.Organizer?.EmailAddress ?? message.From?.EmailAddress;
        var organizer = organizerAddress is null
            || (string.IsNullOrWhiteSpace(organizerAddress.Name) && string.IsNullOrWhiteSpace(organizerAddress.Address))
            ? null
            : new MailInvitationPerson(
                string.IsNullOrWhiteSpace(organizerAddress.Name) ? null : organizerAddress.Name.Trim(),
                string.IsNullOrWhiteSpace(organizerAddress.Address) ? null : organizerAddress.Address.Trim());
        var title = calendarEvent?.Subject ?? message.Subject;
        return new MailInvitation(
            method,
            string.IsNullOrWhiteSpace(title) ? null : title.Trim(),
            start,
            end,
            allDay || MailInvitationTime.IsUtc(originalZone) ? null : MailInvitationTime.IanaId(originalZone),
            allDay,
            location,
            meetingUrl,
            MailMeetingLinks.Provider(meetingUrl),
            organizer,
            calendarEvent?.Attendees?.Count ?? 0,
            string.IsNullOrWhiteSpace(calendarEvent?.ICalUId) ? null : calendarEvent.ICalUId,
            null,
            method == MailInvitationMethods.Request
                && message.MeetingRequestType is "fullUpdate" or "informationalUpdate" or "silentUpdate" or "outdated");
    }

    /// <summary>A Graph dateTimeTimeZone as UTC; all-day events keep their date at midnight UTC.</summary>
    private static DateTimeOffset? GraphTime(GraphDateTimeZone? value, bool allDay)
    {
        if (value?.DateTime is not { Length: > 0 } text
            || !DateTime.TryParse(text, CultureInfo.InvariantCulture, DateTimeStyles.None, out var local))
        {
            return null;
        }

        if (allDay)
        {
            return new DateTimeOffset(local.Date, TimeSpan.Zero);
        }

        var zone = MailInvitationTime.FindZone(value.TimeZone) ?? TimeZoneInfo.Utc;
        return MailInvitationTime.ToUtc(local, zone);
    }

    private static string FormatAddress(GraphViewAddress? address)
    {
        if (address is null)
        {
            return string.Empty;
        }

        return string.IsNullOrWhiteSpace(address.Name) || address.Name == address.Address
            ? address.Address ?? string.Empty
            : $"{address.Name} <{address.Address}>";
    }

    private sealed class GraphViewMessage
    {
        public string? Id { get; set; }

        public string? ConversationId { get; set; }

        public string? Subject { get; set; }

        public GraphViewRecipient? From { get; set; }

        public List<GraphViewRecipient>? ToRecipients { get; set; }

        public List<GraphViewRecipient>? CcRecipients { get; set; }

        public string? ReceivedDateTime { get; set; }

        public string? BodyPreview { get; set; }

        public GraphBody? Body { get; set; }

        public bool? HasAttachments { get; set; }

        [JsonPropertyName("@odata.type")]
        public string? ODataType { get; set; }
    }

    private sealed class GraphDateTimeZone
    {
        public string? DateTime { get; set; }

        public string? TimeZone { get; set; }
    }

    private sealed class GraphLocation
    {
        public string? DisplayName { get; set; }
    }

    private sealed class GraphOnlineMeeting
    {
        public string? JoinUrl { get; set; }
    }

    private sealed class GraphEventMessage
    {
        public string? Subject { get; set; }

        public GraphViewRecipient? From { get; set; }

        public string? MeetingMessageType { get; set; }

        public string? MeetingRequestType { get; set; }

        public GraphDateTimeZone? StartDateTime { get; set; }

        public GraphDateTimeZone? EndDateTime { get; set; }

        public bool? IsAllDay { get; set; }

        public GraphLocation? Location { get; set; }

        public GraphEvent? Event { get; set; }
    }

    private sealed class GraphEvent
    {
        public string? Subject { get; set; }

        public string? BodyPreview { get; set; }

        public GraphDateTimeZone? Start { get; set; }

        public GraphDateTimeZone? End { get; set; }

        public bool? IsAllDay { get; set; }

        public bool? IsCancelled { get; set; }

        public GraphLocation? Location { get; set; }

        public GraphViewRecipient? Organizer { get; set; }

        public List<GraphViewRecipient>? Attendees { get; set; }

        public GraphOnlineMeeting? OnlineMeeting { get; set; }

        public string? OnlineMeetingUrl { get; set; }

        public string? ICalUId { get; set; }

        public string? OriginalStartTimeZone { get; set; }
    }

    private sealed class GraphViewRecipient
    {
        public GraphViewAddress? EmailAddress { get; set; }
    }

    private sealed class GraphViewAddress
    {
        public string? Name { get; set; }

        public string? Address { get; set; }
    }

    private sealed class GraphAttachmentList
    {
        public List<GraphAttachment>? Value { get; set; }
    }

    private sealed class GraphAttachment
    {
        public string? Id { get; set; }

        public string? Name { get; set; }

        public string? ContentType { get; set; }

        public string? ContentId { get; set; }

        public string? ContentBytes { get; set; }

        public bool? IsInline { get; set; }

        public long? Size { get; set; }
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
        var categories = currentLabelIds
            .Where(item => !string.IsNullOrWhiteSpace(item) && !string.Equals(item, "junkemail", StringComparison.OrdinalIgnoreCase))
            .Append(labelId)
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .ToArray();
        var patch = new Dictionary<string, object>
        {
            ["categories"] = categories,
            ["isRead"] = true
        };
        if (pinAction)
        {
            patch["flag"] = new { flagStatus = "notFlagged" };
        }

        await SendJson<object>(
            accessToken,
            HttpMethod.Patch,
            $"{GraphBase}/me/messages/{Uri.EscapeDataString(messageId)}",
            patch,
            cancellationToken);

        if (pinAction)
        {
            await ApplyOutlookPinAsync(accessToken, messageId, cancellationToken);
        }

        if (currentLabelIds.Contains("junkemail", StringComparer.OrdinalIgnoreCase))
        {
            // Moving gives the message a new id; return it so Flexis keeps a working reference.
            var moved = await SendJson<GraphMessage>(
                accessToken,
                HttpMethod.Post,
                $"{GraphBase}/me/messages/{Uri.EscapeDataString(messageId)}/move",
                new { destinationId = "inbox" },
                cancellationToken);
            return string.IsNullOrEmpty(moved?.Id) ? messageId : moved.Id;
        }

        return messageId;
    }

    public async Task<MailMessageState> GetStateAsync(string accessToken, string messageId, CancellationToken cancellationToken)
    {
        var expand = Uri.EscapeDataString($"singleValueExtendedProperties($filter=id eq '{OutlookPinPropertyId2}')");
        var message = await SendJson<GraphMessage>(
            accessToken,
            HttpMethod.Get,
            $"{GraphBase}/me/messages/{Uri.EscapeDataString(messageId)}?$select=id,isRead,categories,parentFolderId&$expand={expand}",
            null,
            cancellationToken);
        var deletedFolderId = await GetDeletedFolderIdAsync(accessToken, cancellationToken);
        Console.WriteLine($"Outlook pin check: {DescribePin(message)} pinned={IsOutlookPinned(message)}");
        return new MailMessageState(
            message.Id ?? messageId,
            IsOutlookPinned(message),
            message.IsRead ?? true,
            !string.IsNullOrWhiteSpace(deletedFolderId)
                && string.Equals(message.ParentFolderId, deletedFolderId, StringComparison.Ordinal),
            message.Categories ?? []);
    }

    /// <summary>Temporary diagnostics: the pin property as Graph returns it (id and date only).</summary>
    internal static string DescribePin(object row) =>
        row is GraphMessage message
            ? string.Join(", ", (message.SingleValueExtendedProperties ?? []).Select(item => $"{item.Id}={item.Value}")) is { Length: > 0 } text ? text : "(none)"
            : "(n/a)";

    public async Task SetPinnedAsync(string accessToken, string messageId, bool pinned, CancellationToken cancellationToken)
    {
        if (pinned)
        {
            await ApplyOutlookPinAsync(accessToken, messageId, cancellationToken);
            return;
        }

        // Outlook unpins by putting the pin times back to the message's received time.
        var message = await SendJson<GraphMessage>(
            accessToken,
            HttpMethod.Get,
            $"{GraphBase}/me/messages/{Uri.EscapeDataString(messageId)}?$select=id,receivedDateTime",
            null,
            cancellationToken);
        var received = DateTimeOffset.TryParse(message.ReceivedDateTime, out var at) ? at.UtcDateTime : DateTime.UtcNow;
        var value = received.ToString("yyyy-MM-dd'T'HH:mm:ss'Z'", System.Globalization.CultureInfo.InvariantCulture);
        await SendJson<object>(
            accessToken,
            HttpMethod.Patch,
            $"{GraphBase}/me/messages/{Uri.EscapeDataString(messageId)}",
            new
            {
                singleValueExtendedProperties = new[]
                {
                    new { id = OutlookPinPropertyId1, value },
                    new { id = OutlookPinPropertyId2, value },
                }
            },
            cancellationToken);
    }

    public Task SetReadAsync(string accessToken, string messageId, bool read, CancellationToken cancellationToken) =>
        SendJson<object>(
            accessToken,
            HttpMethod.Patch,
            $"{GraphBase}/me/messages/{Uri.EscapeDataString(messageId)}",
            new { isRead = read },
            cancellationToken);

    public async Task SetLabelAsync(
        string accessToken,
        string messageId,
        IReadOnlyCollection<string> removeLabelIds,
        string addLabelId,
        CancellationToken cancellationToken)
    {
        var message = await SendJson<GraphMessage>(
            accessToken,
            HttpMethod.Get,
            $"{GraphBase}/me/messages/{Uri.EscapeDataString(messageId)}?$select=id,categories",
            null,
            cancellationToken);
        var categories = (message.Categories ?? [])
            .Where(item => !removeLabelIds.Contains(item, StringComparer.OrdinalIgnoreCase))
            .Append(addLabelId)
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .ToArray();
        await SendJson<object>(
            accessToken,
            HttpMethod.Patch,
            $"{GraphBase}/me/messages/{Uri.EscapeDataString(messageId)}",
            new { categories },
            cancellationToken);
    }

    public async Task<string> RestoreAsync(string accessToken, string messageId, CancellationToken cancellationToken)
    {
        var moved = await SendJson<GraphMessage>(
            accessToken,
            HttpMethod.Post,
            $"{GraphBase}/me/messages/{Uri.EscapeDataString(messageId)}/move",
            new { destinationId = "inbox" },
            cancellationToken);
        return string.IsNullOrEmpty(moved?.Id) ? messageId : moved.Id;
    }

    public Task MarkAsReadAsync(
        string accessToken,
        string messageId,
        IReadOnlyList<string> currentLabelIds,
        CancellationToken cancellationToken)
    {
        _ = currentLabelIds;
        return SendJson<object>(
            accessToken,
            HttpMethod.Patch,
            $"{GraphBase}/me/messages/{Uri.EscapeDataString(messageId)}",
            new { isRead = true },
            cancellationToken);
    }

    public async Task<string> TrashAsync(string accessToken, string messageId, CancellationToken cancellationToken)
    {
        var moved = await SendJson<GraphMessage>(
            accessToken,
            HttpMethod.Post,
            $"{GraphBase}/me/messages/{Uri.EscapeDataString(messageId)}/move",
            new { destinationId = "deleteditems" },
            cancellationToken);
        return string.IsNullOrEmpty(moved?.Id) ? messageId : moved.Id;
    }

    public async Task CreateDraftReplyAsync(
        string accessToken,
        MailMessageContent message,
        string replyBody,
        CancellationToken cancellationToken)
    {
        var draft = await SendJson<GraphMessage>(
            accessToken,
            HttpMethod.Post,
            $"{GraphBase}/me/messages/{Uri.EscapeDataString(message.Id)}/createReply",
            null,
            cancellationToken);
        if (string.IsNullOrWhiteSpace(draft.Id))
        {
            throw new MicrosoftOAuthException("Outlook did not create a reply draft.");
        }

        await SendJson<object>(
            accessToken,
            HttpMethod.Patch,
            $"{GraphBase}/me/messages/{Uri.EscapeDataString(draft.Id)}",
            new
            {
                body = new
                {
                    contentType = "Text",
                    content = replyBody.Trim()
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
        const string select = "$select=id,conversationId,subject,from,receivedDateTime,bodyPreview,categories,isRead";
        var top = Math.Clamp(take, 1, 100);
        string url;
        if (!string.IsNullOrWhiteSpace(pageToken))
        {
            // Graph's own next link; only ever follow it on Graph.
            if (!pageToken.StartsWith(GraphBase + "/", StringComparison.Ordinal))
            {
                throw new ArgumentException("Invalid page token.", nameof(pageToken));
            }

            url = pageToken;
        }
        else
        {
            // Graph does not allow $orderby with $search; search results come newest first anyway and are sorted below.
            url = string.IsNullOrWhiteSpace(search)
                ? $"{GraphBase}/me/mailFolders/deleteditems/messages?$top={top}&$orderby=receivedDateTime desc&{select}"
                : $"{GraphBase}/me/mailFolders/deleteditems/messages?$top={top}&{select}&$search="
                    + Uri.EscapeDataString($"\"{search.Trim().Replace("\"", string.Empty, StringComparison.Ordinal)}\"");
        }

        int? total = null;
        if (string.IsNullOrWhiteSpace(search) && string.IsNullOrWhiteSpace(pageToken))
        {
            var folder = await SendJson<GraphFolderCounts>(
                accessToken,
                HttpMethod.Get,
                $"{GraphBase}/me/mailFolders/deleteditems?$select=totalItemCount",
                null,
                cancellationToken);
            total = folder.TotalItemCount;
        }

        var listed = await SendJson<MessageList>(accessToken, HttpMethod.Get, url, null, cancellationToken);
        var items = (listed.Value ?? [])
            .Where(row => !string.IsNullOrWhiteSpace(row.Id))
            .Select(row =>
            {
                var content = ToContent(row);
                return new MailTrashedMessage(
                    content.Id,
                    content.ThreadId,
                    content.Subject,
                    content.From,
                    content.ReceivedAt,
                    content.Snippet,
                    content.LabelIds,
                    row.IsRead ?? false);
            })
            .OrderByDescending(item => item.ReceivedAt ?? DateTimeOffset.MinValue)
            .ToList();
        return new MailTrashPage(items, listed.NextLink, total);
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
            if (!labels.TryGetValue(label, out var categoryName))
            {
                continue;
            }

            var escaped = categoryName.Replace("'", "''", StringComparison.Ordinal);
            var expand = Uri.EscapeDataString($"singleValueExtendedProperties($filter=id eq '{OutlookPinPropertyId2}')");
            var deletedFolderId = await GetDeletedFolderIdAsync(accessToken, cancellationToken);
            const string select = "$select=id,conversationId,subject,from,receivedDateTime,bodyPreview,categories,parentFolderId";
            // Graph wants the $orderby property first in $filter, so the date filter leads.
            var firstUrl = receivedBefore is DateTimeOffset before
                ? $"{GraphBase}/me/messages?$top={LabeledPageSize}&$orderby=receivedDateTime asc&{select}&$expand={expand}&$filter="
                    + Uri.EscapeDataString($"receivedDateTime lt {before.UtcDateTime:yyyy-MM-ddTHH:mm:ssZ} and categories/any(c:c eq '{escaped}')")
                : $"{GraphBase}/me/messages?$top={LabeledPageSize}&$orderby=receivedDateTime desc&{select}&$expand={expand}&$filter=categories/any(c:c eq '{escaped}')";
            string? url = firstUrl;
            // Mail in Deleted Items keeps its category. When listing old mail (oldest first) those
            // would fill every page, so keep paging until live mail is found or the cap is reached.
            var pages = receivedBefore is null ? 1 : 10;
            var found = 0;
            for (var page = 0; page < pages && url is not null && found < LabeledPageSize; page++)
            {
                var listed = await SendJson<MessageList>(accessToken, HttpMethod.Get, url, null, cancellationToken);
                url = listed.NextLink;
                foreach (var row in listed.Value ?? [])
                {
                    if (string.IsNullOrWhiteSpace(row.Id))
                    {
                        continue;
                    }

                    if (!string.IsNullOrWhiteSpace(deletedFolderId)
                        && string.Equals(row.ParentFolderId, deletedFolderId, StringComparison.Ordinal))
                    {
                        continue;
                    }

                    var content = ToContent(row);
                    results.Add(new MailLabeledMessage(
                        content.Id,
                        content.ThreadId,
                        content.Subject,
                        content.From,
                        content.Date,
                        content.Snippet,
                        label,
                        IsOutlookPinned(row)));
                    found++;
                }
            }
        }

        return results
            .OrderByDescending(item => item.Date, StringComparer.Ordinal)
            .ToList();
    }

    private async Task<MailCandidatePage> FetchCandidatePageAsync(
        string accessToken,
        string url,
        IReadOnlySet<string> excludedFolderIds,
        CancellationToken cancellationToken)
    {
        var listed = await SendJson<MessageList>(accessToken, HttpMethod.Get, url, null, cancellationToken);
        var ourNames = MailCheckMailboxNames.AllLookupNames()
            .ToHashSet(StringComparer.OrdinalIgnoreCase);
        var messages = (listed.Value ?? [])
            .Where(item => !string.IsNullOrWhiteSpace(item.Id))
            .Where(item => string.IsNullOrWhiteSpace(item.ParentFolderId) || !excludedFolderIds.Contains(item.ParentFolderId))
            .Where(item => item.Categories is null || !item.Categories.Any(ourNames.Contains))
            .Select(item => new MailMessageRef(item.Id!, ParseSortDateMs(item.ReceivedDateTime)))
            .ToList();
        return new MailCandidatePage(messages, listed.NextLink);
    }

    private async Task ApplyOutlookPinAsync(
        string accessToken,
        string messageId,
        CancellationToken cancellationToken)
    {
        await SendJson<object>(
            accessToken,
            HttpMethod.Patch,
            $"{GraphBase}/me/messages/{Uri.EscapeDataString(messageId)}",
            new
            {
                singleValueExtendedProperties = new[]
                {
                    new { id = OutlookPinPropertyId1, value = OutlookPinPropertyValue },
                    new { id = OutlookPinPropertyId2, value = OutlookPinPropertyValue },
                }
            },
            cancellationToken);
    }

    /// <summary>"SystemTime 0x0F02" equals "SystemTime 0xF02": same type, same tag number.</summary>
    private static bool SamePropertyId(string? actual, string expected)
    {
        static (string Type, int Tag)? Split(string? id)
        {
            var parts = (id ?? string.Empty).Trim().Split(' ', StringSplitOptions.RemoveEmptyEntries);
            if (parts.Length != 2)
            {
                return null;
            }

            var hex = parts[1].StartsWith("0x", StringComparison.OrdinalIgnoreCase) ? parts[1][2..] : parts[1];
            return int.TryParse(hex, System.Globalization.NumberStyles.HexNumber, System.Globalization.CultureInfo.InvariantCulture, out var tag)
                ? (parts[0], tag)
                : null;
        }

        var a = Split(actual);
        var b = Split(expected);
        return a is not null && b is not null
            && string.Equals(a.Value.Type, b.Value.Type, StringComparison.OrdinalIgnoreCase)
            && a.Value.Tag == b.Value.Tag;
    }

    private static bool IsOutlookPinned(GraphMessage row)
    {
        foreach (var property in row.SingleValueExtendedProperties ?? [])
        {
            // Graph echoes the id in its own form ("SystemTime 0xF02"), not as requested ("SystemTime 0x0F02").
            if (!SamePropertyId(property.Id, OutlookPinPropertyId2) && !SamePropertyId(property.Id, OutlookPinPropertyId1))
            {
                continue;
            }

            if (DateTimeOffset.TryParse(
                    property.Value,
                    System.Globalization.CultureInfo.InvariantCulture,
                    System.Globalization.DateTimeStyles.AssumeUniversal,
                    out var pinnedAt)
                && pinnedAt.UtcDateTime.Year >= 4500)
            {
                return true;
            }
        }

        return false;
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
            throw new MicrosoftOAuthException(ReadError(payload, "Outlook request failed."));
        }

        if (typeof(T) == typeof(object) || string.IsNullOrWhiteSpace(payload))
        {
            return default!;
        }

        return JsonSerializer.Deserialize<T>(payload, JsonOptions)
            ?? throw new MicrosoftOAuthException("Outlook returned an empty payload.");
    }

    private static long ParseSortDateMs(string? receivedDateTime)
    {
        return DateTimeOffset.TryParse(receivedDateTime, out var parsed)
            ? parsed.ToUnixTimeMilliseconds()
            : 0L;
    }

    private static MailMessageContent ToContent(GraphMessage payload, IReadOnlyList<string>? labels = null)
    {
        var from = payload.From?.EmailAddress?.Address ?? string.Empty;
        var date = payload.ReceivedDateTime ?? string.Empty;
        var body = payload.Body?.Content ?? payload.BodyPreview ?? string.Empty;
        if (string.Equals(payload.Body?.ContentType, "html", StringComparison.OrdinalIgnoreCase))
        {
            body = StripHtml(body);
        }

        if (body.Length > BodyLimit)
        {
            body = body[..BodyLimit];
        }

        return new MailMessageContent(
            payload.Id ?? string.Empty,
            payload.ConversationId ?? string.Empty,
            payload.Subject ?? string.Empty,
            from,
            date,
            payload.BodyPreview ?? string.Empty,
            body,
            labels?.ToArray() ?? payload.Categories?.ToArray() ?? [],
            DateTimeOffset.TryParse(payload.ReceivedDateTime, out var received) ? received : null);
    }

    private async Task<string?> GetJunkFolderIdAsync(string accessToken, CancellationToken cancellationToken)
    {
        var folder = await SendJson<GraphFolder>(
            accessToken,
            HttpMethod.Get,
            $"{GraphBase}/me/mailFolders/junkemail?$select=id",
            null,
            cancellationToken);
        return folder.Id;
    }

    private async Task<string?> GetDeletedFolderIdAsync(string accessToken, CancellationToken cancellationToken)
    {
        var folder = await SendJson<GraphFolder>(
            accessToken,
            HttpMethod.Get,
            $"{GraphBase}/me/mailFolders/deleteditems?$select=id",
            null,
            cancellationToken);
        return folder.Id;
    }

    private static string StripHtml(string html)
    {
        var withoutTags = Regex.Replace(html, "<[^>]+>", " ");
        return Regex.Replace(withoutTags, @"\s+", " ").Trim();
    }

    private static string ReadError(string payload, string fallback)
    {
        try
        {
            var error = JsonSerializer.Deserialize<GraphErrorEnvelope>(payload, JsonOptions);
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

    private sealed class CategoryList
    {
        public List<GraphCategory>? Value { get; set; }
    }

    private sealed class GraphCategory
    {
        public string? DisplayName { get; set; }
    }

    private sealed class MessageList
    {
        public List<GraphMessage>? Value { get; set; }

        [JsonPropertyName("@odata.nextLink")]
        public string? NextLink { get; set; }
    }

    private sealed class GraphMessage
    {
        public string? Id { get; set; }

        public string? ConversationId { get; set; }

        public string? Subject { get; set; }

        public GraphFrom? From { get; set; }

        public string? ReceivedDateTime { get; set; }

        public string? BodyPreview { get; set; }

        public GraphBody? Body { get; set; }

        public List<string>? Categories { get; set; }

        public bool? IsRead { get; set; }

        public GraphFlag? Flag { get; set; }

        public string? ParentFolderId { get; set; }

        public bool? HasAttachments { get; set; }

        [JsonPropertyName("@odata.type")]
        public string? ODataType { get; set; }

        public List<GraphExtendedProperty>? SingleValueExtendedProperties { get; set; }
    }

    private sealed class GraphExtendedProperty
    {
        public string? Id { get; set; }

        public string? Value { get; set; }
    }

    private sealed class GraphFrom
    {
        public GraphEmailAddress? EmailAddress { get; set; }
    }

    private sealed class GraphEmailAddress
    {
        public string? Address { get; set; }
    }

    private sealed class GraphBody
    {
        public string? ContentType { get; set; }

        public string? Content { get; set; }
    }

    private sealed class GraphFlag
    {
        public string? FlagStatus { get; set; }
    }

    private sealed class GraphFolderCounts
    {
        public int? TotalItemCount { get; set; }
    }

    private sealed class GraphFolder
    {
        public string? Id { get; set; }
    }

    private sealed class GraphErrorEnvelope
    {
        public GraphErrorBody? Error { get; set; }
    }

    private sealed class GraphErrorBody
    {
        public string? Message { get; set; }
    }
}
