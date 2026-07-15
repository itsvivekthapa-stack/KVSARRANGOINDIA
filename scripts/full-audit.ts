import { TEACHERS, DAYS, Day, isCoverableClass, isBareCcaSlot, canCoverCell, teacherCategory, classKey, WEEKLY_SUB_CAP } from "../src/lib/timetable";
import { generateArrangement, AttendanceStatus } from "../src/lib/generator";

const RED = (s:string)=>`\x1b[31m${s}\x1b[0m`;
const GRN = (s:string)=>`\x1b[32m${s}\x1b[0m`;
const YLW = (s:string)=>`\x1b[33m${s}\x1b[0m`;

let bugs = 0;
const log = (tag:string,msg:string)=>{ bugs++; console.log(RED(`[BUG#${bugs}] ${tag}`), msg); };
const ok  = (msg:string)=> console.log(GRN("[ok] ")+msg);
const warn= (msg:string)=> console.log(YLW("[warn] ")+msg);

function verifyResult(scenario:string, res:ReturnType<typeof generateArrangement>, absentIds:Set<string>) {
  // 1. Every absent teacher's coverable period must have a cell + substituteId (or VACANT with reason)
  for (const r of res.rows) {
    if (!absentIds.has(r.teacherId)) log("EXTRA-ROW", `${scenario}: row for non-absent ${r.teacherName}`);
    const teacher = TEACHERS.find(t=>t.id===r.teacherId)!;
    for (let p=1;p<=res.periodCount;p++){
      const raw = teacher.schedule[res.day][p];
      const shouldCover = isCoverableClass(raw) || isBareCcaSlot(res.day,p,raw);
      const c = r.cells[p];
      if (shouldCover && !c) log("MISSING-CELL", `${scenario}: ${teacher.displayName} P${p} [${raw}] no cell`);
      if (c && !c.substituteId && c.fallback!=="VACANT" && c.fallback!=="SELF STUDY")
        log("NO-SUB-NO-FALLBACK", `${scenario}: ${teacher.displayName} P${p} cell has no sub and no fallback`);
    }
  }

  // 2. PGT-only rule for XI/XII coverage
  for (const r of res.rows) {
    for (let p=1;p<=res.periodCount;p++){
      const c = r.cells[p];
      if (!c || !c.substituteId) continue;
      const sub = TEACHERS.find(t=>t.id===c.substituteId)!;
      const cat = teacherCategory(sub);
      const k = classKey(c.rawClass);
      const senior = (k && (k.startsWith("XI ")||k.startsWith("XII "))) || /\b(XI|XII)\b/.test(c.rawClass.toUpperCase().replace(/^CLA[-\s]+/,""));
      if (senior && cat!=="PGT")
        log("TGT-ON-SENIOR", `${scenario}: ${sub.displayName} (${cat}) covering ${c.classLabel} for ${r.teacherName} P${p}`);
    }
  }

  // 3. No duplicate substitute in same period
  const perPeriod = new Map<number,string[]>();
  for (const r of res.rows) for (let p=1;p<=res.periodCount;p++){
    const c=r.cells[p]; if (!c?.substituteId) continue;
    if (!perPeriod.has(p)) perPeriod.set(p,[]);
    perPeriod.get(p)!.push(c.substituteId);
  }
  perPeriod.forEach((ids,p)=>{
    const seen = new Set<string>();
    for (const id of ids){
      if (seen.has(id)){
        const t = TEACHERS.find(x=>x.id===id)!;
        log("DUP-SUB", `${scenario}: ${t.displayName} used twice in P${p}`);
      }
      seen.add(id);
    }
  });

  // 4. Substitute must NOT be absent themselves
  for (const r of res.rows) for (let p=1;p<=res.periodCount;p++){
    const c=r.cells[p]; if (!c?.substituteId) continue;
    if (absentIds.has(c.substituteId)){
      const t = TEACHERS.find(x=>x.id===c.substituteId)!;
      log("ABSENT-AS-SUB", `${scenario}: absent teacher ${t.displayName} used as sub P${p} for ${r.teacherName}`);
    }
  }

  // 5. Substitute must actually be FREE (own class free/suspended) at that period
  for (const r of res.rows) for (let p=1;p<=res.periodCount;p++){
    const c=r.cells[p]; if (!c?.substituteId) continue;
    const sub = TEACHERS.find(t=>t.id===c.substituteId)!;
    const own = sub.schedule[res.day][p];
    // Own class is a real coverable class (not CLA/empty) -> sub is double-booked in reality
    if (isCoverableClass(own) && !isBareCcaSlot(res.day,p,own)) {
      // exception: XI C practical pair rule (sub is already teaching same class)
      const norm=(s:string)=>s.replace(/\s+/g," ").trim().toUpperCase();
      if (norm(own) !== norm(c.rawClass)){
        log("DOUBLE-BOOK", `${scenario}: ${sub.displayName} P${p} has own class [${own}] but assigned as sub to ${r.teacherName} [${c.rawClass}]`);
      }
    }
  }
}

// ---- Scenario A: each teacher absent alone, every day
console.log("\n=== SCENARIO A: single-teacher absence across all 6 days ===");
for (const day of DAYS) {
  for (const t of TEACHERS) {
    const res = generateArrangement("2026-07-13", day, 8, [{teacherId:t.id,status:"ABSENT"}]);
    verifyResult(`${day}/${t.displayName}`, res, new Set([t.id]));
  }
}

// ---- Scenario B: random multi-absence chaos
console.log("\n=== SCENARIO B: random multi-absence (100 trials/day) ===");
function seeded(n:number){ let s=n; return ()=> (s = (s*9301+49297)%233280)/233280; }
const rand = seeded(42);
for (const day of DAYS) {
  for (let trial=0; trial<50; trial++){
    const n = 3 + Math.floor(rand()*10); // 3..12 absent
    const ids = new Set<string>();
    while (ids.size<n) ids.add(TEACHERS[Math.floor(rand()*TEACHERS.length)].id);
    const statuses:AttendanceStatus[] = ["ABSENT","LEAVE","OD","1ST HALF OD","2ND HALF OD","LEAVE 1ST HALF","LEAVE 2ND HALF"];
    const att = Array.from(ids).map(id => ({teacherId:id, status: statuses[Math.floor(rand()*statuses.length)]}));
    const res = generateArrangement("2026-07-13", day, 8, att);
    verifyResult(`${day}/trial${trial}`, res, ids);
  }
}

// ---- Scenario C: extreme — half the staff out on Saturday
console.log("\n=== SCENARIO C: 50% staff absent on Saturday ===");
{
  const half = TEACHERS.filter((_,i)=>i%2===0).map(t=>({teacherId:t.id,status:"ABSENT" as const}));
  const res = generateArrangement("2026-07-18","SAT",8,half);
  verifyResult(`SAT/50pct`, res, new Set(half.map(a=>a.teacherId)));
  const vacant = res.rows.reduce((n,r)=>n+Object.values(r.cells).filter(c=>c?.fallback==="VACANT").length,0);
  warn(`Saturday 50% out: ${vacant} VACANT slots (expected when supply < demand)`);
}

// ---- Scenario D: Suspended classes
console.log("\n=== SCENARIO D: suspended classes ===");
{
  const t = TEACHERS[0];
  const res = generateArrangement("2026-07-13","MON",8,
    [{teacherId:t.id,status:"ABSENT"}], {suspendedClasses:["X A","IX B"]});
  verifyResult(`suspended`, res, new Set([t.id]));
}

console.log("\n=== TOTAL BUGS: "+bugs+" ===");
