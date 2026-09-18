// Lovable AI Gateway provider helper for Edge Functions.
// See knowledge://ai-sdk-lovable-gateway. Kept as a thin server-side helper so
// every AI-using function constructs a per-request provider (never a module-level
// singleton) and the API key never leaves the function.

import { createOpenAICompatible } from "npm:@ai-sdk/openai-compatible@1.0.19";

export function createLovableAiGatewayProvider(lovableApiKey: string) {
  return createOpenAICompatible({
    name: "lovable",
    baseURL: "https://ai.gateway.lovable.dev/v1",
    supportsStructuredOutputs: false,
    headers: {
      "Lovable-API-Key": lovableApiKey,
      "X-Lovable-AIG-SDK": "vercel-ai-sdk",
    },
  });
}
