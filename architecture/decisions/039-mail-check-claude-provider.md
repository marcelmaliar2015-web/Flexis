# Mail Check Claude provider

## Context

Mail Check classified mail only with OpenAI (`OpenAiClient`, hard-coded to `api.openai.com`). People with a Claude (Anthropic) API key could not use Mail Check.

## Decision

- `mail_check_settings.Provider` (`OpenAi` or `Anthropic`) chooses the classifier. Each provider keeps its own protected key and model (`ApiKeyProtected`/`Model` for OpenAI, `AnthropicApiKeyProtected`/`AnthropicModel` for Claude), so switching back never loses a key. `HasApiKey`, `ActiveApiKeyProtected`, and `ActiveModel` resolve the active provider. Auto-check needs the active provider's key.
- `IMailClassifierGateway` (formerly `IOpenAiGateway`) has one implementation per provider; `MailCheckService` picks by `Provider`. OpenAI behavior is unchanged.
- `ClaudeClient` (`Flexis.Infrastructure.Claude`) uses the official `Anthropic` NuGet SDK. The classifier prompt is the system prompt and the mail is the user message. It asks for structured output (JSON schema with the twelve label slugs as an enum) and `effort: low`. A `400` steps down: drop effort, then drop the schema and parse JSON from text (at most three calls). On Opus 5.x, Sonnet 5.5, and Fable 5.x it sends the server-side refusal fallback (`fallbacks: "default"`, beta `server-side-fallback-2026-07-01`). A remaining refusal, empty reply, or API error raises `ValidationFailedException`, which the run already turns into the Need Action fallback.
- Keys are validated by prefix: Claude keys start with `sk-ant-`, and a Claude key pasted in the OpenAI field is rejected. Models are validated by prefix (`claude-` only for Claude).
- `GET /api/mail-check/models?provider=` lists models for either provider. Recommended Claude models: `claude-opus-5-5` (default), `claude-sonnet-5-5`, `claude-haiku-5-5`.
- `OpenAiTokenPricing` also holds Claude list rates. Claude usage counts input plus cache read and cache creation tokens as prompt tokens.

## Consequences

The Settings Mail Check tab shows an AI provider toggle with a key and model for the selected provider. Claude classify spend appears in Usage with the same charts. The default Claude model is the most accurate and costs more per message than Haiku; people choose the model.

## Related

- [019-mail-check.md](019-mail-check.md)
- [029-mail-check-openai-usage.md](029-mail-check-openai-usage.md)

Update: keys moved to named keys on Settings → API keys and are assigned to Mail Check there; see [041](041-named-ai-api-keys.md).
