import { z } from "zod";

// ── Pause Configuration ──────────────────────────────────────────────

export const PauseConfigSchema = z.object({
  type: z.enum(["timed", "breath", "silence_detect"]),
  duration_seconds: z.number().optional(),
  breath_count: z.number().int().optional(),
});

export type PauseConfig = z.infer<typeof PauseConfigSchema>;

// ── Prompt ───────────────────────────────────────────────────────────

export const PromptSchema = z.object({
  text: z.string(),
  label: z.string().optional(),
  pause_after: PauseConfigSchema.optional(),
  condition: z.string().optional(),
  script_reference: z.string().optional(),
});

export type Prompt = z.infer<typeof PromptSchema>;

// ── Input Spec ───────────────────────────────────────────────────────

export const ScaleRangeSchema = z.object({
  min: z.number().int(),
  max: z.number().int(),
});

export const InputSpecSchema = z.object({
  type: z.enum(["free_text", "confirmation", "scale", "none"]),
  scale_range: ScaleRangeSchema.optional(),
});

export type InputSpec = z.infer<typeof InputSpecSchema>;

// ── Extraction Target ────────────────────────────────────────────────

export const ExtractionTargetSchema = z.object({
  variable: z.string(),
  action: z.enum(["set", "append"]),
  preserve_exact_words: z.boolean().optional().default(false),
});

export type ExtractionTarget = z.infer<typeof ExtractionTargetSchema>;

// ── Extraction ───────────────────────────────────────────────────────

export const ExtractionSchema = z.object({
  targets: z.array(ExtractionTargetSchema).optional(),
  llm_instruction: z.string().optional(),
});

export type Extraction = z.infer<typeof ExtractionSchema>;

// ── LLM Evaluation ──────────────────────────────────────────────────

export const EvaluationCriterionSchema = z.object({
  label: z.string().optional(),
  description: z.string().optional(),
  examples: z.array(z.string()).optional(),
});

export type EvaluationCriterion = z.infer<typeof EvaluationCriterionSchema>;

export const LLMEvaluationSchema = z.object({
  task: z.string(),
  criteria: z.array(EvaluationCriterionSchema),
  output_key: z.string(),
  possible_outputs: z.array(z.string()).optional(),
  when_uncertain: z.string().optional(),
});

export type LLMEvaluation = z.infer<typeof LLMEvaluationSchema>;

// ── LLM Task ─────────────────────────────────────────────────────────

export const PatternQuestionSchema = z.object({
  description: z.string(),
  options: z.array(z.string()),
  source: z.string(),
});

export type PatternQuestion = z.infer<typeof PatternQuestionSchema>;

export const LLMTaskSchema = z.object({
  instruction: z.string(),
  constraints: z.array(z.string()),
  pattern_questions: z.record(z.string(), PatternQuestionSchema).optional(),
});

export type LLMTask = z.infer<typeof LLMTaskSchema>;

// ── Handoff ──────────────────────────────────────────────────────────

export const HandoffSchema = z.object({
  target_script: z.string(),
  target_state: z.string(),
  variable_mapping: z.record(z.string(), z.string()),
});

export type Handoff = z.infer<typeof HandoffSchema>;

// ── Transition Action ────────────────────────────────────────────────

export const TransitionActionSchema = z.object({
  type: z.enum(["set_variable", "increment", "decrement"]),
  variable: z.string(),
  value: z.unknown().optional(),
});

export type TransitionAction = z.infer<typeof TransitionActionSchema>;

// ── Transition ───────────────────────────────────────────────────────

export const TransitionSchema = z.object({
  condition: z.string().optional(),
  target: z.string(),
  actions: z.array(TransitionActionSchema).optional(),
  notes: z.string().optional(),
});

export type Transition = z.infer<typeof TransitionSchema>;

// ── State ────────────────────────────────────────────────────────────

export const StateSchema = z.object({
  id: z.string(),
  label: z.string(),
  phase: z.string(),
  prompts: z.array(PromptSchema),
  input: InputSpecSchema,
  extraction: ExtractionSchema.optional(),
  llm_evaluation: LLMEvaluationSchema.optional(),
  llm_task: LLMTaskSchema.optional(),
  handoff: HandoffSchema.optional(),
  safety_check: z.boolean().optional().default(false),
  pause_after: PauseConfigSchema.optional(),
  transitions: z.array(TransitionSchema),
  notes: z.string().optional(),
});

export type State = z.infer<typeof StateSchema>;

// ── Variable Definition ──────────────────────────────────────────────

export const VariableDefinitionSchema = z.object({
  type: z.enum(["string", "string[]", "number", "boolean", "array"]),
  description: z.string(),
  initial_value: z.unknown().optional(),
  enum: z.array(z.string()).optional(),
});

export type VariableDefinition = z.infer<typeof VariableDefinitionSchema>;

// ── Phase Metadata ───────────────────────────────────────────────────

export const PhaseSchema = z.object({
  id: z.string().optional(),
  name: z.string().optional(),
  description: z.string().optional(),
});

export type Phase = z.infer<typeof PhaseSchema>;

// ── Script Metadata ──────────────────────────────────────────────────

export const ScriptMetadataSchema = z.object({
  id: z.string().optional(),
  version: z.string().optional(),
  name: z.string().optional(),
  title: z.string().optional(),
  description: z.string(),
  method: z.string(),
  language: z.enum(["en", "nl"]),
  author: z.string(),
  license_holder: z.string().optional(),
  estimated_duration_minutes: z.number().int().optional(),
  phases: z.array(PhaseSchema).optional(),
  architectural_notes: z.record(z.string(), z.unknown()).optional(),
});

export type ScriptMetadata = z.infer<typeof ScriptMetadataSchema>;

// ── Script (top-level) ──────────────────────────────────────────────

export const ScriptSchema = z.object({
  $schema: z.string().optional(),
  script_id: z.string().optional(),
  version: z.string().regex(/^\d+\.\d+\.\d+$/).optional(),
  metadata: ScriptMetadataSchema,
  variables: z.record(z.string(), VariableDefinitionSchema),
  initial_state: z.string(),
  states: z.record(z.string(), StateSchema),
});

export type Script = z.infer<typeof ScriptSchema>;
