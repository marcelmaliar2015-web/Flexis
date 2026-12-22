using System.Globalization;
using Flexis.Application.Resume;
using QuestPDF.Fluent;
using QuestPDF.Helpers;
using QuestPDF.Infrastructure;

namespace Flexis.Infrastructure.Resume;

/// <summary>
/// Renders <see cref="ResumeDocument"/> to a text-based (ATS-readable) PDF with QuestPDF.
/// One layout engine; each style is a <see cref="ResumeStylePreset"/>. Stateless and thread-safe.
/// </summary>
internal sealed class QuestResumePdfRenderer : IResumePdfRenderer
{
    // Liberation fonts are metric-compatible with Arial / Times; DejaVu covers symbols (✓ ◆ ✦ ▸ ◇ →).
    private static readonly string[] SansFonts = ["Liberation Sans", "DejaVu Sans"];
    private static readonly string[] SerifFonts = ["Liberation Serif", "DejaVu Sans"];
    private static readonly string[] SymbolFonts = ["DejaVu Sans", "Liberation Sans"];

    private const int MaxContactLineChars = 115;

    static QuestResumePdfRenderer()
    {
        QuestPDF.Settings.License = LicenseType.Community;

        // Never fail a resume over a font: fall back to the next registered family instead.
        QuestPDF.Settings.ThrowOnMissingFontFamilies = false;

        // Fonts ship inside this assembly so output does not depend on the server's installed fonts.
        var assembly = typeof(QuestResumePdfRenderer).Assembly;
        foreach (var resource in assembly.GetManifestResourceNames()
                     .Where(item => item.StartsWith("Flexis.Resume.Fonts.", StringComparison.Ordinal)))
        {
            using var stream = assembly.GetManifestResourceStream(resource);
            if (stream is not null)
            {
                QuestPDF.Drawing.FontManager.RegisterFontFromStream(stream);
            }
        }
    }

    public byte[] Render(ResumeDocument document, int styleId)
    {
        return BuildDocument(document, styleId).GeneratePdf();
    }

    public byte[] RenderPreviewPng(ResumeDocument document, int styleId)
    {
        var settings = new ImageGenerationSettings
        {
            ImageFormat = ImageFormat.Png,
            RasterDpi = PreviewDpi
        };
        return BuildDocument(document, styleId).GenerateImages(settings).First();
    }

    private const int PreviewDpi = 110;

    private static IDocument BuildDocument(ResumeDocument document, int styleId)
    {
        ArgumentNullException.ThrowIfNull(document);
        var preset = ResumeStylePresets.Get(styleId);
        var name = Clean(document.Basics.FullName);

        return Document
            .Create(container => container.Page(page =>
            {
                page.Size(PageSizes.Letter);
                page.Margin(0.6f, Unit.Inch);
                page.PageColor(Colors.White);
                page.DefaultTextStyle(style => style
                    .FontFamily(preset.Serif ? SerifFonts : SansFonts)
                    .FontSize(preset.BodySize)
                    .LineHeight(preset.LineHeight)
                    .FontColor(preset.TextColor));
                page.Content().Column(column =>
                {
                    ComposeHeader(column, document.Basics, preset);
                    foreach (var section in preset.Order)
                    {
                        ComposeSection(column, section, document, preset);
                    }
                });
            }))
            .WithMetadata(new DocumentMetadata
            {
                Title = name.Length > 0 ? $"{name} Resume" : "Resume",
                Author = name,
                Creator = "Flexis",
                Producer = "Flexis"
            });
    }

    // ---------------------------------------------------------------- header

    private static void ComposeHeader(ColumnDescriptor column, ResumeBasics basics, ResumeStylePreset preset)
    {
        var name = Clean(basics.FullName);
        if (preset.NameUpper)
        {
            name = name.ToUpperInvariant();
        }

        var headline = Clean(basics.Headline);
        var contactParts = ContactParts(basics, preset);

        if (preset.BannerBackground is { } banner)
        {
            column.Item().Background(banner).PaddingHorizontal(14).PaddingVertical(12).Column(inner =>
            {
                NameText(inner, name, preset);
                HeadlineText(inner, headline, preset);
                foreach (var line in SplitContact(contactParts, preset.ContactSeparator))
                {
                    inner.Item().PaddingTop(2).Text(line).FontSize(preset.BodySize - 0.5f).FontColor(Colors.White);
                }
            });
            column.Item().Height(12);
            return;
        }

        if (preset.HeaderBackground is { } headerBackground)
        {
            column.Item().Background(headerBackground).Row(row =>
            {
                if (preset.HeaderLeftBar is { } bar)
                {
                    row.ConstantItem(5).Background(bar);
                }

                row.RelativeItem().PaddingHorizontal(10).PaddingVertical(8).Row(inner =>
                {
                    inner.RelativeItem().Column(left =>
                    {
                        NameText(left, name, preset);
                        HeadlineText(left, headline, preset);
                    });
                    if (preset.Contact == ContactLayout.RightColumn && contactParts.Count > 0)
                    {
                        inner.AutoItem().AlignMiddle().Column(right =>
                        {
                            foreach (var line in RightColumnLines(contactParts))
                            {
                                right.Item().AlignRight().Text(line).FontSize(preset.BodySize - 1.5f).FontColor(preset.MutedColor);
                            }
                        });
                    }
                });
            });
            column.Item().Height(10);
            return;
        }

        if (preset.TopRuleColor is { } topRule)
        {
            column.Item().LineHorizontal(2.5f).LineColor(topRule);
            column.Item().Height(10);
        }

        NameText(column, name, preset);
        HeadlineText(column, headline, preset);

        if (preset.Contact == ContactLayout.LabeledBlock)
        {
            ComposeLabeledContact(column, basics, preset);
        }
        else if (contactParts.Count > 0)
        {
            var lines = SplitContact(contactParts, preset.ContactSeparator);
            var box = column.Item().PaddingTop(4);
            if (preset.ContactBackground is { } background)
            {
                box = box.Background(background);
                if (preset.ContactBorder is { } border)
                {
                    box = box.Border(0.75f).BorderColor(border);
                }

                box = box.PaddingHorizontal(6).PaddingVertical(3);
            }

            box.Column(inner =>
            {
                foreach (var line in lines)
                {
                    var text = inner.Item().Text(line).FontSize(preset.BodySize - 0.5f).FontColor(preset.MutedColor);
                    if (preset.NameCentered || preset.ContactBackground is not null && preset.LocationFirstInContact)
                    {
                        text.AlignCenter();
                    }
                }
            });
        }

        if (preset.RuleAfterHeaderColor is { } rule)
        {
            column.Item().PaddingTop(8).LineHorizontal(preset.RuleAfterHeaderWidth).LineColor(rule);
        }

        column.Item().Height(4);
    }

    private static void NameText(ColumnDescriptor column, string name, ResumeStylePreset preset)
    {
        if (name.Length == 0)
        {
            return;
        }

        var text = column.Item().Text(name)
            .FontSize(preset.NameSize)
            .Bold()
            .LineHeight(1.1f)
            .FontColor(preset.NameColor)
            .FontFamily(preset.NameSerif ? SerifFonts : preset.Serif ? SerifFonts : SansFonts);
        if (preset.NameCentered)
        {
            text.AlignCenter();
        }
    }

    private static void HeadlineText(ColumnDescriptor column, string headline, ResumeStylePreset preset)
    {
        if (headline.Length == 0)
        {
            return;
        }

        var value = preset.HeadlineSmallCaps ? headline.ToUpperInvariant() : headline;
        var size = preset.HeadlineSmallCaps ? preset.BodySize - 0.5f : preset.BodySize + 0.5f;
        var span = column.Item().PaddingTop(2).Text(value)
            .FontSize(size)
            .FontColor(preset.HeadlineColor ?? preset.TextColor);
        if (preset.HeadlineSmallCaps)
        {
            span.LetterSpacing(0.04f);
        }

        if (preset.HeadlineBold)
        {
            span.Bold();
        }

        if (preset.HeadlineItalic)
        {
            span.Italic();
        }

        if (preset.NameCentered)
        {
            span.AlignCenter();
        }
    }

    private static void ComposeLabeledContact(ColumnDescriptor column, ResumeBasics basics, ResumeStylePreset preset)
    {
        var rows = new List<(string Label, string Value)>
        {
            ("Email", Clean(basics.Email)),
            ("Phone", Clean(basics.Phone)),
            ("Location", Clean(basics.Location)),
            ("LinkedIn", Clean(basics.Linkedin))
        };
        rows.RemoveAll(row => row.Value.Length == 0);
        if (rows.Count == 0)
        {
            return;
        }

        var accent = preset.HeadingGlyphColor ?? preset.HeadingColor;
        column.Item().PaddingTop(4).Background("#FBEDEA").PaddingHorizontal(3).PaddingVertical(1)
            .Text("CONTACT").FontSize(preset.BodySize - 1.5f).Bold().FontColor(accent);
        foreach (var (label, value) in rows)
        {
            column.Item().PaddingTop(1).Text(text =>
            {
                text.Span(label + "  ").Bold().FontColor(accent).FontSize(preset.BodySize - 0.5f);
                text.Span(value).FontSize(preset.BodySize - 0.5f);
            });
        }
    }

    // ---------------------------------------------------------------- sections

    private static void ComposeSection(
        ColumnDescriptor column,
        ResumeSection section,
        ResumeDocument document,
        ResumeStylePreset preset)
    {
        if (section == ResumeSection.Experience)
        {
            ComposeExperience(column, document.Experience, preset);
            return;
        }

        // Short sections move to the next page as a whole instead of leaving their heading alone at the bottom.
        // A section taller than a page still breaks normally.
        column.Item().PreventPageBreak().Column(block =>
        {
            switch (section)
            {
                case ResumeSection.Summary:
                    ComposeSummary(block, Clean(document.Basics.Summary), preset);
                    break;
                case ResumeSection.Skills:
                    ComposeSkills(block, document.Skills, preset);
                    break;
                case ResumeSection.Education:
                    ComposeEducation(block, document.Education, preset);
                    break;
                case ResumeSection.Certifications:
                    ComposeCertifications(block, document.Certifications, preset);
                    break;
                case ResumeSection.Languages:
                    ComposeLanguages(block, document.Languages, preset);
                    break;
            }
        });
    }

    private static void Heading(ColumnDescriptor column, string title, ResumeStylePreset preset)
    {
        var text = preset.HeadingCase == HeadingCase.Upper ? title.ToUpperInvariant() : title;
        IContainer container = column.Item().PaddingTop(12).PaddingBottom(5);
        if (preset.HeadingRuleColor is { } rule)
        {
            container = container.BorderBottom(preset.HeadingRuleWidth).BorderColor(rule).PaddingBottom(2);
        }

        if (preset.HeadingBackground is { } background)
        {
            container = container.Background(background);
        }

        container.Row(row =>
        {
            if (preset.HeadingLeftBar is { } bar)
            {
                row.ConstantItem(4).Background(bar);
                row.ConstantItem(6);
            }
            else if (preset.HeadingBackground is not null)
            {
                row.ConstantItem(5);
            }

            row.RelativeItem().PaddingVertical(preset.HeadingBackground is null ? 0 : 2).Text(span =>
            {
                if (preset.HeadingGlyph is { } glyph)
                {
                    span.Span(glyph + "  ")
                        .FontFamily(SymbolFonts)
                        .FontSize(preset.HeadingSize - 2)
                        .FontColor(preset.HeadingGlyphColor ?? preset.HeadingColor);
                }

                span.Span(text)
                    .Bold()
                    .FontSize(preset.HeadingSize)
                    .FontColor(preset.HeadingColor)
                    .LetterSpacing(preset.HeadingCase == HeadingCase.Upper ? 0.02f : 0f);
            });
        });
    }

    private static void ComposeSummary(ColumnDescriptor column, string summary, ResumeStylePreset preset)
    {
        if (summary.Length == 0)
        {
            return;
        }

        if (preset.SummaryHeading is { } heading)
        {
            Heading(column, heading, preset);
        }
        else
        {
            column.Item().Height(8);
        }

        IContainer container = column.Item();
        if (preset.SummaryBackground is { } background)
        {
            container = container.Background(background).PaddingHorizontal(12).PaddingVertical(8);
        }

        if (preset.SummaryLeftBar is { } bar)
        {
            container.Row(row =>
            {
                row.ConstantItem(2.5f).Background(bar);
                row.ConstantItem(8);
                row.RelativeItem().Element(inner => Paragraph(inner, summary, preset));
            });
            return;
        }

        Paragraph(container, summary, preset);
    }

    private static void ComposeSkills(ColumnDescriptor column, IReadOnlyList<ResumeSkillGroup> skills, ResumeStylePreset preset)
    {
        var groups = skills
            .Select(group => (Category: Clean(group.Category), Items: CleanList(group.Items)))
            .Where(group => group.Items.Count > 0 || group.Category.Length > 0)
            .ToList();
        if (groups.Count == 0)
        {
            return;
        }

        Heading(column, preset.SkillsHeading, preset);
        foreach (var (category, items) in groups)
        {
            column.Item().PaddingBottom(2).Text(span =>
            {
                if (preset.Justify)
                {
                    span.Justify();
                }

                if (category.Length > 0)
                {
                    var label = preset.SkillCategoryUpper ? category.ToUpperInvariant() : category;
                    var categorySpan = span.Span(label + preset.SkillCategorySeparator).Bold();
                    if (preset.SkillCategorySmall)
                    {
                        categorySpan.FontSize(preset.BodySize - 1.5f).LetterSpacing(0.02f);
                    }

                    if (preset.SkillCategoryColor is { } color)
                    {
                        categorySpan.FontColor(color);
                    }
                }

                span.Span(string.Join(", ", items));
            });
        }
    }

    private static void ComposeExperience(ColumnDescriptor column, IReadOnlyList<ResumeExperience> experience, ResumeStylePreset preset)
    {
        var jobs = experience
            .Where(job => Clean(job.Company).Length > 0 || Clean(job.Position).Length > 0 || CleanList(job.Highlights).Count > 0)
            .ToList();
        if (jobs.Count == 0)
        {
            return;
        }

        for (var index = 0; index < jobs.Count; index++)
        {
            var job = jobs[index];
            if (index > 0)
            {
                if (preset.JobDividerColor is { } divider)
                {
                    column.Item().PaddingVertical(7).LineHorizontal(0.75f).LineColor(divider);
                }
                else
                {
                    column.Item().Height(8);
                }
            }

            var highlights = CleanList(job.Highlights);
            // Keep the job header with its first two bullets so a header never ends a page.
            var lead = highlights.Take(2).ToList();
            var first = index == 0;
            column.Item().PreventPageBreak().Column(block =>
            {
                if (first)
                {
                    // The section heading travels with the first job so it never ends a page alone.
                    Heading(block, preset.ExperienceHeading, preset);
                }

                ComposeJobHeader(block, job, preset);
                foreach (var highlight in lead)
                {
                    Bullet(block, highlight, preset);
                }
            });
            foreach (var highlight in highlights.Skip(2))
            {
                Bullet(column, highlight, preset);
            }
        }
    }

    private static void ComposeJobHeader(ColumnDescriptor column, ResumeExperience job, ResumeStylePreset preset)
    {
        var position = Clean(job.Position);
        var company = Clean(job.Company);
        var location = Clean(job.Location);
        var dates = DateRange(job.StartDate, job.EndDate, job.IsCurrent, preset);

        switch (preset.ExperienceLayout)
        {
            case ExperienceLayout.CompanyFirst:
            {
                var top = string.Join(" | ", new[] { company, location }.Where(part => part.Length > 0));
                if (top.Length > 0)
                {
                    column.Item().Text(top).Bold().FontColor(preset.CompanyColor ?? preset.TextColor);
                }

                var second = string.Join(" | ", new[] { position, dates }.Where(part => part.Length > 0));
                if (second.Length > 0)
                {
                    column.Item().PaddingBottom(2).Text(second).Italic().FontColor(preset.DatesColor ?? preset.MutedColor);
                }

                return;
            }

            case ExperienceLayout.PositionThenCompanyLine:
            {
                column.Item().Row(row =>
                {
                    row.RelativeItem().Text(position).Bold();
                    if (dates.Length > 0)
                    {
                        row.AutoItem().PaddingLeft(10).Element(cell => DatesText(cell, dates, preset));
                    }
                });
                if (company.Length > 0 || location.Length > 0)
                {
                    column.Item().PaddingBottom(5).Text(span =>
                    {
                        if (company.Length > 0)
                        {
                            var companySpan = span.Span(company).FontSize(preset.BodySize - 0.5f);
                            if (preset.CompanyBold)
                            {
                                companySpan.Bold();
                            }

                            if (preset.CompanyColor is { } color)
                            {
                                companySpan.FontColor(color);
                            }
                        }

                        if (location.Length > 0 && preset.ShowExperienceLocation)
                        {
                            span.Span((company.Length > 0 ? "  •  " : string.Empty) + location)
                                .FontSize(preset.BodySize - 0.5f)
                                .FontColor(preset.MutedColor);
                        }
                    });
                }

                return;
            }

            default:
            {
                void Title(TextDescriptor span)
                {
                    if (position.Length > 0)
                    {
                        span.Span(position).Bold();
                    }

                    if (company.Length > 0)
                    {
                        if (position.Length > 0)
                        {
                            span.Span(preset.TitleSeparator).FontColor(preset.MutedColor);
                        }

                        var companySpan = span.Span(company);
                        if (preset.CompanyBold)
                        {
                            companySpan.Bold();
                        }

                        if (preset.CompanyColor is { } color)
                        {
                            companySpan.FontColor(color);
                        }
                    }

                    if (location.Length > 0 && preset.ShowExperienceLocation)
                    {
                        span.Span("  •  " + location).FontColor(preset.MutedColor);
                    }
                }

                if (preset.DatesRight)
                {
                    column.Item().PaddingBottom(1).Row(row =>
                    {
                        row.RelativeItem().Text(Title);
                        if (dates.Length > 0)
                        {
                            row.AutoItem().PaddingLeft(10).Element(cell => DatesText(cell, dates, preset));
                        }
                    });
                    return;
                }

                column.Item().Text(Title);
                if (dates.Length > 0)
                {
                    column.Item().PaddingBottom(2).Text(span =>
                    {
                        if (preset.DatesLabel is { } label)
                        {
                            span.Span(label + "  ")
                                .Bold()
                                .FontSize(preset.BodySize - 2)
                                .LetterSpacing(0.03f)
                                .FontColor(preset.DatesLabelColor ?? preset.MutedColor);
                        }

                        var dateSpan = span.Span(dates)
                            .FontSize(preset.BodySize - 0.5f)
                            .FontColor(preset.DatesColor ?? preset.MutedColor);
                        if (preset.DatesItalic)
                        {
                            dateSpan.Italic();
                        }
                    });
                }

                return;
            }
        }
    }

    private static void DatesText(IContainer container, string dates, ResumeStylePreset preset)
    {
        var text = container.AlignRight().Text(dates).FontSize(preset.BodySize - 0.5f)
            .FontColor(preset.DatesColor ?? preset.TextColor);
        if (preset.DatesItalic)
        {
            text.Italic();
        }

        if (preset.DatesBold)
        {
            text.Bold();
        }
    }

    private static void Bullet(ColumnDescriptor column, string text, ResumeStylePreset preset)
    {
        if (preset.BulletGlyph is not { } glyph)
        {
            // Hanging indent without a glyph (Style K).
            column.Item().PaddingLeft(10).PaddingBottom(2).Element(cell => Paragraph(cell, text, preset));
            return;
        }

        column.Item().PaddingLeft(4).PaddingBottom(1.5f).Row(row =>
        {
            row.ConstantItem(13).PaddingTop(preset.BulletSize < preset.BodySize ? 2.5f : 0).Text(glyph)
                .FontFamily(SymbolFonts)
                .FontSize(preset.BulletSize)
                .FontColor(preset.BulletColor ?? preset.TextColor);
            row.RelativeItem().Element(cell => Paragraph(cell, text, preset));
        });
    }

    private static void ComposeEducation(ColumnDescriptor column, IReadOnlyList<ResumeEducation> education, ResumeStylePreset preset)
    {
        var entries = education
            .Where(entry => Clean(entry.Institution).Length > 0 || Clean(entry.Degree).Length > 0)
            .ToList();
        if (entries.Count == 0)
        {
            return;
        }

        Heading(column, "Education", preset);
        foreach (var entry in entries)
        {
            var institution = Clean(entry.Institution);
            var degree = string.Join(", ", new[] { Clean(entry.Degree), Clean(entry.FieldOfStudy) }.Where(part => part.Length > 0));
            var dates = DateRange(entry.StartDate, entry.EndDate, false, preset with { SinceForCurrent = false });
            column.Item().PaddingBottom(4).PreventPageBreak().Column(block =>
            {
                block.Item().Row(row =>
                {
                    row.RelativeItem().Text(institution.Length > 0 ? institution : degree).Bold();
                    if (dates.Length > 0)
                    {
                        row.AutoItem().PaddingLeft(10).Element(cell => DatesText(cell, dates, preset));
                    }
                });
                if (institution.Length > 0 && degree.Length > 0)
                {
                    block.Item().Text(degree);
                }
            });
        }
    }

    private static void ComposeCertifications(ColumnDescriptor column, IReadOnlyList<ResumeCertification> certifications, ResumeStylePreset preset)
    {
        var entries = certifications.Where(entry => Clean(entry.Name).Length > 0).ToList();
        if (entries.Count == 0)
        {
            return;
        }

        Heading(column, "Certifications", preset);
        foreach (var entry in entries)
        {
            column.Item().PaddingBottom(2).Text(span =>
            {
                span.Span(Clean(entry.Name)).Bold();
                var issuer = Clean(entry.Issuer);
                if (issuer.Length > 0)
                {
                    span.Span(" - " + issuer);
                }

                var date = FormatDate(entry.Date, preset.DateFormat);
                if (date.Length > 0)
                {
                    span.Span(" - " + date).FontColor(preset.MutedColor);
                }
            });
        }
    }

    private static void ComposeLanguages(ColumnDescriptor column, IReadOnlyList<ResumeLanguage> languages, ResumeStylePreset preset)
    {
        var parts = languages
            .Select(entry =>
            {
                var language = Clean(entry.Language);
                var proficiency = Clean(entry.Proficiency);
                return language.Length > 0
                    ? proficiency.Length > 0 ? $"{language} ({proficiency})" : language
                    : proficiency;
            })
            .Where(part => part.Length > 0)
            .ToList();
        if (parts.Count == 0)
        {
            return;
        }

        Heading(column, "Languages", preset);
        column.Item().Text(string.Join(", ", parts));
    }

    private static void Paragraph(IContainer container, string text, ResumeStylePreset preset)
    {
        var descriptor = container.Text(text);
        if (preset.Justify)
        {
            descriptor.Justify();
        }
    }

    // ---------------------------------------------------------------- formatting

    private static List<string> ContactParts(ResumeBasics basics, ResumeStylePreset preset)
    {
        var location = preset.ContactIncludesLocation ? Clean(basics.Location) : string.Empty;
        var parts = new List<string>();
        if (preset.LocationFirstInContact && location.Length > 0)
        {
            parts.Add(location);
        }

        parts.Add(Clean(basics.Email));
        parts.Add(Clean(basics.Phone));
        if (!preset.LocationFirstInContact && location.Length > 0)
        {
            parts.Add(location);
        }

        parts.Add(Clean(basics.Linkedin));
        return parts.Where(part => part.Length > 0).ToList();
    }

    private static IReadOnlyList<string> SplitContact(IReadOnlyList<string> parts, string separator)
    {
        if (parts.Count == 0)
        {
            return [];
        }

        var single = string.Join(separator, parts);
        if (single.Length <= MaxContactLineChars || parts.Count < 2)
        {
            return [single];
        }

        var middle = (parts.Count + 1) / 2;
        return [string.Join(separator, parts.Take(middle)), string.Join(separator, parts.Skip(middle))];
    }

    private static IReadOnlyList<string> RightColumnLines(IReadOnlyList<string> parts)
    {
        if (parts.Count <= 2)
        {
            return [string.Join(" / ", parts)];
        }

        return [string.Join(" / ", parts.Take(parts.Count - 1)), parts[^1]];
    }

    internal static string DateRange(string start, string end, bool isCurrent, ResumeStylePreset preset)
    {
        var startText = FormatDate(start, preset.DateFormat);
        var endIsPresent = isCurrent || IsPresent(end);
        var endText = endIsPresent ? "Present" : FormatDate(end, preset.DateFormat);
        if (endIsPresent && preset.SinceForCurrent && startText.Length > 0)
        {
            return $"Since {startText}";
        }

        if (startText.Length > 0 && endText.Length > 0)
        {
            return startText + preset.DateConnector + endText;
        }

        return startText.Length > 0 ? startText : endText;
    }

    internal static string FormatDate(string? raw, DateFormat format)
    {
        var value = Clean(raw);
        if (value.Length == 0)
        {
            return string.Empty;
        }

        if (IsPresent(value))
        {
            return "Present";
        }

        var datePart = value.Length >= 10 && value[4] == '-' ? value[..10] : value;
        if (DateTime.TryParseExact(datePart, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var day))
        {
            return format == DateFormat.Iso ? day.ToString("yyyy-MM", CultureInfo.InvariantCulture) : day.ToString("MMM yyyy", CultureInfo.InvariantCulture);
        }

        if (DateTime.TryParseExact(value, "yyyy-MM", CultureInfo.InvariantCulture, DateTimeStyles.None, out var month))
        {
            return format == DateFormat.Iso ? month.ToString("yyyy-MM", CultureInfo.InvariantCulture) : month.ToString("MMM yyyy", CultureInfo.InvariantCulture);
        }

        return value;
    }

    private static bool IsPresent(string? value)
    {
        var lowered = Clean(value).ToLowerInvariant();
        return lowered is "present" or "current" or "now" or "today";
    }

    private static string Clean(string? value)
    {
        var trimmed = value?.Trim() ?? string.Empty;
        return trimmed.Equals("null", StringComparison.OrdinalIgnoreCase) || trimmed.Equals("none", StringComparison.OrdinalIgnoreCase)
            ? string.Empty
            : trimmed;
    }

    private static List<string> CleanList(IReadOnlyList<string>? values)
    {
        return (values ?? []).Select(Clean).Where(value => value.Length > 0).ToList();
    }
}
