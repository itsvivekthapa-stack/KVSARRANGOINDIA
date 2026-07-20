// Pure engine entry point. Given an EngineInput, returns a deterministic
// EngineOutput. No side effects. No network. No DB.

import type { EngineInput, EngineOutput } from "./types.ts";
import { assign } from "./solver/assignment.ts";

export { ENGINE_VERSION } from "./types.ts";
export type { EngineInput, EngineOutput } from "./types.ts";

export function runEngine(input: EngineInput): EngineOutput {
  return assign(input);
}
