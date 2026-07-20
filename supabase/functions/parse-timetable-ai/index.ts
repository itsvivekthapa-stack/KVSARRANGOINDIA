// AI-assisted fallback parser for timetable workbooks. Accepts one sheet at a
// time (raw grid as 2D array) and returns structured JSON matching our schema.
// Uses OpenAI structured outputs with strict JSON schemas to guarantee shape.
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";

type Kind =
  | "teacherwise"
  | "classwise"
  | "labtt"
  | "classTeachers"
  | "classDistribution"
  | "subjectTeachers";

interface ReqBody {
  sheetName: string;
  grid: string[][];
  kind: Kind;
}

const SYSTEM_PROMPT = `You are an expert at parsing Indian school timetable Excel sheets exported as a 2D array of cells.

Sheet shapes you may see:

A) BLOCK sheets (kind = "teacherwise" | "classwise" | "labtt"): repeating blocks anchored by a row whose first non-empty cell normalises to "PD/DAY" (or "PD"). The row directly ABOVE the PD/DAY row identifies the block:
   - teacherwise → a teacher, formatted as "MR. NAME (PGT SUBJECT)" or "PGT SUBJECT (MS. NAME)" — designation order is NOT fixed; detect designation by matching PGT/TGT/PRT followed by a subject and treat the remainder as honorific + name.
   - classwise   → a class, e.g. "XII A (MR.VIJAY VERMA PGT CHEM)".
   - labtt       → a lab name, e.g. "PHYSICS LAB TT".
   The PD/DAY row lists period labels: I, II, III, IV ... (or digits). The number of periods is dynamic — read it from the row.
   The next six rows have MON, TUE, WED, THU, FRI, SAT in column 0 and the class/period assignment in subsequent columns.
   The MON row may have trailing numeric cells for Allotted / Free / Teaching periods.

B) FLAT sheets (kind = "classTeachers" | "classDistribution" | "subjectTeachers"):
   - classTeachers: row 1 = title, row 2 = headers "S.No., CLASS TEACHER (class), CLASS TEACHER (name), DESIGNATION, CO-CLASS TEACHER". The "CLASS TEACHER" header repeats — first column is the class label, second is the teacher name.
   - classDistribution: headers "Sr.No., SUBJECT TEACHER, XII, XI, X, IX, VIII, VII, VI". Each row is one teacher with section letters per grade.
   - subjectTeachers: headers "CLASS, ENG, HINDI, MATHS, SCI, SST, SANSKRIT" (subjects vary). Each row is one class-section with its subject teachers.

IMPORTANT: Cells often contain non-breaking spaces (U+00A0). Treat them as regular spaces. Trim and collapse whitespace before storing every string.

Return ONLY valid JSON matching the provided schema. No prose, no markdown.`;

// Strict JSON schemas per kind. Keep tiny — Gemini-style state limits don't apply to OpenAI, but smaller is faster.
const SCHEMAS: Record<Kind, any> = {
  teacherwise: {
    type: "object",
    additionalProperties: false,
    properties: {
      teachers: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          properties: {
            honorific: { type: "string" },
            name: { type: "string" },
            designation: { type: "string" },
            schedule: { type: "object", additionalProperties: true },
          },
          required: ["honorific", "name", "designation", "schedule"],
        },
      },
      warnings: { type: "array", items: { type: "string" } },
      errors: { type: "array", items: { type: "string" } },
    },
    required: ["teachers", "warnings", "errors"],
  },
  classwise: {
    type: "object",
    additionalProperties: false,
    properties: {
      classBlocks: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          properties: {
            className: { type: "string" },
            classTeacher: { type: "string" },
            schedule: { type: "object", additionalProperties: true },
          },
          required: ["className", "classTeacher", "schedule"],
        },
      },
      warnings: { type: "array", items: { type: "string" } },
      errors: { type: "array", items: { type: "string" } },
    },
    required: ["classBlocks", "warnings", "errors"],
  },
  labtt: {
    type: "object",
    additionalProperties: false,
    properties: {
      labBlocks: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          properties: {
            labName: { type: "string" },
            schedule: { type: "object", additionalProperties: true },
          },
          required: ["labName", "schedule"],
        },
      },
      warnings: { type: "array", items: { type: "string" } },
      errors: { type: "array", items: { type: "string" } },
    },
    required: ["labBlocks", "warnings", "errors"],
  },
  classTeachers: {
    type: "object",
    additionalProperties: false,
    properties: {
      classTeachers: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          properties: {
            className: { type: "string" },
            classTeacher: { type: "string" },
            designation: { type: "string" },
            coClassTeacher: { type: "string" },
          },
          required: ["className", "classTeacher", "designation", "coClassTeacher"],
        },
      },
      warnings: { type: "array", items: { type: "string" } },
      errors: { type: "array", items: { type: "string" } },
    },
    required: ["classTeachers", "warnings", "errors"],
  },
  classDistribution: {
    type: "object",
    additionalProperties: false,
    properties: {
      classDistribution: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          properties: {
            teacher: { type: "string" },
            assignments: { type: "object", additionalProperties: true },
          },
          required: ["teacher", "assignments"],
        },
      },
      warnings: { type: "array", items: { type: "string" } },
      errors: { type: "array", items: { type: "string" } },
    },
    required: ["classDistribution", "warnings", "errors"],
  },
  subjectTeachers: {
    type: "object",
    additionalProperties: false,
    properties: {
      subjectTeachers: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          properties: {
            className: { type: "string" },
            subjects: { type: "object", additionalProperties: true },
          },
          required: ["className", "subjects"],
        },
      },
      warnings: { type: "array", items: { type: "string" } },
      errors: { type: "array", items: { type: "string" } },
    },
    required: ["subjectTeachers", "warnings", "errors"],
  },
};

// Strip empty trailing rows / cols to keep payload small.
function compact(grid: string[][]): string[][] {
  const trimmed = grid
    .map((row) => row.map((c) => String(c ?? "").replace(/\u00A0/g, " ").replace(/\s+/g, " ").trim()))
    .filter((row) => row.some((c) => c !== ""));
  const maxCol = Math.max(0, ...trimmed.map((r) => {
    let last = -1;
    r.forEach((c, i) => { if (c) last = i; });
    return last + 1;
  }));
  return trimmed.map((r) => r.slice(0, maxCol));
}

// Lovable AI Gateway — uses the platform-managed LOVABLE_API_KEY. No user
// key required. Default model is a Gemini flash preview; can be overridden
// via the TIMETABLE_AI_MODEL env var without redeploying the client.
const GATEWAY_URL = "https://ai.gateway.lovable.dev/v1/chat/completions";
// Default to Gemini 2.5 Flash Lite — the fastest general model on Lovable AI.
// Big timetable grids on the "pro" tiers can take minutes; the lite model
// handles the same JSON in seconds. Override via TIMETABLE_AI_MODEL if needed.
// Best-quality deep reader on Lovable AI Gateway. Gemini 2.5 Pro handles
// long, messy multi-block timetable grids far more reliably than the lite
// models. Slower per call, but paired with client-side parallelism and a
// generous timeout it stays comfortably within a single request window.
const DEFAULT_MODEL = Deno.env.get("TIMETABLE_AI_MODEL") ?? "google/gemini-2.5-pro";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const apiKey = Deno.env.get("LOVABLE_API_KEY");
    if (!apiKey) {
      return new Response(JSON.stringify({ error: "LOVABLE_API_KEY not configured" }), {
        status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const body: ReqBody = await req.json();
    if (!body?.grid || !body?.kind || !SCHEMAS[body.kind]) {
      return new Response(JSON.stringify({ error: "Invalid request body" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const grid = compact(body.grid);
    const userPrompt = `Sheet name: ${body.sheetName}\nKind: ${body.kind}\nGrid (JSON 2D array, ${grid.length} rows):\n${JSON.stringify(grid)}\n\nRespond with ONLY the JSON object described by the schema — no prose, no markdown fences.`;

    // Guard against runaway upstream latency — abort after 50s so the client
    // gets a clean error instead of a hung "Arrango AI is reading…" spinner.
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 120_000);
    let resp: Response;
    try {
      resp = await fetch(GATEWAY_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${apiKey}`,
          "X-Lovable-AIG-SDK": "raw-fetch",
        },
        body: JSON.stringify({
          model: DEFAULT_MODEL,
          messages: [
            { role: "system", content: SYSTEM_PROMPT },
            { role: "user", content: userPrompt },
          ],
          response_format: { type: "json_object" },
          temperature: 0,
        }),
        signal: controller.signal,
      });
    } catch (e) {
      clearTimeout(timeout);
      const msg = (e as Error).name === "AbortError"
        ? "Arrango AI took too long to respond. Please try again."
        : `Network error contacting Arrango AI: ${(e as Error).message}`;
      return new Response(JSON.stringify({ error: msg }), {
        status: 504, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    clearTimeout(timeout);

    if (!resp.ok) {
      const text = await resp.text();
      console.error(`[parse-timetable-ai] gateway ${resp.status}: ${text}`);
      const status = resp.status === 429 || resp.status === 402 ? resp.status : 502;
      const hint = resp.status === 429
        ? "Arrango AI is rate limited right now — please retry in a moment."
        : resp.status === 402
        ? "Arrango AI credits are exhausted for this workspace."
        : resp.status === 401 || resp.status === 403
        ? "Arrango AI credentials are misconfigured. Please contact support."
        : `Arrango AI error (${resp.status}). Please try again.`;
      return new Response(JSON.stringify({ error: hint, raw: text }), {
        status, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const json = await resp.json();
    const content: string = json?.choices?.[0]?.message?.content ?? "";
    // Some models wrap JSON in ```json fences even when asked not to. Strip
    // them defensively before parsing so we never crash on well-formed output.
    const cleaned = content.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "");
    let parsed: any = {};
    try { parsed = JSON.parse(cleaned); } catch {
      return new Response(JSON.stringify({ error: "AI returned non-JSON content", raw: content }), {
        status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify(parsed), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    return new Response(JSON.stringify({ error: String((e as Error).message ?? e) }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
