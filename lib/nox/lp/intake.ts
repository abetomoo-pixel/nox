// ★#93（裁定515-1・11/27 Agoora の決め）: LP（/lp・/lp-next）の相談のフォームを本物に送る＝route app/api/lp/inquiry の入力の検査と札（純関数・DB を知らない）。
//   欄と長さはフォーム（components/nox/lp-v4-client.tsx の InquiryForm）の maxLength と TOPICS と同じ・DB（0245 の lp_inquiries の check と lp_inquiry_submit）でももう一度見る。
//   早すぎる送信（画面を出してから 3 秒未満）は機械とみなして黙って受けたふり（保存もメールもしない＝当たりを教えない）。IP は sha256 の先頭 16 桁だけ（demo_entries と同じ）。
import { createHash } from "node:crypto";

export const LP_INQUIRY_TOPICS = ["導入について", "料金・年払い割引について", "店舗の運用・機能について", "その他"] as const;
export const LP_INQUIRY_PAGES = ["/lp", "/lp-next"] as const;
export const LP_INQUIRY_MAX = { name: 100, email: 254, store: 120, message: 3000 } as const;
export const LP_INQUIRY_BODY_MAX_BYTES = 16 * 1024;   // 本文 3,000 字（UTF-8 で最大 9 KB）＋ほかの欄が入る大きさ
export const LP_INQUIRY_MIN_ELAPSED_MS = 3000;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;   // DB の '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' と同じ線

export type LpInquiryInput = { page: (typeof LP_INQUIRY_PAGES)[number]; name: string; email: string; store: string | null; topic: (typeof LP_INQUIRY_TOPICS)[number]; message: string; idemKey: string };
export type LpInquiryParsed = { ok: true; value: LpInquiryInput; tooFast: boolean } | { ok: false; error: string };

/** 送られた JSON → 検査した値。誤りは訪問者に見せる和文（どの欄かは言わない＝フォームの required と maxLength が先に止める） */
export function lpInquiryInputOf(b: Record<string, unknown>): LpInquiryParsed {
  const s = (v: unknown) => (typeof v === "string" ? v.trim() : "");
  const page = s(b.page), name = s(b.name), email = s(b.email), store = s(b.store), topic = s(b.topic), message = s(b.message), idemKey = s(b.idemKey);
  const bad = { ok: false as const, error: "入力の内容を確かめてください。" };
  if (!(LP_INQUIRY_PAGES as readonly string[]).includes(page)) return bad;
  if (!UUID_RE.test(idemKey)) return bad;
  if (name.length < 1 || name.length > LP_INQUIRY_MAX.name) return bad;
  if (email.length < 3 || email.length > LP_INQUIRY_MAX.email || !EMAIL_RE.test(email)) return bad;
  if (store.length > LP_INQUIRY_MAX.store) return bad;
  if (!(LP_INQUIRY_TOPICS as readonly string[]).includes(topic)) return bad;
  if (message.length < 1 || message.length > LP_INQUIRY_MAX.message) return bad;
  const elapsed = typeof b.elapsedMs === "number" && Number.isFinite(b.elapsedMs) ? b.elapsedMs : 0;
  return { ok: true, tooFast: elapsed < LP_INQUIRY_MIN_ELAPSED_MS, value: { page: page as LpInquiryInput["page"], name, email, store: store || null, topic: topic as LpInquiryInput["topic"], message, idemKey } };
}

/** IP → sha256 の先頭 16 桁（生の IP は持たない・無ければ null） */
export const lpIpHashOf = (ip: string | null | undefined): string | null => (ip ? createHash("sha256").update(ip).digest("hex").slice(0, 16) : null);

/** 送り元の確かめ：Origin の host が受けた host と同じ（よその頁からの送信を断る）。Origin が無い送信も断る（ブラウザの fetch は POST に必ず付ける） */
export function lpSameOriginOf(origin: string | null, host: string | null): boolean {
  if (!origin || !host) return false;
  try { return new URL(origin).host === host; } catch { return false; }
}

/** DB の誤り → 応答（状態と和文）。ログには語だけ（中身は出さない） */
export function lpInquiryErrOf(m: string | null | undefined): { status: number; error: string } {
  const t = String(m ?? "");
  if (/too many/.test(t)) return { status: 429, error: "短い時間に続けて送られました。少し時間をおいてから送ってください。" };
  if (/bad input/.test(t)) return { status: 400, error: "入力の内容を確かめてください。" };
  return { status: 500, error: "送れませんでした。時間をおいてもう一度送ってください。" };
}
