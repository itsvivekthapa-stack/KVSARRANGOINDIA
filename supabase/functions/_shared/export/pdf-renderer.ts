// M9 — Pure PDF renderer for arrangement sheets.
// Deterministic: same (snapshot, branding, layout, renderer) → identical bytes.
// Runs on Deno via pdf-lib; no browser, no external services (ADR-018).

import { PDFDocument, StandardFonts, rgb, PDFFont } from "https://esm.sh/pdf-lib@1.17.1";

export const LAYOUT_VERSION = "kvs.v1";
export const RENDERER_VERSION = "pdf-lib@1.17.1-r1";

export interface BrandingSnapshot {
  logo_ref?: string | null;      // opaque; not embedded in M9 minimal renderer
  school_name: string;
  organization_name: string;
  color_primary_hex: string;     // e.g. "#0F172A"
  color_accent_hex: string;      // e.g. "#3B82F6"
  footer_text: string;
  watermark?: string | null;
}

export interface ArrangementCellRow {
  period: number;
  class: string;
  subject?: string | null;
  absent_teacher?: string | null;
  substitute_teacher?: string | null;
  note?: string | null;
}

export interface ArrangementSnapshot {
  tenant_id: string;
  orgunit_id: string;
  run_id: string;
  arrangement_date: string;   // ISO date
  day_label: string;
  period_count: number;
  cells: ArrangementCellRow[];
  input_hash: string;
}

function hexToRgb(hex: string) {
  const h = hex.replace("#", "");
  const n = parseInt(h.length === 3 ? h.split("").map(c => c + c).join("") : h, 16);
  return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
}

// Deterministic PDF timestamp derived from input_hash — guarantees byte stability.
function deterministicDate(inputHash: string): Date {
  const n = parseInt(inputHash.slice(0, 8), 16) || 0;
  // Anchor at 2020-01-01 UTC + n seconds (bounded).
  return new Date(Date.UTC(2020, 0, 1) + (n % (60 * 60 * 24 * 365 * 5)) * 1000);
}

export async function renderArrangementPdf(
  snapshot: ArrangementSnapshot,
  branding: BrandingSnapshot,
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  // Pin metadata for determinism.
  const stamp = deterministicDate(snapshot.input_hash);
  doc.setTitle(`Arrangement ${snapshot.arrangement_date}`);
  doc.setAuthor(branding.organization_name);
  doc.setSubject("Substitution arrangement");
  doc.setProducer("KVS ARRANGO");
  doc.setCreator("KVS ARRANGO PdfRenderer");
  doc.setCreationDate(stamp);
  doc.setModificationDate(stamp);

  const font: PDFFont = await doc.embedFont(StandardFonts.Helvetica);
  const fontBold: PDFFont = await doc.embedFont(StandardFonts.HelveticaBold);

  const page = doc.addPage([842, 595]); // A4 landscape pt
  const { width, height } = page.getSize();
  const primary = hexToRgb(branding.color_primary_hex || "#0F172A");
  const accent = hexToRgb(branding.color_accent_hex || "#3B82F6");
  const margin = 36;

  // Header band
  page.drawRectangle({ x: 0, y: height - 60, width, height: 60, color: primary });
  page.drawText(branding.school_name || "School", {
    x: margin, y: height - 30, size: 16, font: fontBold, color: rgb(1, 1, 1),
  });
  page.drawText(branding.organization_name || "", {
    x: margin, y: height - 48, size: 10, font, color: rgb(0.9, 0.9, 0.95),
  });
  page.drawText(`Date: ${snapshot.arrangement_date}  •  ${snapshot.day_label}`, {
    x: width - 260, y: height - 30, size: 11, font: fontBold, color: rgb(1, 1, 1),
  });

  // Table header
  const cols = [
    { key: "period",             label: "P",         w: 30 },
    { key: "class",              label: "Class",     w: 90 },
    { key: "subject",            label: "Subject",   w: 140 },
    { key: "absent_teacher",     label: "Absent",    w: 200 },
    { key: "substitute_teacher", label: "Substitute", w: 220 },
    { key: "note",               label: "Note",      w: 92 },
  ] as const;

  const tableTop = height - 80;
  let y = tableTop;
  let x = margin;
  page.drawRectangle({
    x: margin, y: y - 18, width: width - margin * 2, height: 20, color: accent,
  });
  for (const c of cols) {
    page.drawText(c.label, { x: x + 4, y: y - 12, size: 10, font: fontBold, color: rgb(1, 1, 1) });
    x += c.w;
  }
  y -= 22;

  const rows = [...snapshot.cells].sort((a, b) =>
    a.period - b.period || a.class.localeCompare(b.class));

  for (const row of rows) {
    if (y < margin + 40) {
      // Overflow: new page with same header band for consistency.
      const p2 = doc.addPage([842, 595]);
      p2.drawRectangle({ x: 0, y: 595 - 30, width: 842, height: 30, color: primary });
      p2.drawText(`Arrangement ${snapshot.arrangement_date} (cont.)`, {
        x: margin, y: 595 - 20, size: 11, font: fontBold, color: rgb(1, 1, 1),
      });
      y = 595 - 50;
    }
    x = margin;
    const cells: Array<string> = [
      String(row.period),
      row.class ?? "",
      row.subject ?? "",
      row.absent_teacher ?? "",
      row.substitute_teacher ?? "",
      row.note ?? "",
    ];
    for (let i = 0; i < cols.length; i++) {
      page.drawText(cells[i].slice(0, 60), {
        x: x + 4, y: y - 12, size: 9, font, color: rgb(0.1, 0.12, 0.18),
      });
      x += cols[i].w;
    }
    page.drawLine({
      start: { x: margin, y: y - 16 },
      end:   { x: width - margin, y: y - 16 },
      thickness: 0.3,
      color: rgb(0.85, 0.87, 0.92),
    });
    y -= 18;
  }

  // Footer
  page.drawText(branding.footer_text || "", {
    x: margin, y: margin - 6, size: 8, font, color: rgb(0.4, 0.45, 0.55),
  });
  page.drawText(`layout ${LAYOUT_VERSION} • renderer ${RENDERER_VERSION} • input ${snapshot.input_hash.slice(0, 12)}`, {
    x: width - 380, y: margin - 6, size: 7, font, color: rgb(0.55, 0.6, 0.7),
  });

  if (branding.watermark) {
    page.drawText(branding.watermark, {
      x: width / 2 - 100, y: height / 2, size: 60, font: fontBold,
      color: rgb(0.9, 0.9, 0.94), rotate: { type: "degrees", angle: 30 } as any, opacity: 0.25,
    });
  }

  return await doc.save({ useObjectStreams: false });
}
