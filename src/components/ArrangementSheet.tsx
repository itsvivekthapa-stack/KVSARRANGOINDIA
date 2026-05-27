import { forwardRef, Fragment } from "react";
import { ArrangementResult } from "@/lib/generator";
import { ROMAN } from "@/lib/timetable";

// CRITICAL: pure inline styles, no Tailwind tokens, no oklch, no CSS vars.
// This component is exported via html2canvas-pro — keep it self-contained.

const BLACK = "#000000";
const WHITE = "#ffffff";
const GRAY = "#f3f3f3";
const RED = "#b00020";

function fmtDate(iso: string): { d: string; day: string } {
  const dt = new Date(iso + "T00:00:00");
  const d = `${String(dt.getDate()).padStart(2, "0")}.${String(dt.getMonth() + 1).padStart(2, "0")}.${dt.getFullYear()}`;
  const dayName = ["SUNDAY", "MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY"][dt.getDay()];
  return { d, day: dayName };
}

interface Props {
  result: ArrangementResult;
}

export const ArrangementSheet = forwardRef<HTMLDivElement, Props>(({ result }, ref) => {
  const { d, day } = fmtDate(result.date);
  const periods = Array.from({ length: result.periodCount }, (_, i) => i + 1);
  const cellTd: React.CSSProperties = {
    border: `1px solid ${BLACK}`,
    padding: "4px 5px",
    fontSize: "11px",
    verticalAlign: "middle",
    textAlign: "center",
    color: BLACK,
    backgroundColor: WHITE,
    fontFamily: '"Times New Roman", Times, serif',
    lineHeight: 1.2,
    wordBreak: "break-word",
  };
  const headTd: React.CSSProperties = {
    ...cellTd,
    backgroundColor: GRAY,
    fontWeight: 700,
    fontSize: "12px",
  };

  return (
    <div
      ref={ref}
      style={{
        width: "1123px",
        minHeight: "794px",
        padding: "28px 30px",
        backgroundColor: WHITE,
        color: BLACK,
        fontFamily: '"Times New Roman", Times, serif',
        boxSizing: "border-box",
      }}
    >
      <div style={{ textAlign: "center", marginBottom: "4px" }}>
        <div style={{ fontSize: "16px", fontWeight: 700, letterSpacing: "0.5px" }}>
          PM SHRI KENDRIYA VIDYALAYA NO. 2 DELHI CANTT (SHIFT-II)
        </div>
        <div style={{ fontSize: "14px", fontWeight: 700, marginTop: "2px" }}>
          ARRANGEMENT — {d} ({day})
        </div>
      </div>
      <div style={{ height: "10px" }} />

      {result.rows.length === 0 ? (
        <div style={{
          border: `1px solid ${BLACK}`, padding: "60px 20px", textAlign: "center",
          fontSize: "14px", color: BLACK, backgroundColor: WHITE,
        }}>
          No arrangements required — all teachers present.
        </div>
      ) : (
        <table style={{
          width: "100%", borderCollapse: "collapse", border: `1.5px solid ${BLACK}`,
          tableLayout: "fixed",
        }}>
          <colgroup>
            <col style={{ width: "44px" }} />
            <col style={{ width: "200px" }} />
            {periods.map((p) => <col key={p} />)}
          </colgroup>
          <thead>
            <tr>
              <th style={headTd}>S.NO.</th>
              <th style={headTd}>NAMES</th>
              {periods.map((p) => (
                <th key={p} style={headTd}>{ROMAN[p - 1]}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {result.rows.map((row, idx) => (
              <Fragment key={row.teacherId}>
                <tr key={`${row.teacherId}-a`}>
                  <td rowSpan={2} style={{ ...cellTd, fontWeight: 700, fontSize: "12px" }}>{idx + 1}</td>
                  <td style={{ ...cellTd, textAlign: "left", fontWeight: 700 }}>{row.teacherName}</td>
                  {periods.map((p) => {
                    const c = row.cells[p];
                    return (
                      <td key={p} style={{ ...cellTd, fontWeight: 600 }}>
                        {c ? c.classLabel : ""}
                      </td>
                    );
                  })}
                </tr>
                <tr key={`${row.teacherId}-b`}>
                  <td style={{ ...cellTd, textAlign: "left", fontStyle: "italic" }}>{row.reason}</td>
                  {periods.map((p) => {
                    const c = row.cells[p];
                    if (!c) return <td key={p} style={cellTd} />;
                    const isSelf = c.fallback === "SELF STUDY";
                    return (
                      <td
                        key={p}
                        style={{
                          ...cellTd,
                          color: isSelf ? RED : BLACK,
                          fontWeight: isSelf || c.manual ? 700 : 400,
                        }}
                      >
                        {c.substituteName ?? ""}
                      </td>
                    );
                  })}
                </tr>
              </Fragment>
            ))}
          </tbody>
        </table>
      )}

      {result.conflicts > 0 && (
        <div style={{ marginTop: "10px", fontSize: "11px", color: RED, fontWeight: 700 }}>
          ⚠ {result.conflicts} period(s) marked as SELF STUDY — no free teacher available.
        </div>
      )}

      <div style={{
        marginTop: "40px", display: "flex", justifyContent: "space-between",
        fontSize: "12px", color: BLACK,
      }}>
        <div>Prepared by: ____________________</div>
        <div>Principal: ____________________</div>
      </div>
    </div>
  );
});
ArrangementSheet.displayName = "ArrangementSheet";
