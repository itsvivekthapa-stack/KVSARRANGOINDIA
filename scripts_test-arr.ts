import { TEACHERS } from "./src/lib/timetable";
import { generateArrangement } from "./src/lib/generator";

const anil = TEACHERS.find(t => t.displayName.includes("ANIL KUMAR MEENA"))!;
const mukesh = TEACHERS.find(t => t.displayName.includes("MUKESH JOSHI"))!;
console.log("Anil id:", anil.id, "Mukesh:", mukesh.id);

const attendance = [
  { teacherId: anil.id, status: "ABSENT" as const },
  { teacherId: mukesh.id, status: "ABSENT" as const },
];

const res = generateArrangement("2026-07-18", "SAT", 8, attendance);
for (const r of res.rows) {
  console.log("\n=", r.teacherName, `(${r.reason})`);
  for (let p = 1; p <= 8; p++) {
    const c = r.cells[p];
    if (!c) { console.log(`  P${p}: -`); continue; }
    console.log(`  P${p}: ${c.classLabel} -> ${c.substituteName ?? '(none)'}`);
  }
}
