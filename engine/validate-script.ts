import { readFileSync } from "fs";
import { resolve } from "path";
import { ScriptSchema } from "./types";
import { fromZodError } from "zod-validation-error";

const filename = process.argv[2] ?? "ct-phase-1-2.json";
const scriptPath = resolve(import.meta.dirname, "..", filename);
const raw = JSON.parse(readFileSync(scriptPath, "utf-8"));

console.log(`Validating: ${filename}\n`);

const result = ScriptSchema.safeParse(raw);

if (result.success) {
  const script = result.data;
  const stateIds = Object.keys(script.states);
  const scriptId = script.script_id ?? script.metadata.id ?? "(none)";
  const scriptVersion = script.version ?? script.metadata.version ?? "(none)";

  console.log("Schema validation PASSED");
  console.log(`  script_id: ${scriptId}`);
  console.log(`  version:   ${scriptVersion}`);
  console.log(`  states:    ${stateIds.length}`);
  console.log(`  variables: ${Object.keys(script.variables).length}`);
  console.log(`  phases:    ${script.metadata.phases?.length ?? 0}`);

  // Cross-reference checks
  const errors: string[] = [];

  // initial_state must exist
  if (!script.states[script.initial_state]) {
    errors.push(`initial_state "${script.initial_state}" not found in states`);
  }

  // Every state key must match its id field
  for (const [key, state] of Object.entries(script.states)) {
    if (key !== state.id) {
      errors.push(`State key "${key}" does not match state.id "${state.id}"`);
    }
  }

  // Every transition target must reference an existing state
  for (const [stateId, state] of Object.entries(script.states)) {
    for (const transition of state.transitions) {
      if (!script.states[transition.target]) {
        errors.push(
          `State "${stateId}" has transition to unknown target "${transition.target}"`
        );
      }
    }
  }

  // Every extraction target must reference a defined variable
  for (const [stateId, state] of Object.entries(script.states)) {
    if (state.extraction?.targets) {
      for (const target of state.extraction.targets) {
        if (!script.variables[target.variable]) {
          errors.push(
            `State "${stateId}" extracts to unknown variable "${target.variable}"`
          );
        }
      }
    }
  }

  // Handoff targets should reference known scripts (log as info, not error)
  for (const [stateId, state] of Object.entries(script.states)) {
    if (state.handoff) {
      console.log(`\n  Handoff found in state "${stateId}":`);
      console.log(`    target_script: ${state.handoff.target_script}`);
      console.log(`    target_state:  ${state.handoff.target_state}`);
      console.log(`    variable_mapping: ${JSON.stringify(state.handoff.variable_mapping)}`);
    }
  }

  // Count llm_task states
  const llmTaskStates = stateIds.filter((id) => script.states[id].llm_task);
  if (llmTaskStates.length > 0) {
    console.log(`\n  LLM task states (${llmTaskStates.length}): ${llmTaskStates.join(", ")}`);
  }

  if (errors.length > 0) {
    console.log("\nCross-reference errors:");
    for (const err of errors) {
      console.log(`  - ${err}`);
    }
    process.exit(1);
  } else {
    console.log("\nCross-reference checks PASSED");
    console.log(`  All transition targets exist`);
    console.log(`  All state keys match state.id fields`);
    console.log(`  All extraction targets reference defined variables`);
  }
} else {
  console.error("Schema validation FAILED:\n");
  console.error(fromZodError(result.error).toString());
  process.exit(1);
}
