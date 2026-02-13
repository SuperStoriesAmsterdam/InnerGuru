/**
 * Variable resolver for InnerGuru state engine.
 *
 * Replaces {variable_name} placeholders in prompt text with current session values.
 * Used by both Phase 0 (intake) and Phase 1-2 (CT script).
 */

export interface ResolverContext {
  /** Current session variable values (keyed by variable name). */
  variables: Record<string, unknown>;
  /** Raw user input from the current turn. Resolves {user_response}. */
  userResponse?: string;
}

// Matches {variable_name} — one or more word characters inside braces.
// Does not match empty braces {}.
const PLACEHOLDER_RE = /\{(\w+)\}/g;

/**
 * Resolves all {variable_name} placeholders in a template string.
 *
 * Special resolution patterns:
 *   {IO_reversal_current}  → IO_chain[reversal_index]
 *   {user_response}        → context.userResponse
 *
 * All other placeholders resolve to context.variables[name].
 * Null/undefined values resolve to empty string.
 * Arrays are joined with ", " for display.
 */
export function resolveVariables(
  template: string,
  context: ResolverContext
): string {
  return template.replace(PLACEHOLDER_RE, (_match, name: string) => {
    const value = resolveOne(name, context);
    return formatValue(value);
  });
}

function resolveOne(name: string, context: ResolverContext): unknown {
  // Special: {user_response} comes from the context, not the variables map
  if (name === "user_response") {
    return context.userResponse ?? "";
  }

  // Special: {IO_reversal_current} dereferences IO_chain[reversal_index]
  if (name === "IO_reversal_current") {
    const chain = context.variables.IO_chain;
    const index = context.variables.reversal_index;
    if (!Array.isArray(chain) || typeof index !== "number") {
      return "";
    }
    return chain[index] ?? "";
  }

  // Default: look up in variables
  return context.variables[name];
}

function formatValue(value: unknown): string {
  if (value == null) return "";
  if (Array.isArray(value)) return value.join(", ");
  return String(value);
}
