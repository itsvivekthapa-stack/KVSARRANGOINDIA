import { TEACHERS } from "../src/lib/timetable";
import { generateArrangement } from "../src/lib/generator";

for (const who of ["ANIL KUMAR MEENA","MUKESH JOSHI"]) {
  const t = TEACHERS.find(x => x.displayName.includes(who))!;
  const res = generateArrangement("2026-07-18","SAT",8,[{teacherId:t.id,status:"ABSENT" as const}]);
  console.log("\n### ONLY", who);
  for (const r of res.rows) {
    console.log(r.teacherName, r.reason);
    for (let p=1;p<=8;p++) { const c=r.cells[p]; if(c) console.log(`  P${p}: ${c.classLabel} -> ${c.substituteName}`); }
  }
}
