# Named AI API keys and assignments

## Context

Claude and OpenAI keys were saved inside Mail Check settings (one slot per provider), and resume generation borrowed them from there. Operators wanted keys managed in one place, several keys per provider, and a clear choice of which key each feature uses, including a different key per resume profile. A key pasted in the wrong slot (a Claude key in the OpenAI field) failed only when OpenAI rejected it.

## Decision

- **Keys.** `ai_api_keys` (`AiApiKey`): `UserId`, `Name` (unique per user, case-insensitive check in the service), `Provider` (`AiProvider`), `KeyProtected` (AES-GCM, same protector as other secrets), timestamps. Managed on Settings → API keys: add, rename, replace the secret, delete, and Test (lists the key's models; a rejected key fails there).
- **Validation.** `AiKeySecrets.MismatchReason` checks the secret against its type: Claude keys must start with `sk-ant-` (both `sk-ant-api…` and `sk-ant-usr…` keys are accepted by the API); any `sk-ant-` value is refused as OpenAI. Whether a key works is checked with Test, not by prefix. Saving refuses a mismatch; keys saved before the check show a "Wrong key" status and features using them fail with a message naming the key. Secrets are never returned; the list shows a masked hint (`sk-ant-api…x7Qa`).
- **Assignments.** `mail_check_settings.ApiKeyId` and `job_profile_resume_settings.ApiKeyId` reference a key (`ON DELETE SET NULL`). Assignments are made only on Settings → API keys (Mail Check row plus one row per resume profile), each with a status: ready, no key, or key problem. There is no automatic fallback: an unassigned feature reports "Assign an API key … on Settings → API keys".
- **Models.** The model is still chosen on the feature (Mail Check tab, Resume generation tab) and must match the assigned key's provider. Mail Check keeps one model per provider; a resume profile keeps one model id where empty means the provider's cost-effective default (`AiModelDefaults`). Assigning a key of the other provider resets the profile's model to the default.
- **Migration.** `AddAiApiKeys` copies each saved Mail Check key into `ai_api_keys` ("OpenAI key", "Claude key"), assigns Mail Check the key of its active provider, assigns each resume profile the key of the provider it had chosen, then drops `ApiKeyProtected`, `AnthropicApiKeyProtected`, and the profile `Provider` column.

## Consequences

One key can serve several features and each resume profile can bill a different account. Deleting a key unassigns it everywhere it was used. The Mail Check settings API no longer accepts keys or a provider; `GET /api/mail-check/models` lists models for the assigned key.

## Related

- [039-mail-check-claude-provider.md](039-mail-check-claude-provider.md)
- [040-resume-generation-generic.md](040-resume-generation-generic.md)

Update: the Key assignments table on Settings → API keys also picks the model per row. `PUT /api/ai-keys/assignments/...` takes an optional `model` (null keeps the saved model; empty means the default, resume profiles only), and each assignment returns `modelIsDefault` and `defaultModel`. The Mail Check tab and the Resume generation tab still edit the same saved model.
