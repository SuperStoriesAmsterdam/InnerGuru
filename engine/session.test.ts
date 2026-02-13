import { describe, it, expect, beforeEach } from "vitest";
import { readFileSync } from "fs";
import { resolve } from "path";
import { Session } from "./session";
import { ScriptSchema, type Script } from "./types";

// Load both scripts once
const loadScript = (filename: string): Script => {
  const raw = JSON.parse(
    readFileSync(resolve(import.meta.dirname, "..", filename), "utf-8")
  );
  return ScriptSchema.parse(raw);
};

const phase12 = loadScript("ct-phase-1-2.json");
const phase0 = loadScript("ct-phase-0-intake.json");

describe("Session", () => {
  // ── Initialization from Phase 1-2 ─────────────────────────────────

  describe("initialize from ct-phase-1-2", () => {
    let session: Session;

    beforeEach(() => {
      session = new Session(phase12);
    });

    it("sets current state to initial_state", () => {
      expect(session.currentStateId).toBe("P1_01");
    });

    it("initializes all 12 variables", () => {
      const varNames = Object.keys(phase12.variables);
      expect(varNames).toHaveLength(12);
      for (const name of varNames) {
        expect(session.getVariable(name)).toEqual(
          phase12.variables[name].initial_value ?? null
        );
      }
    });

    it("initializes string variables to null", () => {
      expect(session.getVariable("FBoT")).toBeNull();
      expect(session.getVariable("context")).toBeNull();
      expect(session.getVariable("core_state")).toBeNull();
    });

    it("initializes IO_chain to empty array", () => {
      const chain = session.getVariable("IO_chain");
      expect(Array.isArray(chain)).toBe(true);
      expect(chain).toEqual([]);
    });

    it("initializes boolean variable is_first_ct to true", () => {
      expect(session.getVariable("is_first_ct")).toBe(true);
    });

    it("initializes number variables to null", () => {
      expect(session.getVariable("reversal_index")).toBeNull();
      expect(session.getVariable("pre_score")).toBeNull();
    });

    it("starts with empty history", () => {
      expect(session.history).toEqual([]);
    });

    it("holds a reference to the script", () => {
      expect(session.script).toBe(phase12);
    });
  });

  // ── Initialization from Phase 0 ───────────────────────────────────

  describe("initialize from ct-phase-0-intake", () => {
    let session: Session;

    beforeEach(() => {
      session = new Session(phase0);
    });

    it("sets current state to F0_ROUTER", () => {
      expect(session.currentStateId).toBe("F0_ROUTER");
    });

    it("initializes all 14 variables", () => {
      const varNames = Object.keys(phase0.variables);
      expect(varNames).toHaveLength(14);
      for (const name of varNames) {
        expect(session.getVariable(name)).toEqual(
          phase0.variables[name].initial_value ?? null
        );
      }
    });

    it("initializes identified_parts to empty array", () => {
      expect(session.getVariable("identified_parts")).toEqual([]);
    });

    it("initializes boolean defaults correctly", () => {
      expect(session.getVariable("is_first_session")).toBe(true);
      expect(session.getVariable("onboarding_complete")).toBe(false);
      expect(session.getVariable("has_ct_experience")).toBe(false);
      expect(session.getVariable("enhance_mode")).toBe(false);
    });

    it("initializes counter variables", () => {
      expect(session.getVariable("chosen_part_index")).toBe(0);
      expect(session.getVariable("intake_round")).toBe(0);
      expect(session.getVariable("session_number")).toBe(1);
    });

    it("initializes string variables to null", () => {
      expect(session.getVariable("fbot")).toBeNull();
      expect(session.getVariable("context")).toBeNull();
      expect(session.getVariable("previous_fbot")).toBeNull();
      expect(session.getVariable("user_raw_input")).toBeNull();
      expect(session.getVariable("intake_pattern")).toBeNull();
    });
  });

  // ── getVariable / setVariable ──────────────────────────────────────

  describe("getVariable / setVariable", () => {
    let session: Session;

    beforeEach(() => {
      session = new Session(phase12);
    });

    it("sets and gets a string variable", () => {
      session.setVariable("FBoT", "anxiety");
      expect(session.getVariable("FBoT")).toBe("anxiety");
    });

    it("sets and gets a boolean variable", () => {
      session.setVariable("is_first_ct", false);
      expect(session.getVariable("is_first_ct")).toBe(false);
    });

    it("sets and gets a number variable", () => {
      session.setVariable("reversal_index", 3);
      expect(session.getVariable("reversal_index")).toBe(3);
    });

    it("overwrites an existing value", () => {
      session.setVariable("FBoT", "anxiety");
      session.setVariable("FBoT", "anger");
      expect(session.getVariable("FBoT")).toBe("anger");
    });

    it("can set a value to null", () => {
      session.setVariable("FBoT", "anxiety");
      session.setVariable("FBoT", null);
      expect(session.getVariable("FBoT")).toBeNull();
    });

    it("returns null for undefined variable names", () => {
      expect(session.getVariable("nonexistent")).toBeNull();
    });
  });

  // ── appendVariable ─────────────────────────────────────────────────

  describe("appendVariable", () => {
    let session: Session;

    beforeEach(() => {
      session = new Session(phase12);
    });

    it("appends to IO_chain", () => {
      session.appendVariable("IO_chain", "safety");
      session.appendVariable("IO_chain", "connection");
      expect(session.getVariable("IO_chain")).toEqual([
        "safety",
        "connection",
      ]);
    });

    it("appends to identified_parts (Phase 0 array)", () => {
      const s = new Session(phase0);
      s.appendVariable("identified_parts", {
        label: "part wanting freedom",
        want: "freedom",
      });
      expect(session.getVariable("IO_chain")).toEqual([]);
      expect(s.getVariable("identified_parts")).toEqual([
        { label: "part wanting freedom", want: "freedom" },
      ]);
    });

    it("does not mutate previous array references", () => {
      const before = session.getVariable("IO_chain");
      session.appendVariable("IO_chain", "safety");
      const after = session.getVariable("IO_chain");
      expect(before).not.toBe(after);
    });

    it("throws when appending to a non-array variable", () => {
      expect(() => session.appendVariable("FBoT", "value")).toThrow();
    });

    it("throws when appending to an undefined variable", () => {
      expect(() => session.appendVariable("nonexistent", "value")).toThrow();
    });
  });

  // ── incrementVariable / decrementVariable ──────────────────────────

  describe("incrementVariable / decrementVariable", () => {
    let session: Session;

    beforeEach(() => {
      session = new Session(phase0);
    });

    it("increments intake_round from 0 to 1", () => {
      session.incrementVariable("intake_round");
      expect(session.getVariable("intake_round")).toBe(1);
    });

    it("increments multiple times", () => {
      session.incrementVariable("intake_round");
      session.incrementVariable("intake_round");
      session.incrementVariable("intake_round");
      expect(session.getVariable("intake_round")).toBe(3);
    });

    it("decrements reversal_index", () => {
      const s = new Session(phase12);
      s.setVariable("reversal_index", 3);
      s.decrementVariable("reversal_index");
      expect(s.getVariable("reversal_index")).toBe(2);
    });

    it("decrements below zero", () => {
      session.decrementVariable("intake_round");
      expect(session.getVariable("intake_round")).toBe(-1);
    });

    it("throws when incrementing a non-number variable", () => {
      expect(() => session.incrementVariable("fbot")).toThrow();
    });

    it("throws when decrementing a non-number variable", () => {
      expect(() => session.decrementVariable("fbot")).toThrow();
    });

    it("throws when incrementing a null variable", () => {
      const s = new Session(phase12);
      // reversal_index starts as null in Phase 1-2
      expect(() => s.incrementVariable("reversal_index")).toThrow();
    });

    it("throws when incrementing an undefined variable", () => {
      expect(() => session.incrementVariable("nonexistent")).toThrow();
    });
  });

  // ── currentStateId ─────────────────────────────────────────────────

  describe("currentStateId", () => {
    it("can be updated", () => {
      const session = new Session(phase12);
      session.currentStateId = "P1_07";
      expect(session.currentStateId).toBe("P1_07");
    });
  });

  // ── recordStep ─────────────────────────────────────────────────────

  describe("recordStep", () => {
    let session: Session;

    beforeEach(() => {
      session = new Session(phase12);
    });

    it("records a step with user input", () => {
      session.recordStep("P1_01", "I feel anxious");
      expect(session.history).toHaveLength(1);
      expect(session.history[0].state_id).toBe("P1_01");
      expect(session.history[0].user_input).toBe("I feel anxious");
      expect(typeof session.history[0].timestamp).toBe("number");
    });

    it("records a step with null input (no-input state)", () => {
      session.recordStep("P1_02", null);
      expect(session.history[0].user_input).toBeNull();
    });

    it("records multiple steps in order", () => {
      session.recordStep("P1_01", "anxiety");
      session.recordStep("P1_01b", "at work");
      session.recordStep("P1_02", null);
      expect(session.history).toHaveLength(3);
      expect(session.history.map((h) => h.state_id)).toEqual([
        "P1_01",
        "P1_01b",
        "P1_02",
      ]);
    });

    it("timestamps are monotonically non-decreasing", () => {
      session.recordStep("P1_01", "anxiety");
      session.recordStep("P1_01b", "at work");
      expect(session.history[1].timestamp).toBeGreaterThanOrEqual(
        session.history[0].timestamp
      );
    });
  });

  // ── toJSON / serialization ─────────────────────────────────────────

  describe("toJSON", () => {
    it("serializes Phase 1-2 session", () => {
      const session = new Session(phase12);
      session.setVariable("FBoT", "anxiety");
      session.setVariable("context", "at work");
      session.appendVariable("IO_chain", "safety");
      session.recordStep("P1_01", "I feel anxious");
      session.currentStateId = "P1_01b";

      const json = session.toJSON();

      expect(json.current_state_id).toBe("P1_01b");
      expect(json.variables.FBoT).toBe("anxiety");
      expect(json.variables.context).toBe("at work");
      expect(json.variables.IO_chain).toEqual(["safety"]);
      expect(json.history).toHaveLength(1);
      expect(json.script_id).toBe("ct_phase_1_2");
    });

    it("serializes Phase 0 session", () => {
      const session = new Session(phase0);
      session.setVariable("fbot", "anger");
      session.setVariable("intake_round", 2);
      session.recordStep("F0_TOPIC_01", "I get angry");

      const json = session.toJSON();

      expect(json.current_state_id).toBe("F0_ROUTER");
      expect(json.variables.fbot).toBe("anger");
      expect(json.variables.intake_round).toBe(2);
      expect(json.script_id).toBe("ct-phase-0-intake");
    });

    it("is fully JSON-serializable (round-trips through JSON.stringify)", () => {
      const session = new Session(phase12);
      session.setVariable("FBoT", "anxiety");
      session.appendVariable("IO_chain", "safety");
      session.appendVariable("IO_chain", "connection");
      session.setVariable("is_first_ct", true);
      session.recordStep("P1_01", "anxiety");

      const json = session.toJSON();
      const serialized = JSON.stringify(json);
      const deserialized = JSON.parse(serialized);

      expect(deserialized).toEqual(json);
    });

    it("does not include the script object in serialization", () => {
      const session = new Session(phase12);
      const json = session.toJSON();
      expect(json).not.toHaveProperty("script");
      expect(json).not.toHaveProperty("states");
    });

    it("produces a snapshot independent of further mutations", () => {
      const session = new Session(phase12);
      session.setVariable("FBoT", "anxiety");
      const snap1 = session.toJSON();

      session.setVariable("FBoT", "anger");
      const snap2 = session.toJSON();

      expect(snap1.variables.FBoT).toBe("anxiety");
      expect(snap2.variables.FBoT).toBe("anger");
    });
  });
});
