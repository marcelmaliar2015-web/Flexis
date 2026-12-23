using Flexis.Application.Automation;
using Flexis.Application.JobApplication.Fetch;
using Xunit;

namespace Flexis.Tests;

public sealed class RunCancellationTests
{
    [Fact]
    public void Fetch_run_stops_only_for_its_owner()
    {
        var registry = new FetchRunRegistry();
        var owner = Guid.NewGuid();
        var feed = Guid.NewGuid();
        Assert.True(registry.TryQueue(owner, feed, "preview"));

        Assert.False(registry.Cancel(Guid.NewGuid(), feed));
        Assert.False(registry.Get(feed)!.StopRequested);

        Assert.True(registry.Cancel(owner, feed));
        Assert.True(registry.Get(feed)!.StopRequested);
        Assert.True(registry.Get(feed)!.ToDto().Stopping);

        registry.Complete(feed);
        Assert.Null(registry.Get(feed));
        Assert.False(registry.Cancel(owner, feed));
        Assert.True(registry.TryQueue(owner, feed, "manual"));
    }

    [Fact]
    public void Automation_run_stop_shows_as_stopping_until_finished()
    {
        var registry = new AutomationRunRegistry();
        var user = Guid.NewGuid();
        Assert.False(registry.Cancel(user));
        var run = registry.TryQueue(user, "manual", [new AutomationRunItem(Guid.NewGuid(), Guid.NewGuid(), "P", true)])!;

        Assert.True(registry.Cancel(user));
        Assert.True(run.StopRequested);
        Assert.True(run.ToDto().Stopping);

        registry.Complete(user);
        Assert.False(registry.Last(user)!.ToDto().Stopping);
    }
}
