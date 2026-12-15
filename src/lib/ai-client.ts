"use client";

import Anthropic from "@anthropic-ai/sdk";
import { AI_MODEL, AI_PRICE, AI_SYSTEM, aiPrompt, isAnthropicKey, parseAi, type AiVerdict } from "@/lib/ai";
import type { Report } from "@/lib/types";

export type AiOutcome = { ok: true; verdict: AiVerdict; usage: string } | { ok: false; error: string };

/**
 * Calls Anthropic straight from the browser with the user's own key. Claude opens the token's
 * site and searches the web with Anthropic's server tools; a long read can pause, so the turn
 * is resumed up to four times.
 */
export async function runAiRead(
  key: string,
  report: Report,
  onStep: (msg: string) => void,
  signal?: AbortSignal,
): Promise<AiOutcome> {
  if (!isAnthropicKey(key))
    return { ok: false, error: "Add an Anthropic API key in Settings first. It starts with sk-ant-." };
  const client = new Anthropic({ apiKey: key.trim(), dangerouslyAllowBrowser: true });
  const messages: Anthropic.Beta.BetaMessageParam[] = [{ role: "user", content: aiPrompt(report) }];
  const use = { in: 0, out: 0, searches: 0 };
  let msg: Anthropic.Beta.BetaMessage | null = null;
  try {
    for (let turn = 0; turn < 4; turn++) {
      onStep(
        turn
          ? "Still reading: the AI asked for more time"
          : "Reading the token's site and searching the web. This can take a minute or two.",
      );
      msg = await client.beta.messages
        .stream(
          {
            model: AI_MODEL,
            max_tokens: 16000,
            system: AI_SYSTEM,
            messages,
            tools: [
              { type: "web_search_20260318", name: "web_search", max_uses: 3 },
              { type: "web_fetch_20260318", name: "web_fetch", max_uses: 5 },
            ],
            output_config: { effort: "medium" },
            betas: ["server-side-fallback-2026-07-01"],
            fallbacks: "default",
          },
          { signal },
        )
        .finalMessage();
      const u = msg.usage;
      use.in += (u.input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0);
      use.out += u.output_tokens ?? 0;
      use.searches += u.server_tool_use?.web_search_requests ?? 0;
      if (msg.stop_reason !== "pause_turn") break;
      messages.push({ role: "assistant", content: msg.content });
    }
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) return { ok: false, error: "Anthropic did not accept that key." };
    if (e instanceof Anthropic.PermissionDeniedError)
      return { ok: false, error: "That key is not allowed to use this model or web search." };
    if (e instanceof Anthropic.RateLimitError)
      return { ok: false, error: "Anthropic is rate limiting this key. Try again in a minute." };
    if (e instanceof Anthropic.BadRequestError)
      return { ok: false, error: `Anthropic rejected the request: ${e.message}` };
    if (e instanceof Anthropic.APIUserAbortError) return { ok: false, error: "Stopped." };
    if (e instanceof Anthropic.APIConnectionError)
      return { ok: false, error: "Could not reach Anthropic from this browser." };
    if (e instanceof Anthropic.APIError)
      return { ok: false, error: `Anthropic answered with an error (${e.status ?? "no status"}).` };
    return { ok: false, error: `The AI read failed: ${(e as Error)?.message ?? "unknown error"}` };
  }
  const cost = (use.in / 1e6) * AI_PRICE.input + (use.out / 1e6) * AI_PRICE.output;
  const usage = `${use.in.toLocaleString("en")} input and ${use.out.toLocaleString("en")} output tokens, about $${cost.toFixed(2)} at list price, plus ${use.searches} web search${use.searches === 1 ? "" : "es"} billed separately.`;
  if (!msg) return { ok: false, error: "No answer came back." };
  if (msg.stop_reason === "refusal") return { ok: false, error: `The AI declined to assess this token. ${usage}` };
  const text = msg.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("\n");
  const verdict = parseAi(text);
  return verdict
    ? { ok: true, verdict, usage }
    : { ok: false, error: `The AI answered, but not in the shape Tripwire reads, so nothing is shown. ${usage}` };
}
