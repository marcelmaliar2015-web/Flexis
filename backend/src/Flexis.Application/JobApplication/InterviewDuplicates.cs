namespace Flexis.Application.JobApplication;

/// <summary>
/// When two interviews (or mail suggestions) are the same one: same application (same sheet row, or the same
/// company with a similar or unknown job title) at the same time slot (within two hours, or either time unknown).
/// Different times for the same role are separate rounds, except where a newer mail reschedules a pending one.
/// </summary>
public static class InterviewDuplicates
{
    public static readonly TimeSpan SlotTolerance = TimeSpan.FromHours(2);

    private const double SimilarTitle = 0.5;

    public static bool SameRole(
        Guid profileA, string keyA, string companyA, string positionA,
        Guid? profileB, string keyB, string companyB, string positionB)
    {
        if (keyA.Length > 0 && keyB.Length > 0 && profileB == profileA)
        {
            if (keyA == keyB)
            {
                return true;
            }
        }

        if (ApplicationCompanyMatcher.Compare(companyA, companyB) == CompanyMatchKind.None)
        {
            return false;
        }

        if (positionA.Trim().Length == 0 || positionB.Trim().Length == 0)
        {
            return true;
        }

        return string.Equals(positionA.Trim(), positionB.Trim(), StringComparison.OrdinalIgnoreCase)
            || ApplicationCompanyMatcher.TitleSimilarity(positionA, positionB) >= SimilarTitle;
    }

    public static bool SameSlot(DateTimeOffset? a, DateTimeOffset? b) =>
        a is null || b is null || (a.Value - b.Value).Duration() <= SlotTolerance;

    public static string Pick(string kept, string other) => kept.Trim().Length > 0 ? kept : other;
}
