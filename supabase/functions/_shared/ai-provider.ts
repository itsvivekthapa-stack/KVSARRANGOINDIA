// Provider-agnostic AI configuration (ADR-017 §provider independence).
//
// Nothing in the app is bound to a specific AI vendor. Every AI-using edge
// function resolves its endpoint, key, and model from environment variables.
// To move to your own provider you set secrets — you do NOT edit code:
//
//   AI_BASE_URL   e.g. https://api.openai.com/v1
//                      https://generativelanguage.googleapis.com/v1beta/openai
//                      https://openrouter.ai/api/v1
//   AI_API_KEY    your provider key
//   AI_MODEL      default chat model, e.g. gpt-4.1-mini / gemini-2.5-flash
//
// If those are absent it falls back to the platform-managed gateway using
// LOVABLE_API_KEY, so existing deployments keep working unchanged.

export interface AiProviderConfig {
  /** Full chat-completions URL (OpenAI-compatible). */
  chatUrl: string;
  /** Base URL, useful for SDKs that append their own paths. */
  baseUrl: string;
  headers: Record<string, string>;
  model: string;
}

const PLATFORM_BASE_URL = "https://ai.gateway.lovable.dev/v1";

/**
 * Resolve the active AI provider from environment configuration.
 * @param modelEnvVar optional function-specific model override env var name
 *                    (checked before the global AI_MODEL).
 * @param defaultModel model used when nothing is configured.
 */
export function resolveAiProvider(
  modelEnvVar?: string,
  defaultModel = "google/gemini-2.5-flash",
): AiProviderConfig | { error: string } {
  const customBase = Deno.env.get("AI_BASE_URL")?.replace(/\/+$/, "");
  const customKey = Deno.env.get("AI_API_KEY");

  const model =
    (modelEnvVar ? Deno.env.get(modelEnvVar) : undefined) ??
    Deno.env.get("AI_MODEL") ??
    defaultModel;

  if (customBase && customKey) {
    return {
      baseUrl: customBase,
      chatUrl: `${customBase}/chat/completions`,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${customKey}`,
      },
      model,
    };
  }

  const platformKey = Deno.env.get("LOVABLE_API_KEY");
  if (!platformKey) {
    return {
      error:
        "No AI provider configured. Set AI_BASE_URL + AI_API_KEY (+ optional AI_MODEL), " +
        "or provide the platform-managed key.",
    };
  }

  return {
    baseUrl: PLATFORM_BASE_URL,
    chatUrl: `${PLATFORM_BASE_URL}/chat/completions`,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${platformKey}`,
    },
    model,
  };
}

export function isAiProviderError(
  v: AiProviderConfig | { error: string },
): v is { error: string } {
  return "error" in v;
}
