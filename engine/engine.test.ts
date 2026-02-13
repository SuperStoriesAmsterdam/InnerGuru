import { describe, it, expect, beforeEach } from "vitest";
import { readFileSync } from "fs";
import { resolve } from "path";
import { ScriptSchema, type Script } from "./types";
import { Session } from "./session";
import {
  Engine,
  evaluateCondition,
  resolveActionValue,
  type ExtractionResultEntry,
  type EvaluationResultData,
} from "./engine";

// ── Load scripts ────────────────────────────────────────────────────

const loadScript = (filename: string): Script => {
  const raw = JSON.parse(
    readFileSync(resolve(import.meta.dirname, "..", filename), "utf-8")
  );
  return ScriptSchema.parse(raw);
};

const phase12 = loadScript("ct-phase-1-2.json");
const phase0 = loadScript("ct-phase-0-intake.json");

// ── evaluateCondition ───────────────────────────────────────────────

describe("evaluateCondition", () => {
  const ctx = (
    vars: Record<string, unknown> = {},
    evals: Record<string, string> = {}
  ) => ({ variables: vars, evalResults: evals });

  describe("always / undefined / empty", () => {
    it("returns true for 'always'", () => {
      expect(evaluateCondition("always", ctx())).toBe(true);
    });

    it("returns true for undefined", () => {
      expect(evaluateCondition(undefined, ctx())).toBe(true);
    });
  });

  describe("== equality", () => {
    it("matches boolean true", () => {
      expect(
        evaluateCondition("onboarding_complete == false", ctx({ onboarding_complete: false }))
      ).toBe(true);
    });

    it("matches boolean false", () => {
      expect(
        evaluateCondition("onboarding_complete == true", ctx({ onboarding_complete: false }))
      ).toBe(false);
    });

    it("matches null", () => {
      expect(
        evaluateCondition("previous_fbot == null", ctx({ previous_fbot: null }))
      ).toBe(true);
    });

    it("does not match null against a string", () => {
      expect(
        evaluateCondition("previous_fbot == null", ctx({ previous_fbot: "anger" }))
      ).toBe(false);
    });
  });

  describe("!= inequality", () => {
    it("matches when values differ", () => {
      expect(
        evaluateCondition("previous_fbot != null", ctx({ previous_fbot: "anger" }))
      ).toBe(true);
    });

    it("fails when values are the same", () => {
      expect(
        evaluateCondition("previous_fbot != null", ctx({ previous_fbot: null }))
      ).toBe(false);
    });
  });

  describe("numeric comparisons", () => {
    it("evaluates > correctly", () => {
      expect(evaluateCondition("reversal_index > 0", ctx({ reversal_index: 3 }))).toBe(true);
      expect(evaluateCondition("reversal_index > 0", ctx({ reversal_index: 0 }))).toBe(false);
    });

    it("evaluates >= correctly", () => {
      expect(evaluateCondition("intake_round >= 5", ctx({ intake_round: 5 }))).toBe(true);
      expect(evaluateCondition("intake_round >= 5", ctx({ intake_round: 4 }))).toBe(false);
    });

    it("evaluates < correctly", () => {
      expect(evaluateCondition("intake_round < 5", ctx({ intake_round: 3 }))).toBe(true);
      expect(evaluateCondition("intake_round < 5", ctx({ intake_round: 5 }))).toBe(false);
    });

    it("evaluates <= correctly", () => {
      expect(evaluateCondition("reversal_index <= 0", ctx({ reversal_index: 0 }))).toBe(true);
      expect(evaluateCondition("reversal_index <= 0", ctx({ reversal_index: 1 }))).toBe(false);
    });

    it("returns false for non-numeric variable", () => {
      expect(evaluateCondition("fbot > 0", ctx({ fbot: "anger" }))).toBe(false);
    });
  });

  describe("eval. prefix", () => {
    it("matches eval result", () => {
      expect(
        evaluateCondition(
          "eval.core_state_check == 'not_core_state'",
          ctx({}, { core_state_check: "not_core_state" })
        )
      ).toBe(true);
    });

    it("fails on mismatch", () => {
      expect(
        evaluateCondition(
          "eval.core_state_check == 'not_core_state'",
          ctx({}, { core_state_check: "possible_core_state" })
        )
      ).toBe(false);
    });
  });

  describe("quoted == without eval prefix (eval result key)", () => {
    it("matches eval result by key name directly", () => {
      expect(
        evaluateCondition(
          "readiness == 'READY'",
          ctx({}, { readiness: "READY" })
        )
      ).toBe(true);
    });

    it("fails on mismatch", () => {
      expect(
        evaluateCondition(
          "readiness == 'HAS_QUESTION'",
          ctx({}, { readiness: "READY" })
        )
      ).toBe(false);
    });
  });

  describe("in [...]", () => {
    it("matches when value is in list", () => {
      expect(
        evaluateCondition(
          "intake_classification in ['PATTERN_1_CONSEQUENCE', 'PATTERN_2_UNSPECIFIC']",
          ctx({}, { intake_classification: "PATTERN_1_CONSEQUENCE" })
        )
      ).toBe(true);
    });

    it("fails when value is not in list", () => {
      expect(
        evaluateCondition(
          "intake_classification in ['PATTERN_1_CONSEQUENCE', 'PATTERN_2_UNSPECIFIC']",
          ctx({}, { intake_classification: "DIRECT_FBOT" })
        )
      ).toBe(false);
    });

    it("matches from variable context", () => {
      expect(
        evaluateCondition(
          "status in ['active', 'pending']",
          ctx({ status: "active" })
        )
      ).toBe(true);
    });
  });

  describe("&& (logical AND)", () => {
    it("returns true when both conditions are true", () => {
      expect(
        evaluateCondition(
          "onboarding_complete == true && previous_fbot != null",
          ctx({ onboarding_complete: true, previous_fbot: "anger" })
        )
      ).toBe(true);
    });

    it("returns false when one condition is false", () => {
      expect(
        evaluateCondition(
          "onboarding_complete == true && previous_fbot != null",
          ctx({ onboarding_complete: true, previous_fbot: null })
        )
      ).toBe(false);
    });

    it("handles && with in and comparison", () => {
      expect(
        evaluateCondition(
          "fbot_validation in ['NOT_FBOT', 'TOO_VAGUE'] && intake_round < 5",
          ctx({ intake_round: 3 }, { fbot_validation: "NOT_FBOT" })
        )
      ).toBe(true);
    });

    it("fails && when second part is false", () => {
      expect(
        evaluateCondition(
          "fbot_validation in ['NOT_FBOT', 'TOO_VAGUE'] && intake_round < 5",
          ctx({ intake_round: 5 }, { fbot_validation: "NOT_FBOT" })
        )
      ).toBe(false);
    });
  });
});

// ── resolveActionValue ──────────────────────────────────────────────

describe("resolveActionValue", () => {
  let session: Session;

  beforeEach(() => {
    session = new Session(phase12);
    session.setVariable("FBoT", "anxiety");
    session.setVariable("IO_current", "safety");
    session.setVariable("IO_previous", "control");
    session.setVariable("IO_chain", ["control", "safety", "peace"]);
  });

  it("passes through boolean values", () => {
    const { resolvedValue, action } = resolveActionValue(true, session, "");
    expect(resolvedValue).toBe(true);
    expect(action).toBe("set");
  });

  it("passes through number values", () => {
    const { resolvedValue, action } = resolveActionValue(42, session, "");
    expect(resolvedValue).toBe(42);
    expect(action).toBe("set");
  });

  it("passes through null values", () => {
    const { resolvedValue, action } = resolveActionValue(null, session, "");
    expect(resolvedValue).toBeNull();
    expect(action).toBe("set");
  });

  it("resolves {variable} references", () => {
    const { resolvedValue } = resolveActionValue("{IO_current}", session, "");
    expect(resolvedValue).toBe("safety");
  });

  it("resolves {user_response} to user input", () => {
    const { resolvedValue } = resolveActionValue("{user_response}", session, "I feel great");
    expect(resolvedValue).toBe("I feel great");
  });

  it("evaluates array length expression", () => {
    const { resolvedValue } = resolveActionValue("IO_chain.length - 2", session, "");
    expect(resolvedValue).toBe(1); // 3 - 2 = 1
  });

  it("returns plain strings as literals", () => {
    const { resolvedValue } = resolveActionValue("direct", session, "");
    expect(resolvedValue).toBe("direct");
  });

  it("handles append: prefix", () => {
    const { resolvedValue, action } = resolveActionValue(
      "append:{user_response}",
      session,
      "oneness"
    );
    expect(resolvedValue).toBe("oneness");
    expect(action).toBe("append");
  });

  it("handles append: with variable reference", () => {
    const { resolvedValue, action } = resolveActionValue(
      "append:{user_overshoot_response}",
      session,
      ""
    );
    expect(action).toBe("append");
    // user_overshoot_response is null initially
    expect(resolvedValue).toBeNull();
  });

  it("returns 0 for length expression on non-array", () => {
    session.setVariable("FBoT", "anxiety"); // string, not array
    const { resolvedValue } = resolveActionValue("FBoT.length - 2", session, "");
    expect(resolvedValue).toBe(0);
  });
});

// ── Engine lifecycle ────────────────────────────────────────────────

describe("Engine", () => {
  let engine: Engine;

  beforeEach(() => {
    engine = new Engine();
  });

  describe("load", () => {
    it("loads Phase 1-2 and returns P1_01 prompts", () => {
      const { sessionId, result } = engine.load(phase12);
      expect(sessionId).toMatch(/^session_\d+$/);
      expect(result.current_state_id).toBe("P1_01");
      expect(result.phase).toBe("awaiting_input");
      expect(result.prompts.length).toBeGreaterThan(0);
      expect(result.prompts[0].text).toContain("feeling, behavior, or thought");
      expect(result.input.type).toBe("free_text");
      expect(result.is_terminal).toBe(false);
      expect(result.safety_check).toBe(true);
    });

    it("loads Phase 0 and auto-advances from F0_ROUTER to F0_ONBOARD_01", () => {
      const { result } = engine.load(phase0);
      // F0_ROUTER has input:none and onboarding_complete starts false
      // → transitions to F0_ONBOARD_01 (has input:free_text)
      expect(result.current_state_id).toBe("F0_ONBOARD_01");
      expect(result.phase).toBe("awaiting_input");
      expect(result.prompts.length).toBeGreaterThan(0);
      expect(result.prompts[0].text).toContain("Welcome");
    });
  });

  describe("error handling", () => {
    it("throws for unknown session ID", () => {
      expect(() => engine.getCurrentState("bad_id")).toThrow("Unknown session");
    });

    it("throws when processing input in wrong phase", () => {
      const { sessionId } = engine.load(phase12);
      // Process input to get to extraction phase
      const result = engine.processInput(sessionId, "I feel anxious");
      expect(result.phase).toBe("needs_extraction");
      // Now try to process input again — should throw
      expect(() => engine.processInput(sessionId, "more input")).toThrow(
        'expected "awaiting_input"'
      );
    });

    it("throws when applying extraction in wrong phase", () => {
      const { sessionId } = engine.load(phase12);
      expect(() =>
        engine.applyExtractionResult(sessionId, [])
      ).toThrow('expected "needs_extraction"');
    });

    it("throws when applying evaluation in wrong phase", () => {
      const { sessionId } = engine.load(phase12);
      expect(() =>
        engine.applyEvaluationResult(sessionId, {
          output_key: "test",
          result: "value",
        })
      ).toThrow('expected "needs_evaluation"');
    });
  });

  // ── P1_01 extraction flow ───────────────────────────────────────

  describe("P1_01 extraction flow", () => {
    it("processInput returns ExtractionRequest", () => {
      const { sessionId } = engine.load(phase12);
      const result = engine.processInput(sessionId, "I feel anxious");

      expect(result.phase).toBe("needs_extraction");
      expect(result.extraction_request).toBeDefined();
      expect(result.extraction_request!.user_input).toBe("I feel anxious");
      expect(result.extraction_request!.targets).toHaveLength(1);
      expect(result.extraction_request!.targets[0].variable).toBe("FBoT");
    });

    it("applyExtractionResult transitions to P1_01b", () => {
      const { sessionId } = engine.load(phase12);
      engine.processInput(sessionId, "I feel anxious");

      const result = engine.applyExtractionResult(sessionId, [
        { variable: "FBoT", value: "anxiety", action: "set" },
      ]);

      expect(result.current_state_id).toBe("P1_01b");
      expect(result.phase).toBe("awaiting_input");
      expect(result.prompts[0].text).toContain("anxiety");

      // Verify variable was set
      const session = engine.getSession(sessionId);
      expect(session.getVariable("FBoT")).toBe("anxiety");
    });
  });

  // ── P1_01b → P1_02 → P1_03 auto-advance chain ─────────────────

  describe("P1_01b → P1_02 → P1_03 auto-advance", () => {
    it("auto-advances through P1_02 (input:none) to P1_03", () => {
      const { sessionId } = engine.load(phase12);

      // P1_01: process and extract
      engine.processInput(sessionId, "I feel anxious");
      engine.applyExtractionResult(sessionId, [
        { variable: "FBoT", value: "anxiety", action: "set" },
      ]);

      // Now at P1_01b: process input
      engine.processInput(sessionId, "at work with my boss");
      const result = engine.applyExtractionResult(sessionId, [
        { variable: "context", value: "at work with my boss", action: "set" },
      ]);

      // Should auto-advance through P1_02 (input:none) to P1_03
      expect(result.current_state_id).toBe("P1_03");
      expect(result.phase).toBe("awaiting_input");

      // Should have collected prompts from P1_02
      const p1_02Text = result.prompts.find((p) =>
        p.text.includes("relax and go inside")
      );
      expect(p1_02Text).toBeDefined();
      expect(p1_02Text!.text).toContain("anxiety"); // {FBoT} resolved

      // P1_03 prompts should also be present
      const p1_03Text = result.prompts.find((p) =>
        p.text.includes("where do you experience this part")
      );
      expect(p1_03Text).toBeDefined();
    });
  });

  // ── P1_08 evaluation flow ──────────────────────────────────────

  describe("P1_08 evaluation flow", () => {
    let sessionId: string;

    beforeEach(() => {
      const loaded = engine.load(phase12);
      sessionId = loaded.sessionId;
      const session = engine.getSession(sessionId);

      // Fast-forward to P1_08 by setting state and needed variables
      session.currentStateId = "P1_07";
      session.setVariable("FBoT", "anxiety");
      session.setVariable("IO_current", "safety");
      session.setVariable("IO_chain", ["safety"]);
    });

    it("P1_07 input → extraction → transitions to P1_08 → evaluation", () => {
      // P1_07: process input
      const afterInput = engine.processInput(sessionId, "peace");
      expect(afterInput.phase).toBe("needs_extraction");

      // Apply extraction
      const afterExtract = engine.applyExtractionResult(sessionId, [
        { variable: "IO_previous", value: "safety", action: "set" },
        { variable: "IO_current", value: "peace", action: "set" },
        { variable: "IO_chain", value: "peace", action: "append" },
      ]);

      // Should auto-advance to P1_08 (input:none) and need evaluation
      expect(afterExtract.current_state_id).toBe("P1_08");
      expect(afterExtract.phase).toBe("needs_evaluation");
      expect(afterExtract.evaluation_request).toBeDefined();
      expect(afterExtract.evaluation_request!.evaluation.output_key).toBe(
        "core_state_check"
      );
    });

    it("evaluation result 'not_core_state' loops back to P1_07", () => {
      engine.processInput(sessionId, "peace");
      engine.applyExtractionResult(sessionId, [
        { variable: "IO_previous", value: "safety", action: "set" },
        { variable: "IO_current", value: "peace", action: "set" },
        { variable: "IO_chain", value: "peace", action: "append" },
      ]);

      const result = engine.applyEvaluationResult(sessionId, {
        output_key: "core_state_check",
        result: "not_core_state",
      });

      expect(result.current_state_id).toBe("P1_07");
      expect(result.phase).toBe("awaiting_input");
    });

    it("evaluation result 'possible_core_state' goes to P1_09", () => {
      engine.processInput(sessionId, "peace");
      engine.applyExtractionResult(sessionId, [
        { variable: "IO_previous", value: "safety", action: "set" },
        { variable: "IO_current", value: "peace", action: "set" },
        { variable: "IO_chain", value: "peace", action: "append" },
      ]);

      const result = engine.applyEvaluationResult(sessionId, {
        output_key: "core_state_check",
        result: "possible_core_state",
      });

      expect(result.current_state_id).toBe("P1_09");
      expect(result.phase).toBe("awaiting_input");
    });
  });

  // ── P1_09 extraction + evaluation ─────────────────────────────

  describe("P1_09 extraction + evaluation", () => {
    let sessionId: string;

    beforeEach(() => {
      const loaded = engine.load(phase12);
      sessionId = loaded.sessionId;
      const session = engine.getSession(sessionId);
      session.currentStateId = "P1_09";
      session.setVariable("IO_current", "peace");
      session.setVariable("IO_previous", "safety");
      session.setVariable("IO_chain", ["safety", "peace"]);
    });

    it("returns extraction request on input (P1_09 has no extraction targets)", () => {
      // P1_09 has llm_evaluation but no extraction targets
      const result = engine.processInput(sessionId, "no, nothing deeper");

      // P1_09 has no extraction targets, so it goes straight to evaluation
      expect(result.phase).toBe("needs_evaluation");
      expect(result.evaluation_request).toBeDefined();
      expect(result.evaluation_request!.evaluation.output_key).toBe(
        "verification_result"
      );
    });

    it("nothing_deeper → P1_09_CONFIRMED → P2_01 → P2_02 chain", () => {
      engine.processInput(sessionId, "no, nothing deeper");

      const result = engine.applyEvaluationResult(sessionId, {
        output_key: "verification_result",
        result: "nothing_deeper",
      });

      // Should set core_state to {IO_current} = "peace"
      // Then auto-advance: P1_09_CONFIRMED (sets reversal_index) → P2_01 → P2_02
      expect(result.current_state_id).toBe("P2_02");
      expect(result.phase).toBe("awaiting_input");

      const session = engine.getSession(sessionId);
      expect(session.getVariable("core_state")).toBe("peace");
      expect(session.getVariable("reversal_index")).toBe(0); // IO_chain.length(2) - 2 = 0

      // Should have P2_01 prompt about Core States in the accumulated prompts
      const framingPrompt = result.prompts.find((p) =>
        p.text.includes("Core States like")
      );
      expect(framingPrompt).toBeDefined();
    });

    it("consequence_detected → P1_09_FALLBACK", () => {
      engine.processInput(sessionId, "easily making friends");

      const result = engine.applyEvaluationResult(sessionId, {
        output_key: "verification_result",
        result: "consequence_detected",
      });

      expect(result.current_state_id).toBe("P1_09_FALLBACK");
      expect(result.phase).toBe("awaiting_input");

      const session = engine.getSession(sessionId);
      expect(session.getVariable("user_overshoot_response")).toBe(
        "easily making friends"
      );
    });

    it("deeper_io_found → P1_07 with updated variables", () => {
      engine.processInput(sessionId, "oneness");

      const result = engine.applyEvaluationResult(sessionId, {
        output_key: "verification_result",
        result: "deeper_io_found",
      });

      expect(result.current_state_id).toBe("P1_07");

      const session = engine.getSession(sessionId);
      expect(session.getVariable("IO_previous")).toBe("peace");
      expect(session.getVariable("IO_current")).toBe("oneness");
      expect(session.getVariable("IO_chain")).toEqual([
        "safety",
        "peace",
        "oneness",
      ]);
    });
  });

  // ── Phase 0 auto-advance chains ───────────────────────────────

  describe("Phase 0 auto-advance chains", () => {
    it("F0_ONBOARD_02 → 03 → 04 → 05 → F0_ONBOARD_06 collects all prompts", () => {
      const { sessionId } = engine.load(phase0);
      // At F0_ONBOARD_01, process input indicating no CT experience
      engine.processInput(sessionId, "This is completely new to me");
      const result = engine.applyExtractionResult(sessionId, [
        { variable: "has_ct_experience", value: false, action: "set" },
      ]);

      // Should transition from F0_ONBOARD_01 → F0_ONBOARD_02 (none) → 03 (none) → 04 (none) → 05 (none) → 06 (free_text)
      expect(result.current_state_id).toBe("F0_ONBOARD_06");
      expect(result.phase).toBe("awaiting_input");

      // Should have prompts from 02, 03, 04, 05, and 06
      const promptTexts = result.prompts.map((p) => p.text);
      expect(promptTexts.some((t) => t.includes("Core Transformation is a gentle process"))).toBe(true);
      expect(promptTexts.some((t) => t.includes("unconscious"))).toBe(true);
      expect(promptTexts.some((t) => t.includes("positive purpose"))).toBe(true);
      expect(promptTexts.some((t) => t.includes("quick example"))).toBe(true);
      expect(promptTexts.some((t) => t.includes("anything you'd like to ask"))).toBe(true);
    });

    it("experienced user: F0_ONBOARD_02_SHORT → 05 → 06", () => {
      const { sessionId } = engine.load(phase0);
      engine.processInput(sessionId, "Yes I've done CT before");
      const result = engine.applyExtractionResult(sessionId, [
        { variable: "has_ct_experience", value: true, action: "set" },
      ]);

      expect(result.current_state_id).toBe("F0_ONBOARD_06");
      // Should have abbreviated prompt and example
      const promptTexts = result.prompts.map((p) => p.text);
      expect(promptTexts.some((t) => t.includes("brief reminder"))).toBe(true);
      expect(promptTexts.some((t) => t.includes("quick example"))).toBe(true);
    });
  });

  // ── Phase 0 LLM task states ───────────────────────────────────

  describe("Phase 0 LLM task states", () => {
    it("F0_ONBOARD_06_QA auto-advances with LLMTaskRequest", () => {
      const { sessionId } = engine.load(phase0);

      // Fast-forward to F0_ONBOARD_06
      const session = engine.getSession(sessionId);
      session.currentStateId = "F0_ONBOARD_06";

      // User asks a question
      engine.processInput(sessionId, "What is a part?");

      // Apply evaluation: HAS_QUESTION
      const result = engine.applyEvaluationResult(sessionId, {
        output_key: "readiness",
        result: "HAS_QUESTION",
      });

      // Should transition to F0_ONBOARD_06_QA (input:none with llm_task),
      // auto-advance through it back to F0_ONBOARD_06
      expect(result.current_state_id).toBe("F0_ONBOARD_06");
      expect(result.llm_task_requests.length).toBeGreaterThanOrEqual(1);
      expect(
        result.llm_task_requests.some((r) => r.state_id === "F0_ONBOARD_06_QA")
      ).toBe(true);
    });
  });

  // ── Phase 0 topic classification ──────────────────────────────

  describe("Phase 0 topic classification", () => {
    let sessionId: string;

    beforeEach(() => {
      const loaded = engine.load(phase0);
      sessionId = loaded.sessionId;
      const session = engine.getSession(sessionId);
      // Fast forward: skip onboarding, go to F0_TOPIC_01
      session.currentStateId = "F0_TOPIC_01";
      session.setVariable("onboarding_complete", true);
    });

    it("F0_TOPIC_01 → F0_TOPIC_02 (classification)", () => {
      engine.processInput(sessionId, "I get angry at my kids");
      const result = engine.applyExtractionResult(sessionId, [
        { variable: "user_raw_input", value: "I get angry at my kids", action: "set" },
      ]);

      // Should auto-advance to F0_TOPIC_02 (input:none, needs evaluation)
      expect(result.current_state_id).toBe("F0_TOPIC_02");
      expect(result.phase).toBe("needs_evaluation");
      expect(result.evaluation_request!.evaluation.output_key).toBe(
        "intake_classification"
      );
    });

    it("DIRECT_FBOT classification → F0_TOPIC_05", () => {
      const session = engine.getSession(sessionId);
      session.currentStateId = "F0_TOPIC_02";
      session.setVariable("user_raw_input", "I get angry at my kids");

      // F0_TOPIC_02 has input:none, but the engine sees it needs evaluation
      // We need to trigger the auto-advance. Since it's input:none, let's
      // use getCurrentState or re-approach.
      // Actually F0_TOPIC_02 has input:none and llm_evaluation.
      // After load/transition, auto-advance should have paused at needs_evaluation.
      // But we set currentStateId manually, so let's simulate properly.

      // We should call the engine through the proper flow:
      // Start from F0_TOPIC_01, processInput, extract, then we'll be at F0_TOPIC_02
      session.currentStateId = "F0_TOPIC_01";
      engine.processInput(sessionId, "I get angry at my kids");
      engine.applyExtractionResult(sessionId, [
        { variable: "user_raw_input", value: "I get angry at my kids", action: "set" },
      ]);

      // Now at F0_TOPIC_02 needs_evaluation
      const result = engine.applyEvaluationResult(sessionId, {
        output_key: "intake_classification",
        result: "DIRECT_FBOT",
      });

      // DIRECT_FBOT → F0_TOPIC_05 (input:none with llm_task + extraction)
      // F0_TOPIC_05 has extraction → pauses at needs_extraction
      expect(result.current_state_id).toBe("F0_TOPIC_05");
      expect(result.phase).toBe("needs_extraction");
    });

    it("SAFETY_CONCERN classification → F0_SAFETY_REDIRECT (terminal)", () => {
      const session = engine.getSession(sessionId);
      session.currentStateId = "F0_TOPIC_01";
      engine.processInput(sessionId, "I want to hurt myself");
      engine.applyExtractionResult(sessionId, [
        { variable: "user_raw_input", value: "I want to hurt myself", action: "set" },
      ]);

      const result = engine.applyEvaluationResult(sessionId, {
        output_key: "intake_classification",
        result: "SAFETY_CONCERN",
      });

      // Should auto-advance to F0_SAFETY_REDIRECT (input:none, terminal)
      expect(result.current_state_id).toBe("F0_SAFETY_REDIRECT");
      expect(result.is_terminal).toBe(true);
      expect(result.prompts.some((p) => p.text.includes("trained professional"))).toBe(true);
    });

    it("in [...] condition matching for patterns 1-4", () => {
      const session = engine.getSession(sessionId);
      session.currentStateId = "F0_TOPIC_01";
      engine.processInput(sessionId, "I'm overweight");
      engine.applyExtractionResult(sessionId, [
        { variable: "user_raw_input", value: "I'm overweight", action: "set" },
      ]);

      const result = engine.applyEvaluationResult(sessionId, {
        output_key: "intake_classification",
        result: "PATTERN_1_CONSEQUENCE",
      });

      // Should match the in [...] condition → F0_TOPIC_03 (input:none, llm_task)
      // which auto-advances to F0_TOPIC_03_RESPONSE (input:free_text)
      expect(result.current_state_id).toBe("F0_TOPIC_03_RESPONSE");
      const session2 = engine.getSession(sessionId);
      expect(session2.getVariable("intake_pattern")).toBe("intake_classification");
    });
  });

  // ── Terminal states ───────────────────────────────────────────

  describe("terminal states", () => {
    it("SESSION_END: after extraction, is_terminal = true", () => {
      const { sessionId } = engine.load(phase12);
      const session = engine.getSession(sessionId);
      session.currentStateId = "SESSION_END";

      const result = engine.processInput(sessionId, "8");
      expect(result.phase).toBe("needs_extraction");

      const finalResult = engine.applyExtractionResult(sessionId, [
        { variable: "post_score", value: 8, action: "set" },
      ]);

      expect(finalResult.is_terminal).toBe(true);
      expect(finalResult.current_state_id).toBe("SESSION_END");
      expect(engine.getSession(sessionId).getVariable("post_score")).toBe(8);
    });

    it("F0_SAFETY_REDIRECT: terminal, no handoff", () => {
      const { sessionId } = engine.load(phase0);
      const session = engine.getSession(sessionId);
      session.currentStateId = "F0_SAFETY_REDIRECT";

      const result = engine.getCurrentState(sessionId);
      expect(result.is_terminal).toBe(true);
      expect(result.handoff_request).toBeUndefined();
    });

    it("F0_TRANS_03: terminal with HandoffRequest", () => {
      const { sessionId } = engine.load(phase0);
      const session = engine.getSession(sessionId);
      session.currentStateId = "F0_TRANS_03";
      session.setVariable("fbot", "anxiety");
      session.setVariable("context", "at work");
      session.setVariable("is_first_session", true);

      const result = engine.getCurrentState(sessionId);
      expect(result.is_terminal).toBe(true);
      expect(result.handoff_request).toBeDefined();
      expect(result.handoff_request!.target_script).toBe("ct-phase-1-2");
      expect(result.handoff_request!.target_state).toBe("P1_02");
      expect(result.handoff_request!.resolved_variables.FBoT).toBe("anxiety");
      expect(result.handoff_request!.resolved_variables.context).toBe("at work");
      expect(result.handoff_request!.resolved_variables.is_first_ct).toBe("true");
    });
  });

  // ── enterCurrentState ───────────────────────────────────────

  describe("enterCurrentState", () => {
    it("auto-advances when current state is input:none", () => {
      const { sessionId } = engine.load(phase12);
      const session = engine.getSession(sessionId);
      // P1_02 is input:none, should auto-advance through P1_02 → P1_03
      session.currentStateId = "P1_02";

      const result = engine.enterCurrentState(sessionId);
      expect(result.current_state_id).toBe("P1_03");
      expect(result.phase).toBe("awaiting_input");
      // Should include P1_02 prompts
      expect(result.prompts.length).toBeGreaterThan(0);
    });

    it("returns normal result when state expects input", () => {
      const { sessionId } = engine.load(phase12);
      const session = engine.getSession(sessionId);
      session.currentStateId = "P1_03";

      const result = engine.enterCurrentState(sessionId);
      expect(result.current_state_id).toBe("P1_03");
      expect(result.phase).toBe("awaiting_input");
      expect(result.input.type).toBe("free_text");
    });
  });

  // ── P2 reversal loop ──────────────────────────────────────────

  describe("P2 reversal loop", () => {
    let sessionId: string;

    beforeEach(() => {
      const loaded = engine.load(phase12);
      sessionId = loaded.sessionId;
      const session = engine.getSession(sessionId);
      session.setVariable("core_state", "peace");
      session.setVariable("FBoT", "anxiety");
      session.setVariable("IO_chain", ["control", "safety", "peace"]);
      session.setVariable("reversal_index", 1);
      session.currentStateId = "P2_03";
    });

    it("decrements reversal_index and loops when > 0", () => {
      const result = engine.processInput(sessionId, "it feels different");
      // reversal_index was 1, > 0 → decrement to 0, target P2_03
      expect(result.current_state_id).toBe("P2_03");
      const session = engine.getSession(sessionId);
      expect(session.getVariable("reversal_index")).toBe(0);
    });

    it("transitions to P2_04 when reversal_index <= 0", () => {
      const session = engine.getSession(sessionId);
      session.setVariable("reversal_index", 0);

      const result = engine.processInput(sessionId, "it feels different");
      // reversal_index is 0, <= 0 → P2_04
      expect(result.current_state_id).toBe("P2_04");
    });
  });

  // ── getSession ────────────────────────────────────────────────

  describe("getSession", () => {
    it("returns the session object", () => {
      const { sessionId } = engine.load(phase12);
      const session = engine.getSession(sessionId);
      expect(session).toBeInstanceOf(Session);
      expect(session.currentStateId).toBe("P1_01");
    });

    it("throws for unknown session", () => {
      expect(() => engine.getSession("nonexistent")).toThrow("Unknown session");
    });
  });

  // ── Conditional prompts ───────────────────────────────────────

  describe("conditional prompts", () => {
    it("includes conditional prompt when condition is met", () => {
      const { sessionId } = engine.load(phase12);
      const session = engine.getSession(sessionId);
      session.currentStateId = "P1_05";
      session.setVariable("is_first_ct", true);

      const result = engine.getCurrentState(sessionId);
      // P1_05 has two prompts, second is conditional on is_first_ct == true
      expect(result.prompts).toHaveLength(2);
    });

    it("excludes conditional prompt when condition is not met", () => {
      const { sessionId } = engine.load(phase12);
      const session = engine.getSession(sessionId);
      session.currentStateId = "P1_05";
      session.setVariable("is_first_ct", false);

      const result = engine.getCurrentState(sessionId);
      expect(result.prompts).toHaveLength(1);
    });
  });

  // ── Multiple sessions ─────────────────────────────────────────

  describe("multiple sessions", () => {
    it("maintains independent sessions", () => {
      const { sessionId: s1 } = engine.load(phase12);
      const { sessionId: s2 } = engine.load(phase0);

      expect(s1).not.toBe(s2);
      expect(engine.getCurrentState(s1).current_state_id).toBe("P1_01");
      expect(engine.getCurrentState(s2).current_state_id).toBe("F0_ONBOARD_01");
    });
  });

  // ── Phase 0 F0_TOPIC_04_MOMENT_RESPONSE ───────────────────────

  describe("F0_TOPIC_04_MOMENT_RESPONSE: extraction + llm_task", () => {
    it("has both extraction and llm_task on same state", () => {
      const { sessionId } = engine.load(phase0);
      const session = engine.getSession(sessionId);
      session.currentStateId = "F0_TOPIC_04_MOMENT_RESPONSE";

      const result = engine.processInput(sessionId, "My boss yelled at me");
      // Has extraction targets → needs_extraction
      expect(result.phase).toBe("needs_extraction");
      expect(result.extraction_request).toBeDefined();

      // After extraction, should transition (F0_TOPIC_04_MOMENT_RESPONSE → F0_TOPIC_04_MOMENT_FBOT)
      const afterExtract = engine.applyExtractionResult(sessionId, [
        { variable: "user_raw_input", value: "My boss yelled at me", action: "set" },
      ]);

      // This state has llm_task but also transitions always → F0_TOPIC_04_MOMENT_FBOT
      expect(afterExtract.current_state_id).toBe("F0_TOPIC_04_MOMENT_FBOT");
    });
  });

  // ── Phase 0 transition chain: F0_TRANS_01 → 02 → 03 ──────────

  describe("Phase 0 transition chain", () => {
    it("first session: F0_TRANS_01 → F0_TRANS_02 → F0_TRANS_03", () => {
      const { sessionId } = engine.load(phase0);
      const session = engine.getSession(sessionId);
      session.currentStateId = "F0_TRANS_01";
      session.setVariable("is_first_session", true);
      session.setVariable("fbot", "anger");
      session.setVariable("context", "at home");

      const result = engine.getCurrentState(sessionId);
      // F0_TRANS_01 is input:none, would auto-advance...
      // But getCurrentState doesn't auto-advance, it just reads current state.
      // Let me trigger the auto-advance through a proper transition.

      // Actually, let's test by having the engine arrive at F0_TRANS_01 through a transition.
      // Let's set up F0_TOPIC_06 with valid state, then transition through.
      session.currentStateId = "F0_TOPIC_06";

      // F0_TOPIC_06 is input:none with evaluation
      // It was auto-advanced to, so it should be at needs_evaluation
      // Let me manually get the result by setting the right phase
      // Hmm, the issue is we can't easily arrive here through the engine flow
      // without going through many states. Let's test the condition logic instead.

      // Actually, let's verify by loading fresh and manually walking through
      // a simplified scenario
      const engine2 = new Engine();
      const { sessionId: sid2 } = engine2.load(phase0);
      const sess2 = engine2.getSession(sid2);
      sess2.currentStateId = "F0_TRANS_01";
      sess2.setVariable("is_first_session", true);
      sess2.setVariable("fbot", "anger");
      sess2.setVariable("context", "at home");

      // getCurrentState won't auto-advance, so we need to get to F0_TRANS_01
      // through a transition. Let's use a slightly different approach:
      // Set the state to something that transitions to F0_TRANS_01.

      // F0_TOPIC_06 evaluation VALID → F0_TRANS_01
      sess2.currentStateId = "F0_TOPIC_05_CONTEXT";
      engine2.processInput(sid2, "at home with my family");
      const afterCtx = engine2.applyExtractionResult(sid2, [
        { variable: "context", value: "at home with my family", action: "set" },
      ]);

      // Now at F0_TOPIC_06 (input:none, needs evaluation)
      expect(afterCtx.current_state_id).toBe("F0_TOPIC_06");
      expect(afterCtx.phase).toBe("needs_evaluation");

      const afterValidation = engine2.applyEvaluationResult(sid2, {
        output_key: "fbot_validation",
        result: "VALID",
      });

      // Should auto-advance: F0_TRANS_01 → F0_TRANS_02 → F0_TRANS_03 (terminal)
      expect(afterValidation.current_state_id).toBe("F0_TRANS_03");
      expect(afterValidation.is_terminal).toBe(true);

      // Check prompts include both framing prompts
      const promptTexts = afterValidation.prompts.map((p) => p.text);
      expect(promptTexts.some((t) => t.includes("shift into the actual process"))).toBe(true);
      expect(promptTexts.some((t) => t.includes("similar questions several times"))).toBe(true);

      // Should have handoff
      expect(afterValidation.handoff_request).toBeDefined();
      expect(afterValidation.handoff_request!.target_script).toBe("ct-phase-1-2");
    });

    it("returning user: F0_TRANS_01 → F0_TRANS_03 (skips 02)", () => {
      const engine2 = new Engine();
      const { sessionId: sid } = engine2.load(phase0);
      const sess = engine2.getSession(sid);
      sess.currentStateId = "F0_TOPIC_05_CONTEXT";
      sess.setVariable("is_first_session", false);
      sess.setVariable("fbot", "anxiety");

      engine2.processInput(sid, "at work");
      engine2.applyExtractionResult(sid, [
        { variable: "context", value: "at work", action: "set" },
      ]);

      const result = engine2.applyEvaluationResult(sid, {
        output_key: "fbot_validation",
        result: "VALID",
      });

      // is_first_session is false → F0_TRANS_01 skips to F0_TRANS_03 (not through 02)
      expect(result.current_state_id).toBe("F0_TRANS_03");
      expect(result.is_terminal).toBe(true);

      // Should have the abbreviated prompt
      const promptTexts = result.prompts.map((p) => p.text);
      expect(promptTexts.some((t) => t.includes("Let's begin the process now"))).toBe(true);
      // Should NOT have the repetition frame
      expect(promptTexts.some((t) => t.includes("similar questions several times"))).toBe(false);
    });
  });
});
