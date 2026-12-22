namespace Flexis.Domain.Ai;

/// <summary>AI provider for features that call a model with the user's own key (Mail Check, resume generation).</summary>
public enum AiProvider
{
    OpenAi = 0,
    Anthropic = 1
}
