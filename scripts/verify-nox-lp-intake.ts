/*
 * verify:nox-lp-intake — ★#93（裁定515-1・11/27 Agoora の決め）LP（/lp・/lp-next）の相談のフォームの送り先（0245・/api/lp/inquiry・/ops/leads）。
 *  (1) 入力の検査（lib/nox/lp/intake.ts）：欄と長さはフォームの maxLength と TOPICS と同じ・早すぎる送信は tooFast・IP は sha256 の先頭 16 桁（生の IP を出さない）・送り元の host・DB の誤り→429／400／500
 *  (2) 運営へのメールに中身を載せない：件名と本文は番号と /ops/leads のリンクだけ（名前・メール・店舗名・ご相談内容・本文の欄を読まない＝lp_inquiries から読むのは id だけ）・送らない条件は鍵なしと本番でない
 *  (3) route：旗の後ろ（404）・JSON だけ・本文 16 KB・同じ host・tooFast は保存もメールもせず ok・admin で lp_inquiry_submit・新しい行のときだけメール・ログに中身を出さない
 *  (4) フォーム：送るのは 1 か所（fetch("/api/lp/inquiry")）・mailto も外のリンクも無い・鍵は確認の段を開くたびに 1 つ・/lp と /lp-next が同じ InquiryForm
 *  (5) /lp の文：変えてよいのは決め（案 A／B）の行だけ＝その行を前の文に戻すと page.tsx の指紋が #93 の前（7ad4af86…）と同じ
 *  (6) DB（SUPABASE_DB_URL があるとき・BEGIN … ROLLBACK＝残さない）：anon と authenticated は BLOCKED・service_role は入る・同じ鍵は 1 件・同じ IP の 4 件目は 'too many'・表は authenticated に読めない
 *  使い方: npm run verify:nox-lp-intake
 */
import fs from "node:fs";
import { createHash, randomUUID } from "node:crypto";
import pg from "pg";
import { LP_INQUIRY_MAX, LP_INQUIRY_TOPICS, lpInquiryErrOf, lpInquiryInputOf, lpIpHashOf, lpSameOriginOf } from "../lib/nox/lp/intake";
import { opsLpInquiryMailOf, opsLpMailSkipReasonOf, OPS_LP_INQUIRY_URL_BASE } from "../lib/nox/inquiry/labels";
// ★門 10b（Agoora 12/13 01:44・相談役 01:50）: /lp のフッターの利用規約のリンク＝足したのは import の 1 行とリンクの 1 か所だけ。両方をちょうど 1 回ずつ外すと前の指紋になる（p172 (9-2) と同じ見方・ほかが 1 字でも違えば赤）
const LP_TERMS_IMPORT = 'import { TERMS_PATH } from "@/lib/nox/terms";\n';
const LP_TERMS_LINK = '<Link href={TERMS_PATH} data-terms-link="lp">利用規約</Link>　　';
// ★門 16（94・相談役 12/14 10:55）: FAQ「導入はどのように進めますか？」に「利用規約に同意したあと、」を足した＝ちょうど 1 回外すと前の指紋（10b と同じ見方）
const LP_G16_94 = "利用規約に同意したあと、";
const lpG16BackOf = (s: string | null): string | null => (s !== null && s.split(LP_G16_94).length === 2 ? s.replace(LP_G16_94, "") : null);
const lpTermsBackOf = (s: string): string | null => lpG16BackOf(s.split(LP_TERMS_IMPORT).length === 2 && s.split(LP_TERMS_LINK).length === 2 ? s.replace(LP_TERMS_IMPORT, "").replace(LP_TERMS_LINK, "") : null);
import { pgTx } from "./fixtures-pgtx";

let ok = 0; const fails: string[] = [];
const expect = (label: string, cond: boolean, detail?: unknown) => { if (cond) ok++; else fails.push(`${label}${detail !== undefined ? `: ${JSON.stringify(detail).slice(0, 300)}` : ""}`); };
const src = (p: string) => fs.readFileSync(p, "utf8");
const code = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").split("\n").map((l) => l.replace(/(^|\s)\/\/.*$/, "$1")).join("\n");

(async () => {
  // (1)
  const good = { page: "/lp", name: " 山田 ", email: "a@b.jp", store: "", topic: "導入について", message: "相談です", idemKey: randomUUID(), elapsedMs: 5000 };
  const p = lpInquiryInputOf(good);
  expect("(1-1) 正しい入力は通る・前後の空白は切る・店舗名の空は null", p.ok && p.value.name === "山田" && p.value.store === null && !p.tooFast, p);
  const bads: Record<string, unknown>[] = [
    { ...good, page: "/demo" }, { ...good, idemKey: "x" }, { ...good, name: "" }, { ...good, name: "a".repeat(LP_INQUIRY_MAX.name + 1) }, { ...good, email: "ab" }, { ...good, email: "a b@c.jp" },
    { ...good, store: "s".repeat(LP_INQUIRY_MAX.store + 1) }, { ...good, topic: "ほか" }, { ...good, message: " " }, { ...good, message: "m".repeat(LP_INQUIRY_MAX.message + 1) },
  ];
  expect("(1-2) 誤り 10 種は全部 400 の和文（どの欄かは言わない）", bads.every((b) => { const r = lpInquiryInputOf(b); return !r.ok && r.error === "入力の内容を確かめてください。"; }));
  const fast = lpInquiryInputOf({ ...good, elapsedMs: 1200 }), none = lpInquiryInputOf({ ...good, elapsedMs: undefined });
  expect("(1-3) 画面を出して 3 秒未満・時間が無い送信は tooFast", fast.ok && fast.tooFast && none.ok && none.tooFast);
  const h = lpIpHashOf("203.0.113.7");
  expect("(1-4) IP は sha256 の先頭 16 桁（生の IP を含まない・無ければ null）", h === createHash("sha256").update("203.0.113.7").digest("hex").slice(0, 16) && !h.includes("203") && lpIpHashOf(null) === null && lpIpHashOf("") === null);
  expect("(1-5) 送り元＝同じ host だけ（無い・違う・壊れた Origin は断る）", lpSameOriginOf("https://noxapp.jp", "noxapp.jp") && !lpSameOriginOf("https://evil.example", "noxapp.jp") && !lpSameOriginOf(null, "noxapp.jp") && !lpSameOriginOf("::", "noxapp.jp"));
  expect("(1-6) DB の誤り→ too many は 429・bad input は 400・ほかは 500（和文）", lpInquiryErrOf("too many").status === 429 && lpInquiryErrOf("bad input").status === 400 && lpInquiryErrOf("x").status === 500 && lpInquiryErrOf(null).status === 500);
  const cl = src("components/nox/lp-v4-client.tsx");
  const topics = /const TOPICS = \[([^\]]+)\] as const;/.exec(cl)?.[1].split(",").map((x) => x.trim().replace(/"/g, "")) ?? [];
  const maxOf = (n: string) => Number(new RegExp(`name="${n}"[^>]*maxLength=\\{(\\d+)\\}`).exec(cl)?.[1] ?? -1);
  expect("(1-7) 欄と長さはフォームと同じ（TOPICS 4 つ・maxLength 100／254／120／3000）", topics.join("|") === LP_INQUIRY_TOPICS.join("|") && maxOf("name") === LP_INQUIRY_MAX.name && maxOf("email") === LP_INQUIRY_MAX.email && maxOf("store") === LP_INQUIRY_MAX.store && maxOf("message") === LP_INQUIRY_MAX.message, { topics });
  const mig = fs.existsSync("supabase/migrations/0245_lp_intake.sql") ? src("supabase/migrations/0245_lp_intake.sql") : "";
  expect("(1-8) DB の check も同じ 4 つと長さ（0245）", !!mig && LP_INQUIRY_TOPICS.every((t) => mig.includes(`'${t}'`)) && mig.includes("char_length(name) between 1 and 100") && mig.includes("char_length(message) between 1 and 3000") && mig.includes("char_length(store_name) between 1 and 120"));

  // (2)
  const m = opsLpInquiryMailOf({ lpInquiryId: "0f1e2d3c-4b5a-6978-8796-a5b4c3d2e1f0" });
  expect("(2-1) メールは番号と /ops/leads のリンクだけ（内容は載せていないの 1 行）", m.subject === "【NOX】LP から新しい相談" && m.text.includes("番号：0F1E2D3C") && m.text.includes(`${OPS_LP_INQUIRY_URL_BASE}/0f1e2d3c-4b5a-6978-8796-a5b4c3d2e1f0`) && m.text.includes("内容はメールに載せていません") && m.text.split("\n").length === 8, m);
  const ms = src("lib/nox/inquiry/ops-mail-server.ts");
  const fn = ms.slice(ms.indexOf("export async function notifyOperatorsOfLpInquiry"));
  const lpSelects = [...fn.matchAll(/from\("lp_inquiries"\)\.select\("([^"]*)"\)/g)].map((x) => x[1]);
  expect("(2-2) 送る関数が lp_inquiries から読むのは id だけ（名前・メール・本文の欄を読まない）・記録は org_id null", lpSelects.length === 1 && lpSelects[0] === "id" && fn.includes("org_id: null") && fn.includes("OPS_LP_INQUIRY_MAIL_ACTION"), lpSelects);
  expect("(2-3) 送らない条件＝鍵なし・本番でない（会社の条件は無い）", opsLpMailSkipReasonOf({ hasKey: false, vercelEnv: "production" }) === "no_key" && opsLpMailSkipReasonOf({ hasKey: true, vercelEnv: "preview" }) === "not_production" && opsLpMailSkipReasonOf({ hasKey: true, vercelEnv: "production" }) === null);

  // (3)
  const rt = src("app/api/lp/inquiry/route.ts"), rc = code(rt);
  expect("(3-1) route：旗の後ろ 404・JSON だけ・同じ host・本文 16 KB・admin で lp_inquiry_submit",
    rc.includes('if (!mig0245On()) return json({ error: "not found" }, 404);') && rc.includes('.includes("application/json")') && rc.includes("lpSameOriginOf(") && rc.includes("LP_INQUIRY_BODY_MAX_BYTES") && rc.includes('admin.rpc("lp_inquiry_submit"'));
  const iFast = rc.indexOf("if (p.tooFast) return json({ ok: true });"), iRpc = rc.indexOf('admin.rpc("lp_inquiry_submit"'), iMail = rc.indexOf("notifyOperatorsOfLpInquiry(admin");
  expect("(3-2) tooFast は DB の前に ok（保存もメールもしない）・メールは replay でないときだけ", iFast > 0 && iFast < iRpc && iRpc < iMail && rc.includes("if (r.replay !== true) {"));
  const logs = [...rc.matchAll(/console\.(?:error|log|warn)\(([^;]*)\);/g)].map((x) => x[1]);
  expect("(3-3) ログに名前・メール・本文・IP を出さない（出すのは誤りの語だけ）", logs.length >= 1 && logs.every((l) => !/p\.value|\bb\b|\braw\b|\bip\b|\bua\b|\.message|email/.test(l)), logs);
  // ★#93 の決め ア＝「保存しない」: route はブラウザの種類の文字列（ユーザーエージェント）を読まない・関数の引数 p_ua にはいつも null（引数と表の列は 0245 のまま残る）
  expect("(3-4) route は user-agent を読まない・lp_inquiry_submit の p_ua にはいつも null", !/user-agent|userAgent/i.test(rc) && rc.includes("p_ip_hash: ip, p_ua: null, p_idem_key: p.value.idemKey,") && (rc.match(/p_ua:/g) ?? []).length === 1);

  // (4)
  const clc = code(cl);
  expect("(4-1) フォームが送るのは 1 か所（/api/lp/inquiry）・mailto も外のリンクも無い", (clc.match(/fetch\(/g) ?? []).length === 1 && clc.includes('fetch("/api/lp/inquiry", {') && !/mailto:|https?:\/\//.test(cl));
  expect("(4-2) 鍵は確認の段を開くたびに 1 つ・画面を出した時刻からの経過を送る・送信中はボタンを止める",
    clc.includes("idemKey.current = crypto.randomUUID();") && clc.includes("elapsedMs: Date.now() - shownAt.current") && clc.includes("disabled={sending}"));
  const lpn = src("app/lp-next/page.tsx"), lp = src("app/lp/page.tsx");
  expect("(4-3) /lp と /lp-next は同じ InquiryForm（同じ送り先）", lp.includes('import { InquiryForm, ScreenZoom } from "@/components/nox/lp-v4-client";') && lpn.includes('import { InquiryForm } from "@/components/nox/lp-v4-client";') && lp.includes("<InquiryForm />") && lpn.includes("<InquiryForm />"));

  // (5) ★案 A／B の決めで張り替える（READY の決め 1）
  const LP_LINE_BEFORE = '<p className="mock-notice">プレビュー用フォームです。入力内容は送信・保存されません。</p>';
  const LP_LINE_NOW = '<p className="mock-notice">送信された内容は、NOX の運営が確認してご連絡します。</p>'; // ★案 B
  const lpT = lpTermsBackOf(lp) ?? "利用規約のリンクの 2 か所が 1 回ずつでない"; // ★門 10b: 利用規約のリンクの 2 か所を外してから
  const back = lpT.split(LP_LINE_NOW).join(LP_LINE_BEFORE);
  expect("(5-1) /lp の page.tsx は決めの 1 行のほかは #93 の前と同じ（その行を前の文に戻すと指紋 7ad4af86…）", lpT.split(LP_LINE_NOW).length === 2 && createHash("sha256").update(back).digest("hex") === "7ad4af861997168cfcd8b23bdaf04f8bc4f30559f5414236facf64af966d5b4d");
  // (5-2) ★決め 5（Agoora 11/28 21:51・相談役 22:05）: プライバシーポリシーの第 2 条の表に LP の相談の 1 行（文は 1 字も変えない）＝フォーム・route と同じ push（文だけ・フォームだけを先に出さない）
  const PRIVACY_LP_ROW = "| 導入のご相談（LP のフォーム） | お名前、メールアドレス、店舗名、ご相談の内容、IP アドレスをハッシュ化した値（30 日で消去します） |";
  const pv = src("docs/legal/privacy_v0.6.md").replace(/\r/g, "").split("\n");
  const iRow = pv.indexOf(PRIVACY_LP_ROW), iArt2 = pv.findIndex((l) => l.startsWith("## 第 2 条")), iArt3 = pv.findIndex((l) => l.startsWith("## 第 3 条"));
  expect("(5-2) プライバシーポリシーの第 2 条の表に LP の相談の行が 1 行だけある（決めの文のまま）", pv.filter((l) => l === PRIVACY_LP_ROW).length === 1 && iArt2 >= 0 && iRow > iArt2 && iRow < iArt3 && pv.filter((l) => l.includes("導入のご相談")).length === 1, { iRow, iArt2, iArt3 });

  // (6)
  const url = process.env.SUPABASE_DB_URL ?? (() => { try { process.loadEnvFile(".env.local"); } catch { /* 無ければ DB の段は飛ばす */ } return process.env.SUPABASE_DB_URL; })();
  if (!url) { console.log("(6) SUPABASE_DB_URL が無い＝DB の段は飛ばす"); }
  else {
    const db = new pg.Client({ connectionString: url, ssl: { rejectUnauthorized: false } });
    await db.connect();
    const tx = pgTx(db);
    try {
      await db.query("begin");
      const call = "select public.lp_inquiry_submit('/lp', 'NOX-VERIFY', 'nox-verify-lp@example.com', null, 'その他', $1, $2, null, $3::uuid) r";
      const owner = (await tx.uidOf("ownerA")).auth_user_id;
      const an = await tx.as("anon", call, ["x", "0000000000000000", randomUUID()]);
      const au = await tx.as({ auth_user_id: owner }, call, ["x", "0000000000000000", randomUUID()]);
      expect("(6-1) anon と authenticated は lp_inquiry_submit を実行できない", !an.ok && /permission denied for function/.test(an.err) && !au.ok && /permission denied for function/.test(au.err), [tx.errOf(an), tx.errOf(au)]);
      const svc = async (args: unknown[]) => { await tx.asPg(); await db.query(`select set_config('request.jwt.claims', '{"role":"service_role"}', true)`); await db.query(`select set_config('request.jwt.claim.sub', '', true)`); await db.query("set local role service_role"); const r = await tx.call(call, args); await tx.asPg(); return r; };
      const k = randomUUID(), ip = "0123456789abcdef";
      const r1 = await svc([`NOX-VERIFY 1 ${k}`, ip, k]), r1b = await svc([`NOX-VERIFY 1 ${k}`, ip, k]);
      const id1 = r1.ok ? (r1.rows[0].r as { id: string }).id : null;
      expect("(6-2) service_role は入る・同じ鍵の再送は同じ id（replay）", !!id1 && r1b.ok && (r1b.rows[0].r as { id: string; replay: boolean }).id === id1 && (r1b.rows[0].r as { replay: boolean }).replay === true, [tx.errOf(r1), tx.errOf(r1b)]);
      await svc([`NOX-VERIFY 2 ${k}`, ip, randomUUID()]); await svc([`NOX-VERIFY 3 ${k}`, ip, randomUUID()]);
      const r4 = await svc([`NOX-VERIFY 4 ${k}`, ip, randomUUID()]);
      expect("(6-3) 同じ IP の 1 時間に 4 件目は 'too many'（route は 429）", !r4.ok && /too many/.test(r4.err) && lpInquiryErrOf(r4.err).status === 429, tx.errOf(r4));
      const sel = await tx.as({ auth_user_id: owner }, "select count(*) from public.lp_inquiries");
      expect("(6-4) authenticated は表を読めない（grant 0）", !sel.ok && /permission denied for table/.test(sel.err), tx.errOf(sel));
    } finally { await db.query("rollback").catch(() => undefined); await db.end(); }
  }

  console.log(`verify:nox-lp-intake ${ok} OK${fails.length ? ` / ${fails.length} NG` : ""}`);
  if (fails.length) { for (const f of fails) console.error(`NG ${f}`); process.exit(1); }
})();
