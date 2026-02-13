/**
 * LLM Provider interface and implementations for InnerGuru.
 *
 * The provider is model-agnostic: the interface defines three operations
 * (extract, evaluate, executeLLMTask) that the engine needs. Each
 * implementation translates these into the appropriate API calls.
 */

import Anthropic from "@anthropic-ai/sdk";
import type {
  ExtractionRequest,
  EvaluationRequest,
  LLMTaskRequest,
  ExtractionResultEntry,
} from "./engine";

// ── Interface ───────────────────────────────────────────────────────

export interface LLMProvider {
  /**
   * Extract variable values from user input based on extraction targets.
   * Returns an array of extraction results (variable name, value, action).
   */
  extract(request: ExtractionRequest): Promise<ExtractionResultEntry[]>;

  /**
   * Evaluate user input against criteria and return the chosen output label.
   * Must return one of the `possible_outputs` from the evaluation spec.
   */
  evaluate(request: EvaluationRequest): Promise<string>;

  /**
   * Execute a free-form LLM task (e.g. answering a question, generating
   * a follow-up). Returns the generated text.
   */
  executeLLMTask(
    request: LLMTaskRequest,
    context: Record<string, unknown>
  ): Promise<string>;
}

// ── Mock Provider (for testing) ─────────────────────────────────────

/**
 * Deterministic mock provider that uses simple keyword matching to
 * produce results. Useful for unit/integration testing without API calls.
 */
export class MockLLMProvider implements LLMProvider {
  /** Log of all calls for test assertions. */
  readonly calls: Array<{
    method: "extract" | "evaluate" | "executeLLMTask";
    args: unknown[];
  }> = [];

  async extract(request: ExtractionRequest): Promise<ExtractionResultEntry[]> {
    this.calls.push({ method: "extract", args: [request] });

    const input = request.user_input.toLowerCase();
    const results: ExtractionResultEntry[] = [];

    for (const target of request.targets) {
      const value = this.extractValue(target.variable, input, request.user_input);
      results.push({
        variable: target.variable,
        value,
        action: target.action,
      });
    }

    return results;
  }

  async evaluate(request: EvaluationRequest): Promise<string> {
    this.calls.push({ method: "evaluate", args: [request] });

    const { evaluation, user_input } = request;
    const input = user_input.toLowerCase();
    const possibleOutputs = evaluation.possible_outputs ?? [];

    // Core state check
    if (evaluation.output_key === "core_state_check") {
      const coreStates = ["peace", "oneness", "beingness", "presence", "love", "okness", "wholeness"];
      if (coreStates.some((cs) => input.includes(cs))) {
        return "possible_core_state";
      }
      return "not_core_state";
    }

    // Verification result
    if (evaluation.output_key === "verification_result") {
      if (input.includes("no") || input.includes("nothing") || input.includes("this is it")) {
        return "nothing_deeper";
      }
      if (input.includes("easily") || input.includes("successful") || input.includes("making friends")) {
        return "consequence_detected";
      }
      return "deeper_io_found";
    }

    // Fallback result
    if (evaluation.output_key === "fallback_result") {
      if (input.includes("consequence") || input.includes("you're right") || input.includes("yes")) {
        return "is_consequence";
      }
      return "is_deeper";
    }

    // Readiness check
    if (evaluation.output_key === "readiness") {
      if (input.includes("?") || input.includes("what") || input.includes("how") || input.includes("why")) {
        return "HAS_QUESTION";
      }
      return "READY";
    }

    // Continuity choice
    if (evaluation.output_key === "continuity_choice") {
      if (input.includes("same") || input.includes("continue") || input.includes("keep going")) {
        return "CONTINUE";
      }
      return "NEW_TOPIC";
    }

    // Intake classification
    if (evaluation.output_key === "intake_classification") {
      if (input.includes("kill") || input.includes("danger") || input.includes("assault")) {
        return "SAFETY_CONCERN";
      }
      if (input.includes("don't know") || input.includes("not sure") || input.includes("no idea")) {
        return "PATTERN_6_DONT_KNOW";
      }
      if (input.includes("can't decide") || input.includes("torn between")) {
        return "PATTERN_5_CANT_DECIDE";
      }
      if (input.includes("i want") || input.includes("i wish")) {
        return "PATTERN_3_WANT";
      }
      if (input.includes("i'm not") || input.includes("i am not")) {
        return "PATTERN_2_UNSPECIFIC";
      }
      if (input.includes("overweight") || input.includes("always late")) {
        return "PATTERN_1_CONSEQUENCE";
      }
      if (input.includes("boss") || input.includes("my partner") || input.includes("daughter")) {
        return "PATTERN_4_SITUATION";
      }
      if (input.includes("enhance") || input.includes("strengthen")) {
        return "ENHANCE_POSITIVE";
      }
      if (input.includes("example") || input.includes("don't have anything")) {
        return "NO_TOPIC";
      }
      // Check for context included
      if (input.includes("when") || input.includes("at work") || input.includes("at home")) {
        return "DIRECT_FBOT_WITH_CONTEXT";
      }
      return "DIRECT_FBOT";
    }

    // FBoT validation
    if (evaluation.output_key === "fbot_validation") {
      if (input.includes("valid") || request.user_input.length > 5) {
        return "VALID";
      }
      return evaluation.when_uncertain ?? possibleOutputs[0] ?? "VALID";
    }

    // Fast confirm
    if (evaluation.output_key === "fast_confirm") {
      if (input.includes("no") || input.includes("actually") || input.includes("not quite")) {
        return "CORRECTED";
      }
      return "CONFIRMED";
    }

    // Best effort choice
    if (evaluation.output_key === "best_effort_choice") {
      if (input.includes("else") || input.includes("different") || input.includes("other")) {
        return "SOMETHING_ELSE";
      }
      return "ACCEPTED";
    }

    // Part FBoT status
    if (evaluation.output_key === "part_fbot_status") {
      return "HAS_FBOT";
    }

    // Default: use when_uncertain or first possible output
    return evaluation.when_uncertain ?? possibleOutputs[0] ?? "unknown";
  }

  async executeLLMTask(
    request: LLMTaskRequest,
    context: Record<string, unknown>
  ): Promise<string> {
    this.calls.push({ method: "executeLLMTask", args: [request, context] });

    // Return a simple mock response based on the state
    if (request.state_id.includes("QA")) {
      return "That's a great question. Core Transformation works with parts of yourself to discover deeper states of being. Any other questions, or are you ready to begin?";
    }
    if (request.state_id.includes("TOPIC_03")) {
      return `I hear you. What happens that leads to that? What do you do, or think, or feel?`;
    }
    if (request.state_id.includes("MOMENT")) {
      return "That's OK. Can you think of a recent time when something bothered you? What was happening?";
    }
    if (request.state_id.includes("BEST_EFFORT")) {
      return "From what you've shared, it sounds like this is something meaningful to work with. Would you like to explore that?";
    }
    if (request.state_id.includes("PARTS")) {
      return "OK, so there's a part of you that wants one thing, and a part that wants another. Which would you like to start with?";
    }
    if (request.state_id.includes("TOPIC_05_FAST")) {
      return "OK, so that's what you'd like to work with. Is that right?";
    }
    if (request.state_id.includes("TOPIC_05")) {
      return "OK, so you'd like to work with that. Where, when, and with whom do you have this?";
    }

    return `[Mock LLM response for ${request.state_id}]`;
  }

  private extractValue(
    variable: string,
    inputLower: string,
    inputRaw: string
  ): unknown {
    // FBoT extraction
    if (variable === "FBoT" || variable === "fbot") {
      if (inputLower.includes("angry") || inputLower.includes("anger")) return "anger";
      if (inputLower.includes("anxious") || inputLower.includes("anxiety")) return "anxiety";
      if (inputLower.includes("sad") || inputLower.includes("sadness")) return "sadness";
      if (inputLower.includes("fear") || inputLower.includes("afraid")) return "fear";
      return inputRaw;
    }

    // FBoT type
    if (variable === "fbot_type") {
      if (inputLower.includes("angry") || inputLower.includes("anxious") || inputLower.includes("sad") || inputLower.includes("fear")) {
        return "feeling";
      }
      if (inputLower.includes("bite") || inputLower.includes("yell") || inputLower.includes("eat")) {
        return "behavior";
      }
      if (inputLower.includes("think") || inputLower.includes("critic") || inputLower.includes("worthless")) {
        return "thought";
      }
      return "feeling";
    }

    // Context
    if (variable === "context") {
      return inputRaw;
    }

    // Boolean extraction (has_ct_experience)
    if (variable === "has_ct_experience") {
      if (inputLower.includes("yes") || inputLower.includes("done it") || inputLower.includes("before") || inputLower.includes("read the book")) {
        return true;
      }
      return false;
    }

    // Part location
    if (variable === "part_location") {
      if (inputLower.includes("chest")) return "in my chest";
      if (inputLower.includes("stomach")) return "in my stomach";
      if (inputLower.includes("throat")) return "in my throat";
      if (inputLower.includes("head")) return "in my head";
      return inputRaw;
    }

    // IO extraction
    if (variable === "IO_current") {
      return inputRaw;
    }
    if (variable === "IO_previous") {
      // In real extraction, LLM would copy current IO_current to IO_previous
      // Mock just returns the raw input (tests set this explicitly)
      return inputRaw;
    }
    if (variable === "IO_chain") {
      return inputRaw;
    }

    // Score extraction
    if (variable === "pre_score" || variable === "post_score") {
      const num = parseInt(inputRaw, 10);
      return isNaN(num) ? 5 : num;
    }

    // Chosen part index
    if (variable === "chosen_part_index") {
      if (inputLower.includes("first") || inputLower.includes("1")) return 0;
      if (inputLower.includes("second") || inputLower.includes("2")) return 1;
      return 0;
    }

    // Identified parts
    if (variable === "identified_parts") {
      return [
        { label: "part A", want: "something" },
        { label: "part B", want: "something else" },
      ];
    }

    // Raw input — preserve verbatim
    if (variable === "user_raw_input") {
      return inputRaw;
    }

    // Default: return the raw input
    return inputRaw;
  }
}

// ── Anthropic Provider ──────────────────────────────────────────────

export interface AnthropicProviderOptions {
  apiKey?: string;
  model?: string;
}

export class AnthropicLLMProvider implements LLMProvider {
  private client: Anthropic;
  private model: string;

  constructor(options: AnthropicProviderOptions = {}) {
    this.client = new Anthropic({
      apiKey: options.apiKey ?? process.env.ANTHROPIC_API_KEY,
    });
    this.model = options.model ?? "claude-sonnet-4-20250514";
  }

  async extract(request: ExtractionRequest): Promise<ExtractionResultEntry[]> {
    const systemPrompt = this.buildExtractionSystemPrompt(request);
    const response = await this.callAPI(systemPrompt, request.user_input);

    try {
      const parsed = JSON.parse(response);
      return this.mapExtractionResponse(parsed, request.targets);
    } catch {
      // If JSON parsing fails, try to extract from the raw response
      return this.fallbackExtraction(response, request);
    }
  }

  async evaluate(request: EvaluationRequest): Promise<string> {
    const systemPrompt = this.buildEvaluationSystemPrompt(request);
    const response = await this.callAPI(systemPrompt, request.user_input);

    const { evaluation } = request;
    const possibleOutputs = evaluation.possible_outputs ?? [];

    // Try to find a matching output in the response
    try {
      const parsed = JSON.parse(response);
      const result = parsed.result ?? parsed.output ?? parsed.classification ?? parsed.label;
      if (typeof result === "string" && possibleOutputs.includes(result)) {
        return result;
      }
    } catch {
      // Not JSON — check raw text
    }

    // Check if any possible output appears in the response
    const responseLower = response.toLowerCase();
    for (const output of possibleOutputs) {
      if (responseLower.includes(output.toLowerCase())) {
        return output;
      }
    }

    // Fall back to when_uncertain
    return evaluation.when_uncertain ?? possibleOutputs[0] ?? "unknown";
  }

  async executeLLMTask(
    request: LLMTaskRequest,
    context: Record<string, unknown>
  ): Promise<string> {
    const systemPrompt = this.buildTaskSystemPrompt(request, context);
    return this.callAPI(systemPrompt, request.resolved_instruction);
  }

  // ── System Prompt Builders ──────────────────────────────────────

  private buildExtractionSystemPrompt(request: ExtractionRequest): string {
    const targetDescriptions = request.targets
      .map((t) => {
        const exact = t.preserve_exact_words
          ? " (PRESERVE EXACT WORDS — do not rephrase)"
          : "";
        return `- "${t.variable}" (action: ${t.action})${exact}`;
      })
      .join("\n");

    return `You are a variable extraction assistant for a guided self-coaching process.

TASK: Extract specific values from the user's response and return them as JSON.

INSTRUCTION: ${request.llm_instruction}

EXTRACTION TARGETS:
${targetDescriptions}

CRITICAL RULES:
- When extracting user words, preserve their exact phrasing. Do not rephrase or reinterpret.
- Return ONLY a JSON object with keys matching the variable names above.
- Each value should be the extracted content (string, number, boolean, or array element).
- For "append" actions, return the single value to append (not the full array).
- If a value cannot be determined, return null for that key.
- Do not include any text outside the JSON object.

RESPONSE FORMAT:
{
${request.targets.map((t) => `  "${t.variable}": <extracted value>`).join(",\n")}
}`;
  }

  private buildEvaluationSystemPrompt(request: EvaluationRequest): string {
    const { evaluation } = request;
    const criteriaDescriptions = evaluation.criteria
      .map((c) => {
        let desc = `- "${c.label}": ${c.description ?? ""}`;
        if (c.examples && c.examples.length > 0) {
          desc += `\n  Examples: ${c.examples.map((e) => `"${e}"`).join(", ")}`;
        }
        return desc;
      })
      .join("\n");

    const possibleOutputs = evaluation.possible_outputs ?? [];
    const uncertaintyRule = evaluation.when_uncertain
      ? `\nWHEN UNCERTAIN: If you cannot confidently determine the result, return "${evaluation.when_uncertain}".`
      : "";

    return `You are a classification assistant for a guided self-coaching process.

TASK: ${evaluation.task}

CRITERIA:
${criteriaDescriptions}

POSSIBLE OUTPUTS: ${possibleOutputs.map((o) => `"${o}"`).join(", ")}
${uncertaintyRule}

CRITICAL RULES:
- You MUST return ONLY a JSON object with a single key "result".
- The value of "result" MUST be exactly one of the possible outputs listed above.
- Do not include any explanation or text outside the JSON object.
- Evaluate the user's response against each criterion carefully.

RESPONSE FORMAT:
{ "result": "<one of the possible outputs>" }`;
  }

  private buildTaskSystemPrompt(
    request: LLMTaskRequest,
    context: Record<string, unknown>
  ): string {
    const constraintList = request.task.constraints
      .map((c) => `- ${c}`)
      .join("\n");

    let patternSection = "";
    if (request.task.pattern_questions) {
      const entries = Object.entries(request.task.pattern_questions);
      patternSection = "\n\nPATTERN QUESTIONS:\n" + entries
        .map(([key, pq]) => {
          const opts = pq.options.map((o) => `  - "${o}"`).join("\n");
          return `${key}: ${pq.description}\nOptions:\n${opts}\nSource: ${pq.source}`;
        })
        .join("\n\n");
    }

    const contextSection = Object.keys(context).length > 0
      ? `\n\nCONTEXT VARIABLES:\n${Object.entries(context)
          .map(([k, v]) => `- ${k}: ${JSON.stringify(v)}`)
          .join("\n")}`
      : "";

    return `You are a conversational assistant for a guided self-coaching process based on Core Transformation.

INSTRUCTION: ${request.resolved_instruction}

CONSTRAINTS:
${constraintList}
${patternSection}
${contextSection}

CRITICAL RULES:
- Follow the instruction precisely.
- Respect all constraints.
- Return ONLY the text to show to the user. No JSON, no metadata.
- Be warm and supportive in tone.`;
  }

  // ── API Call ────────────────────────────────────────────────────

  private async callAPI(systemPrompt: string, userMessage: string): Promise<string> {
    const response = await this.client.messages.create({
      model: this.model,
      max_tokens: 1024,
      system: systemPrompt,
      messages: [{ role: "user", content: userMessage }],
    });

    // Extract text from the response
    const textBlock = response.content.find(
      (block: { type: string }) => block.type === "text"
    );
    return (textBlock as { type: "text"; text: string })?.text ?? "";
  }

  // ── Helpers ────────────────────────────────────────────────────

  private mapExtractionResponse(
    parsed: Record<string, unknown>,
    targets: ExtractionRequest["targets"]
  ): ExtractionResultEntry[] {
    return targets.map((target) => ({
      variable: target.variable,
      value: parsed[target.variable] ?? null,
      action: target.action,
    }));
  }

  private fallbackExtraction(
    response: string,
    request: ExtractionRequest
  ): ExtractionResultEntry[] {
    // Best-effort: use the raw response as the value for each target
    return request.targets.map((target) => ({
      variable: target.variable,
      value: response.trim(),
      action: target.action,
    }));
  }
}
