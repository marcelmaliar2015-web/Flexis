# Resume generation: Generic method

## Context

Resume settings stored only a prompt, a style number (1–14), and an owner, and nothing produced resumes. Operators want to pick a generation method per profile, choose the AI model per profile, see the style before choosing it, and generate tailored PDF resumes for listings on the profile sheet, with the download link written back to the sheet.

## Decision

- **Methods.** `job_profile_resume_settings.Method` (`ResumeGenerationMethod`) selects how resumes are made. The first method is `Generic`: one prompt per profile plus a resume style. More methods can be added later without changing the run pipeline.
- **Model per profile.** `Provider` (nullable `AiProvider`) and `Model` (empty = default) are stored per profile. When nothing is saved, Flexis uses Claude if a Claude key is saved, else OpenAI, with the cost-effective default model (`claude-haiku-5-5` or `gpt-4.1-mini`; `AiModelDefaults`). API keys are not duplicated: `AiKeyStore` reads the keys saved in Settings → Mail Check.
- **Prompt and JSON contract.** The profile prompt is the system prompt. The user message wraps the job description in `<job_description>` tags and asks for one JSON object in the ResumeForge shape (`meta`, `basics`, `experience`, `skills`, `education`, `certifications`, `languages`; see `ResumeJsonFormat`). Providers that support it get the JSON schema as structured output; on a `400` the request is retried without it. `ResumePayloadParser` is lenient (first balanced object, case-insensitive names, location as string or object). `IAiJsonGateway` has one implementation per provider (`ClaudeClient`, `OpenAiClient`).
- **Rendering.** `QuestResumePdfRenderer` (QuestPDF, Community licence) renders 12 styles (`ResumeStyles`, ids 1–12, modelled on the ResumeForge Default and A–K templates). Fonts (Liberation Sans/Serif, DejaVu Sans) ship as embedded resources with their licences so output does not depend on server fonts. Section headings are kept with their first block so a heading never ends a page alone. Stored styles above 12 were reset to the default by the migration.
- **Style preview.** `GET /api/job-application/resume/styles/{id}/preview` returns page 1 of a fictional sample resume (`ResumeSample`) as PNG, cached in memory per style. It is anonymous so a plain `img` tag can load it; it contains no user data.
- **Runs.** `POST .../profiles/{id}/generate` takes the ticked listings (row number + listing key, at most 200). The service re-reads the sheet and matches by listing key, then queues a run in the in-memory `JobResumeRunRegistry` (singleton, one active run per profile, finished runs kept 30 minutes). `JobResumeGenerationWorker` (hosted service) runs at most two runs at once, items one by one. A run survives page changes because it lives on the server; the UI polls `GET .../runs` (fast while running) and shows spinners on the Operations tab and the Job Application nav item (ADR 037 pattern). Runs can be cancelled. A server restart drops queued and running runs; finished items are already saved.
- **Per listing.** Call the model, parse, render the PDF, upload to `Flexis/Resumes/<profile title>/First_Last_Company_Position.pdf`, share it as "anyone with the link can view" (not discoverable), re-find the row by listing key and write the link to the Download column (E), then trash the previous resume file for that listing. If sharing fails the file is kept and the warning is recorded. Each attempt is stored in `job_resume_generations` (status, Drive file, URL, error, tokens, estimated cost).
- **Status.** `GET .../profiles/{id}/listings` returns the main-tab listings (company, position, link, JD preview) with a status: generated (Download cell has a URL), failed (last attempt failed), queued, running, or none. Operations rows expand to show this list with checkboxes and a Generate button per row.
- **Profile creation** no longer asks for resume settings; they are set on the Resume generation tab.

## Consequences

Generated resumes are public to anyone who has the link. Generation spends the user's own AI key; token use and estimated cost are stored per attempt. Run progress is in memory, so a restart mid-run stops it and the remaining listings show as not generated.

## Related

- [024-resume-generation-job-master.md](024-resume-generation-job-master.md)
- [011-google-drive-folder-layout.md](011-google-drive-folder-layout.md)
- [037-background-runs-survive-navigation.md](037-background-runs-survive-navigation.md)
- [039-mail-check-claude-provider.md](039-mail-check-claude-provider.md)

Update: the key per profile is assigned on Settings → API keys with no automatic fallback; see [041](041-named-ai-api-keys.md).

Update: a prompt containing `{${JD}$}` is a complete template. Flexis replaces `{${JD}$}` (and optional `{${COMPANY}$}`, `{${POSITION}$}`, `{${LINK}$}`) with the listing values and sends the filled prompt as the user message with a one-line system prompt, no added instructions, and no output schema. The lenient parser reads the reply (fences, nulls, and extra fields such as `code`, `meta.validation`, `coverletter` are fine). Prompts without the placeholder keep the wrapper and schema described above.

Update: every attempt saves the exact request (system prompt and prompt) and the raw AI reply in `job_resume_generation_prompts` (one row per generation, flagged by `job_resume_generations.HasPrompt`), also on failure so a bad reply can be inspected. After a successful upload the same content is saved as a private `<resume name>_prompt.txt` next to the PDF (not shared); regenerating trashes the previous PDF and prompt file. The pipeline listing shows a Prompt button that opens `GET .../profiles/{id}/listings/content?listingKey=`.

Update: the output limit per resume is 32,000 tokens (was 16,000) and the AI request timeout 10 minutes. Thinking models count thinking against that limit; a long rule-heavy prompt used about 12,000 thinking tokens for a 3,000-token resume on Claude Haiku 5.5.

Update: the sheet's Download cell gets a direct-download link (`https://drive.google.com/uc?export=download&id=<fileId>`) so clicking it saves the PDF instead of opening the Drive viewer; the app keeps the viewer link. Rows written before this change keep the viewer link until regenerated. Separators in the PDF styles use a plain hyphen (" - ") instead of an em dash; date ranges keep the en dash.

Update: `{${JD}$}` is now replaced with a labelled block, not the bare job description:

```
Company: <company>
Position: <position>

Job description:
<JD>
```

Missing values show as `(not given)`. `{${COMPANY}$}`, `{${POSITION}$}`, and `{${LINK}$}` still insert the bare value. This applies to Generic template prompts and to both Two step prompts ([042](042-resume-generation-two-step.md)).

Update: each run item reports live steps (`steps`: `key`, `label`, `state` pending/running/done/failed/skipped, `startedAt`, `finishedAt`, `detail`) plus its own `startedAt`/`finishedAt`. Generic: AI writes the resume, rendering the PDF, uploading to Drive, writing the link to the sheet, saving the prompt and reply. Two step replaces the first with step 1 (career), reading the career, and step 2 (resume). The AI step ends only once its reply reads as a resume, so a bad reply fails on that step. The listings panel shows the current listing's steps with elapsed times while a run is active; each row shows its current step and a Steps button. Steps are in memory with the run (kept 30 minutes after it finishes, lost on API restart).
