namespace Flexis.Application.Resume;

/// <summary>Fictional resume used to preview styles. Not a real person.</summary>
public static class ResumeSample
{
    public static ResumeDocument Sample { get; } = new(
        new ResumeMeta("Northwind Labs", "Senior Software Engineer"),
        new ResumeBasics(
            "Alex Morgan",
            "Senior Software Engineer",
            "alex.morgan@example.com",
            "+1 (555) 010-2468",
            "https://www.linkedin.com/in/alex-morgan-example",
            "Austin, TX",
            "Senior software engineer with 10 years of experience building scalable backend platforms and data-intensive "
            + "products. Proven record designing reliable APIs, event-driven systems, and cloud infrastructure. Comfortable "
            + "leading cross-functional initiatives, mentoring engineers, and turning business requirements into "
            + "production-ready systems."),
        [
            new ResumeExperience(
                "Brightline Analytics",
                "Senior Software Engineer",
                "Austin, TX",
                "2022-03",
                "Present",
                true,
                [
                    "Led the redesign of the order processing platform in Go and PostgreSQL, cutting p95 API latency by 32%.",
                    "Introduced event-driven workflows with Kafka, decoupling billing from fulfillment and raising throughput by 40%.",
                    "Mentored five engineers on testing and code review practices, raising service test coverage from 58% to 84%.",
                    "Built observability with OpenTelemetry and Grafana, reducing mean time to resolution by 27%.",
                    "Partnered with product managers to scope quarterly roadmaps and break work into shippable milestones.",
                    "Automated infrastructure with Terraform on AWS, shortening new environment setup from days to hours."
                ]),
            new ResumeExperience(
                "Cobalt Systems",
                "Software Engineer II",
                "Denver, CO",
                "2018-06",
                "2022-02",
                false,
                [
                    "Developed REST and gRPC services in Java and Spring Boot handling over 2M requests per day at 99.95% uptime.",
                    "Migrated batch reporting to streaming pipelines, delivering dashboards in minutes instead of overnight.",
                    "Optimized PostgreSQL schemas and queries, lowering reporting costs by 22%.",
                    "Shipped a TypeScript and React admin console used by 300 support agents.",
                    "Hardened authentication with OAuth 2.0 and rate limiting across public APIs."
                ]),
            new ResumeExperience(
                "Lumen Retail",
                "Software Engineer",
                "Denver, CO",
                "2015-07",
                "2018-05",
                false,
                [
                    "Built inventory and pricing services in Python and Django for 120 stores.",
                    "Introduced CI pipelines and automated integration tests, cutting release regressions by 35%.",
                    "Wrote data migration tooling that moved 40M records with zero downtime.",
                    "Worked with QA and operations to define release checklists and on-call runbooks.",
                    "Improved page load times by 30% through caching and query tuning."
                ])
        ],
        [
            new ResumeSkillGroup("Languages", ["Go", "Java", "Python", "TypeScript", "SQL"]),
            new ResumeSkillGroup("Backend", ["REST", "gRPC", "Spring Boot", "Django", "Microservices", "Event-driven architecture"]),
            new ResumeSkillGroup("Data", ["PostgreSQL", "Redis", "Kafka", "Elasticsearch"]),
            new ResumeSkillGroup("Cloud and DevOps", ["AWS", "Docker", "Kubernetes", "Terraform", "GitHub Actions"])
        ],
        [new ResumeEducation("University of Texas at Austin", "Bachelor of Science", "Computer Science", "2011-08", "2015-05")],
        [new ResumeCertification("AWS Certified Solutions Architect – Associate", "Amazon Web Services", "2021-09")],
        [new ResumeLanguage("English", "Native"), new ResumeLanguage("Spanish", "Professional")]);
}
