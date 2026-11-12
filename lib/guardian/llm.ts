/**
 * Phase 4 §5 — the LLM side of the hybrid stack: Groq's OpenAI-compatible
 * chat API, called directly (no SDK). Used for impact-pass synthesis (§4.3),
 * hardship distillation (§3) and outcome digests (§2.3). Every caller treats
 * a null return as "LLM unavailable" and degrades (spec §1.7).
 */

const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";

export function llmAvailable(): boolean {
  return process.env.ENABLE_AI === "true" && Boolean(process.env.GROQ_API_KEY);
}

/** One JSON-mode completion; returns the parsed object or null (never throws). */
export async function groqJson<T>(
  system: string,
  user: string,
  maxTokens = 1500
): Promise<T | null> {
  if (!llmAvailable()) return null;
  try {
    const res = await fetch(GROQ_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${process.env.GROQ_API_KEY}`,
      },
      body: JSON.stringify({
        model: process.env.GROQ_MODEL || "llama-3.3-70b-versatile",
        temperature: 0.2,
        max_tokens: maxTokens,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
      }),
      signal: AbortSignal.timeout(25000),
    });
    if (!res.ok) return null;
    const data = await res.json();
    const text = data?.choices?.[0]?.message?.content;
    if (typeof text !== "string") return null;
    // Distillation discipline (§3): reject and skip on parse failure —
    // never act on half-parsed output.
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}
