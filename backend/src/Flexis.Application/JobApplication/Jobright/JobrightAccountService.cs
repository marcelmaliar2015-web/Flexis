using System.Text.RegularExpressions;
using Flexis.Application.Common;
using Flexis.Application.Google;
using Flexis.Application.JobApplication.Fetch;
using Flexis.Domain.JobApplication;

namespace Flexis.Application.JobApplication.Jobright;

/// <summary>The jobright.ai account used by the jobright fetch engine: save, check and clear the session cookie.</summary>
public sealed partial class JobrightAccountService
{
    public const int MaxSessionLength = 20_000;

    private readonly IJobrightConnectionRepository _connections;
    private readonly IJobrightGateway _jobright;
    private readonly IGoogleTokenProtector _protector;

    public JobrightAccountService(
        IJobrightConnectionRepository connections,
        IJobrightGateway jobright,
        IGoogleTokenProtector protector)
    {
        _connections = connections;
        _jobright = jobright;
        _protector = protector;
    }

    public async Task<JobrightAccountDto> GetAsync(Guid userId, CancellationToken cancellationToken) =>
        ToDto(await _connections.GetAsync(userId, cancellationToken));

    public async Task<JobrightAccountDto> SaveSessionAsync(Guid userId, JobrightSessionRequest request, CancellationToken cancellationToken)
    {
        var session = NormalizeSession(request.Session);
        string filterName;
        try
        {
            filterName = await _jobright.GetActiveFilterNameAsync(session, cancellationToken);
        }
        catch (JobrightSessionExpiredException)
        {
            throw new ValidationFailedException(
                "jobright did not accept this session. Log in to jobright.ai again and copy a fresh cookie.");
        }
        catch (JobrightRequestException exception)
        {
            throw new ValidationFailedException($"Could not check the session with jobright: {exception.Message}");
        }

        var connection = await _connections.GetAsync(userId, cancellationToken);
        if (connection is null)
        {
            connection = JobrightConnection.Create(userId);
            await _connections.AddAsync(connection, cancellationToken);
        }

        connection.SetSession(_protector.Protect(session), filterName);
        await _connections.SaveChangesAsync(cancellationToken);
        return ToDto(connection);
    }

    public async Task<JobrightAccountDto> CheckSessionAsync(Guid userId, CancellationToken cancellationToken)
    {
        var connection = await _connections.GetAsync(userId, cancellationToken);
        if (connection is null || !connection.HasSession)
        {
            throw new ValidationFailedException("Paste your jobright session first.");
        }

        try
        {
            var filterName = await _jobright.GetActiveFilterNameAsync(_protector.Unprotect(connection.SessionProtected), cancellationToken);
            connection.MarkSessionChecked(true, filterName);
        }
        catch (JobrightSessionExpiredException)
        {
            connection.MarkSessionChecked(false, null);
        }
        catch (JobrightRequestException exception)
        {
            throw new ValidationFailedException($"Could not reach jobright: {exception.Message}");
        }

        await _connections.SaveChangesAsync(cancellationToken);
        return ToDto(connection);
    }

    public async Task<JobrightAccountDto> ClearSessionAsync(Guid userId, CancellationToken cancellationToken)
    {
        var connection = await _connections.GetAsync(userId, cancellationToken);
        if (connection is not null)
        {
            connection.ClearSession();
            await _connections.SaveChangesAsync(cancellationToken);
        }

        return ToDto(connection);
    }

    public static JobrightAccountDto ToDto(JobrightConnection? connection) => connection is null
        ? new JobrightAccountDto(false, "none", null, string.Empty)
        : new JobrightAccountDto(
            connection.HasSession,
            connection.SessionState switch
            {
                JobrightSessionState.Connected => "connected",
                JobrightSessionState.Expired => "expired",
                _ => "none"
            },
            connection.SessionCheckedAt,
            connection.FilterName);

    /// <summary>Accepts the Cookie header value, with or without a leading "cookie:".</summary>
    internal static string NormalizeSession(string? raw)
    {
        var text = (raw ?? string.Empty).Trim();
        if (text.StartsWith("cookie:", StringComparison.OrdinalIgnoreCase))
        {
            text = text["cookie:".Length..].Trim();
        }

        text = WhitespaceRun().Replace(text, " ");
        if (text.Length == 0)
        {
            throw new ValidationFailedException("Paste the cookie value from jobright.");
        }

        if (text.Length > MaxSessionLength || !text.Contains('='))
        {
            throw new ValidationFailedException(
                "That does not look like a cookie. Copy the value of the \"cookie\" request header (name=value; name=value…).");
        }

        return text;
    }

    [GeneratedRegex(@"\s+")]
    private static partial Regex WhitespaceRun();
}
