// Rule registry keyed by candidate_type. Pure module.
// STATIC ISOLATION CHECK (enforced by CI grep in package scripts):
// files under this directory MUST NOT import supabase-js, ../../context.ts,
// or ../../audit.ts. This module and its siblings must remain pure.

import type { Rule } from "../types.ts";
import { teacherRules } from "./teacher.ts";
import { subjectRules } from "./subject.ts";
import { roomRules } from "./room.ts";
import { sectionRules } from "./section.ts";
import { timetableSlotRules } from "./timetable_slot.ts";
import { personRoleRules } from "./person_role.ts";
import { commonRules } from "./common.ts";

export const rulesByType: Record<string, Rule[]> = {
  teacher: teacherRules,
  subject: subjectRules,
  room: roomRules,
  section: sectionRules,
  timetable_slot: timetableSlotRules,
  person_role: personRoleRules,
  other: commonRules,
};
