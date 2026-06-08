import Anthropic from "@anthropic-ai/sdk";
import OpenAI from "openai";

export interface LLMConfig {
  provider: "anthropic" | "openai" | null;
  model: string;
}

export function resolveLLM(): LLMConfig {
  const explicit = (process.env.LLM_PROVIDER ?? "").toLowerCase();
  const hasAnthropic = !!process.env.ANTHROPIC_API_KEY;
  const hasOpenAI = !!process.env.OPENAI_API_KEY;

  if (explicit === "openai" && hasOpenAI) {
    return { provider: "openai", model: process.env.OPENAI_MODEL ?? "gpt-4o-mini" };
  }
  if (explicit === "anthropic" && hasAnthropic) {
    return { provider: "anthropic", model: process.env.ANTHROPIC_MODEL ?? "claude-sonnet-4-6" };
  }
  // Auto-detect: prefer Anthropic, then OpenAI.
  if (hasAnthropic) {
    return { provider: "anthropic", model: process.env.ANTHROPIC_MODEL ?? "claude-sonnet-4-6" };
  }
  if (hasOpenAI) {
    return { provider: "openai", model: process.env.OPENAI_MODEL ?? "gpt-4o-mini" };
  }
  return { provider: null, model: "" };
}

// Returns the raw model text (expected to be JSON). Throws on transport errors.
export async function callLLM(
  system: string,
  user: string,
  cfg: LLMConfig
): Promise<string> {
  if (cfg.provider === "anthropic") {
    const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
    const msg = await client.messages.create({
      model: cfg.model,
      max_tokens: 2500,
      temperature: 0,
      system,
      messages: [{ role: "user", content: user }],
    });
    const block = msg.content.find((b) => b.type === "text");
    return block && "text" in block ? block.text : "";
  }

  if (cfg.provider === "openai") {
    const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
    const res = await client.chat.completions.create({
      model: cfg.model,
      temperature: 0,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
    });
    return res.choices[0]?.message?.content ?? "";
  }

  throw new Error("No LLM provider configured");
}

// Tolerant JSON extraction: strips code fences and finds the outermost object.
export function parseJSON<T>(raw: string): T {
  let s = raw.trim();
  s = s.replace(/^```(?:json)?/i, "").replace(/```$/i, "").trim();
  const start = s.indexOf("{");
  const end = s.lastIndexOf("}");
  if (start !== -1 && end !== -1) {
    s = s.slice(start, end + 1);
  }
  return JSON.parse(s) as T;
}
