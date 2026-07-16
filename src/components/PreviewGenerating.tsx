import { useEffect, useMemo, useState } from "react";

/**
 * Live "generating arrangement" canvas that REPLACES the Preview panel content
 * while the engine is working. No popup, no overlay, no logo.
 *
 * Motion language: skeleton rows assemble → teacher chips fade into cells →
 * chips subtly reshuffle (matching phase) → a soft highlight sweep passes across
 * the grid (validation) → the loop restarts seamlessly. Runs ~6s per cycle,
 * loops forever until `active` flips false. Uses only transform / opacity /
 * background-position so it stays on the GPU.
 */

const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII"];
const PHASES = ["Analyzing timetable", "Matching teachers", "Optimizing", "Validating"];

// Deterministic pseudo-name pool so the "assigned" chips read like real data.
const NAME_POOL = [
  "A. SHARMA", "R. VERMA", "P. MEENA", "S. KUMAR", "N. GUPTA", "H. SINGH",
  "K. THAKUR", "M. JOSHI", "V. RANI", "B. PANDEY", "D. YADAV", "E. KAPOOR",
  "T. DAS", "L. RAO", "J. KHAN", "O. IYER",
];

interface Props {
  rows?: number;
  periods?: number;
}

export function PreviewGenerating({ rows = 8, periods = 8 }: Props) {
  const [phase, setPhase] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setPhase((p) => (p + 1) % PHASES.length), 1500);
    return () => clearInterval(id);
  }, []);

  // Build a stable grid model. Each cell gets its own assembly delay so the
  // grid fills in sweeping diagonal waves, and a "reshuffle" delay so chips
  // swap to their final name mid-cycle (the "matching teachers" beat).
  const grid = useMemo(() => {
    const out: Array<{
      row: number; col: number;
      assembleDelay: number;   // seconds — cell shell fade-in
      chipDelay: number;       // seconds — first chip appears
      swapDelay: number;       // seconds — chip swaps to final name
      firstName: string;
      finalName: string;
      merged?: boolean;
    }> = [];
    let seed = 7;
    const rand = () => {
      seed = (seed * 9301 + 49297) % 233280;
      return seed / 233280;
    };
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < periods; c++) {
        const diag = (r + c) * 0.08;
        out.push({
          row: r, col: c,
          assembleDelay: 0.05 + diag,
          chipDelay: 1.2 + diag + rand() * 0.25,
          swapDelay: 2.9 + rand() * 0.9,
          firstName: NAME_POOL[Math.floor(rand() * NAME_POOL.length)],
          finalName: NAME_POOL[Math.floor(rand() * NAME_POOL.length)],
          merged: rand() > 0.86,
        });
      }
    }
    return out;
  }, [rows, periods]);

  return (
    <div className="preview-gen" role="status" aria-live="polite" aria-label="Generating arrangement">
      {/* Phase pill — sits above the grid, subtle */}
      <div className="preview-gen__meta">
        <span className="preview-gen__dot" aria-hidden />
        <span className="preview-gen__phases">
          {PHASES.map((p, i) => (
            <span key={p} data-active={i === phase ? "true" : "false"}>{p}</span>
          ))}
        </span>
        <span className="preview-gen__engine">arrango engine · working</span>
      </div>

      {/* Table skeleton */}
      <div className="preview-gen__frame">
        <div className="preview-gen__sweep" aria-hidden />
        <table className="preview-gen__table">
          <thead>
            <tr>
              <th className="preview-gen__th preview-gen__th--first">Teacher</th>
              {Array.from({ length: periods }).map((_, i) => (
                <th key={i} className="preview-gen__th">
                  <span className="preview-gen__thlabel" style={{ animationDelay: `${0.08 * i}s` }}>
                    {ROMAN[i] ?? i + 1}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: rows }).map((_, r) => (
              <tr key={r}>
                <td className="preview-gen__name">
                  <span
                    className="preview-gen__nameskel"
                    style={{ animationDelay: `${0.05 + r * 0.08}s`, width: `${58 + ((r * 13) % 30)}%` }}
                  />
                  <span
                    className="preview-gen__subskel"
                    style={{ animationDelay: `${0.15 + r * 0.08}s`, width: `${38 + ((r * 7) % 24)}%` }}
                  />
                </td>
                {Array.from({ length: periods }).map((_, c) => {
                  const cell = grid[r * periods + c];
                  return (
                    <td key={c} className="preview-gen__cell">
                      <span
                        className="preview-gen__shell"
                        style={{ animationDelay: `${cell.assembleDelay}s` }}
                      />
                      <span
                        className="preview-gen__chip preview-gen__chip--a"
                        style={{ animationDelay: `${cell.chipDelay}s` }}
                      >
                        {cell.firstName}
                      </span>
                      <span
                        className="preview-gen__chip preview-gen__chip--b"
                        style={{ animationDelay: `${cell.swapDelay}s` }}
                      >
                        {cell.finalName}
                        {cell.merged && <em className="preview-gen__badge">merged</em>}
                      </span>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
