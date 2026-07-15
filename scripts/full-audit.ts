import { TEACHERS, DAYS, isCoverableClass, isBareCcaSlot, teacherCategory, classKey } from "../src/lib/timetable";
import { generateArrangement, AttendanceStatus, absentPeriods } from "../src/lib/generator";

const RED=(s:string)=>`\x1b[31m${s}\x1b[0m`;const GRN=(s:string)=>`\x1b[32m${s}\x1b[0m`;const YLW=(s:string)=>`\x1b[33m${s}\x1b[0m`;
let bugs=0;const byTag=new Map<string,string[]>();
const log=(tag:string,msg:string)=>{bugs++;if(!byTag.has(tag))byTag.set(tag,[]);byTag.get(tag)!.push(msg);};

function verify(scen:string, res:ReturnType<typeof generateArrangement>, att:{teacherId:string;status:AttendanceStatus;customPeriods?:number[]}[]) {
  // per-teacher per-period absence map
  const absentAt = new Map<string, Set<number>>();
  for (const a of att) absentAt.set(a.teacherId, new Set(absentPeriods(a as any, res.periodCount)));

  // 1. Every ABSENT (that specific period) coverable slot must have a cell OR be validly deduped (shared slot with another absent teacher covered elsewhere).
  const rowByTeacher = new Map(res.rows.map(r=>[r.teacherId,r]));
  for (const a of att) {
    const teacher = TEACHERS.find(t=>t.id===a.teacherId)!;
    const absP = absentAt.get(a.teacherId)!;
    for (const p of absP){
      const raw = teacher.schedule[res.day][p];
      if (!(isCoverableClass(raw) || isBareCcaSlot(res.day,p,raw))) continue;
      const row = rowByTeacher.get(a.teacherId);
      const cell = row?.cells[p];
      if (cell) continue;
      // Not in own row — check dedup: is another absent teacher covering the exact same rawClass in same period?
      const norm=(s:string)=>s.replace(/\s+/g," ").trim().toUpperCase();
      const shared = att.some(a2 => {
        if (a2.teacherId===a.teacherId) return false;
        if (!absentAt.get(a2.teacherId)!.has(p)) return false;
        const t2 = TEACHERS.find(t=>t.id===a2.teacherId)!;
        return norm(t2.schedule[res.day][p]||"") === norm(raw);
      });
      if (!shared) log("MISSING-CELL", `${scen}: ${teacher.displayName} P${p} [${raw}] no cell`);
    }
  }

  // 2. Substitute cannot be absent AT THAT PERIOD
  for (const r of res.rows) for (let p=1;p<=res.periodCount;p++){
    const c=r.cells[p]; if(!c?.substituteId) continue;
    const subAbs = absentAt.get(c.substituteId);
    if (subAbs?.has(p)){
      const t = TEACHERS.find(x=>x.id===c.substituteId)!;
      log("ABSENT-AS-SUB", `${scen}: ${t.displayName} absent P${p} but used as sub for ${r.teacherName}`);
    }
  }

  // 3. PGT-only for XI/XII coverage
  for (const r of res.rows) for (let p=1;p<=res.periodCount;p++){
    const c=r.cells[p]; if(!c?.substituteId) continue;
    const sub = TEACHERS.find(t=>t.id===c.substituteId)!;
    const cat = teacherCategory(sub);
    const k = classKey(c.rawClass);
    const senior = (k && (k.startsWith("XI ")||k.startsWith("XII "))) || /\b(XI|XII)\b/.test(c.rawClass.toUpperCase().replace(/^CLA[-\s]+/,""));
    if (senior && cat!=="PGT")
      log("TGT-ON-SENIOR", `${scen}: ${sub.displayName}(${cat}) covering ${c.classLabel} for ${r.teacherName} P${p}`);
  }

  // 4. Same substitute in same period across two DIFFERENT classes = double-book (merged same class is OK)
  const perP = new Map<number, {sub:string,cls:string,merged?:string[]}[]>();
  for (const r of res.rows) for (let p=1;p<=res.periodCount;p++){
    const c=r.cells[p]; if(!c?.substituteId) continue;
    if(!perP.has(p)) perP.set(p,[]);
    perP.get(p)!.push({sub:c.substituteId,cls:(classKey(c.rawClass)||c.rawClass).toUpperCase(),merged:c.merged});
  }
  perP.forEach((arr,p)=>{
    const bySub=new Map<string,typeof arr>();
    arr.forEach(x=>{ if(!bySub.has(x.sub))bySub.set(x.sub,[]); bySub.get(x.sub)!.push(x); });
    bySub.forEach((items,sub)=>{
      if (items.length<2) return;
      // Allow if all share same merged group OR same class label
      const first=items[0]; const same = items.every(i=> i.cls===first.cls || (i.merged&&first.merged&&i.merged.join("+")===first.merged.join("+")));
      if (!same){
        const t = TEACHERS.find(x=>x.id===sub)!;
        log("REAL-DUP-SUB", `${scen}: ${t.displayName} in P${p} across classes ${items.map(i=>i.cls).join(", ")}`);
      }
    });
  });

  // 5. Substitute must have their own period genuinely free (not teaching a different coverable class)
  for (const r of res.rows) for (let p=1;p<=res.periodCount;p++){
    const c=r.cells[p]; if(!c?.substituteId) continue;
    const sub = TEACHERS.find(t=>t.id===c.substituteId)!;
    const own = sub.schedule[res.day][p];
    if (!isCoverableClass(own) || isBareCcaSlot(res.day,p,own)) continue;
    const norm=(s:string)=>s.replace(/\s+/g," ").trim().toUpperCase();
    if (norm(own)!==norm(c.rawClass)) log("DOUBLE-BOOK", `${scen}: ${sub.displayName} own[${own}] P${p} but sub for ${r.teacherName} [${c.rawClass}]`);
  }
}

for (const day of DAYS) {
  for (const t of TEACHERS) {
    const att = [{teacherId:t.id,status:"ABSENT" as const}];
    verify(`A/${day}/${t.displayName}`, generateArrangement("2026-07-13",day,8,att), att);
  }
}
function seeded(n:number){let s=n;return()=>{s=(s*9301+49297)%233280;return s/233280;};}
const rand=seeded(42);
for (const day of DAYS) for (let trial=0;trial<50;trial++){
  const n=3+Math.floor(rand()*10); const ids=new Set<string>();
  while(ids.size<n) ids.add(TEACHERS[Math.floor(rand()*TEACHERS.length)].id);
  const st:AttendanceStatus[]=["ABSENT","LEAVE","OD","1ST HALF OD","2ND HALF OD","LEAVE 1ST HALF","LEAVE 2ND HALF"];
  const att=Array.from(ids).map(id=>({teacherId:id,status:st[Math.floor(rand()*st.length)] as AttendanceStatus}));
  verify(`B/${day}/${trial}`, generateArrangement("2026-07-13",day,8,att), att);
}
{
  const half=TEACHERS.filter((_,i)=>i%2===0).map(t=>({teacherId:t.id,status:"ABSENT" as const}));
  verify(`C/SAT/50pct`, generateArrangement("2026-07-18","SAT",8,half), half);
}

console.log("\n=== SUMMARY ===");
byTag.forEach((msgs,tag)=>{
  console.log(RED(`[${tag}] ${msgs.length} occurrences`));
  msgs.slice(0,8).forEach(m=>console.log("  "+m));
  if (msgs.length>8) console.log(YLW(`  ... +${msgs.length-8} more`));
});
console.log("\nTOTAL:", bugs);
