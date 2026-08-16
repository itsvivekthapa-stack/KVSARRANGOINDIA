// Provider-agnostic AI configuration (ADR-017 §provider independence).
//
// Updated for Emergency Bridge: fallback to standard OpenAI-compatible keys.
export interface AiProviderConfig {
  chatUrl: string;
  baseUrl: string;
  headers: Record<string, string>;
  model: string;
}

const PLATFORM_BASE_URL = "https://ai.gateway.lovable.dev/v1";

export function resolveAiProvider(
  modelEnvVar?: string,
  defaultModel = "gpt-4o-mini",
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
  if (platformKey) {
    return {
      baseUrl: PLATFORM_BASE_URL,
      chatUrl: `${PLATFORM_BASE_URL}/chat/completions`,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${platformKey}`,
      },
      model: Deno.env.get("AI_MODEL") ?? "google/gemini-2.5-flash",
    };
  }

  return {
    error: "No AI provider configured. Please set AI_BASE_URL and AI_API_KEY in Supabase secrets.",
  };
}

export function isAiProviderError(
  v: AiProviderConfig | { error: string },
): v is { error: string } {
  return "error" in v;
}
