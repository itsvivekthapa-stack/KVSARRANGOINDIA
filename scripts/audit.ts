import { TEACHERS, DAYS, isCoverableClass, isBareCcaSlot, canCoverCell, teacherCategory, classKey } from "../src/lib/timetable";
import { generateArrangement } from "../src/lib/generator";

console.log("=== AUDIT: absent each teacher alone on SAT, list blanks/VACANT on their coverable periods ===");
let issues = 0;
for (const t of TEACHERS) {
  const res = generateArrangement("2026-07-18","SAT",8,[{teacherId:t.id,status:"ABSENT" as const}]);
  const row = res.rows.find(r=>r.teacherId===t.id);
  const problems: string[] = [];
  for (let p=1;p<=8;p++) {
    const raw = t.schedule.SAT[p];
    const shouldCover = isCoverableClass(raw) || isBareCcaSlot("SAT",p,raw);
    if (!shouldCover) continue;
    const c = row?.cells[p];
    if (!c) problems.push(`P${p}[${raw}] MISSING`);
    else if (!c.substituteId) problems.push(`P${p}[${raw}] VACANT`);
  }
  if (problems.length) { issues++; console.log(t.formalName, "(",t.designation,"):", problems.join(" | ")); }
}
console.log("\nTotal teachers with issues:", issues);

console.log("\n=== AUDIT: bare CLA slots on non-SAT-P7/P8 (should stay non-coverable) ===");
for (const t of TEACHERS) {
  for (const d of DAYS) {
    for (let p=1;p<=8;p++) {
      const raw = t.schedule[d][p];
      if (raw && raw.trim().toUpperCase()==="CLA" && !(d==="SAT"&&(p===7||p===8))) {
        console.log(t.displayName, d, "P"+p, "bare CLA");
      }
    }
  }
}

console.log("\n=== AUDIT: TGT covering XI/XII anywhere (should NEVER happen) ===");
for (const t of TEACHERS) {
  if (teacherCategory(t)!=="TGT") continue;
  for (const d of DAYS) {
    for (let p=1;p<=8;p++) {
      const raw = t.schedule[d][p];
      const k = classKey(raw);
      if (k && (k.startsWith("XI ")||k.startsWith("XII "))) console.log(t.displayName, d, "P"+p, raw, "— TGT scheduled on senior in base timetable");
    }
  }
}
