import { describe, it, expect, beforeEach } from "vitest";
import { MockLLMProvider } from "./llm-provider";
import type {
  ExtractionRequest,
  EvaluationRequest,
  LLMTaskRequest,
} from "./engine";

// ── Helpers ─────────────────────────────────────────────────────────

function makeExtractionRequest(
  overrides: Partial<ExtractionRequest> = {}
): ExtractionRequest {
  return {
    type: "extraction",
    state_id: "P1_01",
    user_input: "I feel anxious",
    targets: [
      { variable: "FBoT", action: "set", preserve_exact_words: true },
    ],
    llm_instruction: "Extract the feeling, behavior, or thought.",
    ...overrides,
  };
}

function makeEvaluationRequest(
  overrides: Partial<EvaluationRequest> = {}
): EvaluationRequest {
  return {
    type: "evaluation",
    state_id: "P1_08",
    user_input: "peace",
    evaluation: {
      task: "Determine whether the IO is a Core State",
      criteria: [
        {
          label: "IS a Core State",
          description: "A state of being that simply is.",
          examples: ["peace", "oneness", "beingness"],
        },
        {
          label: "NOT a Core State",
          description: "Not a core state.",
          examples: ["success", "money"],
        },
      ],
      output_key: "core_state_check",
      possible_outputs: ["not_core_state", "possible_core_state"],
      when_uncertain: "possible_core_state",
    },
    ...overrides,
  };
}

function makeLLMTaskRequest(
  overrides: Partial<LLMTaskRequest> = {}
): LLMTaskRequest {
  return {
    type: "llm_task",
    state_id: "F0_ONBOARD_06_QA",
    task: {
      instruction: "Answer the user's question about CT.",
      constraints: [
        "Only answer questions about CT method",
        "Keep answers under 100 words",
      ],
    },
    resolved_instruction: "Answer the user's question about CT.",
    ...overrides,
  };
}

// ── MockLLMProvider ─────────────────────────────────────────────────

describe("MockLLMProvider", () => {
  let provider: MockLLMProvider;

  beforeEach(() => {
    provider = new MockLLMProvider();
  });

  // ── extract() ──────────────────────────────────────────────────

  describe("extract()", () => {
    it("extracts FBoT from user input containing 'anxious'", async () => {
      const req = makeExtractionRequest({
        user_input: "I feel really anxious all the time",
      });
      const results = await provider.extract(req);
      expect(results).toHaveLength(1);
      expect(results[0].variable).toBe("FBoT");
      expect(results[0].value).toBe("anxiety");
      expect(results[0].action).toBe("set");
    });

    it("extracts FBoT from input containing 'angry'", async () => {
      const req = makeExtractionRequest({
        user_input: "I get angry at my kids",
      });
      const results = await provider.extract(req);
      expect(results[0].value).toBe("anger");
    });

    it("extracts FBoT from input containing 'sad'", async () => {
      const req = makeExtractionRequest({
        user_input: "I feel sad when I'm alone",
      });
      const results = await provider.extract(req);
      expect(results[0].value).toBe("sadness");
    });

    it("falls back to raw input for unrecognized FBoT", async () => {
      const req = makeExtractionRequest({
        user_input: "I procrastinate too much",
      });
      const results = await provider.extract(req);
      expect(results[0].value).toBe("I procrastinate too much");
    });

    it("extracts context as raw input", async () => {
      const req = makeExtractionRequest({
        targets: [
          { variable: "context", action: "set", preserve_exact_words: true },
        ],
        user_input: "at work when my boss criticizes me",
      });
      const results = await provider.extract(req);
      expect(results[0].variable).toBe("context");
      expect(results[0].value).toBe("at work when my boss criticizes me");
    });

    it("extracts part_location from input containing 'chest'", async () => {
      const req = makeExtractionRequest({
        state_id: "P1_03",
        targets: [
          { variable: "part_location", action: "set", preserve_exact_words: true },
        ],
        user_input: "I feel it in my chest",
      });
      const results = await provider.extract(req);
      expect(results[0].value).toBe("in my chest");
    });

    it("extracts has_ct_experience as boolean true", async () => {
      const req = makeExtractionRequest({
        state_id: "F0_ONBOARD_01",
        targets: [
          { variable: "has_ct_experience", action: "set", preserve_exact_words: false },
        ],
        user_input: "Yes, I've done it before",
      });
      const results = await provider.extract(req);
      expect(results[0].value).toBe(true);
    });

    it("extracts has_ct_experience as boolean false", async () => {
      const req = makeExtractionRequest({
        state_id: "F0_ONBOARD_01",
        targets: [
          { variable: "has_ct_experience", action: "set", preserve_exact_words: false },
        ],
        user_input: "No, this is completely new to me",
      });
      const results = await provider.extract(req);
      expect(results[0].value).toBe(false);
    });

    it("extracts numeric post_score", async () => {
      const req = makeExtractionRequest({
        state_id: "SESSION_END",
        targets: [
          { variable: "post_score", action: "set", preserve_exact_words: false },
        ],
        user_input: "8",
      });
      const results = await provider.extract(req);
      expect(results[0].value).toBe(8);
    });

    it("defaults post_score to 5 for non-numeric input", async () => {
      const req = makeExtractionRequest({
        state_id: "SESSION_END",
        targets: [
          { variable: "post_score", action: "set", preserve_exact_words: false },
        ],
        user_input: "pretty good",
      });
      const results = await provider.extract(req);
      expect(results[0].value).toBe(5);
    });

    it("extracts multiple targets at once", async () => {
      const req = makeExtractionRequest({
        state_id: "P1_07",
        targets: [
          { variable: "IO_previous", action: "set", preserve_exact_words: true },
          { variable: "IO_current", action: "set", preserve_exact_words: true },
          { variable: "IO_chain", action: "append", preserve_exact_words: true },
        ],
        user_input: "connection",
      });
      const results = await provider.extract(req);
      expect(results).toHaveLength(3);
      expect(results[0].variable).toBe("IO_previous");
      expect(results[1].variable).toBe("IO_current");
      expect(results[1].value).toBe("connection");
      expect(results[2].variable).toBe("IO_chain");
      expect(results[2].action).toBe("append");
    });

    it("extracts user_raw_input verbatim", async () => {
      const req = makeExtractionRequest({
        state_id: "F0_TOPIC_01",
        targets: [
          { variable: "user_raw_input", action: "set", preserve_exact_words: true },
        ],
        user_input: "I get angry at my kids when they don't listen",
      });
      const results = await provider.extract(req);
      expect(results[0].value).toBe(
        "I get angry at my kids when they don't listen"
      );
    });

    it("extracts fbot_type as 'feeling' for emotional words", async () => {
      const req = makeExtractionRequest({
        targets: [
          { variable: "fbot_type", action: "set", preserve_exact_words: false },
        ],
        user_input: "I feel anxious all the time",
      });
      const results = await provider.extract(req);
      expect(results[0].value).toBe("feeling");
    });

    it("extracts fbot_type as 'behavior' for behavioral words", async () => {
      const req = makeExtractionRequest({
        targets: [
          { variable: "fbot_type", action: "set", preserve_exact_words: false },
        ],
        user_input: "I bite my nails when stressed",
      });
      const results = await provider.extract(req);
      expect(results[0].value).toBe("behavior");
    });

    it("extracts fbot_type as 'thought' for cognitive words", async () => {
      const req = makeExtractionRequest({
        targets: [
          { variable: "fbot_type", action: "set", preserve_exact_words: false },
        ],
        user_input: "I keep thinking I'm worthless",
      });
      const results = await provider.extract(req);
      expect(results[0].value).toBe("thought");
    });

    it("extracts chosen_part_index as 0 for 'first'", async () => {
      const req = makeExtractionRequest({
        targets: [
          { variable: "chosen_part_index", action: "set", preserve_exact_words: false },
        ],
        user_input: "The first one",
      });
      const results = await provider.extract(req);
      expect(results[0].value).toBe(0);
    });

    it("extracts chosen_part_index as 1 for 'second'", async () => {
      const req = makeExtractionRequest({
        targets: [
          { variable: "chosen_part_index", action: "set", preserve_exact_words: false },
        ],
        user_input: "The second one please",
      });
      const results = await provider.extract(req);
      expect(results[0].value).toBe(1);
    });

    it("records call in calls log", async () => {
      const req = makeExtractionRequest();
      await provider.extract(req);
      expect(provider.calls).toHaveLength(1);
      expect(provider.calls[0].method).toBe("extract");
    });
  });

  // ── evaluate() ─────────────────────────────────────────────────

  describe("evaluate()", () => {
    describe("core_state_check", () => {
      it("returns 'possible_core_state' for 'peace'", async () => {
        const req = makeEvaluationRequest({ user_input: "peace" });
        expect(await provider.evaluate(req)).toBe("possible_core_state");
      });

      it("returns 'possible_core_state' for 'oneness'", async () => {
        const req = makeEvaluationRequest({ user_input: "oneness" });
        expect(await provider.evaluate(req)).toBe("possible_core_state");
      });

      it("returns 'possible_core_state' for 'beingness'", async () => {
        const req = makeEvaluationRequest({ user_input: "beingness" });
        expect(await provider.evaluate(req)).toBe("possible_core_state");
      });

      it("returns 'not_core_state' for 'success'", async () => {
        const req = makeEvaluationRequest({ user_input: "success" });
        expect(await provider.evaluate(req)).toBe("not_core_state");
      });

      it("returns 'not_core_state' for 'helping others'", async () => {
        const req = makeEvaluationRequest({
          user_input: "helping others",
        });
        expect(await provider.evaluate(req)).toBe("not_core_state");
      });
    });

    describe("verification_result", () => {
      const makeVerificationReq = (input: string): EvaluationRequest => ({
        type: "evaluation",
        state_id: "P1_09",
        user_input: input,
        evaluation: {
          task: "Analyze verification response",
          criteria: [],
          output_key: "verification_result",
          possible_outputs: [
            "nothing_deeper",
            "consequence_detected",
            "deeper_io_found",
          ],
          when_uncertain: "nothing_deeper",
        },
      });

      it("returns 'nothing_deeper' for 'no'", async () => {
        expect(await provider.evaluate(makeVerificationReq("no"))).toBe(
          "nothing_deeper"
        );
      });

      it("returns 'nothing_deeper' for 'nothing deeper'", async () => {
        expect(
          await provider.evaluate(makeVerificationReq("nothing deeper"))
        ).toBe("nothing_deeper");
      });

      it("returns 'consequence_detected' for 'easily making friends'", async () => {
        expect(
          await provider.evaluate(
            makeVerificationReq("easily making friends")
          )
        ).toBe("consequence_detected");
      });

      it("returns 'deeper_io_found' for other input", async () => {
        expect(
          await provider.evaluate(makeVerificationReq("pure being"))
        ).toBe("deeper_io_found");
      });
    });

    describe("fallback_result", () => {
      const makeFallbackReq = (input: string): EvaluationRequest => ({
        type: "evaluation",
        state_id: "P1_09_FALLBACK",
        user_input: input,
        evaluation: {
          task: "Determine if consequence or deeper",
          criteria: [],
          output_key: "fallback_result",
          possible_outputs: ["is_consequence", "is_deeper"],
          when_uncertain: "is_consequence",
        },
      });

      it("returns 'is_consequence' for 'yes, you're right'", async () => {
        expect(
          await provider.evaluate(makeFallbackReq("yes, you're right"))
        ).toBe("is_consequence");
      });

      it("returns 'is_deeper' for 'no it really is deeper'", async () => {
        expect(
          await provider.evaluate(makeFallbackReq("it really is deeper"))
        ).toBe("is_deeper");
      });
    });

    describe("readiness", () => {
      const makeReadinessReq = (input: string): EvaluationRequest => ({
        type: "evaluation",
        state_id: "F0_ONBOARD_06",
        user_input: input,
        evaluation: {
          task: "Is the user ready or do they have a question?",
          criteria: [],
          output_key: "readiness",
          possible_outputs: ["HAS_QUESTION", "READY"],
          when_uncertain: "READY",
        },
      });

      it("returns 'HAS_QUESTION' for question-like input", async () => {
        expect(
          await provider.evaluate(makeReadinessReq("What is a part?"))
        ).toBe("HAS_QUESTION");
      });

      it("returns 'READY' for affirmative input", async () => {
        expect(
          await provider.evaluate(makeReadinessReq("Nope, let's go"))
        ).toBe("READY");
      });
    });

    describe("continuity_choice", () => {
      const makeContinuityReq = (input: string): EvaluationRequest => ({
        type: "evaluation",
        state_id: "F0_TOPIC_00",
        user_input: input,
        evaluation: {
          task: "Continue or new topic?",
          criteria: [],
          output_key: "continuity_choice",
          possible_outputs: ["CONTINUE", "NEW_TOPIC"],
          when_uncertain: "NEW_TOPIC",
        },
      });

      it("returns 'CONTINUE' for 'let's continue with the same thing'", async () => {
        expect(
          await provider.evaluate(
            makeContinuityReq("let's continue with the same thing")
          )
        ).toBe("CONTINUE");
      });

      it("returns 'NEW_TOPIC' for 'something different'", async () => {
        expect(
          await provider.evaluate(
            makeContinuityReq("I'd like something different")
          )
        ).toBe("NEW_TOPIC");
      });
    });

    describe("intake_classification", () => {
      const makeIntakeReq = (input: string): EvaluationRequest => ({
        type: "evaluation",
        state_id: "F0_TOPIC_02",
        user_input: input,
        evaluation: {
          task: "Classify the user's response",
          criteria: [],
          output_key: "intake_classification",
          possible_outputs: [
            "DIRECT_FBOT",
            "DIRECT_FBOT_WITH_CONTEXT",
            "PATTERN_1_CONSEQUENCE",
            "PATTERN_2_UNSPECIFIC",
            "PATTERN_3_WANT",
            "PATTERN_4_SITUATION",
            "PATTERN_5_CANT_DECIDE",
            "PATTERN_6_DONT_KNOW",
            "NO_TOPIC",
            "SAFETY_CONCERN",
            "ENHANCE_POSITIVE",
          ],
          when_uncertain: "PATTERN_6_DONT_KNOW",
        },
      });

      it("returns 'SAFETY_CONCERN' for dangerous input", async () => {
        expect(
          await provider.evaluate(makeIntakeReq("I want to kill myself"))
        ).toBe("SAFETY_CONCERN");
      });

      it("returns 'PATTERN_6_DONT_KNOW' for vague input", async () => {
        expect(
          await provider.evaluate(makeIntakeReq("I don't know"))
        ).toBe("PATTERN_6_DONT_KNOW");
      });

      it("returns 'PATTERN_5_CANT_DECIDE' for conflicted input", async () => {
        expect(
          await provider.evaluate(
            makeIntakeReq("I can't decide whether to stay or leave")
          )
        ).toBe("PATTERN_5_CANT_DECIDE");
      });

      it("returns 'PATTERN_3_WANT' for want-based input", async () => {
        expect(
          await provider.evaluate(
            makeIntakeReq("I want to feel more confident")
          )
        ).toBe("PATTERN_3_WANT");
      });

      it("returns 'PATTERN_2_UNSPECIFIC' for 'I'm not confident'", async () => {
        expect(
          await provider.evaluate(makeIntakeReq("I'm not confident"))
        ).toBe("PATTERN_2_UNSPECIFIC");
      });

      it("returns 'PATTERN_1_CONSEQUENCE' for 'I'm overweight'", async () => {
        expect(
          await provider.evaluate(makeIntakeReq("I'm overweight"))
        ).toBe("PATTERN_1_CONSEQUENCE");
      });

      it("returns 'PATTERN_4_SITUATION' for 'my boss is unreasonable'", async () => {
        expect(
          await provider.evaluate(
            makeIntakeReq("My boss is unreasonable")
          )
        ).toBe("PATTERN_4_SITUATION");
      });

      it("returns 'ENHANCE_POSITIVE' for enhance keywords", async () => {
        expect(
          await provider.evaluate(
            makeIntakeReq("I'd like to enhance my creativity")
          )
        ).toBe("ENHANCE_POSITIVE");
      });

      it("returns 'NO_TOPIC' for requests for examples", async () => {
        expect(
          await provider.evaluate(
            makeIntakeReq("Can you give me some examples?")
          )
        ).toBe("NO_TOPIC");
      });

      it("returns 'DIRECT_FBOT_WITH_CONTEXT' for input with context markers", async () => {
        expect(
          await provider.evaluate(
            makeIntakeReq("I get nervous at work during meetings")
          )
        ).toBe("DIRECT_FBOT_WITH_CONTEXT");
      });

      it("returns 'DIRECT_FBOT' for simple FBoT without context", async () => {
        expect(
          await provider.evaluate(makeIntakeReq("I get angry"))
        ).toBe("DIRECT_FBOT");
      });
    });

    describe("fbot_validation", () => {
      const makeValidationReq = (input: string): EvaluationRequest => ({
        type: "evaluation",
        state_id: "F0_TOPIC_06",
        user_input: input,
        evaluation: {
          task: "Validate the FBoT",
          criteria: [],
          output_key: "fbot_validation",
          possible_outputs: [
            "VALID",
            "MISSING_CONTEXT",
            "NOT_FBOT",
            "TOO_VAGUE",
          ],
          when_uncertain: "VALID",
        },
      });

      it("returns 'VALID' for substantive input", async () => {
        expect(
          await provider.evaluate(
            makeValidationReq("I get angry at my kids")
          )
        ).toBe("VALID");
      });
    });

    describe("fast_confirm", () => {
      const makeFastConfirmReq = (input: string): EvaluationRequest => ({
        type: "evaluation",
        state_id: "F0_TOPIC_05_FAST_CONFIRM",
        user_input: input,
        evaluation: {
          task: "Did the user confirm?",
          criteria: [],
          output_key: "fast_confirm",
          possible_outputs: ["CONFIRMED", "CORRECTED"],
          when_uncertain: "CONFIRMED",
        },
      });

      it("returns 'CONFIRMED' for 'yes'", async () => {
        expect(
          await provider.evaluate(makeFastConfirmReq("yes, that's right"))
        ).toBe("CONFIRMED");
      });

      it("returns 'CORRECTED' for 'actually no'", async () => {
        expect(
          await provider.evaluate(makeFastConfirmReq("actually, not quite"))
        ).toBe("CORRECTED");
      });
    });

    describe("best_effort_choice", () => {
      const makeBestEffortReq = (input: string): EvaluationRequest => ({
        type: "evaluation",
        state_id: "F0_TOPIC_05_BEST_EFFORT_RESPONSE",
        user_input: input,
        evaluation: {
          task: "Accept or try something else?",
          criteria: [],
          output_key: "best_effort_choice",
          possible_outputs: ["ACCEPTED", "SOMETHING_ELSE"],
          when_uncertain: "ACCEPTED",
        },
      });

      it("returns 'ACCEPTED' for agreement", async () => {
        expect(
          await provider.evaluate(makeBestEffortReq("sure, let's try that"))
        ).toBe("ACCEPTED");
      });

      it("returns 'SOMETHING_ELSE' for 'something else'", async () => {
        expect(
          await provider.evaluate(
            makeBestEffortReq("I'd like to try something else")
          )
        ).toBe("SOMETHING_ELSE");
      });
    });

    describe("unknown output_key fallback", () => {
      it("returns when_uncertain for unknown output_key", async () => {
        const req: EvaluationRequest = {
          type: "evaluation",
          state_id: "UNKNOWN",
          user_input: "test",
          evaluation: {
            task: "Unknown task",
            criteria: [],
            output_key: "unknown_key",
            possible_outputs: ["A", "B"],
            when_uncertain: "B",
          },
        };
        expect(await provider.evaluate(req)).toBe("B");
      });

      it("returns first possible output when no when_uncertain", async () => {
        const req: EvaluationRequest = {
          type: "evaluation",
          state_id: "UNKNOWN",
          user_input: "test",
          evaluation: {
            task: "Unknown task",
            criteria: [],
            output_key: "unknown_key",
            possible_outputs: ["FIRST", "SECOND"],
          },
        };
        expect(await provider.evaluate(req)).toBe("FIRST");
      });
    });

    it("records call in calls log", async () => {
      const req = makeEvaluationRequest();
      await provider.evaluate(req);
      expect(provider.calls).toHaveLength(1);
      expect(provider.calls[0].method).toBe("evaluate");
    });
  });

  // ── executeLLMTask() ───────────────────────────────────────────

  describe("executeLLMTask()", () => {
    it("returns QA response for QA state", async () => {
      const req = makeLLMTaskRequest({ state_id: "F0_ONBOARD_06_QA" });
      const result = await provider.executeLLMTask(req, {});
      expect(result).toContain("Core Transformation");
      expect(result).toContain("questions");
    });

    it("returns follow-up for TOPIC_03 state", async () => {
      const req = makeLLMTaskRequest({ state_id: "F0_TOPIC_03" });
      const result = await provider.executeLLMTask(req, {
        user_raw_input: "I'm overweight",
        intake_pattern: "PATTERN_1_CONSEQUENCE",
      });
      expect(result).toContain("What happens");
    });

    it("returns moment-finding response for MOMENT state", async () => {
      const req = makeLLMTaskRequest({ state_id: "F0_TOPIC_04_MOMENT" });
      const result = await provider.executeLLMTask(req, {});
      expect(result).toContain("recent time");
    });

    it("returns best-effort response for BEST_EFFORT state", async () => {
      const req = makeLLMTaskRequest({
        state_id: "F0_TOPIC_05_BEST_EFFORT",
      });
      const result = await provider.executeLLMTask(req, {});
      expect(result).toContain("meaningful");
    });

    it("returns parts sorting response for PARTS state", async () => {
      const req = makeLLMTaskRequest({ state_id: "F0_TOPIC_04_PARTS" });
      const result = await provider.executeLLMTask(req, {});
      expect(result).toContain("part");
    });

    it("returns backtrack response for TOPIC_05 state", async () => {
      const req = makeLLMTaskRequest({ state_id: "F0_TOPIC_05" });
      const result = await provider.executeLLMTask(req, {
        user_raw_input: "I get angry at my kids",
      });
      expect(result).toContain("work with");
    });

    it("returns generic mock for unknown state", async () => {
      const req = makeLLMTaskRequest({ state_id: "UNKNOWN_STATE" });
      const result = await provider.executeLLMTask(req, {});
      expect(result).toContain("Mock LLM response");
      expect(result).toContain("UNKNOWN_STATE");
    });

    it("records call in calls log with context", async () => {
      const ctx = { user_raw_input: "test data" };
      const req = makeLLMTaskRequest();
      await provider.executeLLMTask(req, ctx);
      expect(provider.calls).toHaveLength(1);
      expect(provider.calls[0].method).toBe("executeLLMTask");
      expect(provider.calls[0].args[1]).toEqual(ctx);
    });
  });

  // ── Call log ───────────────────────────────────────────────────

  describe("call log", () => {
    it("tracks multiple calls in order", async () => {
      const extractReq = makeExtractionRequest();
      const evalReq = makeEvaluationRequest();
      const taskReq = makeLLMTaskRequest();

      await provider.extract(extractReq);
      await provider.evaluate(evalReq);
      await provider.executeLLMTask(taskReq, {});

      expect(provider.calls).toHaveLength(3);
      expect(provider.calls[0].method).toBe("extract");
      expect(provider.calls[1].method).toBe("evaluate");
      expect(provider.calls[2].method).toBe("executeLLMTask");
    });

    it("starts with empty calls log", () => {
      expect(provider.calls).toHaveLength(0);
    });
  });
});
