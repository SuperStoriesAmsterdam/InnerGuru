#!/usr/bin/env node
/**
 * CLI interface for InnerGuru — runs a full CT session from the terminal.
 *
 * Usage:
 *   npx tsx cli/index.ts              # Anthropic API (needs ANTHROPIC_API_KEY)
 *   npx tsx cli/index.ts --mock       # Mock provider (no API calls)
 *   npx tsx cli/index.ts --debug      # Show state IDs and variable changes
 *   npx tsx cli/index.ts --session-log session.json   # Write session JSON on exit
 */

import * as readline from "readline";
import { readFileSync, writeFileSync } from "fs";
import { resolve } from "path";

import { Engine, type EngineResult } from "../engine/engine";
import { ScriptSchema, type Script } from "../engine/types";
import type { LLMProvider } from "../engine/llm-provider";
import { MockLLMProvider, AnthropicLLMProvider } from "../engine/llm-provider";
import type { Session } from "../engine/session";

// ── CLI Argument Parsing ────────────────────────────────────────────

interface CLIOptions {
  mock: boolean;
  debug: boolean;
  sessionLog: string | null;
}

function parseArgs(args: string[]): CLIOptions {
  const opts: CLIOptions = { mock: false, debug: false, sessionLog: null };
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--mock") opts.mock = true;
    else if (args[i] === "--debug") opts.debug = true;
    else if (args[i] === "--session-log") {
      // If next arg exists and is not a flag, use it as filename; otherwise auto-generate
      if (i + 1 < args.length && !args[i + 1].startsWith("--")) {
        opts.sessionLog = args[++i];
      } else {
        opts.sessionLog = `session-${Date.now()}.json`;
      }
    }
  }
  return opts;
}

// ── Helpers ─────────────────────────────────────────────────────────

let PROMPT_PAUSE_MS = 500;
const BLUE = "\x1b[34m";
const DIM = "\x1b[2m";
const GREEN = "\x1b[32m";
const YELLOW = "\x1b[33m";
const CYAN = "\x1b[36m";
const RED = "\x1b[31m";
const BOLD = "\x1b[1m";
const RESET = "\x1b[0m";

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

function loadScript(filename: string): Script {
  const filePath = resolve(import.meta.dirname, "..", filename);
  const raw = JSON.parse(readFileSync(filePath, "utf-8"));
  return ScriptSchema.parse(raw);
}

function printPrompt(text: string): void {
  const wrapped = wordWrap(text, 78);
  console.log(`\n${BLUE}${wrapped}${RESET}`);
}

function printLLMResponse(text: string): void {
  const wrapped = wordWrap(text, 78);
  console.log(`\n${CYAN}${wrapped}${RESET}`);
}

function printDebug(msg: string): void {
  console.log(`${DIM}  [debug] ${msg}${RESET}`);
}

function printInfo(msg: string): void {
  console.log(`${GREEN}${msg}${RESET}`);
}

function printError(msg: string): void {
  console.log(`${RED}${msg}${RESET}`);
}

function wordWrap(text: string, width: number): string {
  const lines: string[] = [];
  for (const paragraph of text.split("\n")) {
    if (paragraph.length <= width) {
      lines.push(paragraph);
      continue;
    }
    const words = paragraph.split(/\s+/);
    let line = "";
    for (const word of words) {
      if (line.length + word.length + 1 > width && line.length > 0) {
        lines.push(line);
        line = word;
      } else {
        line = line ? `${line} ${word}` : word;
      }
    }
    if (line) lines.push(line);
  }
  return lines.join("\n");
}

let rlClosed = false;
const lineQueue: string[] = [];
let lineResolver: ((line: string | null) => void) | null = null;

function setupLineReader(rl: readline.Interface): void {
  rl.on("line", (line) => {
    if (lineResolver) {
      const resolve = lineResolver;
      lineResolver = null;
      resolve(line);
    } else {
      lineQueue.push(line);
    }
  });
  rl.on("close", () => {
    rlClosed = true;
    if (lineResolver) {
      const resolve = lineResolver;
      lineResolver = null;
      resolve(null);
    }
  });
}

function askLine(_rl: readline.Interface, prompt: string): Promise<string | null> {
  process.stdout.write(prompt);
  if (lineQueue.length > 0) {
    return Promise.resolve(lineQueue.shift()!);
  }
  if (rlClosed) return Promise.resolve(null);
  return new Promise((resolve) => {
    lineResolver = resolve;
  });
}

// ── Display Helpers ─────────────────────────────────────────────────

/**
 * Display prompts from a result, skipping any that were already shown.
 * Returns the total number of prompt texts shown so far (for dedup tracking).
 */
async function displayNewPrompts(
  result: EngineResult,
  alreadyShown: Set<string>,
  debug: boolean
): Promise<void> {
  // The engine's auto-advance accumulates prompts from the departing state.
  // Skip prompts whose text was already displayed.
  const newPrompts = result.prompts.filter((p) => !alreadyShown.has(p.text));
  if (newPrompts.length === 0) return;

  if (debug) {
    printDebug(`state: ${result.current_state_id} | phase: ${result.phase}`);
  }

  for (let i = 0; i < newPrompts.length; i++) {
    const p = newPrompts[i];
    alreadyShown.add(p.text);

    if (i > 0) await sleep(PROMPT_PAUSE_MS);
    printPrompt(p.text);

    if (debug && p.pause_after) {
      printDebug(
        `pause: ${p.pause_after.type}` +
          (p.pause_after.duration_seconds
            ? ` ${p.pause_after.duration_seconds}s`
            : "") +
          (p.pause_after.breath_count
            ? ` ${p.pause_after.breath_count} breaths`
            : "")
      );
    }
  }
}

function displaySessionSummary(session: Session): void {
  const snap = session.toJSON();
  console.log(`\n${BOLD}═══ Session Summary ═══${RESET}`);
  console.log(`${DIM}Script: ${snap.script_id}${RESET}`);
  console.log(`${DIM}Final state: ${snap.current_state_id}${RESET}`);
  console.log(`${DIM}Steps: ${snap.history.length}${RESET}`);

  const vars = snap.variables;
  const interesting = Object.entries(vars).filter(
    ([, v]) => v !== null && !(Array.isArray(v) && v.length === 0)
  );
  if (interesting.length > 0) {
    console.log(`\n${BOLD}Variables:${RESET}`);
    for (const [key, value] of interesting) {
      const display = Array.isArray(value)
        ? value.join(" → ")
        : String(value);
      console.log(`  ${GREEN}${key}${RESET}: ${display}`);
    }
  }
}

// ── Core Session Loop ───────────────────────────────────────────────

/**
 * Process LLM work (extraction, evaluation, tasks) until the engine
 * reaches a phase that needs user input or is terminal. Displays LLM
 * task responses and new prompts as they appear.
 */
async function processAndDisplay(
  engine: Engine,
  sessionId: string,
  result: EngineResult,
  provider: LLMProvider,
  shown: Set<string>,
  debug: boolean
): Promise<EngineResult> {
  // Handle LLM task requests (non-blocking, display response)
  for (const taskReq of result.llm_task_requests) {
    if (debug) printDebug(`llm_task: ${taskReq.state_id}`);
    const session = engine.getSession(sessionId);
    const context = session.getAllVariables();
    const response = await provider.executeLLMTask(taskReq, context);
    printLLMResponse(response);
  }

  // Handle extraction
  if (result.extraction_request) {
    if (debug) {
      const targets = result.extraction_request.targets
        .map((t) => `${t.variable}(${t.action})`)
        .join(", ");
      printDebug(`extracting: ${targets}`);
    }
    const extractionResults = await provider.extract(result.extraction_request);
    if (debug) {
      for (const r of extractionResults) {
        printDebug(`  → ${r.variable} = ${JSON.stringify(r.value)}`);
      }
    }
    result = engine.applyExtractionResult(sessionId, extractionResults);

    // Display any new prompts from the state we advanced to
    await displayNewPrompts(result, shown, debug);

    // After extraction, may need evaluation — recurse
    return processAndDisplay(engine, sessionId, result, provider, shown, debug);
  }

  // Handle evaluation
  if (result.evaluation_request) {
    if (debug) {
      printDebug(
        `evaluating: ${result.evaluation_request.evaluation.output_key}`
      );
    }
    const evalResult = await provider.evaluate(result.evaluation_request);
    if (debug) {
      printDebug(
        `  → ${result.evaluation_request.evaluation.output_key} = ${evalResult}`
      );
    }
    result = engine.applyEvaluationResult(sessionId, {
      output_key: result.evaluation_request.evaluation.output_key,
      result: evalResult,
    });

    // Display any new prompts from the state we advanced to
    await displayNewPrompts(result, shown, debug);

    // After evaluation, the engine may have advanced and need more LLM work
    return processAndDisplay(engine, sessionId, result, provider, shown, debug);
  }

  return result;
}

async function runSession(
  engine: Engine,
  sessionId: string,
  initialResult: EngineResult,
  provider: LLMProvider,
  rl: readline.Interface,
  opts: CLIOptions
): Promise<Session> {
  // Track prompt texts shown before user input. Carried forward so the
  // engine's auto-advance chain (which re-includes the departing state's
  // prompts) doesn't cause duplicates.
  let shown = new Set<string>();
  let result = initialResult;

  // Display initial prompts and process any LLM work
  await displayNewPrompts(result, shown, opts.debug);
  result = await processAndDisplay(
    engine,
    sessionId,
    result,
    provider,
    shown,
    opts.debug
  );
  await displayNewPrompts(result, shown, opts.debug);

  // Main loop
  while (true) {
    // Terminal state — done
    if (result.is_terminal) {
      if (result.input.type !== "none") {
        const input = await askLine(rl, `\n${YELLOW}> ${RESET}`);
        if (input && input.trim()) {
          // Keep the shown set so terminal-state prompts aren't repeated
          result = engine.processInput(sessionId, input.trim());
          result = await processAndDisplay(
            engine,
            sessionId,
            result,
            provider,
            shown,
            opts.debug
          );
          await displayNewPrompts(result, shown, opts.debug);
        }
      }
      break;
    }

    // Wait for user input
    if (result.input.type === "none") {
      break;
    }

    let inputHint = "> ";
    if (result.input.type === "scale" && result.input.scale_range) {
      inputHint = `(${result.input.scale_range.min}-${result.input.scale_range.max}) > `;
    }

    const userInput = await askLine(rl, `\n${YELLOW}${inputHint}${RESET}`);
    if (userInput === null) break;
    if (!userInput.trim()) continue;

    // Process input. Keep `shown` so departing-state prompts are skipped.
    result = engine.processInput(sessionId, userInput.trim());

    // Process LLM work and display only new prompts
    result = await processAndDisplay(
      engine,
      sessionId,
      result,
      provider,
      shown,
      opts.debug
    );
    await displayNewPrompts(result, shown, opts.debug);
  }

  return engine.getSession(sessionId);
}

// ── Handoff ─────────────────────────────────────────────────────────

function performHandoff(
  engine: Engine,
  result: EngineResult,
  debug: boolean
): { sessionId: string; result: EngineResult } | null {
  if (!result.handoff_request) return null;

  const handoff = result.handoff_request;
  if (debug) {
    printDebug(`handoff → ${handoff.target_script}:${handoff.target_state}`);
    for (const [key, val] of Object.entries(handoff.resolved_variables)) {
      printDebug(`  ${key} = ${JSON.stringify(val)}`);
    }
  }

  printInfo(`\n── Transitioning to ${handoff.target_script} ──`);

  // Load the target script
  const targetScript = loadScript(`${handoff.target_script}.json`);
  const { sessionId, result: newResult } = engine.load(targetScript);

  // Apply mapped variables
  const session = engine.getSession(sessionId);
  for (const [varName, value] of Object.entries(handoff.resolved_variables)) {
    session.setVariable(varName, value);
  }

  // Override the initial state to the handoff target
  session.currentStateId = handoff.target_state;

  // Enter the target state (auto-advances if input:none)
  const freshResult = engine.enterCurrentState(sessionId);
  return { sessionId, result: freshResult };
}

// ── Main ────────────────────────────────────────────────────────────

async function main(): Promise<void> {
  const opts = parseArgs(process.argv.slice(2));

  // Create LLM provider
  let provider: LLMProvider;
  if (opts.mock) {
    printInfo("Using MockLLMProvider (no API calls)");
    provider = new MockLLMProvider();
    PROMPT_PAUSE_MS = 0;
  } else {
    if (!process.env.ANTHROPIC_API_KEY) {
      printError(
        "ANTHROPIC_API_KEY not set. Use --mock for testing without API calls."
      );
      process.exit(1);
    }
    printInfo("Using AnthropicLLMProvider");
    provider = new AnthropicLLMProvider();
  }

  // Set up readline
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
    terminal: process.stdin.isTTY ?? false,
  });
  setupLineReader(rl);

  // Graceful shutdown
  const sessions: Session[] = [];
  const cleanup = () => {
    if (opts.sessionLog && sessions.length > 0) {
      const logData = sessions.map((s) => s.toJSON());
      writeFileSync(
        opts.sessionLog,
        JSON.stringify(logData, null, 2),
        "utf-8"
      );
      printInfo(`\nSession log written to ${opts.sessionLog}`);
    }
    rl.close();
  };

  process.on("SIGINT", () => {
    console.log();
    cleanup();
    process.exit(0);
  });

  try {
    console.log(
      `\n${BOLD}═══════════════════════════════════════${RESET}`
    );
    console.log(`${BOLD}       InnerGuru — Core Transformation${RESET}`);
    console.log(
      `${BOLD}═══════════════════════════════════════${RESET}\n`
    );

    const engine = new Engine();

    // Start with Phase 0 (intake)
    if (opts.debug) printDebug("Loading ct-phase-0-intake.json");
    const phase0Script = loadScript("ct-phase-0-intake.json");
    let { sessionId, result } = engine.load(phase0Script);

    if (opts.debug) printDebug(`session: ${sessionId}`);

    // Run the intake session
    let session = await runSession(
      engine,
      sessionId,
      result,
      provider,
      rl,
      opts
    );
    sessions.push(session);

    // Check for handoff
    let lastResult = engine.getCurrentState(sessionId);
    let handoffData = performHandoff(engine, lastResult, opts.debug);

    // Follow handoff chain (Phase 0 → Phase 1-2)
    while (handoffData) {
      sessionId = handoffData.sessionId;
      result = handoffData.result;

      session = await runSession(
        engine,
        sessionId,
        result,
        provider,
        rl,
        opts
      );
      sessions.push(session);

      lastResult = engine.getCurrentState(sessionId);
      handoffData = performHandoff(engine, lastResult, opts.debug);
    }

    // Session complete
    displaySessionSummary(sessions[sessions.length - 1]);
  } catch (err) {
    printError(`\nError: ${err instanceof Error ? err.message : String(err)}`);
    if (opts.debug && err instanceof Error) {
      console.error(err.stack);
    }
  } finally {
    cleanup();
  }
}

main();
