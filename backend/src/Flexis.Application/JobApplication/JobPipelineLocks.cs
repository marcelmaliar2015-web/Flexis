using System.Collections.Concurrent;

namespace Flexis.Application.JobApplication;

/// <summary>
/// One pipeline sheet operation (Update or Forward) at a time per user, so a scheduled automation and a
/// manual Update never read and append the same profile tab at once (which would duplicate rows).
/// </summary>
public sealed class JobPipelineLocks
{
    private readonly ConcurrentDictionary<Guid, SemaphoreSlim> _locks = new();

    public async Task<IDisposable> AcquireAsync(Guid userId, CancellationToken cancellationToken)
    {
        var gate = _locks.GetOrAdd(userId, _ => new SemaphoreSlim(1, 1));
        await gate.WaitAsync(cancellationToken);
        return new Releaser(gate);
    }

    /// <summary>Waits at most <paramref name="timeout"/>; null when another sheet operation still holds the gate.</summary>
    public async Task<IDisposable?> TryAcquireAsync(Guid userId, TimeSpan timeout, CancellationToken cancellationToken)
    {
        var gate = _locks.GetOrAdd(userId, _ => new SemaphoreSlim(1, 1));
        return await gate.WaitAsync(timeout, cancellationToken) ? new Releaser(gate) : null;
    }

    private sealed class Releaser(SemaphoreSlim gate) : IDisposable
    {
        private int _released;

        public void Dispose()
        {
            if (Interlocked.Exchange(ref _released, 1) == 0)
            {
                gate.Release();
            }
        }
    }
}
