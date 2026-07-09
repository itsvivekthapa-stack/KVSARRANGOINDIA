import { forwardRef, Fragment } from "react";
import { ArrangementResult } from "@/lib/generator";
import { ROMAN } from "@/lib/timetable";

const BLACK = "#000000";
const WHITE = "#ffffff";
const GRAY = "#f2f2f2";
const LUNCH_BG = "#e8e8e8";
const CLA_BG = "#eeeeee";
const MERGE_BG = "#fff8e1";
const RED = "#b00020";
const FONT = 'Arial, Helvetica, "Liberation Sans", sans-serif';

function fmtDate(iso: string): { d: string; day: string } {
  const dt = new Date(iso + "T00:00:00");
  const d = `${String(dt.getDate()).padStart(2, "0")}.${String(dt.getMonth() + 1).padStart(2, "0")}.${dt.getFullYear()}`;
  const dayName = ["SUNDAY", "MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY"][dt.getDay()];
  return { d, day: dayName };
}

interface Props { result: ArrangementResult; }

export const ArrangementSheet = forwardRef<HTMLDivElement, Props>(({ result }, ref) => {
  const { d, day } = fmtDate(result.date);
  const periods = Array.from({ length: result.periodCount }, (_, i) => i + 1);
  const showMT = !!(result.monthlyTestEnabled ?? result.monthlyTest);
  const mtEntries = result.monthlyTests ?? [];

  const n = result.rows.length;
  const tier = n > 18 ? 3 : n > 12 ? 2 : n > 8 ? 1 : 0;
  const baseFs = [12, 11.5, 10.5, 10][tier];
  const headFs = [12.5, 12, 11, 10.5][tier];
  const pad = ["6px 6px", "5px 5px", "4px 4px", "3px 4px"][tier];
  const dense = tier >= 1;

  const cellTd: React.CSSProperties = {
    border: `1px solid ${BLACK}`,
    padding: pad,
    fontSize: `${baseFs}px`,
    verticalAlign: "middle",
    textAlign: "center",
    color: BLACK,
    backgroundColor: WHITE,
    fontFamily: FONT,
    lineHeight: 1.25,
    whiteSpace: "normal",
    wordBreak: "break-word",
    overflowWrap: "break-word",
  };
  const headTd: React.CSSProperties = {
    ...cellTd,
    backgroundColor: GRAY,
    fontWeight: 700,
    fontSize: `${headFs}px`,
    padding: dense ? "6px 5px" : "8px 6px",
  };

  return (
    <div
      ref={ref}
      style={{
        width: "1123px", minHeight: "794px", padding: "30px 32px 36px",
        backgroundColor: WHITE, color: BLACK, fontFamily: FONT, boxSizing: "border-box",
      }}
    >
      <div style={{ textAlign: "center", marginBottom: "6px", fontFamily: FONT }}>
        <div style={{ fontSize: "17px", fontWeight: 700, letterSpacing: "0.3px", lineHeight: 1.3 }}>
          PM SHRI KENDRIYA VIDYALAYA NO. 2 DELHI CANTT (SHIFT-II)
        </div>
        <div style={{ fontSize: "14px", fontWeight: 700, marginTop: "4px", letterSpacing: "0.2px" }}>
          {`ARRANGEMENT - ${d} (${day})`}
        </div>
      </div>
      <div style={{ height: "10px" }} />

      {result.rows.length === 0 ? (
        <div style={{
          border: `1px solid ${BLACK}`, padding: "60px 20px", textAlign: "center",
          fontSize: "14px", color: BLACK, backgroundColor: WHITE, fontFamily: FONT,
        }}>
          No arrangements required - all teachers present.
        </div>
      ) : (
        <table style={{
          width: "100%", borderCollapse: "collapse", border: `1.5px solid ${BLACK}`,
          tableLayout: "fixed", fontFamily: FONT,
        }}>
          <colgroup>
            <col style={{ width: tier >= 2 ? "36px" : "44px" }} />
            <col style={{ width: tier >= 2 ? "160px" : "190px" }} />
            {periods.map((p) => <col key={p} />)}
            {showMT && <col style={{ width: "150px" }} />}
          </colgroup>
          <thead>
            <tr>
              <th style={headTd}>S.NO.</th>
              <th style={headTd}>NAMES</th>
              {periods.map((p) => (
                <th key={p} style={headTd}>{ROMAN[p - 1]}</th>
              ))}
              {showMT && <th style={headTd}>MONTHLY TEST</th>}
            </tr>
          </thead>
          <tbody>
            {result.rows.map((row, idx) => (
              <Fragment key={row.teacherId}>
                <tr key={`${row.teacherId}-a`}>
                  <td rowSpan={2} style={{ ...cellTd, fontWeight: 700, fontSize: `${baseFs + 1}px` }}>{idx + 1}</td>
                  <td style={{ ...cellTd, textAlign: "left", fontWeight: 700, padding: dense ? "5px 7px" : "6px 8px" }}>{row.teacherName}</td>
                  {periods.map((p) => {
                    const c = row.cells[p];
                    if (!c) return <td key={p} style={cellTd}></td>;
                    let bg = WHITE;
                    let label = c.classLabel;
                    if (c.cla) { bg = CLA_BG; }
                    else if (c.merged) { bg = MERGE_BG; }
                    return (
                      <td key={p} style={{ ...cellTd, backgroundColor: bg, fontWeight: 600 }}>{label}</td>
                    );
                  })}
                  {showMT && idx === 0 && (
                    <td
                      rowSpan={result.rows.length * 2}
                      style={{
                        ...cellTd,
                        backgroundColor: MERGE_BG,
                        verticalAlign: "top",
                        textAlign: "left",
                        padding: "6px 8px",
                        fontSize: `${baseFs - 0.5}px`,
                      }}
                    >
                      {mtEntries.length === 0 ? (
                        <div style={{ color: "#666", fontStyle: "italic" }}>No entries</div>
                      ) : (
                        mtEntries.map((e) => (
                          <div key={e.id} style={{ marginBottom: 4, lineHeight: 1.3 }}>
                            <div style={{ fontWeight: 700 }}>{e.className || "—"}</div>
                            <div style={{ fontStyle: "italic" }}>{e.invigilatorName || "—"}</div>
                            {e.note && <div style={{ color: "#555", fontSize: `${baseFs - 1.5}px` }}>{e.note}</div>}
                          </div>
                        ))
                      )}
                    </td>
                  )}
                </tr>
                <tr key={`${row.teacherId}-b`}>
                  <td style={{ ...cellTd, textAlign: "left", fontStyle: "italic", padding: dense ? "5px 7px" : "6px 8px", fontSize: `${baseFs - 0.5}px` }}>{row.reason}</td>
                  {periods.map((p) => {
                    const c = row.cells[p];
                    if (!c) return <td key={p} style={cellTd} />;
                    const isVacant = c.fallback === "VACANT" || c.fallback === "SELF STUDY";
                    const bg = c.cla ? CLA_BG : c.merged ? MERGE_BG : WHITE;
                    return (
                      <td
                        key={p}
                        style={{
                          ...cellTd,
                          backgroundColor: bg,
                          color: isVacant ? RED : BLACK,
                          fontStyle: isVacant ? "italic" : "normal",
                          fontWeight: isVacant || c.manual ? 700 : 500,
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
        <div style={{ marginTop: "10px", fontSize: "11.5px", color: RED, fontWeight: 700, fontFamily: FONT }}>
          {result.conflicts} period(s) VACANT - no free teacher available.
        </div>
      )}

      <div style={{ marginTop: "14px", display: "flex", justifyContent: "space-between", fontSize: "10.5px", color: "#555", fontFamily: FONT }}>
        <span>Generated by Arrango · PM SHRI KVS No. 2 Delhi Cantt (Shift-II){result.lunchProtection ? " · Lunch protected" : ""}</span>
        <span>{d}</span>
      </div>
    </div>
  );
});
ArrangementSheet.displayName = "ArrangementSheet";
