using System.Reflection;
using Flexis.Application.MailCheck;
using Xunit;

namespace Flexis.Tests;

public sealed class MailIdResolverTests
{
    private static readonly Guid Mailbox = Guid.NewGuid();

    /// <summary>A mailbox that holds some ids and finds moved mail by subject.</summary>
    public class FakeMailbox : DispatchProxy
    {
        public HashSet<string> Ids { get; } = [];
        public Dictionary<string, string> BySubject { get; } = [];
        public List<string> Searches { get; } = [];

        protected override object? Invoke(MethodInfo? method, object?[]? args)
        {
            switch (method!.Name)
            {
                case nameof(IMailMailbox.GetStateAsync):
                    var id = (string)args![1]!;
                    return Ids.Contains(id)
                        ? Task.FromResult(new MailMessageState(id, false, true, false, []))
                        : Task.FromException<MailMessageState>(new InvalidOperationException("ErrorItemNotFound"));
                case nameof(IMailMailbox.FindMovedMessageIdAsync):
                    var subject = (string)args![1]!;
                    Searches.Add(subject);
                    return Task.FromResult(BySubject.GetValueOrDefault(subject));
                default:
                    throw new NotSupportedException(method.Name);
            }
        }
    }

    private sealed class FakeTrail(MailIdHint? hint) : IMailIdTrail
    {
        public List<(string Old, string New)> Repointed { get; } = [];

        public Task<MailIdHint?> FindAsync(Guid mailboxId, string staleId, CancellationToken cancellationToken) => Task.FromResult(hint);

        public Task RepointAsync(Guid mailboxId, string oldId, string newId, CancellationToken cancellationToken)
        {
            Repointed.Add((oldId, newId));
            return Task.CompletedTask;
        }
    }

    private static (IMailMailbox Mailbox, FakeMailbox Fake) Mailboxes()
    {
        var mailbox = DispatchProxy.Create<IMailMailbox, FakeMailbox>();
        return (mailbox, (FakeMailbox)(object)mailbox);
    }

    [Fact]
    public async Task An_id_only_a_notification_remembers_resolves_to_mail_checks_current_id()
    {
        var (mailbox, fake) = Mailboxes();
        fake.Ids.Add("new");
        var trail = new FakeTrail(new MailIdHint("Thank you for your application", "x@y.z", DateTimeOffset.UtcNow, "new"));

        var found = await MailIdResolver.FindCurrentIdAsync(mailbox, "t", trail, Mailbox, "old", null, CancellationToken.None);

        Assert.Equal("new", found);
        Assert.Empty(fake.Searches);
        Assert.Equal([("old", "new")], trail.Repointed);
    }

    [Fact]
    public async Task When_the_known_id_moved_again_the_mailbox_is_searched_by_subject()
    {
        var (mailbox, fake) = Mailboxes();
        fake.BySubject["Thank you for your application"] = "newest";
        var trail = new FakeTrail(new MailIdHint("Thank you for your application", "", null, "new"));

        var found = await MailIdResolver.FindCurrentIdAsync(mailbox, "t", trail, Mailbox, "old", null, CancellationToken.None);

        Assert.Equal("newest", found);
        Assert.Equal([("old", "newest")], trail.Repointed);
    }

    [Fact]
    public async Task A_mail_nothing_remembers_is_reported_gone()
    {
        var (mailbox, _) = Mailboxes();
        var trail = new FakeTrail(null);

        var found = await MailIdResolver.FindCurrentIdAsync(mailbox, "t", trail, Mailbox, "old", null, CancellationToken.None);

        Assert.Null(found);
        Assert.Empty(trail.Repointed);
    }
}
