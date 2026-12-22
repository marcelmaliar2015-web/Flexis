# Two step resume generation

## Context

The Generic method sends one prompt per listing. Operators wanted to split the work: first have the model pick and describe the candidate's career for the job, then write the resume from the job description and that career, with a separate prompt for each step.

## Decision

- **Method.** `ResumeGenerationMethod.TwoStep` (`1`, API slug `two-step`, shown as "Two step generation"). Chosen per profile on Job Application → Resume generation, next to Generic. The API key, model, resume style, PDF rendering, Drive upload, and Download cell are the same as Generic ([040](040-resume-generation-generic.md)).
- **Prompts.** `job_profile_resume_settings.CareerPrompt` (step 1) and `TwoStepResumePrompt` (step 2) are stored apart from the Generic `Prompt`, so switching methods keeps each method's prompts. The job-master Profile Management row shows the selected method's resume prompt.
- **Step 1.** `{${JD}$}` (and optional `{${COMPANY}$}`, `{${POSITION}$}`, `{${LINK}$}`) is filled in the step 1 prompt, which is sent as the user message. The system prompt (`CareerFormat.SystemPrompt`) pins the reply to `{"career": [{"company", "start_date", "end_date", "role", "description"}]}`, every field a string or null. No output schema is sent.
- **Reading the career.** `CareerFormat.Parse` is lenient: Markdown fences and text around the JSON are ignored, the root may be a bare array, nulls become empty, `end_data` is read as `end_date`, `position`/`title` as `role`, and a description given as a list becomes one bullet per line. An empty or missing list fails the item with a clear message.
- **Career text.** `CareerFormat.ToText` writes one labelled block per entry (`Career N`, `Company`, `Role`, `Dates` as `start - end` with `Present` when only a start is given, `Description`). This text replaces `{${Career}$}` (any case) in the step 2 prompt.
- **Step 2.** The career is filled first, then the listing placeholders, and the prompt is sent as is with the template system prompt and no schema, like a Generic template prompt. The reply is the same resume JSON, read by the same lenient parser.
- **Readiness.** A Two step profile is ready when both prompts are set, step 1 contains `{${JD}$}`, step 2 contains `{${Career}$}`, and a key is assigned. Otherwise the listings panel and Generate show the reason. The form flags a missing placeholder while typing; saving is not blocked so drafts can be kept.
- **Saved prompts.** `job_resume_generation_prompts` gains `CareerPrompt`, `CareerResponse`, and `CareerText` (empty for Generic). The step 1 reply is saved before parsing, so a reply that cannot be read can be inspected. The pipeline Prompt dialog shows Step 1 prompt, Step 1 reply, Career text, Step 2 prompt, Step 2 reply, and System prompt; the private Drive prompt file holds the same sections.
- **Usage.** Token counts and estimated cost on the generation are the sum of both requests; if step 2 fails, step 1's usage is still recorded. Each request has the same 32,000-token output limit and 10-minute timeout.

## Consequences

- Each resume costs two AI requests and takes about twice as long as Generic.
- The career format is fixed by Flexis; prompts that ask for another shape still need to return a `career` list (or a bare array) with those fields for step 2 to get a career.

Update: `{${JD}$}` in both prompts is filled with company, position, and job description on labelled lines; see the last update in [040](040-resume-generation-generic.md).
