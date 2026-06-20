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

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const apiKey = Deno.env.get("OPENAI_API_KEY");
    if (!apiKey) {
      return new Response(JSON.stringify({ error: "OPENAI_API_KEY not configured" }), {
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
    const userPrompt = `Sheet name: ${body.sheetName}\nKind: ${body.kind}\nGrid (JSON 2D array, ${grid.length} rows):\n${JSON.stringify(grid)}`;

    const resp = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user", content: userPrompt },
        ],
        response_format: {
          type: "json_schema",
          json_schema: { name: `tt_${body.kind}`, schema: SCHEMAS[body.kind], strict: true },
        },
        temperature: 0,
      }),
    });

    if (!resp.ok) {
      const text = await resp.text();
      return new Response(JSON.stringify({ error: `OpenAI ${resp.status}: ${text}` }), {
        status: resp.status, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const json = await resp.json();
    const content = json?.choices?.[0]?.message?.content;
    let parsed: any = {};
    try { parsed = JSON.parse(content); } catch {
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
