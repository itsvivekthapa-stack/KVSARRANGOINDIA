import type { CandidateView, Finding, Rule } from "../types.ts";
import { commonRules, requiredFields } from "./common.ts";

const wellFormed: Rule = (c: CandidateView): Finding[] => {
  const findings: Finding[] = [];
  const day = c.payload["day_of_week"];
  const period = c.payload["period"];
  if (typeof day !== "number" || day < 1 || day > 7) {
    findings.push({
      candidateId: c.id,
      severity: "error",
      ruleKey: "timetable-slot-well-formed",
      detail: { field: "day_of_week", value: day },
    });
  }
  if (typeof period !== "number" || period < 1 || period > 20) {
    findings.push({
      candidateId: c.id,
      severity: "error",
      ruleKey: "timetable-slot-well-formed",
      detail: { field: "period", value: period },
    });
  }
  const isFree = c.payload["is_free"] === true;
  if (!isFree && !c.payload["subject_id"] && !c.payload["subject_code"]) {
    findings.push({
      candidateId: c.id,
      severity: "error",
      ruleKey: "timetable-slot-well-formed",
      detail: { field: "subject_id|subject_code", value: null },
    });
  }
  return findings;
};

export const timetableSlotRules: Rule[] = [
  requiredFields(["timetable_id"]),
  wellFormed,
  ...commonRules,
];
