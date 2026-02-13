# InnerGuru State Machine Schema

## Files

| File | Purpose |
|------|---------|
| `script-schema.json` | JSON Schema definition — the contract that ALL scripts must follow |
| `ct-phase-1-2.json` | Core Transformation Phases 1 & 2 — first script instance |

## Architecture in 30 Seconds

```
┌─────────────────┐     ┌─────────────────┐     ┌─────────────────┐
│   Script JSON    │────▶│   State Engine   │────▶│   LLM Layer     │
│  (this file)     │     │  (source of      │     │  (constrained   │
│                  │     │   truth)         │     │   copilot)      │
└─────────────────┘     └─────────────────┘     └─────────────────┘
                              │                        │
                              │   session_state{}      │  fills variables
                              │   current_state_id     │  extracts fields
                              │   variables{}          │  evaluates (bounded)
                              ▼                        ▼
                        ┌─────────────────────────────────┐
                        │         User Interface          │
                        │    (text now, voice later)      │
                        └─────────────────────────────────┘
```

**The state machine delivers the language. The LLM delivers the variables.**

The LLM must NOT paraphrase the hypnotic language patterns in the prompts.
It only fills `{variables}` and makes bounded judgments where `llm_evaluation` is defined.

## Key Concepts

### States
Each state has: prompts (what the user hears), input spec (what we expect back),
extraction targets (what to pull from the response), and transitions (where to go next).

### The Outcome Chain Loop
`P1_07 → P1_08` repeats until a Core State is detected. This is the only real loop
in the script. The LLM's judgment at P1_08 determines whether to loop or exit.

### Core State Detection
The hardest LLM judgment. Criteria are embedded in P1_08's `llm_evaluation`.
When uncertain, the engine defaults to `possible_core_state` and lets the
verification question (P1_09) handle it — the script does the work, not the LLM.

### Overshoot Fallback
When a user "overshoots" a Core State into a consequence (P1_09_FALLBACK),
the script itself contains the correction language (Advanced Tip 7).

### Reversal Loop
`P2_03` iterates backward through `IO_chain[]` using `reversal_index`.
The engine resolves `{IO_reversal_current}` as `IO_chain[reversal_index]`.

## Model-Agnostic Design
The `llm_evaluation` blocks define WHAT the LLM must evaluate, not HOW.
This means you can hot-swap models (Claude, Qwen, Kimi, etc.) and test
which performs best on Core State detection without changing the script.

## Building the Engine

The engine needs to:
1. Load a script JSON
2. Initialize session state with variables at their initial values
3. Resolve `{variables}` in prompts before delivering to user
4. After user input: call LLM for extraction and/or evaluation
5. Evaluate transitions top-to-bottom, take first match
6. Execute transition actions (set_variable, increment, decrement)
7. Move to next state
8. Repeat until terminal state (empty transitions array)

## Variable Resolution

Special resolution patterns:
- `{IO_reversal_current}` → `IO_chain[reversal_index]`
- `{user_response}` → the raw user input from the current state
- `append:{value}` → push value onto an array variable
- `IO_chain.length - 2` → computed at transition time
