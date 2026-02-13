# CLAUDE.md — InnerGuru State Engine

## What This Project Is

InnerGuru is a speech-to-speech self-coaching app based on the Core Transformation® method by Connirae Andreas. The state machine is the source of truth. The LLM is a constrained copilot — it fills variables and makes bounded judgments, nothing more.

**The LLM must NEVER paraphrase the prompts in the script JSON. The prompts are hypnotic language patterns. The LLM only fills {variables}.**

## Project Structure

```
innerguru/
├── CLAUDE.md                  # You are here
├── README.md                  # Architecture overview
├── schema/
│   ├── script-schema.json     # JSON Schema — the contract all scripts follow
│   └── ct-phase-1-2.json      # Core Transformation script (first script)
├── engine/                    # The state engine (to be built)
│   ├── engine.ts              # Core engine: loads script, manages state, runs session
│   ├── types.ts               # TypeScript types derived from script-schema.json
│   ├── variable-resolver.ts   # Resolves {variables} in prompt text
│   └── session.ts             # Session state management
├── llm/                       # LLM orchestration layer (to be built)
│   ├── provider.ts            # Abstract LLM interface (model-agnostic)
│   ├── extractor.ts           # Extracts fields from user responses
│   ├── evaluator.ts           # Runs llm_evaluation judgments (Core State detection etc.)
│   └── prompts.ts             # System prompts for extraction and evaluation
├── cli/                       # CLI interface for testing (to be built)
│   └── index.ts               # Terminal-based session runner
└── tests/                     # Tests (to be built)
    ├── engine.test.ts
    ├── variable-resolver.test.ts
    └── evaluator.test.ts
```

## Tech Stack

- **Runtime**: Node.js with TypeScript
- **LLM**: Anthropic Claude API (via @anthropic-ai/sdk) as default, but the provider interface must be model-agnostic so we can hot-swap to OpenRouter/Groq/Qwen/etc.
- **No framework**: This is a backend engine, not a web app. No Express, no Next.js, no React. Just a clean engine that can be consumed by any interface later.
- **Testing**: Vitest

## Build Order

Follow this order strictly. Each step must work before moving to the next.

### Step 1: Types and Schema
- Generate TypeScript types from `script-schema.json`
- These types are the contract — everything else depends on them
- Validate that `ct-phase-1-2.json` conforms to the types

### Step 2: Variable Resolver
- Takes a prompt string with `{variable_name}` placeholders
- Takes a session state object with current variable values
- Returns the prompt with all variables filled in
- Special resolution patterns:
  - `{IO_reversal_current}` → `IO_chain[reversal_index]`
  - `{user_response}` → raw user input from current turn
  - Handle nested references gracefully
- **Write tests for this first** — it's a pure function, easy to test

### Step 3: Session State
- Initialize from script's `variables` definitions
- Track: `current_state_id`, `history[]`, `variables{}`
- Support actions: `set_variable`, `append` (to arrays), `increment`, `decrement`
- Session must be serializable to JSON (for persistence/reconnect later)

### Step 4: Core Engine
- Load a script JSON file
- Initialize session state
- Run the state loop:
  1. Get current state
  2. Resolve variables in prompts
  3. Deliver prompts (return to caller)
  4. Accept user input
  5. Call LLM for extraction (if state has extraction targets)
  6. Call LLM for evaluation (if state has llm_evaluation)
  7. Evaluate transitions top-to-bottom, take first match
  8. Execute transition actions
  9. Move to next state
  10. Repeat until terminal state (empty transitions)
- The engine is a class/module that exposes a simple interface:
  ```typescript
  engine.start() → EngineOutput (first prompts)
  engine.processInput(userInput: string) → EngineOutput (next prompts, or session end)
  engine.getState() → SessionState (for debugging/persistence)
  ```

### Step 5: LLM Provider (Abstract)
- Define an interface:
  ```typescript
  interface LLMProvider {
    extract(userInput: string, instruction: string, targets: ExtractionTarget[]): Promise<ExtractionResult>
    evaluate(userInput: string, evaluation: LLMEvaluation): Promise<EvaluationResult>
  }
  ```
- Implement for Anthropic Claude API first
- The system prompts for extraction and evaluation are critical — they must instruct the LLM to:
  - Preserve exact words when `preserve_exact_words` is true
  - Return structured JSON responses
  - Follow the criteria in `llm_evaluation` precisely
  - Default to `when_uncertain` value when confidence is low

### Step 6: CLI Test Interface
- Simple terminal-based session runner
- Loads ct-phase-1-2.json
- Prints prompts, accepts text input, shows state transitions
- For debugging and manual testing — not a product interface
- Show extracted variables after each step (debug mode)

## Critical Constraints

### Things the LLM Must Do
- Fill `{variables}` in prompts with exact values from session state
- Extract fields from user responses as specified in `extraction.targets`
- Make bounded judgments as specified in `llm_evaluation` blocks
- Return the `when_uncertain` default when confidence is low

### Things the LLM Must NOT Do
- Paraphrase or reword any prompt text
- Add words to prompts beyond the filled variables
- Make decisions outside of defined `llm_evaluation` blocks
- Generate conversational filler between states
- Override the state machine's transition logic

### Engine Rules
- The state machine is the ONLY source of truth for flow control
- Transitions are evaluated top-to-bottom; first match wins
- The engine never skips states or invents transitions
- Session state must be fully serializable to JSON
- All LLM calls go through the abstract provider interface

## Environment

- Store API keys in `.env` (never commit)
- `ANTHROPIC_API_KEY` for Claude
- `LLM_PROVIDER=anthropic` (default, switchable)

## What NOT to Build (Yet)

- No web interface
- No database
- No authentication
- No voice/STT/TTS pipeline
- No user accounts
- No analytics
- No deployment infrastructure

Build the engine. Make it work. Make a CT session runnable from the terminal. That's the goal.
