// ★AI の質問箱（AIQ 版 1・12/9）: 外の AI を呼ぶ**ただ 1 つの関数**（サーバ専用・route app/api/help/ask だけが import する）。
//   公式の部品（@anthropic-ai/sdk・版は固定）で Claude Haiku 5.5 を 1 回だけ呼ぶ。やり直しはしない（maxRetries 0・20 秒で切る）。
//   鍵は env の ANTHROPIC_API_KEY だけ（コードに書かない・Vercel の Production に Agoora が入れる）。鍵が無い時は呼ばずに auth を返す。
//   推論の地域は "us"（ワークスペースの許可＝US だけ・"global" は 400）。考える量は effort low（決め Q8・1 問 0.1〜0.3 セントの見積もりの前提）。
//   ログ・例外の字に、問い・記事・答え・鍵を出さない（返すのはエラーの種類だけ）。
import Anthropic from "@anthropic-ai/sdk";
import { HELP_AI_MAX_TOKENS, HELP_AI_MODEL, HELP_AI_TIMEOUT_MS, type HelpAiPrompt } from "./rules";
import type { HelpAiCallResult } from "./flow";

export async function callHelpAiModel(p: HelpAiPrompt): Promise<HelpAiCallResult> {
  const apiKey = (process.env.ANTHROPIC_API_KEY ?? "").trim();
  if (!apiKey) return { ok: false, err: "auth" };
  const client = new Anthropic({ apiKey, maxRetries: 0, timeout: HELP_AI_TIMEOUT_MS });
  const params = {
    model: HELP_AI_MODEL,
    max_tokens: HELP_AI_MAX_TOKENS,
    system: p.system,
    messages: [{ role: "user" as const, content: p.user }],
    output_config: { effort: "low" as const },
    inference_geo: "us",
  };
  try {
    const res = await client.messages.create(params as unknown as Anthropic.MessageCreateParamsNonStreaming);
    const text = res.content.map((b) => (b.type === "text" ? b.text : "")).join("");
    const u = res.usage as unknown as { input_tokens?: number; output_tokens?: number; inference_geo?: string };
    return { ok: true, text, stop: res.stop_reason ?? null, tokensIn: u.input_tokens ?? null, tokensOut: u.output_tokens ?? null, geo: u.inference_geo ?? null };
  } catch (e) {
    const name = e instanceof Error ? e.name : "";
    if (/timeout/i.test(name)) return { ok: false, err: "timeout" };
    if (e instanceof Anthropic.APIError) {
      const s = e.status ?? 0;
      return { ok: false, err: s === 401 || s === 403 ? "auth" : s === 429 ? "rate" : s === 400 ? "bad_request" : s >= 500 ? "server" : s === 0 ? "network" : "other" };
    }
    return { ok: false, err: "network" };
  }
}
