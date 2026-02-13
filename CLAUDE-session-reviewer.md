# Session Reviewer Tool — Build Specification

## What This Is
A standalone browser-based tool for reviewing InnerGuru CT session transcripts. Reviewers (coaches, developers, testers) load a session-log JSON file and annotate it with voice feedback, quick ratings, and tags — all tied to specific states in the session.

## Where It Lives
`tools/session-reviewer/index.html` — single HTML file, no build step, no dependencies beyond what's available via CDN. Opens directly in a browser.

## Design Philosophy
- **Zero friction.** The reviewer never types. Everything is one click or voice.
- **SoundCloud model.** The transcript scrolls vertically like a timeline. Each state is a block. Annotations attach to blocks.
- **Scriptation model.** Quick actions per block: thumbs up, thumbs down, mic for voice note.
- **UX research model.** Tags for categorization. Aggregate view for pattern detection.

---

## Input: Session Log JSON

The tool reads the session-log JSON that the CLI produces (via `--session-log`). Structure:

```json
{
  "session_id": "string",
  "script_id": "string", 
  "started_at": "ISO timestamp",
  "ended_at": "ISO timestamp",
  "steps": [
    {
      "state_id": "F0_ONBOARD_01",
      "prompts": ["Welcome to InnerGuru...", "Is there anything..."],
      "user_input": "I've been feeling anxious lately",
      "llm_response": "optional dynamically generated text",
      "variables_after": { "fbot": "anxiety", "context": "..." },
      "timestamp": "ISO timestamp"
    }
  ],
  "final_variables": { ... }
}
```

If the session-log format from the CLI differs slightly, adapt. The key info needed per step is: state_id, what the system said (prompts), what the user said (user_input), and optionally what the LLM generated (llm_response).

---

## UI Layout

### Header Bar
- Session info: script_id, date, duration
- Progress indicator: "Reviewed 4 of 23 steps" with a thin progress bar
- Export button (top right)

### Main Area: Transcript Timeline
Vertical scroll. Each step is a **block** with:

**Left side (system):**
- State ID shown small and muted (e.g., `F0_INTAKE_03`) 
- System prompts in a calm, slightly indented style
- LLM-generated responses in a slightly different style (e.g., italic or different background)

**Right side (user):**
- User input in a speech-bubble style

**Action bar (below each block):**
- 👍 button (green on click, toggles)
- 👎 button (red on click, toggles)  
- 🎤 button (starts recording immediately on click)
- Tag chips (appear after 👎 or 🎤): small clickable pills

When a block has feedback, show a visual indicator: green left border for 👍, red left border for 👎, orange left border for voice note.

### Recording UX
When 🎤 is clicked:
1. Recording starts immediately (no confirmation dialog)
2. The mic button pulses red
3. A small waveform visualization appears below the block
4. Click 🎤 again to stop (or auto-stop after 3 seconds of silence)
5. A small audio player appears under the block showing the recording
6. The recording can be re-done (click 🎤 again replaces it) or deleted (small X)

Use the Web Audio API / MediaRecorder API. Store audio as base64 in memory (and in export).

### Tag System
Tags appear as small clickable chips after the reviewer gives a 👎 or records a voice note. Pre-defined tags:

- `classification` — the engine classified the input wrong
- `follow-up` — wrong or missing follow-up question  
- `tone` — language doesn't feel right (too clinical, too casual, etc.)
- `timing` — pacing issue (too fast, too slow, premature transition)
- `core-state` — Core State detection issue (missed it, or false positive)
- `missing-step` — a step was skipped that shouldn't have been
- `script-error` — the script text itself needs changing
- `framing` — missing or wrong framing/explanation
- `other` — for anything else

Multiple tags can be selected per block. Tags are toggles (click on, click off).

### Sidebar: Aggregate View (collapsible)
A right sidebar that shows:
- Total blocks reviewed vs total
- Count per rating (👍 / 👎 / voice note)
- Count per tag (sorted by frequency)
- Clickable: clicking a tag in the sidebar scrolls to and highlights all blocks with that tag

---

## Export

The Export button produces a JSON file that contains everything:

```json
{
  "session_id": "from original",
  "reviewed_at": "ISO timestamp",
  "reviewer": "name entered at start (optional prompt)",
  "total_steps": 23,
  "reviewed_steps": 18,
  "annotations": [
    {
      "state_id": "F0_INTAKE_03",
      "step_index": 4,
      "rating": "down",
      "tags": ["classification", "follow-up"],
      "voice_note": {
        "audio_base64": "...",
        "duration_seconds": 12.3,
        "transcript": null
      }
    }
  ],
  "summary": {
    "thumbs_up": 14,
    "thumbs_down": 4,
    "voice_notes": 3,
    "tags": {
      "classification": 2,
      "tone": 1,
      "follow-up": 2,
      "timing": 1
    }
  }
}
```

The `transcript` field in voice_note is null for now. Future: we'll add Whisper transcription.

Also offer a **quick summary export** as markdown — a human-readable version:
```
## Session Review: F0_INTAKE → P1 (2024-02-13)
Reviewer: Tamara
Reviewed: 18/23 steps (78%)

### Issues Found (4)
- **F0_INTAKE_03** [classification, follow-up] 👎 🎤 (12s voice note)
- **F0_INTAKE_07** [tone] 👎
- **P1_05** [core-state] 👎 🎤 (8s voice note)  
- **P1_07** [timing] 👎

### Tag Distribution
- classification: 2
- follow-up: 1
- tone: 1
- core-state: 1
- timing: 1
```

---

## Visual Design

**Calm, professional, minimal.** This tool is used by therapist-coaches.

- Background: warm off-white (#F8F6F3)
- System prompts: slightly darker background card (#FFFFFF with subtle shadow)
- User responses: light blue-ish bubble (#E8F0FE) 
- State IDs: small, monospace, muted gray
- Action buttons: outlined, not filled. Color only on active state.
- Font: system font stack, 15px base, generous line-height (1.6)
- Blocks have generous spacing between them (24px+)
- Smooth scroll behavior

**Mobile responsive** — coaches may use this on an iPad.

---

## Interaction Details

### File Loading
On page load, show a centered drop zone: "Drop a session-log JSON here, or click to browse." After loading, the drop zone disappears and the transcript appears.

### Reviewer Name
After file loads, a small non-blocking prompt at the top: "Your name (optional):" with a text input. This is the only typing the reviewer does, and it's optional.

### Keyboard Shortcuts (nice to have)
- `↓` / `↑` — navigate between blocks
- `1` — toggle 👍 on current block
- `2` — toggle 👎 on current block  
- `3` — start/stop recording on current block
- `Esc` — cancel current recording

### Auto-save
Save review state to localStorage keyed by session_id. If the reviewer refreshes the page or comes back later, their progress is preserved. Show a small "Progress saved" indicator.

Note: Audio recordings should also be preserved in localStorage if possible (they'll be base64 encoded). If a single recording exceeds ~5MB, warn the reviewer.

---

## Technical Notes

- **Single HTML file.** All CSS and JS inline. No build step.
- **No external dependencies** except optionally a CDN for icons (Lucide or similar). If icons are complex, just use emoji (👍 👎 🎤).
- **MediaRecorder API** for audio capture. Use `audio/webm;codecs=opus` if available, fallback to `audio/webm` or `audio/mp4`.
- **FileReader API** for loading the JSON.
- **localStorage** for auto-save (keyed by session_id).
- **Blob URLs** for audio playback.
- **No backend.** Everything runs in the browser.

---

## What NOT to Build
- No transcription of voice notes (future feature)
- No multi-user collaboration (each reviewer works independently, exports their file)
- No connection to the engine or API
- No editing of the session transcript itself

---

## Build Order
1. File loading + transcript rendering (get the layout right first)
2. Rating buttons (👍 👎) with visual feedback
3. Tag system
4. Voice recording + playback
5. Progress tracking + sidebar aggregate view
6. Export (JSON + markdown)
7. Auto-save to localStorage
8. Polish: keyboard shortcuts, mobile responsive, animations

---

## Test It With
Run a session in the terminal: `npx tsx cli/index.ts --mock --session-log test-session.json`
Then open the reviewer tool and load `test-session.json`.
