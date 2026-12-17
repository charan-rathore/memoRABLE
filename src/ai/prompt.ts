/**
 * AI prompts for memoRABLE.
 *
 * The cognitive engine (v6) is the primary extraction prompt. The legacy
 * "improve candidate" prompt remains only as a thin fallback reference.
 */

export { V6_SYSTEM_PROMPT as AI_SYSTEM_PROMPT, buildV6UserPrompt as buildAiUserPrompt } from "./v6/prompt";
