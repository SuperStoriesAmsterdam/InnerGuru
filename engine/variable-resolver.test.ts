import { describe, it, expect } from "vitest";
import { resolveVariables, type ResolverContext } from "./variable-resolver";

describe("resolveVariables", () => {
  // ── Simple replacement ───────────────────────────────────────────

  describe("simple replacement", () => {
    it("replaces a single variable", () => {
      const ctx: ResolverContext = {
        variables: { FBoT: "anxiety" },
      };
      expect(resolveVariables("What about {FBoT}?", ctx)).toBe(
        "What about anxiety?"
      );
    });

    it("replaces multiple different variables in one string", () => {
      const ctx: ResolverContext = {
        variables: { core_state: "peace", FBoT: "anger" },
      };
      expect(
        resolveVariables(
          "Having {core_state} transforms {FBoT}.",
          ctx
        )
      ).toBe("Having peace transforms anger.");
    });

    it("replaces the same variable appearing twice", () => {
      const ctx: ResolverContext = {
        variables: { core_state: "oneness" },
      };
      expect(
        resolveVariables(
          "Step into {core_state}… already having {core_state}.",
          ctx
        )
      ).toBe("Step into oneness… already having oneness.");
    });

    it("returns string unchanged when no placeholders present", () => {
      const ctx: ResolverContext = { variables: {} };
      expect(resolveVariables("No variables here.", ctx)).toBe(
        "No variables here."
      );
    });

    it("handles numeric variable values", () => {
      const ctx: ResolverContext = {
        variables: { reversal_index: 3 },
      };
      expect(resolveVariables("Index is {reversal_index}.", ctx)).toBe(
        "Index is 3."
      );
    });

    it("handles boolean variable values", () => {
      const ctx: ResolverContext = {
        variables: { is_first_ct: true },
      };
      expect(resolveVariables("First: {is_first_ct}", ctx)).toBe(
        "First: true"
      );
    });
  });

  // ── Phase 0 variables ────────────────────────────────────────────

  describe("Phase 0 variables", () => {
    it("resolves {fbot}", () => {
      const ctx: ResolverContext = {
        variables: { fbot: "nail biting" },
      };
      expect(resolveVariables("You want to change {fbot}.", ctx)).toBe(
        "You want to change nail biting."
      );
    });

    it("resolves {context}", () => {
      const ctx: ResolverContext = {
        variables: { context: "at work with my boss" },
      };
      expect(resolveVariables("This happens {context}.", ctx)).toBe(
        "This happens at work with my boss."
      );
    });

    it("resolves {previous_fbot}", () => {
      const ctx: ResolverContext = {
        variables: { previous_fbot: "procrastination" },
      };
      expect(
        resolveVariables("Last time we worked with {previous_fbot}.", ctx)
      ).toBe("Last time we worked with procrastination.");
    });

    it("resolves {user_raw_input} in llm_task instructions", () => {
      const ctx: ResolverContext = {
        variables: { user_raw_input: "I feel stuck" },
      };
      expect(
        resolveVariables("The user said: {user_raw_input}", ctx)
      ).toBe("The user said: I feel stuck");
    });

    it("resolves {intake_pattern}", () => {
      const ctx: ResolverContext = {
        variables: { intake_pattern: "PATTERN_1_CONSEQUENCE" },
      };
      expect(
        resolveVariables("Detected pattern: {intake_pattern}", ctx)
      ).toBe("Detected pattern: PATTERN_1_CONSEQUENCE");
    });
  });

  // ── Special: {IO_reversal_current} ───────────────────────────────

  describe("{IO_reversal_current}", () => {
    it("resolves to IO_chain[reversal_index]", () => {
      const ctx: ResolverContext = {
        variables: {
          IO_chain: ["safety", "connection", "peace"],
          reversal_index: 1,
        },
      };
      expect(
        resolveVariables(
          "How does this transform {IO_reversal_current}?",
          ctx
        )
      ).toBe("How does this transform connection?");
    });

    it("resolves to first element when reversal_index is 0", () => {
      const ctx: ResolverContext = {
        variables: {
          IO_chain: ["safety", "connection", "peace"],
          reversal_index: 0,
        },
      };
      expect(resolveVariables("{IO_reversal_current}", ctx)).toBe("safety");
    });

    it("resolves to last valid element at chain.length - 2", () => {
      const ctx: ResolverContext = {
        variables: {
          IO_chain: ["safety", "connection", "love", "peace"],
          reversal_index: 2,
        },
      };
      expect(resolveVariables("{IO_reversal_current}", ctx)).toBe("love");
    });

    it("returns empty string when IO_chain is empty", () => {
      const ctx: ResolverContext = {
        variables: { IO_chain: [], reversal_index: 0 },
      };
      expect(resolveVariables("{IO_reversal_current}", ctx)).toBe("");
    });

    it("returns empty string when reversal_index is out of bounds", () => {
      const ctx: ResolverContext = {
        variables: { IO_chain: ["safety"], reversal_index: 5 },
      };
      expect(resolveVariables("{IO_reversal_current}", ctx)).toBe("");
    });

    it("returns empty string when reversal_index is null", () => {
      const ctx: ResolverContext = {
        variables: { IO_chain: ["safety", "peace"], reversal_index: null },
      };
      expect(resolveVariables("{IO_reversal_current}", ctx)).toBe("");
    });
  });

  // ── Special: {user_response} ─────────────────────────────────────

  describe("{user_response}", () => {
    it("resolves to userResponse from context", () => {
      const ctx: ResolverContext = {
        variables: {},
        userResponse: "I feel at peace",
      };
      expect(
        resolveVariables("You said: '{user_response}'", ctx)
      ).toBe("You said: 'I feel at peace'");
    });

    it("returns empty string when userResponse is undefined", () => {
      const ctx: ResolverContext = { variables: {} };
      expect(resolveVariables("{user_response}", ctx)).toBe("");
    });

    it("can coexist with regular variables in the same string", () => {
      const ctx: ResolverContext = {
        variables: { IO_previous: "connection" },
        userResponse: "everything feels different",
      };
      expect(
        resolveVariables(
          "Is '{user_response}' deeper than {IO_previous}?",
          ctx
        )
      ).toBe("Is 'everything feels different' deeper than connection?");
    });
  });

  // ── Null/undefined handling ──────────────────────────────────────

  describe("null and undefined handling", () => {
    it("replaces null variable with empty string", () => {
      const ctx: ResolverContext = {
        variables: { core_state: null },
      };
      expect(resolveVariables("State: {core_state}", ctx)).toBe("State: ");
    });

    it("replaces undefined (missing) variable with empty string", () => {
      const ctx: ResolverContext = { variables: {} };
      expect(resolveVariables("Value: {nonexistent}", ctx)).toBe("Value: ");
    });

    it("handles mix of set and null variables", () => {
      const ctx: ResolverContext = {
        variables: { FBoT: "anxiety", context: null },
      };
      expect(
        resolveVariables("{FBoT} in {context}", ctx)
      ).toBe("anxiety in ");
    });
  });

  // ── Edge cases ───────────────────────────────────────────────────

  describe("edge cases", () => {
    it("does not resolve nested braces like {{var}}", () => {
      const ctx: ResolverContext = {
        variables: { var: "value" },
      };
      // double braces are not a valid placeholder
      expect(resolveVariables("{{var}}", ctx)).toBe("{value}");
    });

    it("does not resolve empty braces {}", () => {
      const ctx: ResolverContext = { variables: {} };
      expect(resolveVariables("empty {} here", ctx)).toBe("empty {} here");
    });

    it("handles empty string template", () => {
      const ctx: ResolverContext = { variables: {} };
      expect(resolveVariables("", ctx)).toBe("");
    });

    it("handles array variable used directly (not IO_reversal_current)", () => {
      const ctx: ResolverContext = {
        variables: { IO_chain: ["safety", "connection"] },
      };
      // Arrays get joined with comma+space for display
      expect(resolveVariables("Chain: {IO_chain}", ctx)).toBe(
        "Chain: safety, connection"
      );
    });

    it("resolves a real Phase 2 reversal prompt from ct-phase-1-2.json", () => {
      const ctx: ResolverContext = {
        variables: {
          core_state: "peace",
          IO_chain: ["safety", "connection", "love", "peace"],
          reversal_index: 1,
        },
      };
      expect(
        resolveVariables(
          "Ask this part: 'How does already having {core_state}, as a way of being, radiate through, transform, or enrich {IO_reversal_current}?'",
          ctx
        )
      ).toBe(
        "Ask this part: 'How does already having peace, as a way of being, radiate through, transform, or enrich connection?'"
      );
    });

    it("resolves a real Phase 0 returning-user prompt", () => {
      const ctx: ResolverContext = {
        variables: { previous_fbot: "procrastination" },
      };
      expect(
        resolveVariables(
          "Welcome back. Last time, we worked with {previous_fbot}. Would you like to continue exploring that area, or is there something new you'd like to work with today?",
          ctx
        )
      ).toBe(
        "Welcome back. Last time, we worked with procrastination. Would you like to continue exploring that area, or is there something new you'd like to work with today?"
      );
    });

    it("resolves a real Phase 1 overshoot fallback prompt", () => {
      const ctx: ResolverContext = {
        variables: {
          IO_previous: "connection",
          user_overshoot_response: "easily making friends",
        },
        userResponse: "easily making friends",
      };
      expect(
        resolveVariables(
          "Thank this part for that response. I have a sense that {IO_previous} is at a very deep level — it is a state of being, a state that simply is. So thank this part for the response '{user_overshoot_response}', and ask this part: 'Is '{user_overshoot_response}' something that is wanted at an even deeper level? Or is it a beautiful consequence of already having {IO_previous}, without being deeper?'",
          ctx
        )
      ).toBe(
        "Thank this part for that response. I have a sense that connection is at a very deep level — it is a state of being, a state that simply is. So thank this part for the response 'easily making friends', and ask this part: 'Is 'easily making friends' something that is wanted at an even deeper level? Or is it a beautiful consequence of already having connection, without being deeper?'"
      );
    });
  });
});
