/**
 * Core State Engine for InnerGuru.
 *
 * The engine loads a script, creates a session, and drives the state machine loop.
 * It does NOT call LLMs directly — it produces typed requests that an external
 * LLM provider fulfills, then consumes results to continue the loop.
 */

import { Session } from "./session";
import { resolveVariables, type ResolverContext } from "./variable-resolver";
import type {
  Script,
  State,
  Prompt,
  InputSpec,
  ExtractionTarget,
  LLMEvaluation,
  LLMTask,
  Handoff,
  Transition,
} from "./types";

// ── Processing Phases ───────────────────────────────────────────────

export type ProcessingPhase =
  | "awaiting_input"
  | "needs_extraction"
  | "needs_evaluation"
  | "ready_to_transition";

// ── Resolved Prompt ─────────────────────────────────────────────────

export interface ResolvedPrompt {
  text: string;
  label?: string;
  pause_after?: { type: string; duration_seconds?: number; breath_count?: number };
  script_reference?: string;
}

// ── LLM Request Types ───────────────────────────────────────────────

export interface ExtractionRequest {
  type: "extraction";
  state_id: string;
  user_input: string;
  targets: ExtractionTarget[];
  llm_instruction: string;
}

export interface EvaluationRequest {
  type: "evaluation";
  state_id: string;
  user_input: string;
  evaluation: LLMEvaluation;
}

export interface LLMTaskRequest {
  type: "llm_task";
  state_id: string;
  task: LLMTask;
  resolved_instruction: string;
}

export interface HandoffRequest {
  type: "handoff";
  target_script: string;
  target_state: string;
  variable_mapping: Record<string, string>;
  resolved_variables: Record<string, unknown>;
}

// ── Extraction / Evaluation Results ─────────────────────────────────

export interface ExtractionResultEntry {
  variable: string;
  value: unknown;
  action: "set" | "append";
}

export interface EvaluationResultData {
  output_key: string;
  result: string;
}

// ── Engine Result ───────────────────────────────────────────────────

export interface EngineResult {
  session_id: string;
  current_state_id: string;
  phase: ProcessingPhase;
  prompts: ResolvedPrompt[];
  input: InputSpec;
  extraction_request?: ExtractionRequest;
  evaluation_request?: EvaluationRequest;
  llm_task_requests: LLMTaskRequest[];
  handoff_request?: HandoffRequest;
  is_terminal: boolean;
  safety_check: boolean;
}

// ── Condition Evaluator ─────────────────────────────────────────────

export function evaluateCondition(
  condition: string | undefined,
  context: { variables: Record<string, unknown>; evalResults: Record<string, string> }
): boolean {
  if (!condition || condition === "always") return true;

  // Handle && (logical AND): split and evaluate each sub-condition
  if (condition.includes(" && ")) {
    const parts = condition.split(" && ");
    return parts.every((part) => evaluateCondition(part.trim(), context));
  }

  // eval.key == 'value'
  const evalMatch = condition.match(
    /^eval\.(\w+)\s*==\s*'([^']*)'$/
  );
  if (evalMatch) {
    const [, key, value] = evalMatch;
    return context.evalResults[key] === value;
  }

  // Non-eval condition using eval result key directly (e.g. "readiness == 'READY'")
  // Check if the LHS is an eval result key
  const quotedEqMatch = condition.match(
    /^(\w+)\s*==\s*'([^']*)'$/
  );
  if (quotedEqMatch) {
    const [, key, value] = quotedEqMatch;
    if (key in context.evalResults) {
      return context.evalResults[key] === value;
    }
    // Fall through to variable check
    const varValue = context.variables[key];
    return String(varValue) === value;
  }

  // var in ['A', 'B', ...]
  const inMatch = condition.match(
    /^(\w+)\s+in\s+\[([^\]]+)\]$/
  );
  if (inMatch) {
    const [, varName, listStr] = inMatch;
    // Check both eval results and variables
    const actualValue = varName in context.evalResults
      ? context.evalResults[varName]
      : context.variables[varName];
    const items = listStr.match(/'([^']*)'/g)?.map((s) => s.slice(1, -1)) ?? [];
    return items.includes(String(actualValue));
  }

  // var == value (unquoted — booleans, null, numbers)
  const eqMatch = condition.match(/^(\w+)\s*==\s*(.+)$/);
  if (eqMatch) {
    const [, varName, rawValue] = eqMatch;
    const actual = context.variables[varName];
    const expected = parseConditionValue(rawValue.trim());
    return actual === expected;
  }

  // var != value
  const neqMatch = condition.match(/^(\w+)\s*!=\s*(.+)$/);
  if (neqMatch) {
    const [, varName, rawValue] = neqMatch;
    const actual = context.variables[varName];
    const expected = parseConditionValue(rawValue.trim());
    return actual !== expected;
  }

  // var >= N (must be checked before >)
  const gteMatch = condition.match(/^(\w+)\s*>=\s*(.+)$/);
  if (gteMatch) {
    const [, varName, rawValue] = gteMatch;
    const actual = context.variables[varName];
    if (typeof actual !== "number") return false;
    return actual >= Number(rawValue.trim());
  }

  // var > N
  const gtMatch = condition.match(/^(\w+)\s*>\s*(.+)$/);
  if (gtMatch) {
    const [, varName, rawValue] = gtMatch;
    const actual = context.variables[varName];
    if (typeof actual !== "number") return false;
    return actual > Number(rawValue.trim());
  }

  // var <= N (must be checked before <)
  const lteMatch = condition.match(/^(\w+)\s*<=\s*(.+)$/);
  if (lteMatch) {
    const [, varName, rawValue] = lteMatch;
    const actual = context.variables[varName];
    if (typeof actual !== "number") return false;
    return actual <= Number(rawValue.trim());
  }

  // var < N
  const ltMatch = condition.match(/^(\w+)\s*<\s*(.+)$/);
  if (ltMatch) {
    const [, varName, rawValue] = ltMatch;
    const actual = context.variables[varName];
    if (typeof actual !== "number") return false;
    return actual < Number(rawValue.trim());
  }

  // Unknown condition format — default to false
  return false;
}

function parseConditionValue(raw: string): unknown {
  if (raw === "true") return true;
  if (raw === "false") return false;
  if (raw === "null") return null;
  // Quoted string
  if (raw.startsWith("'") && raw.endsWith("'")) return raw.slice(1, -1);
  // Number
  const num = Number(raw);
  if (!isNaN(num)) return num;
  return raw;
}

// ── Action Value Resolution ─────────────────────────────────────────

export function resolveActionValue(
  value: unknown,
  session: Session,
  userInput: string
): { resolvedValue: unknown; action: "set" | "append" } {
  // Booleans, numbers, null → pass through
  if (typeof value === "boolean" || typeof value === "number" || value === null) {
    return { resolvedValue: value, action: "set" };
  }

  if (typeof value !== "string") {
    return { resolvedValue: value, action: "set" };
  }

  const strVal = value as string;

  // "append:{variable_or_reference}" → parse prefix, resolve, return append action
  if (strVal.startsWith("append:")) {
    const inner = strVal.slice(7); // after "append:"
    const resolved = resolveStringRef(inner, session, userInput);
    return { resolvedValue: resolved, action: "append" };
  }

  // "IO_chain.length - 2" → evaluate array length expression
  const lengthExprMatch = strVal.match(/^(\w+)\.length\s*-\s*(\d+)$/);
  if (lengthExprMatch) {
    const [, arrName, subtractStr] = lengthExprMatch;
    const arr = session.getVariable(arrName);
    if (Array.isArray(arr)) {
      return { resolvedValue: arr.length - Number(subtractStr), action: "set" };
    }
    return { resolvedValue: 0, action: "set" };
  }

  // "{variable_name}" → resolve via variable-resolver
  if (strVal.startsWith("{") && strVal.endsWith("}")) {
    const resolved = resolveStringRef(strVal, session, userInput);
    return { resolvedValue: resolved, action: "set" };
  }

  // Plain string literal
  return { resolvedValue: strVal, action: "set" };
}

function resolveStringRef(ref: string, session: Session, userInput: string): unknown {
  // If it's a {placeholder}, resolve it
  if (ref.startsWith("{") && ref.endsWith("}")) {
    const varName = ref.slice(1, -1);
    if (varName === "user_response") return userInput;
    return session.getVariable(varName);
  }
  // Bare reference (used inside append:)
  if (ref === "{user_response}" || ref === "user_response") {
    return userInput;
  }
  // Check if it's a placeholder without braces used in append context
  const placeholderMatch = ref.match(/^\{(\w+)\}$/);
  if (placeholderMatch) {
    return session.getVariable(placeholderMatch[1]);
  }
  return ref;
}

// ── Engine Class ────────────────────────────────────────────────────

const MAX_AUTO_ADVANCE_DEPTH = 20;

interface SessionEntry {
  session: Session;
  phase: ProcessingPhase;
  lastUserInput: string;
  evalResults: Record<string, string>;
}

export class Engine {
  private sessions = new Map<string, SessionEntry>();
  private nextId = 1;

  /**
   * Load a script and create a new session. Auto-advances if the initial
   * state has input.type === "none".
   */
  load(script: Script): { sessionId: string; result: EngineResult } {
    const sessionId = `session_${this.nextId++}`;
    const session = new Session(script);

    const entry: SessionEntry = {
      session,
      phase: "awaiting_input",
      lastUserInput: "",
      evalResults: {},
    };
    this.sessions.set(sessionId, entry);

    const state = this.getStateObj(entry);

    // If initial state needs no input, auto-advance
    if (state.input.type === "none") {
      const result = this.autoAdvance(sessionId, entry, []);
      return { sessionId, result };
    }

    const result = this.buildResult(sessionId, entry);
    return { sessionId, result };
  }

  /**
   * Build an EngineResult from the current state (without advancing).
   */
  getCurrentState(sessionId: string): EngineResult {
    const entry = this.getEntry(sessionId);
    return this.buildResult(sessionId, entry);
  }

  /**
   * Enter the current state, auto-advancing if it has input.type === "none".
   * Used after handoff or manual state overrides.
   */
  enterCurrentState(sessionId: string): EngineResult {
    const entry = this.getEntry(sessionId);
    const state = this.getStateObj(entry);

    if (state.input.type === "none") {
      return this.autoAdvance(sessionId, entry, []);
    }

    entry.phase = "awaiting_input";
    return this.buildResult(sessionId, entry);
  }

  /**
   * Main loop entry: accept user input, record step, check extraction/evaluation
   * needs, transition or pause.
   */
  processInput(sessionId: string, userInput: string): EngineResult {
    const entry = this.getEntry(sessionId);

    if (entry.phase !== "awaiting_input") {
      throw new Error(
        `Cannot process input in phase "${entry.phase}" — expected "awaiting_input"`
      );
    }

    const state = this.getStateObj(entry);

    // Record the step
    entry.session.recordStep(state.id, userInput);
    entry.lastUserInput = userInput;
    entry.evalResults = {};

    // Check if extraction is needed
    if (state.extraction?.targets && state.extraction.targets.length > 0) {
      entry.phase = "needs_extraction";
      return this.buildResult(sessionId, entry);
    }

    // Check if evaluation is needed
    if (state.llm_evaluation) {
      entry.phase = "needs_evaluation";
      return this.buildResult(sessionId, entry);
    }

    // No LLM work needed — evaluate transitions directly
    return this.evaluateAndTransition(sessionId, entry);
  }

  /**
   * Apply extraction results from the LLM, then continue to evaluation or transition.
   */
  applyExtractionResult(
    sessionId: string,
    results: ExtractionResultEntry[]
  ): EngineResult {
    const entry = this.getEntry(sessionId);

    if (entry.phase !== "needs_extraction") {
      throw new Error(
        `Cannot apply extraction in phase "${entry.phase}" — expected "needs_extraction"`
      );
    }

    // Apply each extraction result
    for (const r of results) {
      if (r.action === "append") {
        entry.session.appendVariable(r.variable, r.value);
      } else {
        entry.session.setVariable(r.variable, r.value);
      }
    }

    const state = this.getStateObj(entry);

    // Check if evaluation is also needed
    if (state.llm_evaluation) {
      entry.phase = "needs_evaluation";
      return this.buildResult(sessionId, entry);
    }

    // No evaluation — transition
    return this.evaluateAndTransition(sessionId, entry);
  }

  /**
   * Apply evaluation result from the LLM, then evaluate transitions and advance.
   */
  applyEvaluationResult(
    sessionId: string,
    result: EvaluationResultData
  ): EngineResult {
    const entry = this.getEntry(sessionId);

    if (entry.phase !== "needs_evaluation") {
      throw new Error(
        `Cannot apply evaluation in phase "${entry.phase}" — expected "needs_evaluation"`
      );
    }

    // Store eval result
    entry.evalResults[result.output_key] = result.result;

    // Evaluate transitions and advance
    return this.evaluateAndTransition(sessionId, entry);
  }

  /**
   * Return the session for debugging/persistence.
   */
  getSession(sessionId: string): Session {
    return this.getEntry(sessionId).session;
  }

  // ── Private helpers ─────────────────────────────────────────────

  private getEntry(sessionId: string): SessionEntry {
    const entry = this.sessions.get(sessionId);
    if (!entry) {
      throw new Error(`Unknown session: ${sessionId}`);
    }
    return entry;
  }

  private getStateObj(entry: SessionEntry): State {
    const state = entry.session.script.states[entry.session.currentStateId];
    if (!state) {
      throw new Error(
        `State not found: ${entry.session.currentStateId}`
      );
    }
    return state;
  }

  private buildResolverContext(entry: SessionEntry): ResolverContext {
    return {
      variables: entry.session.getAllVariables(),
      userResponse: entry.lastUserInput,
    };
  }

  private resolvePrompts(state: State, entry: SessionEntry): ResolvedPrompt[] {
    const ctx = this.buildResolverContext(entry);
    const resolved: ResolvedPrompt[] = [];

    for (const prompt of state.prompts) {
      // Check conditional prompt
      if (prompt.condition) {
        const condResult = evaluateCondition(prompt.condition, {
          variables: entry.session.getAllVariables(),
          evalResults: entry.evalResults,
        });
        if (!condResult) continue;
      }

      const rp: ResolvedPrompt = {
        text: resolveVariables(prompt.text, ctx),
      };
      if (prompt.label) rp.label = prompt.label;
      if (prompt.pause_after) rp.pause_after = prompt.pause_after;
      if (prompt.script_reference) rp.script_reference = prompt.script_reference;
      resolved.push(rp);
    }

    return resolved;
  }

  private buildLLMTaskRequest(state: State, entry: SessionEntry): LLMTaskRequest | null {
    if (!state.llm_task) return null;
    const ctx = this.buildResolverContext(entry);
    return {
      type: "llm_task",
      state_id: state.id,
      task: state.llm_task,
      resolved_instruction: resolveVariables(state.llm_task.instruction, ctx),
    };
  }

  private buildResult(sessionId: string, entry: SessionEntry): EngineResult {
    const state = this.getStateObj(entry);
    const prompts = this.resolvePrompts(state, entry);
    const isTerminal = state.transitions.length === 0;
    const llmTaskRequests: LLMTaskRequest[] = [];
    const taskReq = this.buildLLMTaskRequest(state, entry);
    if (taskReq) llmTaskRequests.push(taskReq);

    const result: EngineResult = {
      session_id: sessionId,
      current_state_id: state.id,
      phase: entry.phase,
      prompts,
      input: state.input,
      llm_task_requests: llmTaskRequests,
      is_terminal: isTerminal,
      safety_check: state.safety_check ?? false,
    };

    // Extraction request
    if (entry.phase === "needs_extraction" && state.extraction?.targets) {
      result.extraction_request = {
        type: "extraction",
        state_id: state.id,
        user_input: entry.lastUserInput,
        targets: state.extraction.targets,
        llm_instruction: state.extraction.llm_instruction ?? "",
      };
    }

    // Evaluation request
    if (entry.phase === "needs_evaluation" && state.llm_evaluation) {
      result.evaluation_request = {
        type: "evaluation",
        state_id: state.id,
        user_input: entry.lastUserInput,
        evaluation: state.llm_evaluation,
      };
    }

    // Handoff request
    if (isTerminal && state.handoff) {
      const ctx = this.buildResolverContext(entry);
      const resolvedVars: Record<string, unknown> = {};
      for (const [targetVar, sourceExpr] of Object.entries(state.handoff.variable_mapping)) {
        resolvedVars[targetVar] = resolveVariables(sourceExpr, ctx);
      }
      result.handoff_request = {
        type: "handoff",
        target_script: state.handoff.target_script,
        target_state: state.handoff.target_state,
        variable_mapping: state.handoff.variable_mapping,
        resolved_variables: resolvedVars,
      };
    }

    return result;
  }

  /**
   * Evaluate transitions top-to-bottom, execute actions, advance state.
   * If the new state has input.type === "none", auto-advance.
   */
  private evaluateAndTransition(
    sessionId: string,
    entry: SessionEntry
  ): EngineResult {
    const state = this.getStateObj(entry);
    const transition = this.findMatchingTransition(state, entry);

    if (!transition) {
      // No matching transition — treat as terminal
      entry.phase = "awaiting_input";
      return this.buildResult(sessionId, entry);
    }

    // Execute transition actions
    this.executeActions(transition, entry);

    // Move to the next state
    entry.session.currentStateId = transition.target;
    entry.evalResults = {};

    const nextState = this.getStateObj(entry);

    // If the next state expects no input, auto-advance
    if (nextState.input.type === "none") {
      const prompts = this.resolvePrompts(state, entry);
      return this.autoAdvance(sessionId, entry, prompts);
    }

    // The next state expects input
    entry.phase = "awaiting_input";
    return this.buildResult(sessionId, entry);
  }

  /**
   * Auto-advance through states with input.type === "none".
   * Accumulates prompts from each chained state.
   * Stops when: state needs input, state needs LLM work, state is terminal, or max depth.
   */
  private autoAdvance(
    sessionId: string,
    entry: SessionEntry,
    accumulatedPrompts: ResolvedPrompt[],
    depth: number = 0
  ): EngineResult {
    if (depth >= MAX_AUTO_ADVANCE_DEPTH) {
      entry.phase = "awaiting_input";
      const result = this.buildResult(sessionId, entry);
      result.prompts = [...accumulatedPrompts, ...result.prompts];
      return result;
    }

    const state = this.getStateObj(entry);

    // Collect prompts from this state
    const statePrompts = this.resolvePrompts(state, entry);
    const allPrompts = [...accumulatedPrompts, ...statePrompts];

    // Collect LLM task if present (non-blocking)
    const llmTaskRequests: LLMTaskRequest[] = [];
    const taskReq = this.buildLLMTaskRequest(state, entry);
    if (taskReq) llmTaskRequests.push(taskReq);

    // Record step for auto-advanced states
    entry.session.recordStep(state.id, null);

    // Check if this state needs extraction (pauses)
    if (state.extraction?.targets && state.extraction.targets.length > 0) {
      entry.phase = "needs_extraction";
      const result = this.buildResult(sessionId, entry);
      result.prompts = allPrompts;
      // Merge any accumulated LLM task requests
      result.llm_task_requests = [...llmTaskRequests.slice(0, -1), ...result.llm_task_requests];
      return result;
    }

    // Check if this state needs evaluation (pauses)
    if (state.llm_evaluation) {
      entry.phase = "needs_evaluation";
      const result = this.buildResult(sessionId, entry);
      result.prompts = allPrompts;
      return result;
    }

    // Terminal state
    if (state.transitions.length === 0) {
      entry.phase = "awaiting_input";
      const result = this.buildResult(sessionId, entry);
      result.prompts = allPrompts;
      // Include accumulated LLM task requests
      if (llmTaskRequests.length > 0) {
        result.llm_task_requests = [
          ...llmTaskRequests.filter((r) => r.state_id !== state.id),
          ...result.llm_task_requests,
        ];
      }
      return result;
    }

    // Evaluate transitions
    const transition = this.findMatchingTransition(state, entry);
    if (!transition) {
      entry.phase = "awaiting_input";
      const result = this.buildResult(sessionId, entry);
      result.prompts = allPrompts;
      return result;
    }

    // Execute actions and move
    this.executeActions(transition, entry);
    entry.session.currentStateId = transition.target;
    entry.evalResults = {};

    const nextState = this.getStateObj(entry);

    // If next state also needs no input, continue auto-advancing
    if (nextState.input.type === "none") {
      return this.autoAdvance(sessionId, entry, allPrompts, depth + 1);
    }

    // Next state expects input — stop here
    entry.phase = "awaiting_input";
    const result = this.buildResult(sessionId, entry);
    result.prompts = [...allPrompts, ...result.prompts];
    // Include accumulated LLM task requests
    if (llmTaskRequests.length > 0) {
      const existing = new Set(result.llm_task_requests.map((r) => r.state_id));
      for (const req of llmTaskRequests) {
        if (!existing.has(req.state_id)) {
          result.llm_task_requests.unshift(req);
        }
      }
    }
    return result;
  }

  private findMatchingTransition(
    state: State,
    entry: SessionEntry
  ): Transition | null {
    const condCtx = {
      variables: entry.session.getAllVariables(),
      evalResults: entry.evalResults,
    };

    for (const t of state.transitions) {
      if (evaluateCondition(t.condition, condCtx)) {
        return t;
      }
    }
    return null;
  }

  private executeActions(transition: Transition, entry: SessionEntry): void {
    if (!transition.actions) return;

    for (const action of transition.actions) {
      const { resolvedValue, action: resolvedAction } = resolveActionValue(
        action.value,
        entry.session,
        entry.lastUserInput
      );

      switch (action.type) {
        case "set_variable":
          if (resolvedAction === "append") {
            entry.session.appendVariable(action.variable, resolvedValue);
          } else {
            entry.session.setVariable(action.variable, resolvedValue);
          }
          break;
        case "increment":
          entry.session.incrementVariable(action.variable);
          break;
        case "decrement":
          entry.session.decrementVariable(action.variable);
          break;
      }
    }
  }
}
