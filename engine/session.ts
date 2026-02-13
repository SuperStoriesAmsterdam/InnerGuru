import type { Script } from "./types";

export interface HistoryEntry {
  state_id: string;
  user_input: string | null;
  timestamp: number;
}

export interface SessionSnapshot {
  script_id: string;
  current_state_id: string;
  variables: Record<string, unknown>;
  history: HistoryEntry[];
}

export class Session {
  readonly script: Script;
  currentStateId: string;
  readonly history: HistoryEntry[] = [];

  private variables: Record<string, unknown> = {};

  constructor(script: Script) {
    this.script = script;
    this.currentStateId = script.initial_state;

    for (const [name, def] of Object.entries(script.variables)) {
      // Deep-copy arrays so each session gets its own instance
      const val = def.initial_value;
      this.variables[name] =
        val !== undefined ? structuredClone(val) : null;
    }
  }

  getVariable(name: string): unknown {
    if (!(name in this.variables)) return null;
    return this.variables[name];
  }

  setVariable(name: string, value: unknown): void {
    this.variables[name] = value;
  }

  appendVariable(name: string, value: unknown): void {
    const current = this.variables[name];
    if (!Array.isArray(current)) {
      throw new Error(
        `appendVariable: "${name}" is not an array (got ${typeof current})`
      );
    }
    // Create a new array to avoid mutating references held elsewhere
    this.variables[name] = [...current, value];
  }

  incrementVariable(name: string): void {
    const current = this.variables[name];
    if (typeof current !== "number") {
      throw new Error(
        `incrementVariable: "${name}" is not a number (got ${current === null ? "null" : typeof current})`
      );
    }
    this.variables[name] = current + 1;
  }

  decrementVariable(name: string): void {
    const current = this.variables[name];
    if (typeof current !== "number") {
      throw new Error(
        `decrementVariable: "${name}" is not a number (got ${current === null ? "null" : typeof current})`
      );
    }
    this.variables[name] = current - 1;
  }

  recordStep(stateId: string, userInput: string | null): void {
    this.history.push({
      state_id: stateId,
      user_input: userInput,
      timestamp: Date.now(),
    });
  }

  /** Returns a shallow copy of the variables map. */
  getAllVariables(): Record<string, unknown> {
    return { ...this.variables };
  }

  /** Serializes session state to a plain JSON-safe object. */
  toJSON(): SessionSnapshot {
    return {
      script_id:
        this.script.script_id ?? this.script.metadata.id ?? "unknown",
      current_state_id: this.currentStateId,
      variables: structuredClone(this.variables),
      history: structuredClone(this.history),
    };
  }
}
