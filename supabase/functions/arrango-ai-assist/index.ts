// Arrango AI review: given a draft arrangement and the day's context, ask the
// configured AI provider to spot fairness, subject-match, and workload issues
// and suggest concrete swaps. Read-only — the frontend decides whether to apply
// any suggestion. Provider is resolved from env (see _shared/ai-provider.ts),
// so switching AI vendors needs no code change.

// deno-lint-ignore-file no-explicit-any

import { isAiProviderError, resolveAiProvider } from "../_shared/ai-provider.ts";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  const ai = resolveAiProvider("ARRANGO_AI_MODEL", "google/gemini-2.5-flash");
  if (isAiProviderError(ai)) return json({ error: ai.error }, 500);


  let body: any;
  try { body = await req.json(); } catch { return json({ error: "bad json" }, 400); }

  const { date, day, periodCount, rows, weeklyCounts, cap } = body ?? {};
  if (!rows || !Array.isArray(rows)) return json({ error: "rows required" }, 400);

  // Compact the payload — teacher_id + name + reason + per-period sub name/id.
  const compact = rows.map((r: any) => ({
    absent: r.teacherName,
    reason: r.reason,
    cells: Object.entries(r.cells)
      .filter(([, c]: any) => c)
      .map(([p, c]: any) => ({
        period: Number(p),
        class: c.classLabel,
        substitute: c.substituteName,
        vacant: c.fallback === "VACANT",
        lunch: !!c.lunch,
      })),
  }));

  const system = `You are Arrango, the review assistant for a KVS school arrangement (substitute) sheet.
Rules to enforce:
- TGT teachers may only cover classes VI–X. PGT teachers can cover VI–XII.
- No teacher may exceed ${cap ?? 36} substitution periods in a Mon–Sat week.
- Lunch break falls BETWEEN periods 4 and 5 (P4 and P5 are normal teaching periods and MUST be staffed when a teacher is absent).
- Prefer subject-matched substitutes for senior classes (XI/XII).
- Spread the daily and weekly load fairly.
Return concise, actionable JSON only — no prose outside the object.`;

  const user = `Date: ${date} (${day}), ${periodCount} periods.
Weekly load so far this week (name → periods):
${JSON.stringify(weeklyCounts ?? {}, null, 0)}

Draft arrangement:
${JSON.stringify(compact, null, 0)}

Reply with JSON: {"summary": string, "warnings": [{"level":"info|warn|error","message":string}], "suggestions": [{"absent":string,"period":number,"action":"swap|assign|leave","proposedSubstitute":string,"reason":string}]}`;

  try {
    const res = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Lovable-API-Key": key,
      },
      body: JSON.stringify({
        model: "google/gemini-2.5-flash",
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
        response_format: { type: "json_object" },
      }),
    });
    if (!res.ok) {
      const t = await res.text();
      return json({ error: `gateway ${res.status}`, detail: t }, 502);
    }
    const data = await res.json();
    const raw = data?.choices?.[0]?.message?.content ?? "{}";
    let parsed: any = {};
    try { parsed = JSON.parse(raw); } catch { parsed = { summary: raw, warnings: [], suggestions: [] }; }
    return json(parsed, 200);
  } catch (e: any) {
    return json({ error: e?.message ?? "unknown" }, 500);
  }
});

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, "Content-Type": "application/json" },
  });
}
