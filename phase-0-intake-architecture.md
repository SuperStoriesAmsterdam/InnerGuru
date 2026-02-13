# Phase 0: Intake — Architecture Analysis

**InnerGuru State Engine | February 2025**
**Goal:** Design of the intake phase that runs before P1_01 (the CT script) and produces a validated FBoT + context.

---

## 1. Why the intake is a separate architectural problem

The CT script (Phases 1-4) has a clear property that makes it modelable as a state machine: every step has a fixed prompt, an expected input type, and a deterministic next step. The LLM fills variables but never paraphrases. The script is the script.

The intake is fundamentally different. A coach doing the intake listens to a story, sorts that story into "parts," and then decides which questions to ask to arrive at a specific feeling, behavior, or thought (FBoT). This is conversational, exploratory, and dependent on pattern recognition. The coach has far more freedom than in the script.

This means the relationship between state machine and LLM must be inverted relative to the script:

| | Script (P1-P4) | Intake (Phase 0) |
|---|---|---|
| State machine | Leading — determines every step | Guiding — structures the conversation |
| LLM | Fills variables, evaluates bounded | Listens, classifies, asks follow-up questions |
| Prompts | Verbatim, hypnotic | Conversational, adaptive |
| Variables | Preserved exactly | Built up from free text |

The core problem: **how do you give the LLM enough freedom to conduct a good intake conversation, without it drifting off track or starting to play the script before the starting point is clear?**

---

## 2. What the manuals teach us about the intake

### 2.1 The structure of a live session (Study Guide, Steps 1-11)

A CT coach goes through eleven steps before the actual script begins. Not all steps are relevant for a self-coaching app. Here is the analysis:

| Step | Content | Relevant for app? | Why? |
|------|--------|--------------------|---------|
| 1. Small Talk | Greeting, check intake | **Yes** (adapted) | User needs to feel welcome, possibly reference prior session |
| 2. Using Notes | "I'll be using notes" | **No** | Not relevant in app context |
| 3. What is CT | Explanation of what CT is | **Yes** (one-time) | First time, user must understand what's going to happen |
| 4. Unconscious & Parts | Explanation of unconscious/parts | **Yes** (one-time) | Crucial concept; without understanding, the process won't work |
| 5. Positive Purpose | Explanation of positive purpose | **Yes** (one-time) | Frame that everything the part wants is ultimately positive |
| 6. Short Example | Example of a CT experience | **Yes** (one-time) | Provides a mental model of what's coming |
| 7. Check if Ready | "Any questions?" | **Yes** | Moment for the user to pause |
| 8. Choose Topic | "Choose something mild to medium" | **Yes** | The core of the intake |
| 9. Clarify Information | Backtrack + Cheat Sheet | **Yes** | The complex step — pattern recognition |
| 10. Framing Before Going Inward | Comfort, eyes closed, time | **Yes** (adapted) | Transition from conversation to process |
| 11. Transition | To P1 Step 2 | **Yes** | Bridge to the state machine |

**Conclusion:** Steps 3-6 are **onboarding** — they only need to run once (first session or first use). Steps 8-9 are the **actual intake** — these run every session. Steps 10-11 are the **transition** to the script.

### 2.2 The six patterns of non-specific responses

The Study Guide and Advanced Manual together describe six patterns of what people answer when you ask "what do you want to change?" — and none of these patterns are directly usable as an FBoT. This is the core of the intake complexity.

**Pattern 1 — Consequence.** "I'm overweight," "I'm always late." This is the *result* of an FBoT, not the FBoT itself. The question is: what do you do, think, or feel that leads to this consequence?

**Pattern 2 — Unspecific.** "I'm not confident," "I'm not happy." This describes an absence. The question is: how do you know you're not X? What do you experience instead?

**Pattern 3 — What they want.** "I want more freedom," "I want to feel happy." CT doesn't work with what you want, but with what's actually happening. The question is: what happens instead of what you want? What stops you?

**Pattern 4 — Situation or other person.** "My boss is unreasonable," "My daughter is stubborn." We can't change the other person. The question is: what is your feeling, behavior, or thought in this situation that you'd like to change?

**Pattern 5 — Can't decide.** "I don't know whether to stay or go." These are two parts that want different things. Backtrack into parts: "There's a part that wants X, and a part that wants Y." Choose which part to work with first.

**Pattern 6 — Can't answer / "I don't know."** Here you must help the user find a specific moment when the problem is occurring, then ask: what's happening in that moment?

### 2.3 The sorting logic (Advanced Manual, Exercise 1)

Tamara describes a five-step process that the coach follows:

1. **Listen.** "What brings you here?"
2. **Sort.** Repeat back what you heard, sorted into main areas (parts).
3. **Check.** Do you already have a clear FBoT? If yes, proceed. If not, ask follow-up questions.
4. **Count.** How many parts/areas are there? Write down what each part wants or does.
5. **Choose.** "We could start by working with X, or with Y. Which would make the most difference for you?"

This is a decision tree that the LLM can follow, provided it's properly framed.

### 2.4 When is an FBoT "good enough"?

An FBoT is usable for the script if it meets three criteria:

1. **It's a feeling, behavior, or thought** — not a consequence, wish, situation, or description of someone else.
2. **It's specific enough** to locate a part — "I feel bad" is too vague; "I feel a knot in my stomach when my boss criticizes my work" is specific.
3. **There's a context** — when, where, with whom does this occur?

---

## 3. Architecture proposal: Three sub-phases

I propose splitting Phase 0 into three sub-phases, each with its own character:

### Sub-phase A: Onboarding (one-time)

**Goal:** The user understands what CT is, what "parts" are, and what the process will do.

**Character:** Educational, informational. The LLM delivers fixed content with minimal variation. This resembles the script more than a free conversation.

**States:**
- `F0_ONBOARD_01` — Welcome + "Do you have prior experience with CT?"
- `F0_ONBOARD_02` — Explanation of CT (adapted to app context)
- `F0_ONBOARD_03` — Explanation of unconscious and parts
- `F0_ONBOARD_04` — Explanation of positive purpose
- `F0_ONBOARD_05` — Short example (optional, depending on answer to 01)
- `F0_ONBOARD_06` — "Any questions?" + readiness check

**LLM role:** Minimal. Delivers prescribed text, possibly shortened if the user indicates prior experience. The LLM answers any questions, but only within the domain of "what CT is."

**Transition:** After this sub-phase, a flag `onboarding_complete = true` is set. On subsequent sessions, this sub-phase is skipped.

**Architectural decision:** This sub-phase can simply be states in the JSON schema, similar to the script. The prompts are largely fixed.

### Sub-phase B: Topic selection and FBoT extraction (every session)

**Goal:** The user indicates what they want to work with, and the LLM helps refine this into a usable FBoT + context.

**Character:** Conversational, exploratory. This is where the LLM gets the most freedom.

**This is the complex part.** Here the LLM must:
1. Listen to what the user brings
2. Classify which pattern (1-6) applies
3. Ask the right follow-up question
4. Repeat until there's a valid FBoT
5. Backtrack (mirror the user's words back to them)
6. If there are multiple parts: let the user choose where to start
7. Retrieve context (when, where, with whom)

**Possible state structure:**

```
F0_TOPIC_01: "Do you already have something in mind? Choose something mild to medium."
    ↓
F0_TOPIC_02: LLM classifies the answer
    ↓
    ├── DIRECT_FBOT → F0_TOPIC_05 (backtrack + context)
    ├── PATTERN_1_CONSEQUENCE → F0_TOPIC_03 (follow-up question)
    ├── PATTERN_2_UNSPECIFIC → F0_TOPIC_03 (follow-up question)
    ├── PATTERN_3_WANT → F0_TOPIC_03 (follow-up question)
    ├── PATTERN_4_SITUATION → F0_TOPIC_03 (follow-up question)
    ├── PATTERN_5_CANT_DECIDE → F0_TOPIC_04 (parts-sorting)
    ├── PATTERN_6_DONT_KNOW → F0_TOPIC_04_ALT (moment-finding)
    └── NO_TOPIC → F0_TOPIC_01_ALT (offer examples)
    ↓
F0_TOPIC_03: LLM asks pattern-specific follow-up question
    ↓
    → Back to F0_TOPIC_02 (reclassify the new answer)
    ↓
F0_TOPIC_04: Parts-sorting (when multiple parts)
    → "There's a part that wants X, and a part that wants Y. Which do we want to start with?"
    ↓
F0_TOPIC_05: Backtrack + Context
    → "OK, so you want to work with [FBoT]. When, where, and with whom do you have this?"
    ↓
F0_TOPIC_06: FBoT validation
    → LLM checks: is this an actual feeling/behavior/thought? Is it specific enough?
    → Is there context?
    ├── VALID → F0_TRANSITION
    └── INVALID → Back to F0_TOPIC_03
```

**The crucial architectural decision here:** The follow-up question in F0_TOPIC_03 is not a fixed prompt. The LLM must formulate the right question based on the pattern and the user's specific answer. But — and this is important — the *type* of question is prescribed. The LLM doesn't freely choose which question to ask; it chooses from a prescribed set of questions per pattern, and fills in the user's specific words.

**Example:**
- User: "I'm always late."
- LLM classifies: PATTERN_1_CONSEQUENCE
- Prescribed question options: "What happens that leads to [being late]?" / "What do you do, think, or feel that leads to [being late]?"
- LLM chooses the most fitting variant and fills in [being late].

This is a hybrid model: the state machine determines the type of question, the LLM determines the exact formulation within that type. Comparable to how the LLM fills {IO_current} in the script, but with more freedom in the surrounding text.

**Maximum iterations:** The loop F0_TOPIC_02 → F0_TOPIC_03 → F0_TOPIC_02 must have a maximum. After three rounds without a valid FBoT, use the Advanced Manual strategy: help the user find a specific moment (Pattern 6 as fallback). After five total rounds, work with what you have — the Advanced Manual explicitly states that "whatever is most important to the person is a great place to start."

### Sub-phase C: Transition to the script (every session)

**Goal:** Prepare the user for the internal process and transition to P1_02 of the script.

**Character:** More structured again, moving toward the script. The tone shifts from conversational to soft/hypnotic.

**States:**
- `F0_TRANS_01` — Framing: "This is a process where you go inward. It's normal if you think you're making it up. Just share whatever comes up." (Study Guide Step 10, adapted)
- `F0_TRANS_02` — "We'll be asking similar questions multiple times — that's normal."
- `F0_TRANS_03` — Transition: set `fbot` and `context` variables, go to P1_02

**LLM role:** Minimal. Delivers prescribed framing. The only variation is whether the user is a first-timer (more framing) or returning (less framing).

**Architecturally:** These are simply states in the schema, just like the script.

---

## 4. LLM constraints for the intake

The intake LLM needs different constraints than the script LLM:

### What the LLM IS allowed to do:
- Mirror the user's words back (backtracking)
- Classify which pattern applies
- Formulate a follow-up question based on the prescribed options per pattern
- Summarize in parts language ("There's a part that wants X...")
- Let the user choose where to start
- Validate whether an answer is a valid FBoT

### What the LLM is NOT allowed to do:
- Start the CT script (no "turn inward," no "where do you sense this part")
- Provide therapeutic advice or interpretations
- Rephrase the user's words when mirroring back (condensing is OK, reinterpreting is not)
- Ask more than two follow-up questions without first reflecting back what it has understood so far
- Use "parts" language if the user hasn't used that language themselves (except for Pattern 5)
- Suggest which FBoT is "best" — that choice always belongs to the user

### The backtracking principle:
The Advanced Manual is explicit about this: backtracking means repeating the user's words back, primarily in their own words. Condensing is allowed, rephrasing is not. This is a constraint that must be in the LLM system prompt:

> "When you mirror back what the user has said, use their own words. You may condense (summarize in fewer words), but you may not reinterpret or rephrase. If the user says 'my boss is driving me crazy,' you say 'your boss is driving you crazy,' not 'you're experiencing frustration in your work environment.'"

---

## 5. Variables that Phase 0 produces

When Phase 0 completes successfully, the following variables must be populated for the script:

| Variable | Type | Example | Used in |
|-----------|------|-----------|-------------|
| `fbot` | string | "that knot in my stomach" | P1_01A, P1_02, P2_04 |
| `fbot_type` | enum: feeling/behavior/thought | "feeling" | Internal routing |
| `context` | string | "when my boss criticizes my work" | P1_01B, P2_04 |
| `is_first_session` | boolean | true | Determines onboarding |
| `onboarding_complete` | boolean | false → true | Skip onboarding on return |
| `identified_parts` | array | [{label, want}] | Logging, potentially Phase 4 later |
| `chosen_part_index` | number | 0 | Which part was chosen to start with |
| `intake_pattern` | enum: direct/p1-p6 | "pattern_1" | Logging, debugging |
| `session_number` | number | 1 | Determines framing intensity |

---

## 6. Edge cases and open questions

### Edge case 1: The user wants to work with something too intense
Study Guide Step 8 says explicitly: "Choose something mild to medium." The app must do this too. If the LLM assesses the topic as too heavy (trauma, grief, suicidality), there must be a safety route. This is not something the LLM should solve itself — it must be a hard state (`F0_SAFETY_REDIRECT`) that recommends the user work with a human coach.

### Edge case 2: The user wants to work with a "positive part"
The Advanced Manual describes this as a valid option: working with a part you already like. This changes the framing of Step 1A: "enhance" instead of "change." This should be a flag (`enhance_mode = true`) that modifies prompts in P2_04.

### Edge case 3: Pattern 5 — "Can't decide" leads to two parts
If the user has two conflicting parts, the standard approach is: work with one part at a time (Advanced Manual). But this means Phase 0 must already be able to identify and store two FBoTs, with the user choosing which comes first. The `identified_parts` array must support this.

### Edge case 4: The user gives a perfect FBoT right away
"I bite my nails when I watch TV." This is already an FBoT (behavior) with context. The intake must recognize this and quickly flow through to the transition — no unnecessary follow-up questions.

### Edge case 5: The user talks a lot but doesn't get to a point
The Advanced Manual strategy (Pattern 6): find a specific moment. "When was the last time this came up? What happened? What did you feel/do/think?" This is the ultimate fallback.

### Open question 1: How many rounds may the intake last?
My proposal: maximum 5 exchanges in the topic selection loop. After 5 rounds without a valid FBoT: work with the best you have, or offer to start with a different topic.

**Decision: Agreed. Maximum 5 exchanges.**

### Open question 2: Should the intake have the same tone as the script?
No. The script is soft, hypnotic, inward-directed. The intake is warm but normal — a conversation, not a trance. The tonal shift must be explicit in the transition (Sub-phase C).

**Decision: Agreed. The analysis and the proposed solution are correct.**

### Open question 3: How does the app handle returning users?
On a second session: skip onboarding, but optionally offer a brief reminder ("As you know, we work with parts of yourself..."). Reference prior sessions if that data is available ("Last time we worked with [previous FBoT]. Do you want to continue with that, or is there something new?").

**Decision: Agreed. The analysis and the proposed solution are correct.**

---

## 7. Recommended build order

1. **Sub-phase C (Transition) first.** This is the simplest — fixed states, similar to the script. And it's the bridge to what's already been built.

2. **Sub-phase A (Onboarding) second.** Also relatively fixed, but with a branching condition (experienced vs. new).

3. **Sub-phase B (Topic selection) last.** This is the complex part that needs the most iteration. This is where the six patterns, the classification logic, and the backtracking constraints live.

The reason for this order: you can build and test Sub-phases C and A with manually entered FBoTs. Only when those work do you add Sub-phase B, which automatically generates the FBoTs.

---

## 8. Summary

Phase 0 is architecturally the opposite of the script. The script is rigid in structure and language, with the LLM as a variable filler. The intake is flexible in structure and language, with the state machine as guide and the LLM as classifier and follow-up questioner.

The solution is a hybrid: the state machine defines the possible paths (six patterns + fallback), the LLM classifies which path applies and formulates the follow-up question within prescribed boundaries. The backtracking constraint ("use the user's own words") is the most important LLM rule and must be in the system prompt.

The end product of Phase 0 is two strings (`fbot` and `context`) and a handful of metadata flags that the script needs to run. Everything the intake does serves the purpose of populating those two strings.
