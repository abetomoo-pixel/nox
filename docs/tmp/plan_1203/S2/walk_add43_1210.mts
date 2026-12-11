// walk_add43_1210.mts（★下書き・一度も流していない・構文の確かめだけ＝相談役 12/10 20:00 の 9）＝walk_g3_1210.mts を写して、写しの頼み_台本に足す60 版 3（e6f64d4b…a6cff）の 43 場面を段 H・I・J・K と片づけの段 Z に足した物。
//   段 H＝分け 1（4）・段 I＝分け 2（9）・段 J＝分け 3（14・★下書きだけ）・段 K＝分け 4c（16）・段 Z＝終わりの片づけ（★下書きだけ）。段 A〜E・G は元のまま（この台本では流さない）。
//   流すには、相談役の合図の後に環境の変数 ADD43_GO=1 を付ける（無ければ何もせずに終わる）。前の条件と決め待ちは README_walk_add43_1210.md。
// walk_g3_1210.mts（門 3 の本番の写し・相談役 12/10 17:20 の 1）＝walk_store_1209.mts を写して段 G を足した物（段 A〜E は元のまま・この便では流さない）。
//   使い方（repo の根から）: npx tsx docs/tmp/plan_1203/S2/walk_g3_1210.mts --stage=G [--dry]
//   段 G は書かない段（開くだけ・名簿の書込 0）。止まり方は相談役の引き継ぎ v77 の a〜g。
// walk_store_1209.mts（写し専用の会社 NOX-CHECK-写し の初期設定と確かめの写し・手順の紙 版 6 のとおり）。起草だけ・一度も流していない（--dry も流していない）。
//   元：docs/tmp/plan_1203/S2/walk_store_steps_1209_v6.md（以下「紙」）・owner_landing_setup_1209.md（着地の紙 1-4 の 3 段の柵）・walk_store_1209.md（元の紙 2-1・2-2・4-1）・
//     R195/m0309_transfer_1209/v2b/walk_store_steps_add_transfer_v2b_1209.md（P11〜P14）・docs/manual/写しの頼み_未52_2026-12-08.md（確かめだけの行）。
//   作りは docs/tmp/walk_e_1208/walk_e17.mts（教訓160 の名簿・NG で止まる・md5）と walk_e16.mts（e3back・入金の窓・途中で帰る）を引き継ぐ。
//   段：--stage=A（サンプル店の初期設定・帯・店の設定・md5）／B（人の用意）／C（確かめの写し）／D（サンプル2号店の初期設定・設定・md5）／E（2 号店の外税・P11〜P14・キャスト D）
//   --dry：段 A と D は紙 0-1-d の d1〜d6（3 段目を「POST の rpc と /api/* を全部止める」に広げる・DB に書かない）。段 B・C・E は場面を流して書込を全部止める（写しは撮らない）。
//   柵：紙 0-1-a の 3 段（1 段目＝文書の移動・2 段目＝着いた URL・3 段目＝p_store_id と店の切り替え）＋教訓160 の名簿（GET・HEAD・OPTIONS と読みのほかは名前で通す）。
//   出すもの：log.txt・blocked.txt・写し（*.png）・seen.json は OS の一時の置き場（os.tmpdir()/nox_walk_store_1209/）だけ。repo の中には書かない（--mark=repo の時の印 1 つだけ＝README の問い）。
//   伏せる物：オーナーのアドレス・初期パスワード・ログイン ID・招待のリンク・鍵・PIN はログ・写し・控えのどこにも出さない（完了画面の一覧は screenshot の mask で塗る・初期パスワードの窓は撮らない）。
//   使い方（repo の根から）: npx tsx docs/tmp/plan_1203/S2/walk_store_1209.mts --stage=A [--dry] [--mark=tmp|repo]
import { BASE, logger, db, sessionOf, endSession, cookiesOf, launch, closeAll, pageWith, type Sess } from "../../walk_1125_common.mts";
import type { Frame, Locator, Page, Request as PwRequest, Response as PwResponse, Route } from "playwright-core";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
import { LEAVE_SHARE_LABEL } from "../../../../lib/nox/register/leave-early";
import { OVERSTAY_LEFT, overstayBannerOf } from "../../../../lib/nox/register/e2-time";
import { BREAK_PUNCH_NOTE } from "../../../../lib/nox/punch/break-form";
import { ADVANCE_WITHHOLDING_NOTE } from "../../../../lib/nox/payroll/withholding-kind";

// ───────── 流さない時 ─────────
const T = "docs/tmp/";
const MARKNAME = "TRIAL_RUNNING_walk_add43_1210";
if (process.env.ADD43_GO !== "1") { console.error("下書き＝流さない（相談役の合図の後に ADD43_GO=1）"); process.exit(2); }
if (!fs.existsSync(T + "walk_1125_common.mts")) { console.error("repo の根から流す（docs/tmp/walk_1125_common.mts が見えない）"); process.exit(2); }
const args = process.argv.slice(2);
const STAGES = ["A", "B", "C", "D", "E", "G", "H", "I", "J", "K", "Z"] as const;
type StageKey = (typeof STAGES)[number];
{ const bad = args.filter((a) => a !== "--dry" && !/^--stage=[A-EGHIJKZ]$/.test(a) && !/^--mark=(tmp|repo)$/.test(a) && a !== "--from=A5"); if (bad.length) { console.error(`知らない引数：${bad.join(" ")}（使える物＝--stage=A|B|C|D|E --dry --mark=tmp|repo --from=A5）`); process.exit(2); } }
const STAGE = (args.find((a) => a.startsWith("--stage="))?.slice(8) ?? "") as StageKey;
if (!STAGES.includes(STAGE)) { console.error("--stage=A|B|C|D|E を 1 つ付ける"); process.exit(2); }
const DRY = args.includes("--dry");
// ★12/10 11:30 相談役の答え 3：--from=A5＝A3・A4 を飛ばして A5・A6 だけ流す（段 A だけ）。引数が無い時は今のまま（setup_done true なら A1 で止まる）
const FROM_A5 = args.includes("--from=A5");
if (FROM_A5 && STAGE !== "A") { console.error("--from=A5 は --stage=A の時だけ"); process.exit(2); }
const MARK_IN_REPO = args.includes("--mark=repo");
const stopNow = () => fs.existsSync(T + "F0_RUNNING") || fs.readdirSync(T).some((f) => f.startsWith("APPLYING_") || f.startsWith("SUITE_RUNNING_") || (f.startsWith("TRIAL_RUNNING_") && f !== MARKNAME));
if (stopNow()) { console.error("印がある（F0_RUNNING・APPLYING_・SUITE_RUNNING_・ほかの TRIAL_RUNNING_）＝流さない"); process.exit(2); }
const jstMin = () => { const j = new Date(Date.now() + 9 * 3600_000); return j.getUTCHours() * 60 + j.getUTCMinutes(); };
const inQuiet = () => { const hm = jstMin(); return hm >= 345 && hm <= 400; };
if (inQuiet()) { console.error("05:45〜06:40＝流さない（営業日の切り替わりと朝の入れ直しの前後）"); process.exit(2); }

// ───────── 置き場（repo の外） ─────────
const SUPA = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").replace(/\/+$/, "");
const jst = () => new Date().toLocaleString("ja-JP", { timeZone: "Asia/Tokyo", hour12: false });
const stampOf = () => new Date(Date.now() + 9 * 3600_000).toISOString().replace(/[-:]/g, "").replace("T", "-").slice(0, 15);
const ROOT = path.join(os.tmpdir(), "nox_walk_add43_1210");
const OUT = path.join(ROOT, `${stampOf()}_${STAGE}${DRY ? "_dry" : ""}`);
fs.mkdirSync(OUT, { recursive: true });
const F_BLOCKED = path.join(OUT, "blocked.txt"), F_SEEN = path.join(OUT, "seen.json"), F_MD5 = path.join(ROOT, "base_md5.json");
const MARK = MARK_IN_REPO ? T + MARKNAME : path.join(ROOT, MARKNAME);
fs.writeFileSync(MARK, `walk_g3_1210 ${STAGE}${DRY ? " dry" : ""} ${new Date().toISOString()} pid ${process.pid}\n`);
const unmark = () => { try { fs.unlinkSync(MARK); } catch { /* 無ければよい */ } };
process.on("exit", unmark);
let aborted = false;
process.on("SIGINT", () => { aborted = true; console.error("止める合図を受けた＝今の段で切り上げて、後始末の読みへ進む"); });
process.on("unhandledRejection", (e) => { console.error("拾っていない失敗（続ける＝後始末の読みを走らせるため）", String(e).slice(0, 160)); });

// ───────── 共通の定数 ─────────
const ORG_NAME = "NOX-CHECK-写し", S1_NAME = "サンプル店", S2_NAME = "サンプル2号店";
const PREFIX = "写し1209S";
const NAME = {
  mgr: `${PREFIX} 店長`, staffReg: `${PREFIX} スタッフ会計あり`, staffNoReg: `${PREFIX} スタッフ会計なし`,
  castA: `${PREFIX} キャストA`, castB: `${PREFIX} キャストB`, castC: `${PREFIX} キャストC`, castD: `${PREFIX} キャストD`,
  cust: `${PREFIX} 顧客A`, device: `${PREFIX} 端末`,
} as const;
const CAST_BIRTHDAY = "2000-01-15"; // 作り物の生年月日（18 歳の確かめを通る日）
const LINE_PRICE = 1000;
type Who = "owner" | "mgr" | "staffReg" | "staffNoReg" | "kiosk";
const WHO_JA: Record<Who, string> = { owner: "オーナー", mgr: "店長（台本が作った人）", staffReg: "会計の許可ありのスタッフ（スタッフ X）", staffNoReg: "会計の許可なしのスタッフ", kiosk: "サンプル店の端末" };
let CUR = "";
const flat = (s: string) => s.replace(/\s+/g, " ").trim();
const uniq = <V,>(a: V[]) => [...new Set(a)];
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const exact = (s: string) => new RegExp("^\\s*" + esc(s) + "\\s*$");
const head = (s: string) => new RegExp("^\\s*" + esc(s));
const okStatus = (s: number | undefined) => s === 200 || s === 201 || s === 204;
const isKey = (x: unknown) => typeof x === "string" && /^[0-9a-f-]{36}$/i.test(x);
const nul = (x: unknown) => x === null || x === undefined;
const jstHm = (ms: number) => new Date(ms + 9 * 3600_000).toISOString().slice(11, 16);
const jstYmd = (ms: number) => new Date(ms + 9 * 3600_000).toISOString().slice(0, 10);
const ymAdd = (ym: string, n: number) => { const d = new Date(Date.UTC(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)) - 1 + n, 1)); return d.toISOString().slice(0, 7); };
const UUID_RE = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
const sh8 = (s: string) => s.replace(UUID_RE, (m) => m.slice(0, 8));
const isoJst = () => new Date(Date.now() + 9 * 3600_000).toISOString().replace(/\.\d{3}Z$/, "+09:00");

// ───────── 記録（伏せる字はここで落とす） ─────────
const LG = logger(OUT); const R = LG.R;
const SECRETS = new Set<string>();
const hide = (...xs: (string | null | undefined)[]) => { for (const x of xs) if (x && x.length >= 2) SECRETS.add(x); };
const MAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const scrub = (t: string) => { let o = t; for (const x of [...SECRETS].sort((a, b) => b.length - a.length)) o = o.split(x).join("（隠した字）"); return o.replace(MAIL_RE, "（隠したアドレス）").replace(UUID_RE, "（番号）"); };
const L = (t: string) => LG.L(scrub(t));
let NG = 0;
const CASTS_QUIET: string[] = []; // ★12/10 12:20 相談役：/casts を開く場面で既定で止めた送り（PVSYNC 414・415 で直す所）
const ok = (k: string, v: boolean, info = "") => { LG.ok(scrub(k), v, scrub(info)); if (!v) NG++; }; // ★12/10 決め 1：--dry でも読みの判定の NG を数える（前は本番だけ＝--dry が通って本番で止まった）
const rec = (t: string) => L(`  記録 ${t}`);
const SEEN: Record<string, unknown>[] = [];
const seen = (scene: string, what: string, v: unknown) => { SEEN.push({ at: jst(), scene, what, v: JSON.parse(scrub(JSON.stringify(v ?? null))) }); try { fs.writeFileSync(F_SEEN, JSON.stringify(SEEN, null, 2) + "\n"); } catch { /* 控え */ } };
let FATAL: string | null = null;
const midStop = () => aborted || stopNow() || inQuiet() || FATAL !== null;

// ───────── DB（読むだけ：取引は read only・select／with のほかは送らない） ─────────
const c = await db();
await c.query("set session characteristics as transaction read only");
const guardSql = (s: string) => { if (!/^\s*(select|with)\b/i.test(s)) throw new Error(`読みでない文を送ろうとした＝送らない：${s.slice(0, 60)}`); };
async function q<Row = Record<string, unknown>>(s: string, a: unknown[] = []): Promise<Row[]> { guardSql(s); return (await c.query(s, a)).rows as Row[]; }
async function one<Row = Record<string, unknown>>(s: string, a: unknown[] = []): Promise<Row | undefined> { return (await q<Row>(s, a))[0]; }

type StoreR = { id: string; name: string };
type Ctx = { org: string; s1: StoreR; s2: StoreR };
let X = null as unknown as Ctx;
type Person = { email: string; name: string; mid: string; role: string; store_id: string };
const PEOPLE = new Map<Who, Person>();
async function loadCtx(): Promise<Ctx> {
  const proof = await one<{ k: string; n: number }>("select 'nox-project-proof' k, count(*)::int n from public.orgs");
  L(`貼り先の証明：${JSON.stringify(proof)}`);
  const orgs = await q<{ id: string }>("select id::text id from public.orgs where name = $1 and is_demo = false", [ORG_NAME]);
  if (orgs.length !== 1) throw new Error(`${ORG_NAME}（デモでない）が ${orgs.length} 社＝止める`);
  const st = await q<StoreR>("select id::text id, name from public.stores where org_id = $1 order by name", [orgs[0].id]);
  const s1 = st.find((s) => s.name === S1_NAME), s2 = st.find((s) => s.name === S2_NAME);
  if (st.length !== 2 || !s1 || !s2) throw new Error(`店が「${S1_NAME}」「${S2_NAME}」の 2 店でない（${st.length} 店）＝止める`);
  X = { org: orgs[0].id, s1, s2 };
  return X;
}
async function loadPeople(): Promise<void> {
  PEOPLE.clear();
  const rows = await q<Person>(`select a.email, coalesce(u.name, '') as name, m.id::text mid, m.role, m.store_id::text store_id
     from public.memberships m join public.users u on u.id = m.user_id join auth.users a on a.id = u.auth_user_id
     join public.stores s on s.id = m.store_id where s.org_id = $1 and m.is_active and u.is_active order by m.created_at`, [X.org]);
  for (const r of rows) hide(r.email);
  const owners = rows.filter((r) => r.role === "owner");
  for (const o of owners) hide(o.name); // オーナーの名前は本物の人＝伏せる
  if (owners.length >= 1) PEOPLE.set("owner", owners[0]);
  const by = (n: string, role: string) => rows.find((r) => r.name === n && r.role === role);
  const mg = by(NAME.mgr, "manager"), sr = by(NAME.staffReg, "staff"), sn = by(NAME.staffNoReg, "staff");
  if (mg) PEOPLE.set("mgr", mg); if (sr) PEOPLE.set("staffReg", sr); if (sn) PEOPLE.set("staffNoReg", sn);
  const kd = await one<{ email: string; store_id: string; id: string }>(`select a.email, d.store_id::text store_id, d.id::text id from public.kiosk_devices d join auth.users a on a.id = d.auth_user_id
     where d.org_id = $1 and d.store_id = $2 and d.is_active order by d.created_at desc limit 1`, [X.org, X.s1.id]);
  if (kd) { hide(kd.email); PEOPLE.set("kiosk", { email: kd.email, name: NAME.device, mid: kd.id, role: "kiosk", store_id: kd.store_id }); }
  L(`人の読み：オーナー ${owners.length} 人・店長 ${mg ? "居る" : "居ない"}・スタッフ会計あり ${sr ? "居る" : "居ない"}・会計なし ${sn ? "居る" : "居ない"}・端末 ${kd ? "在る" : "無い"}（アドレスは引いても出さない）`);
}

// 紙 0-1-b の (イ)(ロ)(ハ)・3-1・3-3
type Draft = { name: string; updated_at: string; by_user: boolean; has_s: boolean; step: string | null; has_copy: boolean };
const draftsOf = () => q<Draft>(`select s.name, d.updated_at::text updated_at, (d.updated_by is not null) as by_user, (d.data ? 'S') as has_s, d.data->'S'->>'step' as step, (d.data ? 'copy') as has_copy
  from public.setup_drafts d join public.stores s on s.id = d.store_id join public.orgs o on o.id = d.org_id where o.name = $1 and o.is_demo = false order by s.name`, [ORG_NAME]);
type Done = { name: string; setup_done: string | null; biz_type: string | null };
const doneOf = () => q<Done>(`select s.name, (s.settings_json->>'setup_done') as setup_done, s.settings_json->>'biz_type' as biz_type
  from public.stores s join public.orgs o on o.id = s.org_id where o.name = $1 and o.is_demo = false order by s.name`, [ORG_NAME]);
const timesOf = () => q<{ kind: string; name: string; at: string }>(`select 'store' as kind, s.name, s.created_at::text as at from public.stores s join public.orgs o on o.id = s.org_id where o.name = $1 and o.is_demo = false
  union all select 'terms', t.terms_version, t.accepted_at::text from public.terms_acceptances t join public.orgs o on o.id = t.org_id where o.name = $1 and o.is_demo = false order by at`, [ORG_NAME]);
type Md5 = { name: string; m: string; pay_day: number | null; tid: string | null; pm: string | null };
const md5Rows = () => q<Md5>(`select s.name, md5(coalesce(s.settings_json, '{}'::jsonb)::text) m, s.pay_day, s.tax_inclusive_display::text tid, s.punch_methods::text pm
  from public.stores s join public.orgs o on o.id = s.org_id where o.name = $1 and o.is_demo = false order by s.name`, [ORG_NAME]);
const md5Text = (rs: Md5[]) => rs.map((r) => `${r.name}=${r.m}（支払日 ${r.pay_day ?? "-"}・内税表示 ${r.tid ?? "-"}・打刻 ${r.pm ?? "-"}）`).join("／");
const md5Of = async (store: string) => (await md5Rows()).find((r) => r.name === store)?.m ?? "";
const isDone = (rs: Done[], name: string) => rs.find((r) => r.name === name)?.setup_done === "true";
const HALF_MD5_S1 = "042b2e89973b3fad5376758e8118d4fc"; // ★12/10：12/9 の 1 回目の確定が待遇プランの段で止まった後のサンプル店の settings_json の md5（setup_stop_A3_1210.md）
let HALF_S1 = false;
const AFTER4_MD5_S1 = "ff6fb9a13f88b83df7c4a13552fb701a"; // ★12/10：09:03 の 4 回目（A3 済み・A5_ar で止まった）の後のサンプル店の settings_json の md5（log の後始末の読み）
const AFTER_A5_MD5_S1 = "0240675814cdb5a432d3361589d5b551"; // ★12/10 11:30 の A5 の後（A6 の基準の md5）＝--from=A5 を流し直す時の形（決まり d）
const S2_MD5 = "15536f4d270c889004c91bd63af2ae53"; // ★12/10 相談役の答え 3：サンプル2号店の md5（12/9 から変わらない）
async function pre31(): Promise<boolean> {
  const b = await one<{ status: string; ends: string; nosub: boolean; far: boolean }>("select status, trial_ends_at::text ends, stripe_subscription_id is null nosub, trial_ends_at > now() + interval '7 days' far from public.org_billing where org_id = $1", [X.org]);
  const billOk = !!b && b.nosub && ((b.status === "trialing" && b.far) || b.status === "active");
  ok("3-1 課金：お試し（終わりまで 7 日より先）か、テスターの印（active）・契約なし", billOk, b ? `status ${b.status}・期限の日 ${b.ends.slice(0, 10)}・契約 ${b.nosub ? "なし" : "★あり"}` : "★行が無い");
  const st = await q<{ name: string; biz: string | null; pay_day: number | null }>("select name, settings_json->>'biz_type' biz, pay_day from public.stores where org_id = $1 order by name", [X.org]);
  // ★12/10 相談役の答え：サンプル2号店は支払日 25 のまま・サンプル店は前の確定（12/9・待遇プランの段で断られた）で入った 10 を受ける＝下の「半分残った店の 2 回目の形」と全部合う時だけ
  const s1r = st.find((s) => s.name === X.s1.name), s2r = st.find((s) => s.name === X.s2.name);
  const cnt1 = await one<{ seats: number; products: number; rules: number; plans: number }>(`select (select count(*)::int from public.seats where store_id = $1) seats, (select count(*)::int from public.products where store_id = $1) products,
     (select count(*)::int from public.pricing_rules where store_id = $1) rules, (select count(*)::int from public.comp_plans where store_id = $1) plans`, [X.s1.id]);
  const done1 = (await doneOf()).find((r) => r.name === X.s1.name)?.setup_done === "true";
  const md1 = await md5Of(X.s1.name);
  const fresh = !!cnt1 && cnt1.seats === 0 && cnt1.products === 0 && cnt1.rules === 0 && cnt1.plans === 0 && !!s1r && s1r.pay_day === 25;
  const half = !!cnt1 && cnt1.seats === 12 && cnt1.products === 19 && cnt1.rules === 7 && cnt1.plans === 0 && !done1 && md1 === HALF_MD5_S1 && !!s1r && s1r.pay_day === 10;
  HALF_S1 = half;
  // ★12/10 11:30 相談役の答え 3：--from=A5 の時のサンプル店の形＝12/10 09:03 の 4 回目の後（席 12・商品 19・料金のルール 7・待遇プラン 1・setup_done true・md5 ff6fb9a1…・支払日 10）。setup_done は下の A1 で見る
  let s2md5Ok = true;
  const after4 =!!cnt1 && cnt1.seats === 12 && cnt1.products === 19 && cnt1.rules === 7 && cnt1.plans === 1 && (md1 === AFTER4_MD5_S1 || md1 === AFTER_A5_MD5_S1) && !!s1r && s1r.pay_day === 10;
  ok("3-1 店：2 店ともキャバクラ（cabaret）・サンプル2号店は支払日 25", st.length === 2 && st.every((s) => s.biz === "cabaret") && !!s2r && s2r.pay_day === 25, st.map((s) => `${s.name} ${s.biz}・${s.pay_day}`).join("／"));
  if (FROM_A5) {
    ok("3-1 サンプル店（--from=A5）：4 回目の後か A5 の後の形（席 12・商品 19・料金のルール 7・待遇プラン 1・設定の md5 ff6fb9a1… か 02406758…・支払日 10）", after4,
      `席 ${cnt1?.seats}・商品 ${cnt1?.products}・料金のルール ${cnt1?.rules}・待遇プラン ${cnt1?.plans}・setup_done ${done1}・md5 ${md1}・支払日 ${s1r?.pay_day}`);
    const md2 = await md5Of(X.s2.name); s2md5Ok = md2 === S2_MD5;
    ok("3-1 サンプル2号店（--from=A5）：設定の md5 が 15536f4d…（前のまま）", s2md5Ok, md2);
  } else
  ok("3-1 サンプル店：まっさら（席・商品・料金のルール・待遇プラン 0・支払日 25）か、半分残った店の 2 回目の形（席 12・商品 19・料金のルール 7・待遇プラン 0・setup_done false・設定の md5 042b2e89…・支払日 10）", fresh || half,
    `${fresh ? "まっさら" : half ? "半分残った店の 2 回目の形" : "★どちらでもない"}：席 ${cnt1?.seats}・商品 ${cnt1?.products}・料金のルール ${cnt1?.rules}・待遇プラン ${cnt1?.plans}・setup_done ${done1}・md5 ${md1}・支払日 ${s1r?.pay_day}`);
  const ow = await one<{ n: number; seen: number }>(`select count(*)::int n, count(*) filter (where a.last_sign_in_at is not null or a.email_confirmed_at is not null)::int seen
     from public.memberships m join public.users u on u.id = m.user_id join auth.users a on a.id = u.auth_user_id join public.stores s on s.id = m.store_id where s.org_id = $1 and m.role = 'owner' and m.is_active`, [X.org]);
  ok("3-1 オーナー：在籍 1・受諾済み（アドレスは引かない＝数と真偽だけ）", !!ow && ow.n === 1 && ow.seen === 1, ow ? `在籍 ${ow.n}・受諾 ${ow.seen}` : "");
  const tm = await one<{ n: number }>("select count(*)::int n from public.terms_acceptances where org_id = $1", [X.org]);
  ok("3-1 規約：同意の行がある", (tm?.n ?? 0) >= 1, `${tm?.n ?? 0} 行`);
  return billOk && st.length === 2 && st.every((s) => s.biz === "cabaret") && !!s2r && s2r.pay_day === 25 && (FROM_A5 ? after4 && s2md5Ok : (fresh || half)) && !!ow && ow.n === 1 && (tm?.n ?? 0) >= 1;
}
async function readIRoHa(label: string): Promise<Draft[]> {
  const d = await draftsOf(); const dn = await doneOf(); const tt = await timesOf();
  L(`${label}（イ）下書き：${d.map((x) => `${x.name}＝更新 ${x.updated_at}・S ${x.has_s}・step ${x.step ?? "-"}・写す元 ${x.has_copy}`).join("／") || "0 行"}`);
  L(`${label}（ロ）名前の順と済み：${dn.map((x) => `${x.name}＝済み ${x.setup_done ?? "なし"}・業態 ${x.biz_type ?? "-"}`).join("／")}`);
  L(`${label}（ハ）時刻：${tt.map((x) => `${x.kind} ${x.name} ${x.at}`).join("／")}`);
  seen(label, "（イ）（ロ）（ハ）", { d, dn, tt });
  return d;
}
const STABLE = new Set<string>();
async function loadStable(): Promise<void> {
  for (const r of await q<{ n: string }>("select p.proname n from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.provolatile in ('s','i')")) STABLE.add(r.n);
  L(`読みの関数（stable・immutable）${STABLE.size} 本を名簿に入れた`);
}

// ───────── セッション（magiclink・アドレスは出さない） ─────────
const sessions: Sess[] = [];
type Ck = Awaited<ReturnType<typeof cookiesOf>>;
const ckMap = new Map<Who, Promise<Ck>>();
const ckOf = (who: Who): Promise<Ck> => {
  let v = ckMap.get(who);
  if (!v) {
    v = (async () => {
      const p = PEOPLE.get(who); if (!p) throw new Error(`${WHO_JA[who]}が居ない`);
      let s: Sess;
      try { s = await sessionOf(p.email); } catch { FATAL = `magiclink の道が通らない（${WHO_JA[who]}・generateLink か verifyOtp の失敗）`; throw new Error(FATAL); }
      sessions.push({ ...s, email: "（伏せ）" });
      return cookiesOf(s);
    })();
    ckMap.set(who, v);
  }
  return v;
};

// ───────── 柵（紙 0-1-a の 3 段） ─────────
type FStage = "A" | "B" | "D" | "E";
type Fence = { stage: FStage; S: string; allow: string[]; exceptDashboard?: boolean };
let FENCE: Fence = { stage: "A", S: "", allow: [] };
const setFence = (f: Fence) => { FENCE = f; L(`柵を替えた：段 ${f.stage}・店 S＝${f.S.slice(0, 8)}・書いてよい店 ${f.allow.map((x) => x.slice(0, 8)).join("・")}${f.exceptDashboard ? "・/dashboard を外した試しの形（d5）" : ""}`); };
type Reason = "not-sample-setup" | "entry-redirects-to-setup" | "rpc-other-store" | "store-switch-other" | "not-allowed-page" | "dry-all-writes";
const ALWAYS_BLOCK = ["/ops", "/billing", "/terms/accept", "/auth/set-password", "/auth/change-password", "/login", "/signup"];
function docCheck(url: URL): { ok: true } | { ok: false; reason: Reason } {
  const setupLike = FENCE.stage === "A" || FENCE.stage === "D";
  if (url.origin !== new URL(BASE).origin) return { ok: false, reason: setupLike ? "not-sample-setup" : "not-allowed-page" };
  const pn = url.pathname.replace(/\/+$/, "") || "/";
  const st = url.searchParams.getAll("store");
  const isS = st.length === 1 && st[0] === FENCE.S;
  if (setupLike) {
    if (pn === "/setup") return isS ? { ok: true } : { ok: false, reason: "not-sample-setup" };
    if (FENCE.exceptDashboard && pn === "/dashboard") return { ok: true };
    return { ok: false, reason: "entry-redirects-to-setup" };
  }
  if (ALWAYS_BLOCK.some((x) => pn === x || pn.startsWith(x + "/"))) return { ok: false, reason: "not-allowed-page" };
  if (pn === "/setup") return FENCE.stage === "B" && isS ? { ok: true } : { ok: false, reason: "not-sample-setup" };
  return { ok: true };
}
const BLOCKS: { stage: 1 | 2 | 3; method: string; target: string; reason: Reason; line: string }[] = [];
function blockedLine(stage: 1 | 2 | 3, method: string, target: string, reason: Reason, prev: string): void {
  const line = `BLOCKED ${isoJst()} ${stage} ${method} ${sh8(target)} ${reason} prev=${sh8(prev || "-")}${DRY ? " --dry" : ""}`;
  BLOCKS.push({ stage, method, target: sh8(target), reason, line });
  fs.appendFileSync(F_BLOCKED, line + "\n");
  LG.L(line); // 中身は path と店の頭 8 字だけ（アドレス・鍵は入らない）
}
const fatal = (why: string) => { if (!DRY && FATAL === null) { FATAL = why; LG.L(`★柵で止めた＝この回は NG として止める：${why}`); NG++; } };

// ───────── 名簿（教訓160） ─────────
const READ_RPC = ["auth_role", "auth_org_id", "auth_store_id", "auth_membership_id", "flag_enabled", "biz_date_of", "pricing_resolve", "auth_cast_id",
  "line_push_month_summary", "get_cast_ranking", "get_cast_sales", "staff_pin_status", "deduction_rule_casts_get", "daily_report_bottles_opened", "daily_report_referral_cash", "product_stock_totals",
  "register_open_categories", "auth_register_access", "auth_staff_can_register", "auth_staff_can_crm", "check_customer_names",
  "auth_staff_can_shift", "auth_staff_can_close", "auth_staff_can_reopen", "customer_summary", "customer_sales_summary",
  "customer_list_summary", "customer_visit_history", "customer_anonymize_candidates", "store_hourly_aggregate",
  "kiosk_cast_list", "kiosk_staff_list", "kiosk_punch_state", "kiosk_break_state", "kiosk_register_state", "kiosk_unlock_people"];
/** 開くと監査に「見た」が残る読み・既読の印＝既定で止める（書かない・NG にしない） */
const QUIET_STOP = ["get_cast_sensitive_ext", "get_cast_sensitive", "cast_mynumber_discard_status", "get_cast_mynumber_masked", "get_staff_sensitive", "notice_mark_read", "cast_notification_read"];
type Body = Record<string, unknown> | null;
type WriteRule = { name: string; rpc: string; when: (b: Body, g: PG) => boolean; noArm?: boolean };
type ApiRule = { name: string; path: string; when: (b: Body, g: PG) => boolean; noArm?: boolean };
type Gate = { key: string; rules: WriteRule[]; api?: ApiRule[]; capture?: string[]; storeSwitch?: boolean };
type PG = { p: Page; gate: Gate; who: Who; armed: Set<string>; blocked: string[]; expected: string[]; wrote: string[]; perr: string[]; dlg: string[]; dlgArm: RegExp | null; dlgOk: RegExp | null; dlgSeen: string[]; cap: Record<string, Body[]>; bag: Record<string, unknown>; prev: string };
const shortOf = (u: string) => { try { const x = new URL(u); return x.pathname + x.search; } catch { return u.slice(0, 80); } };

async function handle(g: PG, route: Route): Promise<void> {
  const r: PwRequest = route.request(); const m = r.method(); const u = r.url();
  let url: URL | null = null; try { url = new URL(u); } catch { /* 読めない */ }
  // 1 段目：文書の移動
  if (r.resourceType() === "document") {
    if (!url) { blockedLine(1, m, u.slice(0, 60), "not-allowed-page", g.prev); fatal("段 1：読めない URL"); return route.abort(); }
    const d = docCheck(url);
    if (!d.ok) { blockedLine(1, m, shortOf(u), d.reason, g.prev); g.expected.push(`文書 ${shortOf(u)}`); fatal(`段 1：${sh8(shortOf(u))}（${d.reason}）`); return route.abort(); }
    return route.continue();
  }
  const mine = SUPA !== "" && u.startsWith(SUPA + "/");
  const onBase = u.startsWith(BASE + "/");
  const apiPath = onBase && url ? url.pathname : "";
  const isApi = apiPath.startsWith("/api/");
  if (m === "GET" || m === "HEAD" || m === "OPTIONS") {
    if (DRY && isApi) { blockedLine(3, m, shortOf(u), "dry-all-writes", g.prev); g.expected.push(`${m} ${apiPath}`); return route.abort(); }
    return route.continue();
  }
  if (!mine && !onBase) { g.expected.push(`${m} ほかの宛先`); return route.abort(); }
  if (mine && /\/auth\/v1\/token/.test(u)) return route.continue(); // セッションの更新（書く行は auth の中だけ）
  const rpc = mine ? /\/rest\/v1\/rpc\/([a-z0-9_]+)/.exec(u)?.[1] : undefined;
  const body = (): Body => { try { return r.postDataJSON() as Record<string, unknown>; } catch { return null; } };
  const label = rpc ? `rpc ${rpc}` : isApi ? `${m} ${apiPath}` : `${m} ${shortOf(u.replace(SUPA, "")).slice(0, 90)}`;
  const stop = (why: string, expected = false) => { if (expected) { g.expected.push(label); L(`  止めた（既定で止める物）：${label}（${why}）`); } else { g.blocked.push(label); L(`  ★止めた：${label}（${why}）`); } return route.abort(); };
  if (m === "POST" && rpc && (READ_RPC.includes(rpc) || STABLE.has(rpc))) return route.continue();
  if (rpc && QUIET_STOP.includes(rpc)) return stop("見た記録・既読の印", true);
  const b = body();
  // ★12/10 12:20 相談役の答え 1：/casts を開く場面だけ、次の 2 つを既定で止める（止めるのは前のまま・NG に数えない）。set_cast_guarantee は引数が全部 null の時だけ（値が 1 つでもあれば下の名簿で NG）
  // ★12/10 12:25 相談役：段 C からは /casts のほかのページで同じ 2 つが出ても同じ形で既定の止め（ページの path を記録に残す）
  const pgPath = (() => { try { return new URL(g.p.url()).pathname; } catch { return "?"; } })();
  const onCasts = true;
  if (onCasts && rpc === "set_cast_guarantee" && b && Object.keys(b).length > 0 && Object.values(b).every((v) => v === null)) { CASTS_QUIET.push(`rpc set_cast_guarantee（引数 ${Object.keys(b).length} 個とも null・${pgPath}）`); return stop("/casts の有無の探り・引数が全部 null＝PVSYNC で直す所", true); }
  if (onCasts && isApi && m === "POST" && apiPath === "/api/payroll/preview") { CASTS_QUIET.push(`POST /api/payroll/preview（${pgPath}）`); return stop("/casts の今期の時給の読み＝PVSYNC（414・415）で直す所", true); }
  // 3 段目（決め手）：p_store_id が書いてよい店と違う rpc・店の切り替え
  if (rpc && b && "p_store_id" in b && !FENCE.allow.includes(String(b.p_store_id))) {
    blockedLine(3, m, `/rest/v1/rpc/${rpc} p_store_id=${String(b.p_store_id).slice(0, 8)}`, "rpc-other-store", g.prev);
    fatal(`段 3：rpc ${rpc} の店が書いてよい店でない`); g.expected.push(label); return route.abort();
  }
  if (apiPath === "/api/store/current" && m === "POST") {
    const sid = String(b?.storeId ?? "");
    if (!(g.gate.storeSwitch && FENCE.allow.includes(sid))) { blockedLine(3, m, `${apiPath} storeId=${sid.slice(0, 8)}`, "store-switch-other", g.prev); fatal("段 3：店の切り替え"); g.expected.push(label); return route.abort(); }
  }
  if (DRY) { blockedLine(3, m, rpc ? `/rest/v1/rpc/${rpc}` : shortOf(u.replace(SUPA, "")), "dry-all-writes", g.prev); g.expected.push(label); return route.abort(); }
  if (rpc && g.gate.capture?.includes(rpc)) { (g.cap[rpc] ??= []).push(b); L(`  控えて止めた（送る値を見るだけ・本番に届かない）：${label}＝${scrub(JSON.stringify(b)).slice(0, 300)}`); g.expected.push(label); return route.abort(); }
  if (isApi) {
    for (const a of (g.gate.api ?? []).filter((x) => x.path === apiPath)) if ((a.noArm || g.armed.has(a.name)) && a.when(b, g)) { if (!a.noArm) g.armed.delete(a.name); g.wrote.push(a.name); L(`  通した（名前で）：${a.name}`); return route.continue(); }
    L(`  ！送る形（鍵だけ）：${Object.keys(b ?? {}).join(",")}`);
    return stop("入口が名簿の外・または押す間でない");
  }
  if (rpc) {
    for (const w of g.gate.rules.filter((x) => x.rpc === rpc)) if ((w.noArm || g.armed.has(w.name)) && w.when(b, g)) { if (!w.noArm) g.armed.delete(w.name); g.wrote.push(w.name); L(`  通した（名前で）：${w.name}`); return route.continue(); }
    L(`  ！送る形（鍵だけ）：rpc ${rpc}（${Object.keys(b ?? {}).join(",")}）`); // 値は出さない（下書きは初期パスワードを持ちうる）
    return stop("名簿の外・または押す間でない");
  }
  return stop("名前で通した物の外");
}
function onNav(g: PG, f: Frame): void {
  if (f !== g.p.mainFrame()) return;
  const u = f.url(); let url: URL;
  try { url = new URL(u); } catch { return; }
  if (url.protocol !== "https:" && url.protocol !== "http:") return; // about:blank・止めた後の chrome-error
  const d = docCheck(url);
  if (d.ok) { g.prev = shortOf(u); return; }
  blockedLine(2, "GET", shortOf(u), d.reason, g.prev);
  g.expected.push(`着いた ${shortOf(u)}`);
  fatal(`段 2：着いた URL ${sh8(shortOf(u))}（${d.reason}）`);
  void g.p.goto("about:blank").catch(() => undefined);
}
async function open(gate: Gate, who: Who, w = 1280, storeCookie: string | null = null): Promise<PG> {
  const p = await pageWith(w, await ckOf(who), L);
  const g: PG = { p, gate, who, armed: new Set(), blocked: [], expected: [], wrote: [], perr: [], dlg: [], dlgArm: null, dlgOk: null, dlgSeen: [], cap: {}, bag: {}, prev: "" };
  if (storeCookie) await p.context().addCookies([{ name: "nox_store", value: storeCookie, url: BASE }]);
  p.on("pageerror", (e) => { g.perr.push(String(e).slice(0, 160)); });
  p.on("download", (d) => { L("  ！ダウンロードが始まった＝止めた（保存しない）"); void d.cancel().catch(() => undefined); });
  p.removeAllListeners("dialog");
  p.on("dialog", (d) => {
    const m0 = d.message();
    if (g.dlgOk && g.dlgOk.test(m0)) { g.dlgSeen.push(m0); L(`  確かめの窓（見込みの窓）：「${m0.replace(/\n/g, " ⏎ ")}」→ 断った（書かない）`); void d.dismiss().catch(() => undefined); return; }
    const acc = !DRY && g.dlgArm !== null && g.dlgArm.test(m0);
    if (!acc && !(DRY && g.dlgArm !== null && g.dlgArm.test(m0))) g.dlg.push(m0); else g.dlgSeen.push(m0); // ★12/10：--dry の押す間の窓は見込みの窓（断るだけ・NG にしない）
    L(`  確かめの窓（${d.type()}）：「${m0.replace(/\n/g, " ⏎ ")}」→ ${acc ? "受けた（押す間の窓）" : "断った"}`);
    void (acc ? d.accept() : d.dismiss()).catch(() => undefined);
  });
  p.on("framenavigated", (f) => onNav(g, f));
  await p.route("**/*", (route) => handle(g, route));
  return g;
}

// ───────── 写し（--dry は撮らない） ─────────
const PW_WINDOWS = ["[data-staff-pw-close]", "[data-kiosk-issued-close]", "[data-staff-invite-result]"];
async function mask(p: Page): Promise<number> {
  return p.evaluate(`(() => {
    var re = /(https?:\\/\\/[^\\s"']*\\/(i|kq|invite|join|r|l|bind|liff)\\/[A-Za-z0-9_-]{6,})|token=|[?&]code=|liff\\.line\\.me|line\\.me\\/R/;
    var mail = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}/;
    function paint(el) { var s = el.style; s.setProperty("background", "#000", "important"); s.setProperty("color", "#000", "important"); s.setProperty("filter", "brightness(0)", "important"); }
    var n = 0;
    ["[data-setup-issued]", "[data-mynumber-shown]", "[data-receipt-public]", "canvas", 'img[alt*="QR"]', "[data-qr]", "svg[data-qr]", ".nox-rcpt-qr", ".nox-qrfull", "[data-kiosk-url]", "[data-staff-invite-result]"].forEach(function (sel) { document.querySelectorAll(sel).forEach(function (e) { paint(e); n++; }); });
    document.querySelectorAll("a[href]").forEach(function (e) { if (re.test(e.href)) { paint(e); n++; } });
    document.querySelectorAll('input[type="password"]').forEach(function (e) { paint(e); n++; });
    var S = ${JSON.stringify([...SECRETS].sort((a, b) => b.length - a.length))};
    document.querySelectorAll("input,textarea").forEach(function (e) { var v = e.value || ""; if (mail.test(v) || S.some(function (s) { return v.indexOf(s) >= 0; })) { e.value = "（隠した字）"; paint(e); n++; } });
    if (document.body) { var tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); var tn; var hit = []; while ((tn = tw.nextNode())) { var v = tn.nodeValue || ""; if (mail.test(v)) { hit.push(tn); continue; } for (var k = 0; k < S.length; k++) if (v.indexOf(S[k]) >= 0) { hit.push(tn); break; } }
      hit.forEach(function (x) { var v2 = x.nodeValue || ""; S.forEach(function (s) { v2 = v2.split(s).join("（隠した字）"); }); v2 = v2.replace(new RegExp(mail.source, "g"), "（隠した字）"); x.nodeValue = v2; if (x.parentElement) x.parentElement.style.setProperty("background", "#000", "important"); n++; }); }
    return n;
  })()`) as Promise<number>;
}
const leftSecrets = async (p: Page) => (await p.evaluate(`(() => { var S = ${JSON.stringify([...SECRETS])}; var mail = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}/;
  var skip = Array.prototype.slice.call(document.querySelectorAll("[data-setup-issued]"));
  var t = document.body ? document.body.innerText : ""; skip.forEach(function (e) { t = t.split(e.innerText || "").join(""); });
  var v = Array.prototype.slice.call(document.querySelectorAll("input,textarea")).map(function (e) { return e.value || ""; }).join("\\n");
  var all = t + "\\n" + v; var n = mail.test(all) ? 1 : 0; S.forEach(function (s) { if (all.indexOf(s) >= 0) n++; }); return n; })()`).catch(() => 1)) as number;
const bandOn = (p: Page, scene: string, mode: "abs" | "bottom") => p.evaluate(`(() => { var o = document.getElementById("__walkS_band"); if (o) o.remove(); var d = document.createElement("div"); d.id = "__walkS_band";
  d.textContent = ${JSON.stringify(`本番の画面 noxapp.jp ・ 写し専用の会社（${ORG_NAME}）・ ${jst()} ・ walk_g3_1210 段 ${STAGE}（場面 ${scene}）`)};
  d.setAttribute("style", "position:${mode === "abs" ? "absolute" : "fixed"};${mode === "bottom" ? "bottom:0" : "top:0"};left:50%;transform:translateX(-50%);z-index:2147483647;background:#b00020;color:#fff;font:700 12px/1.7 sans-serif;padding:1px 14px;border-radius:6px;pointer-events:none;white-space:nowrap");
  document.documentElement.appendChild(d); return 1; })()`).catch(() => 0);
const bandOff = (p: Page) => p.evaluate(`(() => { var o = document.getElementById("__walkS_band"); if (o) o.remove(); return 1; })()`).catch(() => 0);
async function pwWindowUp(p: Page): Promise<boolean> { for (const s of PW_WINDOWS) if (await p.locator(s).count()) return true; return false; }
async function snap(p: Page, scene: string, name: string, kind: "full" | "view" = "full"): Promise<boolean> {
  if (DRY) { L(`  （--dry＝撮らない：${name}）`); return true; }
  if (await pwWindowUp(p)) { ok(`${scene} ${name}：初期パスワード・招待のリンクの窓が開いていない（開いていれば撮らない）`, false); return false; }
  await mask(p).catch(() => 0);
  const left = await leftSecrets(p);
  if (left !== 0) { ok(`${scene} ${name} を撮れた（隠す字が画面に残らない）`, false, `残り ${left}＝撮らない`); return false; }
  await bandOn(p, scene, kind === "full" ? "abs" : "bottom"); await p.waitForTimeout(400);
  const r = await p.screenshot({ path: path.join(OUT, `${name}.png`), fullPage: kind === "full", mask: [p.locator("[data-setup-issued]")], maskColor: "#000" })
    .then(() => { L(`  写し ${name}.png（${kind === "full" ? "ページ全体" : "見えている所"}・${sh8(shortOf(p.url()))}）`); return true; })
    .catch((e) => { ok(`${scene} ${name} を撮れた`, false, String(e).slice(0, 120)); return false; });
  await bandOff(p); return r;
}
async function snapAt(p: Page, scene: string, name: string, loc: Locator, label: string): Promise<boolean> {
  const el = loc.first();
  if (!(await el.count())) { ok(`${scene} ${label} が在る（撮る前）`, false); return false; }
  await el.evaluate((e) => (e as HTMLElement).scrollIntoView({ block: "center", inline: "nearest" })).catch(() => undefined);
  await p.waitForTimeout(450);
  const r = (await el.evaluate((e) => { const b = (e as HTMLElement).getBoundingClientRect(); return { top: Math.round(b.top), bottom: Math.round(b.bottom), h: window.innerHeight }; }).catch(() => null)) as { top: number; bottom: number; h: number } | null;
  const inView = !!r && r.bottom > 0 && r.top < r.h && (r.bottom - r.top > r.h ? r.top <= 4 : r.top >= 0 && r.bottom <= r.h);
  ok(`${scene} ${label}：撮る前に見える所へ流した`, inView, r ? `上 ${r.top}・下 ${r.bottom}・窓 ${r.h}` : "測れない");
  return snap(p, scene, name, "view");
}

// ───────── 押す・待つ ─────────
const go = async (p: Page, u: string, wait = 2500): Promise<boolean> => {
  if (FATAL) return false;
  // ★12/10 12:10 相談役の答え 3：移る前に店の文脈（cookie nox_store）が書いてよい店か読む。違えば移らずに NG で止める（店の文脈が初期設定の済んでいない店だと /setup へ送られる＝413・378 の確かめの 1 回目と同じ形）
  if (FENCE.allow.length) { const ck = (await p.context().cookies(BASE)).find((x) => x.name === "nox_store")?.value ?? ""; if (!FENCE.allow.includes(ck)) { ok(`移る前の柵：店の文脈（nox_store）が書いてよい店（${FENCE.allow.map((x) => x.slice(0, 8)).join("・")}）＝移らずに止める（${sh8(u)}）`, false, ck ? ck.slice(0, 8) : "cookie なし"); return false; } }
  const okGo = await p.goto(`${BASE}${u}`, { waitUntil: "networkidle" }).then(() => true).catch((e) => { L(`  ！${sh8(u)} を開けない ${String(e).slice(0, 100)}`); return false; });
  await p.waitForTimeout(wait);
  return okGo && FATAL === null && p.url().startsWith(BASE);
};
const settle = async (p: Page, ms = 1500) => { await p.waitForLoadState("networkidle").catch(() => undefined); await p.waitForTimeout(ms); };
const txtOf = async (loc: Locator) => flat((await loc.first().evaluate((e) => (e as HTMLElement).textContent ?? "", undefined, { timeout: 2000 }).catch(() => "")) as string);
const bodyText = async (p: Page) => flat((await p.evaluate("document.body ? document.body.innerText : ''").catch(() => "")) as string);
const urlNow = (p: Page) => sh8(shortOf(p.url()));
async function openMoreFor(loc: Locator): Promise<void> {
  const el = loc.first(); if (!(await el.count())) return;
  const closed = (await el.evaluate((e) => { const d = (e as HTMLElement).closest("details"); return !!d && !(d as HTMLDetailsElement).open; }).catch(() => false)) as boolean;
  if (closed) { await el.locator("xpath=ancestor::details[1]/summary").first().click().catch(() => undefined); await el.page().waitForTimeout(350); }
}
const clickOk = async (loc: Locator, what: string): Promise<boolean> => { await openMoreFor(loc); return loc.first().click().then(() => true).catch((e) => { L(`  ！${what}を押せない ${String(e).slice(0, 80)}`); return false; }); };
let ALREADY = false; // 押す前から選ばれていた（書かずに済んだ）
const segPick = async (p: Page, aria: string, label: string | RegExp, scope = ""): Promise<boolean> => {
  const b = p.locator(`${scope} [role="group"][aria-label="${aria}"] button`.trim(), { hasText: typeof label === "string" ? exact(label) : label });
  if (!(await b.count())) { L(`  ！「${aria}」の「${String(label)}」が無い`); return false; }
  if ((await b.first().getAttribute("aria-pressed")) === "true" || (await b.first().getAttribute("class"))?.split(/\s+/).includes("on")) { L(`  「${aria}」は既に「${String(label)}」`); ALREADY = true; return true; }
  return clickOk(b, `「${aria}」の「${String(label)}」`);
};
const onOff = async (p: Page, aria: string, on: boolean) => {
  const b = p.locator(`[role="group"][aria-label="${aria}"] button[data-v="${on ? "on" : "off"}"]`); // ★12/10 相談役の答え 1：部品 OnOffSeg の印は data-v="on"／"off"（components/ui/on-off.tsx:27・:32）＝前の "true"／"false" はどの形でも当たらなかった
  if (!(await b.count())) { L(`  ！ON と OFF の「${aria}」が無い`); return false; }
  if ((await b.first().getAttribute("aria-pressed")) === "true") { L(`  「${aria}」は既に ${on ? "ON" : "OFF"}`); ALREADY = true; return true; }
  return clickOk(b, `「${aria}」の ${on ? "ON" : "OFF"}`);
};
/** 店を選ぶ select（その店の id を option に持つ物）があれば選ぶ */
async function pickStoreSelect(p: Page, sid: string): Promise<void> {
  const sels = p.locator(`select:has(option[value="${sid}"])`);
  const n = await sels.count();
  for (let i = 0; i < n; i++) await sels.nth(i).selectOption(sid).catch(() => undefined);
  if (n) await settle(p, 1200);
}
/** 書く物を押して応答を待つ。readBody=false の時は本文を読まない（初期パスワードを持つ応答） */
async function pressN(g: PG, names: string[], match: (u: string) => boolean, n: number, dlg: RegExp | null, click: () => Promise<unknown>, readBody = true): Promise<{ status: number; msg: string }[]> {
  for (const x of names) g.armed.add(x); g.dlgArm = dlg;
  const got: { status: number; msg: string }[] = [];
  const on = (r: PwResponse) => { if (match(r.url()) && r.request().method() === "POST") { if (!readBody || okStatus(r.status())) got.push({ status: r.status(), msg: "" }); else void r.json().catch(() => null).then((j) => { got.push({ status: r.status(), msg: j && typeof j === "object" && typeof (j as { message?: unknown }).message === "string" ? (j as { message: string }).message.slice(0, 120) : "" }); }); } };
  // ★12/10 相談役の答え 3（段 B の --dry）：--dry は送りを止める＝応答が来ない。押す間に出た POST（match に当たる物）を「--dry で止めた」として数える（本番の判定は前のまま）
  const onReq = (rq: PwRequest) => { if (DRY && match(rq.url()) && rq.method() === "POST") got.push({ status: 204, msg: "（--dry で止めた・本番に届いていない）" }); };
  g.p.on("response", on); if (DRY) g.p.on("request", onReq);
  try { await click(); for (let i = 0; i < 200 && got.length < n; i++) await g.p.waitForTimeout(250); if (got.length < n) L(`  ！${names.join("・")} の応答が ${got.length}／${n}`); return got; }
  catch (e) { L(`  ！${names.join("・")} を押せない ${String(e).slice(0, 100)}`); return got; }
  finally { g.p.off("response", on); g.p.off("request", onReq); for (const x of names) g.armed.delete(x); g.dlgArm = null; }
}
const isRpc = (rpc: string) => (u: string) => SUPA !== "" && u.startsWith(`${SUPA}/rest/v1/rpc/${rpc}`);
const isApiU = (p0: string) => (u: string) => u.startsWith(`${BASE}${p0}`);
const resText = (res: { status: number; msg: string }[]) => res.map((x) => `${x.status}${x.msg ? " " + x.msg : ""}`).join(",") || "応答なし";
const allOk = (res: { status: number }[], n = 1) => res.length === n && res.every((x) => okStatus(x.status));
const noStray = (g: PG, label: string) => ok(`${label}：書込＝名前で通した ${g.wrote.length} 本だけ（名簿の外 0・見込みの外の窓 0・ページのエラー 0）`, g.blocked.length === 0 && g.dlg.length === 0 && g.perr.length === 0,
  `${g.wrote.length ? uniq(g.wrote).map((x) => `${x}×${g.wrote.filter((y) => y === x).length}`).join("・") : "書込なし"}${g.blocked.length ? `／★止めた＝${uniq(g.blocked).join("・")}` : ""}${g.dlg.length ? `／★窓 ${g.dlg.length}` : ""}${g.perr.length ? `／★エラー ${g.perr.join(" | ").slice(0, 200)}` : ""}`);
let NG_SHOTS = 0;
const part = async (K: string, label: string, fn: () => Promise<void>) => {
  if (midStop()) { if (!FATAL) ok(`${K} ${label} の前に止める印・時間・止める合図が出た＝残りは流さない`, false); else L(`  ☆${K} ${label}：柵で止めた後＝流さない`); return; }
  if (NG > 0) { L(`  ☆${K} ${label}：前の判定が NG＝流さない（止まる）`); return; }
  L(`  ── ${K} ${label} ──`); CUR = K;
  try { await fn(); } catch (e) { ok(`${K} ${label} の台本のエラー`, false, String((e as Error).stack ?? e).slice(0, 400)); }
};
async function withPage(gate: Gate, who: Who, label: string, fn: (g: PG) => Promise<void>, store: string | null, w = 1280): Promise<void> {
  if (!PEOPLE.get(who)) { ok(`${label}：${WHO_JA[who]}が居る`, false); return; }
  // ★12/10 12:20：メール無しで作ったスタッフ・店長は初回のパスワード変更の印（app_metadata.must_change_password・lib/nox/auth/must-change.ts）が付く＝画面は /auth/change-password へ送られる。パスワードは変えない（決まり f・g）＝この場面は流さないと記録して次へ
  if (who !== "owner" && who !== "kiosk") { const mc = await one<{ m: boolean }>("select coalesce((a.raw_app_meta_data->>'must_change_password')::boolean, false) m from public.memberships m0 join public.users u on u.id = m0.user_id join auth.users a on a.id = u.auth_user_id where m0.id::text = $1", [PEOPLE.get(who)!.mid]); if (mc?.m) { rec(`${label} 流さない：${WHO_JA[who]}は初回のパスワード変更の前（/auth/change-password へ送られる）＝パスワードを変えないと進めない（決まり f・g）`); return; } }
  const g = await open(gate, who, w, store); const ng0 = NG;
  try { await fn(g); } finally {
    noStray(g, label);
    if (NG > ng0 && !DRY && !(await pwWindowUp(g.p))) { NG_SHOTS++; await snap(g.p, gate.key, `ws_${gate.key}_ng_${NG_SHOTS}`, "view").catch(() => false); L(`  ★NG の時の写し ws_${gate.key}_ng_${NG_SHOTS}.png（${urlNow(g.p)}）`); }
    await g.p.context().close().catch(() => undefined); // 文脈は捨てる（localStorage の下書きを持ち出さない）
  }
}
async function waitUp(p: Page, sel: string): Promise<boolean> { return p.locator(sel).first().waitFor({ state: "visible", timeout: 15000 }).then(async () => { await p.waitForTimeout(700); return true; }).catch(() => false); }
async function closeModal(p: Page, sel: string): Promise<boolean> {
  await p.keyboard.press("Escape").catch(() => undefined); await p.waitForTimeout(400);
  if (!(await p.locator(sel).count())) return true;
  for (const lb of ["やめる", "キャンセル", "閉じる", "×"]) { const b = p.locator(".nox-modal-card button", { hasText: exact(lb) }); if (await b.count()) { await b.last().click().catch(() => undefined); await p.waitForTimeout(400); if (!(await p.locator(sel).count())) return true; } }
  const x = p.locator('button[aria-label="閉じる"]'); if (await x.count()) { await x.last().click().catch(() => undefined); await p.waitForTimeout(400); }
  return (await p.locator(sel).count()) === 0;
}
async function typeTime(p: Page, scope: string, hhmm: string): Promise<boolean> {
  if (!(await clickOk(p.locator(`${scope} [data-time-input] button.nox-time-btn`), "時刻の欄"))) return false;
  await p.waitForTimeout(200);
  const inp = p.locator("[data-time-pop] input[aria-label='時刻を入力']").last();
  if (!(await inp.count())) { L("  ！時刻の入力の窓が無い"); return false; }
  await inp.fill(hhmm).catch(() => undefined);
  await clickOk(p.locator("[data-time-pop] button", { hasText: "決定" }).last(), "時刻の「決定」"); await p.waitForTimeout(300);
  return true;
}
/** 日付の部品（DatePicker）：「前の月」「次の月」で目当ての月へ送り、日の升を押す */
async function pickDate(p: Page, scope: string, aria: string, ymd: string): Promise<boolean> {
  if (!(await clickOk(p.locator(`${scope} button[aria-label="${aria}"]`), `日付「${aria}」`))) return false;
  const pop = p.locator(`[data-date-pop][aria-label="${aria}を選ぶ"]`).last();
  if (!(await pop.count())) return false;
  const want = Number(ymd.slice(0, 4)) * 12 + Number(ymd.slice(5, 7)) - 1;
  for (let i = 0; i < 420; i++) {
    const t = await txtOf(pop.locator("b.num")); const mm = /(\d{4})年(\d{1,2})月/.exec(t);
    if (!mm) return false;
    const cur = Number(mm[1]) * 12 + Number(mm[2]) - 1;
    if (cur === want) break;
    await pop.locator(`button[aria-label="${cur > want ? "前の月" : "次の月"}"]`).click().catch(() => undefined);
  }
  return clickOk(pop.locator(`[data-date-cell="${ymd}"]`), `日「${ymd}」`);
}

// ───────── 初期設定（段 A3・D2） ─────────
const PLAN_STORE_RPC = ["set_store_profile", "set_store_okuri_mode", "set_store_receivable_policy", "set_store_norm_axes", "set_store_tax_config", "set_store_invoice_profile", "set_store_receipt_profile",
  "set_store_mine_settings", "set_store_business_hours", "set_store_biz_cutoff", "set_seat", "set_store_pricing", "set_store_time_pricing", "set_pricing_rule", "set_pricing_rule_vip",
  "product_bulk_insert", "set_product", "set_comp_plan", "set_custom_back_def", "set_penalty_config", "set_staffing_need"];
const PLAN_NOSTORE_RPC = ["set_comp_component", "comp_plan_ext_set"]; // p_store_id を持たない＝押す間（「この内容で始める」の間）だけ通す
// 通さない（名簿に入れない）：cast_create・set_cast_*・staff_contract_set・set_staff_perms・set_staff_pin・store_copy_settings・/api/staff/create・/api/kiosk/provision・/api/cast/invite
const planName = (K: string, rpc: string) => `${K} 初期設定の確定（rpc ${rpc}）`;
const wizGate = (K: string, sid: string): Gate => ({
  key: K,
  rules: [
    { name: `${K} 下書きの自動保存（rpc setup_draft_set・店 S だけ）`, rpc: "setup_draft_set", noArm: true, when: (b) => !!b && b.p_store_id === sid },
    // 押す間（「この内容で始める」から完了まで）だけ・何度でも通す（席・商品は同じ関数を続けて呼ぶ）
    ...[...PLAN_STORE_RPC, ...PLAN_NOSTORE_RPC].map((rpc): WriteRule => ({ name: planName(K, rpc), rpc, noArm: true, when: (b, g) => g.bag.executing === true && !!b && (!("p_store_id" in b) || b.p_store_id === sid) })),
  ],
});
type WizVals = { holidayDow: number | null; timeMode: "自動" | "手動"; tax: "税込" | "税別"; roundUnit: string | null; roundMode: string | null; slide: string | null; punch: RegExp; castReg: string; okuri: string };
async function wizard(K: string, st: StoreR, v: WizVals): Promise<boolean> {
  let done = false;
  const gate = wizGate(K, st.id);
  await withPage(gate, "owner", `${K} 初期設定（${st.name}・オーナー）`, async (g) => {
    const p = g.p;
    if (!(await go(p, `/setup?store=${st.id}`, 4000))) { ok(`${K} /setup?store=<${st.name}> を開けた`, false, urlNow(p)); return; }
    if (!(await p.locator("[data-setup-v5]").count())) { ok(`${K} 初期設定の画面（data-setup-v5）が出た`, false, urlNow(p)); return; }
    const body0 = await bodyText(p);
    rec(`${K} 画面に店の名前「${st.name}」が${body0.includes(st.name) ? "出ている" : "★出ていない"}・下書きの復元の字 ${/下書きを復元/.test(body0) ? "あり" : "なし"}（書く店の決め手は 3 段目の p_store_id）`);
    const stepNow = async () => Number((await p.locator("[data-setup-v5]").first().getAttribute("data-setup-step")) ?? "0");
    if ((await stepNow()) !== 1) { await clickOk(p.locator('ol.nox-setup-steps button[data-step="0"]'), "手順 1"); await settle(p, 800); }
    for (let i = 1; i <= 9; i++) {
      if (midStop() || NG > 0) return;
      const s = await stepNow();
      if (s !== i) { ok(`${K} STEP ${i} が出ている`, false, `今の STEP ${s}`); return; }
      if (i === 1 && v.holidayDow !== null) {
        const b = p.locator(`[data-dows="holidays"] button[data-dow="${v.holidayDow}"]`);
        if ((await b.count()) && (await b.first().getAttribute("aria-pressed")) !== "true") await clickOk(b, "定休日の曜日");
        const on = await p.locator('[data-dows="holidays"] button[aria-pressed="true"]').evaluateAll((xs) => xs.map((x) => x.getAttribute("data-dow")));
        rec(`${K} STEP 1 定休日の曜日＝${on.join(",") || "なし"}（入れた ${v.holidayDow}）`);
      }
      if (i === 3) {
        const a = await segPick(p, "延長の付け方", v.timeMode), b2 = await segPick(p, "金額の表示", v.tax);
        const c1 = v.roundUnit ? await segPick(p, "丸め単位", v.roundUnit) : true, c2 = v.roundMode ? await segPick(p, "丸め方", v.roundMode) : true;
        ok(`${K} STEP 3 延長の付け方「${v.timeMode}」・金額の表示「${v.tax}」${v.roundUnit ? `・丸め単位「${v.roundUnit}」` : ""}${v.roundMode ? `・丸め方「${v.roundMode}」` : ""}`, a && b2 && c1 && c2);
      }
      if (i === 5) ok(`${K} STEP 5 送り「${v.okuri}」（12/10 の値の表＝送りなし・送りの基本額の欄を出さない）`, await segPick(p, "送り", v.okuri));
      if (i === 5 && v.slide) ok(`${K} STEP 5 時給スライド「${v.slide}」`, await segPick(p, "時給スライド", v.slide));
      if (i === 6) { const names = await p.locator("[data-setup-v5] input").evaluateAll((xs) => xs.filter((x) => (x as HTMLInputElement).value.trim() !== "").length); rec(`${K} STEP 6 スタッフの欄に値の入った欄 ${names} 個（入れない＝人は段 B で作る）`); }
      if (i === 7) {
        ok(`${K} STEP 7 打刻できる場所（${v.punch.source}）`, await segPick(p, "打刻できる場所", v.punch));
        if (await p.locator("[data-setup-round-consent-check]").count()) { await segPick(p, "勤務時間の丸め", "丸めない"); rec(`${K} STEP 7 丸めの同意の欄が出ていた＝「丸めない」にした（同意をオーナーの代わりに押さない）`); }
      }
      if (i === 8) {
        ok(`${K} STEP 8 キャストのレジ使用「${v.castReg}」`, await segPick(p, "キャストのレジ使用", v.castReg));
        const dev = p.locator('[data-setup-field="devReg"] input[type="checkbox"]');
        rec(`${K} STEP 8 「この iPad を店の端末として登録」＝${(await dev.count()) ? ((await dev.first().isChecked()) ? "★入っている" : "入っていない（押さない）") : "欄なし"}`);
        if ((await dev.count()) && (await dev.first().isChecked())) { ok(`${K} STEP 8 端末の登録が入っていない`, false); return; }
      }
      if (i === 9) rec(`${K} STEP 9 写す元の印（data-setup-copy）＝${(await p.locator("[data-setup-copy]").count()) ? await p.locator("[data-setup-copy]").first().getAttribute("data-setup-copy") : "なし"}`);
      await p.waitForTimeout(2600); // 自動保存（2 秒）の後に撮る
      await snap(p, K, `ws_${K}_step${i}_owner_w1280_prod`, "full");
      if (i < 9) {
        const nx = p.locator("[data-setup-next]");
        if (await nx.isDisabled().catch(() => true)) { ok(`${K} STEP ${i} の「次へ」が押せる`, false, `訳：${await txtOf(p.locator("[data-setup-next-why]"))}`); return; }
        await clickOk(nx, `STEP ${i} の「次へ」`); await settle(p, 1200);
      }
    }
    const startB = p.locator("[data-setup-start]");
    if (await startB.isDisabled().catch(() => true)) { ok(`${K} 「この内容で始める」が押せる`, false, await txtOf(p.locator("[data-setup-next-why]"))); return; }
    g.bag.executing = true;
    try {
      await clickOk(startB, "「この内容で始める」");
      for (let j = 0; j < 480; j++) { if ((await p.getByText("初期設定が完了しました").count()) || (await p.locator('[role="alert"], .nox-msg-error').count() && /失敗/.test(await bodyText(p)))) break; await p.waitForTimeout(500); }
    } finally { g.bag.executing = false; }
    const fin = (await p.getByText("初期設定が完了しました").count()) > 0;
    const issued = Number((await p.locator("[data-setup-issued]").first().getAttribute("data-setup-issued").catch(() => null)) ?? "0");
    ok(`${K} 確定まで進んだ（完了画面）`, fin, fin ? "" : flat(await bodyText(p)).slice(0, 200));
    rec(`${K} 完了画面の発行の一覧＝${issued} 件（中の字は読まない・写しは黒く塗る）`);
    if (fin) await snap(p, K, `ws_${K}_done_owner_w1280_prod`, "full");
    done = fin;
    L(`  ${K} 完了画面では「ホームへ」・再読み込み・戻るを押さない＝文脈を捨てて柵を替える`);
  }, null);
  const dn = await doneOf();
  ok(`${K} DB：${st.name} の setup_done が true`, isDone(dn, st.name), dn.map((x) => `${x.name} ${x.setup_done ?? "なし"}`).join("・"));
  return done && isDone(dn, st.name);
}

// ───────── --dry（紙 0-1-d の d1〜d6） ─────────
async function dryChecks(st: StoreR, other: StoreR): Promise<void> {
  const before = await readIRoHa("--dry の前");
  const at0 = before.find((x) => x.name === st.name)?.updated_at ?? null;
  const n2 = before.filter((x) => x.name === other.name).length;
  const gate: Gate = { key: "dry", rules: [] };
  const tests: { k: string; url: string; except?: boolean; want: (b: typeof BLOCKS) => string }[] = [
    { k: "d1", url: "/dashboard", want: (b) => (b.some((x) => x.stage === 1 && x.target === "/dashboard" && x.reason === "entry-redirects-to-setup") ? "OK" : "") },
    { k: "d2", url: "/", want: (b) => (b.some((x) => x.stage === 1 && x.target === "/" && x.reason === "entry-redirects-to-setup") ? "OK" : "") },
    { k: "d3", url: "/setup", want: (b) => (b.some((x) => x.stage === 1 && x.target === "/setup" && x.reason === "not-sample-setup") ? "OK" : "") },
    { k: "d4", url: `/setup?store=${other.id}`, want: (b) => (b.some((x) => x.stage === 1 && x.target.startsWith("/setup?store=") && x.reason === "not-sample-setup") ? "OK" : "") },
    { k: "d5", url: "/dashboard", except: true, want: (b) => (b.some((x) => x.stage === 1 && x.target.startsWith("/setup")) ? "(a) 2 歩目も 1 段目に来る" : b.some((x) => x.stage === 2 && x.target.startsWith("/setup")) ? "(b) 2 歩目は 2 段目が拾う" : "") },
    { k: "d6", url: `/setup?store=${st.id}`, want: (b) => (!b.some((x) => x.stage !== 3) && b.some((x) => x.stage === 3 && x.target.includes("setup_draft_set")) ? "OK" : "") },
  ];
  for (const t of tests) {
    if (midStop()) return;
    setFence({ stage: FENCE.stage, S: st.id, allow: [st.id], exceptDashboard: !!t.except });
    const n0 = BLOCKS.length;
    await withPage(gate, "owner", `${t.k}（--dry・${t.url.replace(UUID_RE, "<id>")}）`, async (g) => {
      await g.p.goto(`${BASE}${t.url}`, { waitUntil: "load" }).catch(() => undefined);
      await g.p.waitForTimeout(t.k === "d6" ? 5000 : 3000);
      if (t.k === "d6") { // ★12/10（相談役の答え 5）：下書きが STEP 4 まで進んだ形から続くか（開いた時の STEP と復元の字）
        const stp = Number((await g.p.locator("[data-setup-v5]").first().getAttribute("data-setup-step").catch(() => null)) ?? "0");
        const restored = /下書きを復元/.test(await bodyText(g.p));
        LG.ok(`d6 サンプル店の初期設定を開くと下書きの続き（STEP 4 より後）から出る`, stp >= 4, `開いた時の STEP ${stp}・「下書きを復元」の字 ${restored ? "あり" : "なし"}`);
      }
    }, null);
    const got = BLOCKS.slice(n0); const res = t.want(got);
    seen(t.k, "BLOCKED の行", got.map((x) => x.line));
    LG.ok(`${t.k} ${t.url.replace(UUID_RE, "<id>")}：見込みの BLOCKED の行が出た${t.k === "d5" ? "（(a)／(b) のどちらか・(c) 記録なし＝柵の穴）" : ""}`, res !== "", res || `★見込みの行が無い＝出た行 ${got.length}：${got.map((x) => x.line).join(" ／ ") || "なし"}`);
    if (t.k === "d5" && !res) L("  ★d5 が (c)＝柵の穴＝本走りに入らず相談役に問う");
  }
  setFence({ stage: FENCE.stage, S: st.id, allow: [st.id] });
  const after = await readIRoHa("--dry の後");
  LG.ok(`--dry の後：${other.name} の下書きの行は前と同じ（${n2} 行）`, after.filter((x) => x.name === other.name).length === n2);
  LG.ok(`--dry の後：${st.name} の下書きの updated_at が前と同じ（書いていない）`, (after.find((x) => x.name === st.name)?.updated_at ?? null) === at0, `前 ${at0 ?? "行なし"}・後 ${after.find((x) => x.name === st.name)?.updated_at ?? "行なし"}`);
}

// ───────── 店の設定（段 A5・D3） ─────────
type SetItem = { k: string; label: string; url: string; rules: (sid: string, K: string) => WriteRule[]; act: (g: PG, sid: string, sname: string) => Promise<{ status: number; msg: string }[]>; n: number; shot: (p: Page) => Locator };
const SET_ITEMS: Record<string, SetItem> = {
  ar: { k: "ar", label: "売掛を使う ON（料金・会計 › 税）", url: "/master/store-profile?tab=tax", n: 1,
    rules: (sid, K) => [{ name: `${K} 売掛 ON（rpc set_store_receivable_policy）`, rpc: "set_store_receivable_policy", when: (b) => !!b && b.p_store_id === sid },
      { name: `${K} 売掛 ON（rpc set_store_profile の ar_enabled・0201b の前の形）`, rpc: "set_store_profile", noArm: false, when: (b) => !!b && b.p_store_id === sid && JSON.stringify(b.p_patch) === JSON.stringify({ ar_enabled: true }) }],
    act: (g) => pressN(g, [`${CUR} 売掛 ON（rpc set_store_receivable_policy）`, `${CUR} 売掛 ON（rpc set_store_profile の ar_enabled・0201b の前の形）`], isRpc("set_store_receivable_policy"), 1, null, () => onOff(g.p, "売掛を使う", true)),
    shot: (p) => p.locator("[data-receivable-switch]") },
  dohan: { k: "dohan", label: "同伴の本指名自動付与 ON（料金 › 料金表）", url: "/master/pricing?tab=master", n: 1,
    rules: (sid, K) => [{ name: `${K} 同伴の本指名自動付与 ON（rpc set_store_profile）`, rpc: "set_store_profile", when: (b) => !!b && b.p_store_id === sid && JSON.stringify(b.p_patch) === JSON.stringify({ dohan_auto_hon: true }) }],
    act: (g) => pressN(g, [`${CUR} 同伴の本指名自動付与 ON（rpc set_store_profile）`], isRpc("set_store_profile"), 1, null, () => onOff(g.p, "同伴の本指名自動付与", true)),
    shot: (p) => p.locator('[role="group"][aria-label="同伴の本指名自動付与"]') },
  half: { k: "half", label: "精算方式「半月」（店舗設定 › 給与）", url: "/master/store-profile?tab=pay", n: 1,
    rules: (sid, K) => [{ name: `${K} 精算方式 半月（rpc set_store_profile）`, rpc: "set_store_profile", when: (b) => !!b && b.p_store_id === sid && typeof b.p_patch === "object" && !!b.p_patch && (b.p_patch as Record<string, unknown>).settlement_cycle === "half" && Object.keys(b.p_patch as object).every((x) => ["settlement_cycle", "mid_pay"].includes(x)) }],
    act: async (g) => { const p = g.p; if (!(await segPick(p, "精算方式", head("半月")))) return []; const sv = p.locator("section:has([data-settlement-cycle]) button", { hasText: /を保存$/ }); return pressN(g, [`${CUR} 精算方式 半月（rpc set_store_profile）`], isRpc("set_store_profile"), 1, null, () => sv.first().click()); },
    shot: (p) => p.locator("[data-settlement-cycle]") },
  basis: { k: "basis", label: "勤務時間の計算基準「確定シフトどおり」（店舗設定 › 給与）", url: "/master/store-profile?tab=pay", n: 1,
    rules: (sid, K) => [{ name: `${K} 計算基準 確定シフトどおり（rpc set_store_pay_time_basis）`, rpc: "set_store_pay_time_basis", when: (b) => !!b && b.p_store_id === sid && b.p_value === "shift" }],
    act: async (g) => { const p = g.p; const seg = p.locator('section:has(button:has-text("この基準にする")) .nox-seg button, section:has(button:has-text("次の期から切り替える")) .nox-seg button', { hasText: exact("確定シフトどおり") }); if (!(await clickOk(seg, "「確定シフトどおり」"))) return []; const sv = p.locator("button", { hasText: /^(この基準にする|次の期から切り替える)$/ }); return pressN(g, [`${CUR} 計算基準 確定シフトどおり（rpc set_store_pay_time_basis）`], isRpc("set_store_pay_time_basis"), 1, null, () => sv.first().click()); },
    shot: (p) => p.getByText("現在:").first() },
  reopen: { k: "reopen", label: "機能の公開「締め解除フロー」を店で ON（店舗設定 › シフトと打刻）", url: "/master/store-profile?tab=shift", n: 1,
    rules: (sid, K) => [{ name: `${K} 締め解除フロー ON（rpc flag_set）`, rpc: "flag_set", when: (b) => !!b && b.p_key === "reopen_flow" && b.p_store_id === sid && b.p_enabled === true }],
    act: (g, _sid, sname) => pressN(g, [`${CUR} 締め解除フロー ON（rpc flag_set）`], isRpc("flag_set"), 1, null, () => onOff(g.p, `締め解除フロー ${sname}`, true)),
    shot: (p) => p.locator('[role="group"][aria-label^="締め解除フロー"]') },
};
// ★12/10 11:30 相談役の答え 2：A5 の各場面は「目当ての値なら押さず、画面（aria-pressed）と DB を読んで確かめる」。目当てと違う時だけ画面から 1 回押し、前と後の DB の値と md5 を記録する。
//   選び先（ON・半月・確定シフトどおり・締め解除フローの店の ON）が画面に無い時は、押さずに止める（NG）。--dry は押さない（読みと選び先の有る無しだけ）。
type Now = { v: string; hit: boolean };
const TARGET: Record<string, { now: (sid: string) => Promise<Now>; opt: (p: Page, sname: string) => Locator; optLabel: string }> = {
  ar: { optLabel: "「売掛を使う」の ON",
    now: async (sid) => { const r = await one<{ ar: string | null; pol: string | null }>("select settings_json->>'ar_enabled' ar, receivable_policy pol from public.stores where id = $1", [sid]); return { v: `ar_enabled ${r?.ar ?? "なし"}・receivable_policy ${r?.pol ?? "なし"}`, hit: r?.ar === "true" && !!r?.pol && r.pol !== "disabled" }; },
    opt: (p) => p.locator('[role="group"][aria-label="売掛を使う"] button[data-v="on"]') },
  dohan: { optLabel: "「同伴の本指名自動付与」の ON",
    now: async (sid) => { const r = await one<{ v: string | null }>("select dohan_auto_hon::text v from public.stores where id = $1", [sid]); return { v: `dohan_auto_hon ${r?.v ?? "なし"}`, hit: r?.v === "true" }; },
    opt: (p) => p.locator('[role="group"][aria-label="同伴の本指名自動付与"] button[data-v="on"]') },
  half: { optLabel: "「精算方式」の「半月」",
    now: async (sid) => { const r = await one<{ v: string | null; mp: string | null }>("select settings_json->>'settlement_cycle' v, settings_json->>'mid_pay' mp from public.stores where id = $1", [sid]); return { v: `settlement_cycle ${r?.v ?? "なし（＝monthly）"}・mid_pay ${r?.mp ?? "なし"}`, hit: r?.v === "half" }; },
    opt: (p) => p.locator('[role="group"][aria-label="精算方式"] button', { hasText: head("半月") }) },
  basis: { optLabel: "「勤務時間の計算基準」の「確定シフトどおり」",
    now: async (sid) => { const r = await one<{ v: string | null; nx: string | null; fr: string | null }>("select settings_json->>'pay_time_basis' v, settings_json->>'pay_time_basis_next' nx, settings_json->>'pay_time_basis_next_from' fr from public.stores where id = $1", [sid]); return { v: `pay_time_basis ${r?.v ?? "なし（＝punch）"}・next ${r?.nx ?? "なし"}・next_from ${r?.fr ?? "なし"}`, hit: r?.v === "shift" || r?.nx === "shift" }; },
    opt: (p) => p.locator('section:has(button:has-text("この基準にする")) .nox-seg button, section:has(button:has-text("次の期から切り替える")) .nox-seg button', { hasText: exact("確定シフトどおり") }) },
  reopen: { optLabel: "「締め解除フロー」の店の ON",
    now: async (sid) => { const r = await one<{ v: string }>("select enabled::text v from public.feature_flags where key = 'reopen_flow' and store_id = $1", [sid]); return { v: `feature_flags reopen_flow の店の行 ${r ? `enabled ${r.v}` : "なし"}`, hit: r?.v === "true" }; },
    opt: (p, sname) => p.locator(`[role="group"][aria-label="締め解除フロー ${sname}"] button[data-v="on"]`) },
};
async function setStore(K: string, st: StoreR, keys: string[]): Promise<void> {
  for (const key of keys) {
    const it = SET_ITEMS[key]; const tg = TARGET[key]; const KK = `${K}_${key}`;
    await part(KK, it.label, async () => {
      CUR = KK;
      const m0 = await md5Of(st.name);
      const n0 = await tg.now(st.id);
      rec(`${KK} 前の値（DB）：${n0.v}＝${n0.hit ? "既に目当ての値" : "目当てと違う"}`);
      let pressed = false;
      await withPage({ key: KK, rules: it.rules(st.id, KK) }, "owner", `${KK} ${it.label}（${st.name}・オーナー）`, async (g) => {
        if (!(await go(g.p, it.url, 4000))) { ok(`${KK} ${it.url} を開けた`, false, urlNow(g.p)); return; }
        await pickStoreSelect(g.p, st.id);
        await settle(g.p, 1500);
        const opt = tg.opt(g.p, st.name);
        await openMoreFor(opt);
        const cnt = await opt.count();
        if (cnt === 0) { ok(`${KK} 画面に選び先（${tg.optLabel}）が在る`, false, "★選び先が無い＝押さずに止める"); return; }
        const sel = (await opt.first().getAttribute("aria-pressed")) === "true" || !!(await opt.first().getAttribute("class"))?.split(/\s+/).includes("on");
        if (n0.hit) {
          ok(`${KK} 既に目当ての値＝押さない：画面の ${tg.optLabel} が選ばれている（aria-pressed）`, sel, `DB ${n0.v}・画面 ${sel ? "選ばれている" : "★選ばれていない"}`);
        } else if (sel) {
          ok(`${KK} 画面と DB が同じ向き（DB は目当てと違う・画面は ${tg.optLabel} が選ばれていない）`, false, `DB ${n0.v}・★画面は選ばれている`);
        } else if (DRY) {
          rec(`${KK} --dry＝押さない：目当てと違う（DB ${n0.v}）・画面に ${tg.optLabel} が在る（選ばれていない）＝本番は 1 回押す`);
        } else {
          ALREADY = false;
          const res = await it.act(g, st.id, st.name);
          await settle(g.p, 1500);
          pressed = true;
          ok(`${KK} ${it.label}＝画面から 1 回・200`, allOk(res, it.n), resText(res));
        }
        await snapAt(g.p, KK, `ws_${KK}_owner_w1280_prod`, it.shot(g.p), it.label);
      }, st.id);
      const n1 = await tg.now(st.id); const m1 = await md5Of(st.name);
      rec(`${KK} 後の値（DB）：${n1.v}／${st.name} の settings_json の md5：前 ${m0} → 後 ${m1}`);
      if (pressed) ok(`${KK} 押した後の DB が目当ての値`, n1.hit, n1.v);
      else if (n0.hit || DRY) ok(`${KK} 押していない＝DB の値と md5 が前と同じ`, n1.v === n0.v && m1 === m0, `値 ${n0.v} → ${n1.v}・md5 ${m0} → ${m1}`);
    });
  }
}

// ───────── 段 B：人の用意（メール無し・初期パスワードの窓は撮らない） ─────────
/** PIN＝鍵と名前から作る 4 桁（控えない・ログに出さない・段 E で同じ値を作り直す） */
const pinOf = (seed: string) => { const h = createHash("sha256").update(`${process.env.SUPABASE_SECRET_KEY ?? ""}|walk_store_1209|${seed}`).digest(); let s = ""; for (let i = 0; s.length < 4 && i < h.length; i++) { const d = h[i] % 10; if (!(s.length > 0 && Number(s[s.length - 1]) === d)) s += String(d); } return (s + "7385").slice(0, 4); };
async function namedIn(table: "casts" | "customers", name: string, sid: string): Promise<boolean> { return !!(await one<{ x: number }>(`select 1 x from public.${table} where store_id = $1 and name = $2`, [sid, name])); }
async function memOf(name: string): Promise<string | null> { return (await one<{ id: string }>("select m.id::text id from public.memberships m join public.users u on u.id = m.user_id join public.stores s on s.id = m.store_id where s.org_id = $1 and u.name = $2 and m.is_active order by m.created_at desc limit 1", [X.org, name]))?.id ?? null; }
async function makeStaff(K: string, st: StoreR, name: string, role: "staff" | "manager", pin: boolean): Promise<void> {
  if (await memOf(name)) { rec(`${K} 「${name}」は在る＝作らない`); return; }
  const N = { CREATE: `${K} スタッフの作成（POST /api/staff/create・メール無し）`, PIN: `${K} PIN（rpc set_staff_pin）` };
  const gate: Gate = { key: K, rules: [{ name: N.PIN, rpc: "set_staff_pin", when: (b) => !!b && typeof b.p_pin === "string" && isKey(b.p_membership_id) }],
    api: [{ name: N.CREATE, path: "/api/staff/create", when: (b) => !!b && b.storeId === st.id && b.name === name && b.role === role && nul(b.email) && nul(b.tel) && nul(b.lineId) && isKey(b.idemKey) }] };
  await withPage(gate, "owner", `${K} スタッフ「${name}」を作る（オーナー）`, async (g) => {
    const p = g.p; if (!(await go(p, "/staff", 3500))) return;
    if (!(await clickOk(p.locator("[data-staff-add]"), "「スタッフ追加」"))) { ok(`${K} 「スタッフ追加」がある`, false); return; }
    await waitUp(p, "[data-staff-register]");
    await clickOk(p.locator('[data-staff-login-card="password"]'), "ログインの方法「パスワード」");
    await p.locator('input[placeholder="例: 山田 太郎"]').first().fill(name);
    const sel = p.locator(`.nox-modal-card select:has(option[value="${st.id}"])`); if (await sel.count()) await sel.first().selectOption(st.id);
    if (role === "manager") { g.dlgArm = /店長は売上・給与・設定を操作できます/; await segPick(p, "役職", head("店長")); await p.waitForTimeout(500); g.dlgArm = null; }
    const em = p.locator('.nox-modal-card input[type="email"]'); if ((await em.count()) && (await em.first().inputValue()) !== "") { ok(`${K} メールの欄が空`, false); return; }
    if (pin) await p.locator("[data-staff-add-pin]").first().fill(pinOf(name)).catch(() => undefined); // PIN の字はログに出さない
    const names = pin ? [N.CREATE, N.PIN] : [N.CREATE];
    const res = await pressN(g, names, isApiU("/api/staff/create"), 1, null, () => p.locator("[data-staff-register]").first().click(), false);
    await p.waitForTimeout(2500);
    ok(`${K} スタッフ「${name}」（${role}）を作った（返りの本文は読まない・初期パスワードの窓は撮らない）`, allOk(res), resText(res));
    // ★12/10 12:10 相談役の答え 1：「閉じる」を押す間だけ、確かめの窓（閉じると、このパスワードは二度と表示できません）を見込みの窓として受ける（OK＝閉じる側）。窓がちょうど 1 回の時だけ OK（0 回・2 回は NG）。パスワードの値は読まない・書かない・撮らない
    if (DRY) { rec(`${K} --dry＝作成を止めたので初期パスワードの窓は出ない（閉じるの窓は本番だけ）`); return; }
    const PW_CLOSE_DLG = /閉じると、このパスワードは二度と表示できません/;
    const seen0 = g.dlgSeen.filter((m) => PW_CLOSE_DLG.test(m)).length + g.dlg.filter((m) => PW_CLOSE_DLG.test(m)).length;
    if (await p.locator("[data-staff-pw-close]").count()) { g.dlgArm = PW_CLOSE_DLG; await clickOk(p.locator("[data-staff-pw-close]"), "初期パスワードの窓の「閉じる」"); await p.waitForTimeout(1500); g.dlgArm = null; }
    const nDlg = g.dlgSeen.filter((m) => PW_CLOSE_DLG.test(m)).length + g.dlg.filter((m) => PW_CLOSE_DLG.test(m)).length - seen0;
    ok(`${K} 「閉じる」の確かめの窓がちょうど 1 回（閉じる側を選んだ）`, nDlg === 1, `${nDlg} 回`);
    ok(`${K} 初期パスワードの窓を閉じた`, (await p.locator("[data-staff-pw-close]").count()) === 0);
  }, st.id);
}
async function staffPerm(K: string, st: StoreR, name: string): Promise<void> {
  const mid = await memOf(name); if (!mid) { if (DRY) { rec(`${K} --dry＝「${name}」はまだ無い（本番の B1b で作る）＝この場面は本番だけ`); return; } ok(`${K} 「${name}」が在る`, false); return; }
  const cur = await one<{ r: boolean }>("select can_register r from public.memberships where id = $1", [mid]);
  if (cur?.r) { rec(`${K} 「${name}」は会計の許可が既にある`); return; }
  const N = `${K} 会計の許可 ON（rpc set_staff_perms）`;
  const gate: Gate = { key: K, rules: [{ name: N, rpc: "set_staff_perms", when: (b) => !!b && b.p_membership_id === mid && b.p_can_register === true && b.p_can_crm === false && b.p_can_close === false && b.p_can_reopen === false }] };
  await withPage(gate, "owner", `${K} 「${name}」に会計の許可（オーナー）`, async (g) => {
    const p = g.p; if (!(await go(p, "/staff", 3500))) return;
    const chip = p.locator(".nox-srow2", { hasText: name }).locator(".nox-perms button", { hasText: exact("会計") });
    const res = await pressN(g, [N], isRpc("set_staff_perms"), 1, null, () => chip.first().click());
    await settle(p, 1200);
    ok(`${K} 会計の許可を ON＝set_staff_perms 1 回`, allOk(res), resText(res));
  }, st.id);
}
async function makeCast(K: string, st: StoreR, name: string): Promise<void> {
  if (await namedIn("casts", name, st.id)) { rec(`${K} 「${name}」は在る＝作らない`); return; }
  const N = { C: `${K} キャストの登録（rpc cast_create）`, P: `${K} 本入店日（rpc set_cast_profile）` };
  const gate: Gate = { key: K, rules: [{ name: N.C, rpc: "cast_create", when: (b) => !!b && b.p_store_id === st.id && b.p_name === name && b.p_birthday === CAST_BIRTHDAY && nul(b.p_real_name) },
    { name: N.P, rpc: "set_cast_profile", when: (b) => !!b && b.p_name === name && isKey(b.p_cast_id) }] };
  await withPage(gate, "owner", `${K} キャスト「${name}」を作る（${st.name}・オーナー）`, async (g) => {
    const p = g.p; if (!(await go(p, "/casts", 3500))) return;
    if (!(await clickOk(p.locator('[data-add-bar="cast-add"] button'), "「＋ キャスト登録」"))) return;
    await waitUp(p, ".nox-modal-card .nox-field2");
    const sel = p.locator(`.nox-modal-card select:has(option[value="${st.id}"])`); if (await sel.count()) await sel.first().selectOption(st.id);
    await p.locator('.nox-modal-card .nox-field:has(.lab:has-text("源氏名")) input').first().fill(name);
    if (!(await pickDate(p, ".nox-modal-card", "生年月日", CAST_BIRTHDAY))) { ok(`${K} 生年月日を入れた`, false); return; }
    const res = await pressN(g, [N.C, N.P], isRpc("cast_create"), 1, null, () => p.locator(".nox-modal-card button", { hasText: exact("登録する") }).first().click());
    await settle(p, 2000);
    ok(`${K} キャスト「${name}」を作った（cast_create 1 回・メールもログインも作らない）`, allOk(res) && (DRY || (await namedIn("casts", name, st.id))), resText(res)); // ★12/10：--dry は作らない＝DB の行を見ない
    await closeModal(p, ".nox-modal-card .nox-field2");
  }, st.id);
}
async function makeCustomer(K: string, st: StoreR): Promise<void> {
  if (await namedIn("customers", NAME.cust, st.id)) { rec(`${K} 「${NAME.cust}」は在る＝作らない`); return; }
  const N = `${K} 顧客の登録（rpc customer_register）`;
  const gate: Gate = { key: K, rules: [{ name: N, rpc: "customer_register", when: (b) => !!b && b.p_store_id === st.id && b.p_name === NAME.cust && nul(b.p_tel) && nul(b.p_birthday) }] };
  await withPage(gate, "owner", `${K} 顧客「${NAME.cust}」を作る（オーナー）`, async (g) => {
    const p = g.p; if (!(await go(p, "/customers", 3500))) return;
    if (!(await clickOk(p.locator('[data-add-bar="customer-add"] button'), "「＋ 顧客登録」"))) return;
    await waitUp(p, ".nox-formmodal-foot");
    const sel = p.locator(`.nox-modal-card select:has(option[value="${st.id}"])`); if (await sel.count()) await sel.first().selectOption(st.id);
    await p.locator('.nox-modal-card div:has(> label:text-is("名前（必須）")) input').first().fill(NAME.cust);
    const res = await pressN(g, [N], isRpc("customer_register"), 1, null, () => p.locator(".nox-formmodal-foot button", { hasText: exact("登録する") }).first().click());
    await settle(p, 1500);
    ok(`${K} 顧客「${NAME.cust}」を作った（customer_register 1 回）`, allOk(res), resText(res));
  }, st.id);
}
async function makeDevice(K: string, st: StoreR): Promise<void> {
  if (await one("select 1 x from public.kiosk_devices where store_id = $1 and is_active", [st.id])) { rec(`${K} ${st.name} に有効な端末が在る＝作らない（店に 1 台）`); return; }
  const N = `${K} 端末の発行（POST /api/kiosk/provision）`;
  const gate: Gate = { key: K, rules: [], api: [{ name: N, path: "/api/kiosk/provision", when: (b) => !!b && b.action === "provision" && b.storeId === st.id && b.label === NAME.device && isKey(b.idemKey) }] };
  await withPage(gate, "owner", `${K} 端末を発行（${st.name}・オーナー）`, async (g) => {
    const p = g.p; if (!(await go(p, "/master/system", 4000))) return;
    const sec = p.locator("section", { has: p.locator("button", { hasText: exact("アカウントを発行") }) }).last();
    const sel = sec.locator(`select:has(option[value="${st.id}"])`); if (await sel.count()) { await sel.first().selectOption(st.id); await p.waitForTimeout(500); }
    await sec.locator('input[placeholder="例: 入口タブレット"]').first().fill(NAME.device);
    const res = await pressN(g, [N], isApiU("/api/kiosk/provision"), 1, null, () => sec.locator("button", { hasText: exact("アカウントを発行") }).first().click(), false);
    await p.waitForTimeout(2000);
    ok(`${K} 端末を発行した（返りの本文は読まない・ID とパスワードの窓は撮らない）`, allOk(res), resText(res));
    // ★12/10 12:10 相談役の答え 1 と同じ形（kiosk-device-panel.tsx:217 にも同じ確かめの窓がある）：「閉じる」を押す間だけ受ける・ちょうど 1 回の時だけ OK・ID とパスワードは読まない・書かない・撮らない
    if (DRY) { rec(`${K} --dry＝発行を止めたので発行の窓は出ない（閉じるの窓は本番だけ）`); return; }
    const PW_CLOSE_DLG_K = /閉じると、このパスワードは二度と表示できません/;
    const k0 = g.dlgSeen.filter((m) => PW_CLOSE_DLG_K.test(m)).length + g.dlg.filter((m) => PW_CLOSE_DLG_K.test(m)).length;
    if (await p.locator("[data-kiosk-issued-close]").count()) { g.dlgArm = PW_CLOSE_DLG_K; await clickOk(p.locator("[data-kiosk-issued-close]"), "発行の窓の「閉じる」"); await p.waitForTimeout(1500); g.dlgArm = null; }
    const kN = g.dlgSeen.filter((m) => PW_CLOSE_DLG_K.test(m)).length + g.dlg.filter((m) => PW_CLOSE_DLG_K.test(m)).length - k0;
    ok(`${K} 「閉じる」の確かめの窓がちょうど 1 回（閉じる側を選んだ）`, kN === 1, `${kN} 回`);
    ok(`${K} 発行の窓を閉じた`, (await p.locator("[data-kiosk-issued-close]").count()) === 0);
  }, st.id);
}

// ───────── レジ（段 C3・E の外税） ─────────
const REG = {
  FLOOR_TILE: ".nox-seatgrid.floor button.nox-seat", VIEW: ".nox-checkview", HEAD_SEAT: ".nox-backbar .t", TABS: ".nox-dtabs button", MODAL: ".nox-modal-card",
  OPEN_MODAL: "[data-open-seat-modal]", OPEN_BTN: "[data-open-seat]", PLUS: '[data-open-seat-modal] button[aria-label="人数を増やす"]',
  PAY_SUBMIT: "[data-pay-submit]", PAY_NEXT: "[data-pay-next]", PAY_SEG: '[data-pay-step="1"] .nox-seg button', FOLD: 'details[data-fold="pay-custom"]',
  LEAVE_OPEN: "[data-leave-open]", LEAVE_MODAL: "[data-leave-modal]", LEAVE_SHARE: "[data-leave-share]", END_OPEN: "[data-end-open]", END_MODAL: "[data-end-modal]", END_SAVE: "[data-end-save]",
  BANNER: "[data-overstay-banner]",
};
const WN = (K: string) => ({ OPEN: `${K} 開卓（rpc check_open）`, LINE: `${K} 料金の行（rpc check_add_line）`, SHARE: `${K} 途中で帰る（rpc check_leave_share）`, END: `${K} 先払い（rpc check_set_end_at）`,
  OVSET: `${K} 帰りました（rpc check_overstay_settle）`, VOID: `${K} 伝票取消（rpc check_void）`, APPLY: `${K} 時間料金の反映（rpc check_time_charge_apply）` });
const inChks = (g: PG, id: unknown) => typeof id === "string" && ((g.bag.chks as string[] | undefined) ?? []).includes(id);
function regRules(K: string): WriteRule[] {
  const N = WN(K);
  return [
    { name: N.OPEN, rpc: "check_open", when: (b, g) => !!b && b.p_seat_id === g.bag.seat && b.p_people === g.bag.people },
    { name: N.LINE, rpc: "check_add_line", when: (b, g) => !!b && inChks(g, b.p_check_id) && nul(b.p_product_id) },
    { name: N.SHARE, rpc: "check_leave_share", when: (b, g) => !!b && inChks(g, b.p_check_id) && typeof b.p_group === "string" && /^[B-F]$/.test(b.p_group) && b.p_n === 1 && typeof b.p_left_at === "string" && isKey(b.p_idem_key) },
    { name: N.END, rpc: "check_set_end_at", when: (b, g) => !!b && inChks(g, b.p_check_id) && typeof b.p_end_at === "string" && isKey(b.p_idem_key) },
    { name: N.OVSET, rpc: "check_overstay_settle", when: (b, g) => !!b && inChks(g, b.p_check_id) && nul(b.p_leave_id) },
    { name: N.VOID, rpc: "check_void", when: (b, g) => !!b && inChks(g, b.p_check_id) && typeof b.p_reason === "string" && b.p_reason.startsWith(PREFIX) },
    { name: N.APPLY, rpc: "check_time_charge_apply", noArm: true, when: (b, g) => !!b && inChks(g, b.p_check_id) },
  ];
}
const chkRow = async (chk: string) => (await one<{ status: string; people: number; started_at: string; end_at: string | null; set_min: number }>("select status, people, started_at::text as started_at, end_at::text as end_at, set_min from public.checks where id = $1", [chk]))!;
const linesIn = async (chk: string, grp: string) => (await one<{ n: number }>("select count(*)::int n from public.check_lines where check_id = $1 and coalesce(pay_group, 'A') = $2", [chk, grp]))?.n ?? -1;
async function freeSeat(sid: string): Promise<{ id: string; name: string } | null> {
  return (await one<{ id: string; name: string }>(`select s.id::text id, s.name from public.seats s where s.store_id = $1 and s.is_active and coalesce(s.kind, '卓') <> 'VIP'
      and not exists (select 1 from public.checks c where c.seat_id = s.id and c.status = 'open')
      and not exists (select 1 from public.check_seats cs join public.checks c on c.id = cs.check_id where cs.seat_id = s.id and c.status = 'open') order by s.sort_order, s.name limit 1`, [sid])) ?? null;
}
async function preReg(sid: string, needMin: number): Promise<string | null> {
  if (!(await one<{ w: boolean }>("select public.billing_writable_of($1::uuid) w", [X.org]))!.w) return "課金の止め＝レジに書けない";
  const closed = (await one<{ c: boolean }>(`select coalesce((select sd.kind = 'closed' from public.store_special_days sd where sd.store_id = $1 and sd.day = public.biz_date_of($1, now())),
      (select bh.is_closed from public.store_business_hours bh where bh.store_id = $1 and bh.dow = extract(dow from public.biz_date_of($1, now()))::int), false) c`, [sid]))?.c;
  if (closed) return "今日の営業日は休みの日＝開卓できない（定休日を変えない＝別の日に流す）";
  const now = jstMin(); if (now >= 23 * 60 - needMin || now < 3 * 60) return `${23 * 60 - needMin >= 0 ? "23 時の手前" : ""}〜03:00＝時刻の欄が日を跨ぐ＝流さない`;
  if (!(await freeSeat(sid))) return "空いた卓が無い（席は作らない）";
  return null;
}
async function regOpen(p: Page, seat: string): Promise<boolean> {
  await go(p, "/register", 4500);
  const t = p.locator(REG.FLOOR_TILE, { has: p.locator(".nm", { hasText: exact(seat) }) }).first();
  await t.waitFor({ state: "visible", timeout: 30000 }).catch(() => undefined);
  if (!(await t.count())) return false;
  await t.scrollIntoViewIfNeeded().catch(() => undefined); await t.click().catch(() => undefined);
  await p.locator(REG.VIEW).first().waitFor({ state: "visible", timeout: 20000 }).catch(() => undefined); await settle(p, 1200);
  return (await p.locator(REG.VIEW).count()) > 0 && (await txtOf(p.locator(REG.HEAD_SEAT))) === seat;
}
async function openCheckUi(K: string, g: PG, sid: string, seat: { id: string; name: string }, people: number): Promise<string> {
  const p = g.p; g.bag.seat = seat.id; g.bag.people = people;
  await go(p, "/register", 4500);
  const t = p.locator(REG.FLOOR_TILE, { has: p.locator(".nm", { hasText: exact(seat.name) }) }).first();
  await t.waitFor({ state: "visible", timeout: 30000 }).catch(() => undefined);
  if (!(await clickOk(t, `卓「${seat.name}」`))) { ok(`${K} 卓がフロアにある`, false); return ""; }
  await p.locator(REG.OPEN_MODAL).first().waitFor({ state: "visible", timeout: 15000 }).catch(() => undefined);
  for (let i = 1; i < people; i++) { await clickOk(p.locator(REG.PLUS), "人数の ＋"); await p.waitForTimeout(200); }
  const res = await pressN(g, [WN(K).OPEN], isRpc("check_open"), 1, null, () => p.locator(REG.OPEN_BTN).first().click());
  await settle(p, 2000);
  // ★12/10 12:20：--dry は check_open を止める＝伝票の行が無い＝この先（途中で帰る・先払い・取消）は本番だけ
  if (DRY) { ok(`${K} 開卓の押す所まで（--dry で止めた）`, allOk(res), resText(res)); rec(`${K} --dry＝開卓を止めた＝この先は本番だけ`); return ""; }
  const row = await one<{ id: string }>("select id::text id from public.checks where seat_id = $1 and store_id = $2 and status = 'open' order by started_at desc limit 1", [seat.id, sid]);
  if (row) g.bag.chks = uniq([...((g.bag.chks as string[] | undefined) ?? []), row.id]);
  ok(`${K} 開卓（画面）＝check_open 1 回・${people} 名`, allOk(res) && !!row, resText(res));
  return row?.id ?? "";
}
async function openPayWindow(p: Page, seat: string, grp: string): Promise<boolean> {
  if (await p.locator(REG.PAY_SUBMIT).count()) return true;
  if (!(await regOpen(p, seat))) return false;
  await clickOk(p.locator(REG.TABS, { hasText: "会計" }), "タブ「会計」"); await settle(p, 1000);
  const seg = p.locator(REG.PAY_SEG, { hasText: exact(`会計${grp}`) }); if (await seg.count()) { await clickOk(seg, `「会計${grp}」`); await p.waitForTimeout(400); }
  if (!(await clickOk(p.locator(REG.PAY_NEXT), "「入金へ進む」"))) return false;
  return waitUp(p, REG.PAY_SUBMIT);
}
type PayWin = { title: string; rows: { key: string; text: string }[]; bdSum: number | null; methods: string[] };
const payWinOf = (p: Page) => p.evaluate(`(() => { var card = (document.querySelector('[data-pay-submit]') || document.body).closest('.nox-modal-card'); if (!card) return null;
  var h = card.querySelector('h3'); var bd = card.querySelector('[data-pay-breakdown="1"]');
  var rows = Array.prototype.slice.call(card.querySelectorAll('[data-pay-bd]')).map(function (r) { return { key: r.getAttribute('data-pay-bd'), text: (r.textContent || "").replace(/\\s+/g, " ").trim() }; });
  var known = ["現金", "カード", "売掛", "電子マネー", "QR 決済", "その他"];
  var methods = Array.prototype.slice.call(card.querySelectorAll('button')).map(function (b) { return (b.textContent || "").trim(); }).filter(function (x) { return known.indexOf(x) >= 0; });
  return { title: h ? (h.textContent || "").trim() : "", rows: rows, bdSum: bd && bd.getAttribute('data-pay-bd-sum') != null ? Number(bd.getAttribute('data-pay-bd-sum')) : null, methods: methods }; })()`).catch(() => null) as Promise<PayWin | null>;
async function uiVoid(K: string, g: PG, seat: string, chk: string): Promise<boolean> {
  const p = g.p;
  if ((await chkRow(chk)).status !== "open") { rec(`${K} 伝票は開いていない＝取消しない`); return true; }
  await regOpen(p, seat);
  await clickOk(p.locator(".nox-checkview button", { hasText: exact("伝票取消") }), "「伝票取消」"); await p.waitForTimeout(500);
  const md = p.locator(REG.MODAL, { has: p.locator("h3", { hasText: "伝票を取消します" }) }).first();
  await md.locator("input").first().fill(`${PREFIX} 材料の後始末`).catch(() => undefined);
  const res = await pressN(g, [WN(K).VOID], isRpc("check_void"), 1, null, () => md.locator("button", { hasText: exact("取消する") }).first().click());
  await settle(p, 2000);
  const st = (await chkRow(chk)).status;
  ok(`${K} 後始末：伝票取消（画面）＝check_void 1 回・伝票は void（消さない）`, allOk(res) && st === "void", `${resText(res)}・${st}`);
  return st === "void";
}

// ═════════════════════════════ 段 A ═════════════════════════════
async function stageA(): Promise<void> {
  const s1 = X.s1;
  setFence({ stage: "A", S: s1.id, allow: [s1.id] });
  // ★12/10 決め 1：事前の判定（読みだけ）は --dry でも本番と同じに通す＝--dry が通れば本番もここは通る
  const d0 = await readIRoHa("A1 事前確認");
  if (!(await pre31())) { ok("A1 3-1 の確かめが全部通る", false); return; }
  const dn = await doneOf();
  if (FROM_A5) {
    // ★12/10 11:30 相談役の答え 3：--from=A5 の時だけ setup_done true を受ける（A3 は 09:03 の 4 回目で済んだ）。ほかの事前の判定は同じに通す
    ok(`A1 --from=A5：${s1.name} の setup_done が true（A3 は済み）`, isDone(dn, s1.name), dn.map((x) => `${x.name} ${x.setup_done ?? "なし"}`).join("／"));
    if (!isDone(dn, s1.name)) return;
  } else
  if (isDone(dn, s1.name)) { ok(`A1 ${s1.name} の初期設定はまだ（setup_done true なら段 A は済み＝段 B へ）`, false); return; }
  if (isDone(dn, X.s2.name)) { ok(`A1 ${X.s2.name} の setup_done が true でない`, false); return; }
  if (d0.some((x) => x.name === X.s2.name)) { ok(`A1 ${X.s2.name} の下書きの行が無い（行が出たら止めて相談役に問う）`, false); return; }
  if (FROM_A5) {
    L(`A1 md5（前）：${md5Text(await md5Rows())}`);
    L("A3・A4 は流さない（--from=A5）");
    setFence({ stage: "B", S: s1.id, allow: [s1.id] }); // A3 の完了の後と同じ柵
    await setStore("A5", s1, ["ar", "dohan", "half", "basis", "reopen"]);
    await partA6(s1);
    return;
  }
  if (DRY) { await dryChecks(s1, X.s2); return; }
  L(`A1 md5（前）：${md5Text(await md5Rows())}`);
  const dow = HALF_S1 ? null : (new Date(Date.now() + 9 * 3600_000).getUTCDay() + 3) % 7; // ★12/10：半分残った店の 2 回目は 12/9 に入れた定休日（下書きのまま）を触らない＝入れる値を変えない／定休 1 曜日＝今日から 3 日後の曜日（段 C を流す日と重ならないように選ぶ＝README）
  await part("A3", `${s1.name} の初期設定（/setup?store=<S>・STEP ごとの写し）`, async () => {
    const okW = await wizard("A3", s1, { holidayDow: dow, timeMode: "自動", tax: "税込", roundUnit: null, roundMode: null, slide: "売上スライド", punch: head("店の端末（キオスク）だけ"), castReg: "会計まで", okuri: "送りなし" });
    if (!okW) return;
  });
  if (NG > 0 || FATAL) return;
  setFence({ stage: "B", S: s1.id, allow: [s1.id] }); // 完了画面を撮った後・次の文書の前に替える
  await part("A4", "お試しの帯が出ていない（最初のオーナーの画面）", async () => {
    await withPage({ key: "A4", rules: [] }, "owner", "A4 最初のオーナーの画面（/dashboard）", async (g) => {
      if (!(await go(g.p, "/dashboard", 4000))) { ok("A4 /dashboard を開けた（初期設定へ送られない）", false, urlNow(g.p)); return; }
      const tr = await g.p.locator("[data-trial-reminder]").count();
      const bb = await g.p.locator('.nox-alert[role="status"]:not([data-trial-reminder]):has(a[href="/billing"])').count();
      ok("A4 お試しの帯（data-trial-reminder）が 0 個・失効の帯（BillingBanner）も無い", tr === 0 && bb === 0, `お試しの帯 ${tr}・失効の帯 ${bb}`);
      await snap(g.p, "A4", "ws_A4_first_owner_dashboard_w1280_prod", "view");
    }, s1.id);
  });
  await setStore("A5", s1, ["ar", "dohan", "half", "basis", "reopen"]);
  rec("A5 ウィザードで入れた物＝打刻する（店の端末）・延長自動・内税・売上スライド（12/10 相談役：ポイントスライドは初期設定の直しが本番に出た後に、まっさらな店で確かめる）・定休 1 曜日・キャストのレジ使用「会計まで」。台本で入れない物（README 4 節）＝カード手数料（新しい店の既定 10%）・席種 4・サ料の値");
  await partA6(s1);
}
async function partA6(s1: StoreR): Promise<void> {
  await part("A6", "基準の md5（サンプル店）", async () => {
    const rs = await md5Rows(); L(`A6 基準の md5：${md5Text(rs)}`);
    if (DRY) { L("  （--dry＝base_md5.json に書かない）"); return; }
    const prev = (() => { try { return JSON.parse(fs.readFileSync(F_MD5, "utf8")) as Record<string, string>; } catch { return {}; } })();
    fs.writeFileSync(F_MD5, JSON.stringify({ ...prev, [s1.name]: rs.find((r) => r.name === s1.name)?.m ?? "", at_A6: jst() }, null, 2) + "\n");
  });
}

// ═════════════════════════════ 段 B ═════════════════════════════
async function stageB(): Promise<void> {
  const s1 = X.s1;
  const dn = await doneOf();
  if (!isDone(dn, s1.name) || isDone(dn, X.s2.name)) { ok(`B の前：${s1.name} は済み・${X.s2.name} は前`, false, dn.map((x) => `${x.name} ${x.setup_done ?? "なし"}`).join("・")); return; }
  setFence({ stage: "B", S: s1.id, allow: [s1.id] });
  // ★12/10 12:10 相談役の答え 2：B1a の前に、サンプル店の店長の役の人（在籍）が 1 人だけか読む（2 人以上なら止まる・0 人なら B1a で作る）
  const mgrs = await one<{ n: number }>("select count(*)::int n from public.memberships where store_id = $1 and role = 'manager' and is_active", [s1.id]);
  ok(`B の前：${s1.name} の店長の役の人（在籍）が 1 人以下（12:01 の B1a で 1 人作った）`, (mgrs?.n ?? 0) <= 1, `${mgrs?.n ?? 0} 人`);
  await part("B1a", "店長（兼務は付けない）", () => makeStaff("B1a", s1, NAME.mgr, "manager", false));
  await part("B1b", "会計の許可ありのスタッフ（スタッフ X・PIN 無し＝12/10 11:50 相談役の答え 3）", () => makeStaff("B1b", s1, NAME.staffReg, "staff", false));
  await part("B1c", "会計の許可なしのスタッフ", () => makeStaff("B1c", s1, NAME.staffNoReg, "staff", false));
  await part("B1d", "スタッフ X に会計の許可", () => staffPerm("B1d", s1, NAME.staffReg));
  // ★12/10 12:20 相談役の答え 2：キャスト A の前に、サンプル店のキャストが 1 人以下か読む（2 人以上なら止まる・12:12 の B1e で 1 人作った）
  const casts = await one<{ n: number }>("select count(*)::int n from public.casts where store_id = $1", [s1.id]);
  ok(`B の前：${s1.name} のキャストが 1 人以下（12:12 の B1e で 1 人作った）`, (casts?.n ?? 0) <= 1, `${casts?.n ?? 0} 人`);
  for (const [k, n] of [["B1e", NAME.castA], ["B1f", NAME.castB], ["B1g", NAME.castC]] as const) await part(k, `キャスト「${n}」`, () => makeCast(k, s1, n));
  await part("B1h", "顧客 A", () => makeCustomer("B1h", s1));
  await part("B1i", "端末 1 台（サンプル店）", () => makeDevice("B1i", s1));
  rec(`B キャスト D（${X.s2.name}）は段 B では作らない（柵が 2 号店への書込を止める）＝段 E の E1 で作る`);
  await loadPeople();
}

// ═════════════════════════════ 段 C ═════════════════════════════
async function stageC(): Promise<void> {
  const s1 = X.s1;
  setFence({ stage: "B", S: s1.id, allow: [s1.id] });
  // C1 e3back
  await part("C1", "e3back：待遇 › 歩合・バックの「延長 1 回ごとのバック」・料金ルールの帯の「編集」の割合の欄（読むだけ）", async () => {
    await withPage({ key: "C1", rules: [] }, "owner", "C1 待遇（オーナー）", async (g) => {
      const p = g.p; if (!(await go(p, "/master/cast-comp/plan?tab=slides", 5000))) return; // ★12/10 12:20：欄は「スライド・ポイント」の節（plan-editor.tsx:580・631）＝tab=backs では display none（見込みの誤り・決まり a）
      const box = p.locator("[data-plan-ext-back]").first();
      if (!(await box.count())) { ok("C1 欄「延長 1 回ごとのバック」（data-plan-ext-back）がある", false, urlNow(p)); return; }
      const t = await txtOf(box); const ins = await box.locator("input").count();
      ok("C1 延長 1 回ごとのバック：「空＝指名バックと同額」・欄 2 つ（保存しない）", t.includes("延長 1 回ごとのバック") && t.includes("空＝指名バックと同額") && ins === 2, `${t.slice(0, 100)}・欄 ${ins}`);
      await snapAt(p, "C1", "ws_C1_plan_ext_back_owner_w1280_prod", box, "延長 1 回ごとのバックの欄");
    }, s1.id);
    await withPage({ key: "C1", rules: [] }, "owner", "C1 料金ルール（オーナー）", async (g) => {
      const p = g.p; if (!(await go(p, "/master/pricing?tab=rules", 5000))) return;
      let ed = p.locator('tr:has(td[data-label="延長料金"]) td.col-act button', { hasText: exact("編集") });
      if (!(await ed.count())) ed = p.locator("button", { hasText: exact("編集") });
      if (!(await clickOk(ed, "帯の「編集」"))) { ok("C1 料金ルールの帯の「編集」がある", false); return; }
      await p.waitForTimeout(800);
      const sel = p.locator("select[data-ext-pct]").first();
      if (!(await sel.count())) { ok("C1 窓に割合の欄（data-ext-pct）がある", false); return; }
      const opts = await sel.evaluate((s) => Array.from((s as HTMLSelectElement).options).map((o) => o.textContent ?? "")).catch(() => [] as string[]);
      seen("C1", "割合の欄の選択肢", opts);
      ok("C1 窓の割合の欄：6 つ（今の値のまま・…・延長指名料なし・バックなし）", opts.length === 6 && opts[0].startsWith("今の値のまま") && opts.some((o) => o.includes("延長指名料なし・バックなし")), opts.join("／"));
      await snapAt(p, "C1", "ws_C1_pricing_ext_pct_owner_w1280_prod", sel, "割合の欄");
      ok("C1 料金の窓を閉じた（保存しない）", await closeModal(p, "select[data-ext-pct]"));
    }, s1.id);
  });
  rec(`C2 入金の窓の端数調整の行（397）＝${s1.name} は内税＝外税で丸めのある形は作れない＝段 E の E2 で ${X.s2.name} で撮る`);
  // C3 途中で帰る窓の題・卓の全員の帯
  await part("C3", `途中で帰る方の入金の窓の題（「入金（会計B）」は B に行がある時）・時刻を過ぎた帯（卓の全員）`, async () => {
    const why = await preReg(s1.id, 10); if (why) { rec(`C3 流さない：${why}（見えない＝README の 3 節）`); return; }
    const seat = (await freeSeat(s1.id))!;
    await withPage({ key: "C3", rules: regRules("C3") }, "owner", `C3 レジ（${s1.name}・卓「${seat.name}」・オーナー）`, async (g) => {
      const p = g.p; const N = WN("C3");
      const chk = await openCheckUi("C3", g, s1.id, seat, 2); if (!chk) return;
      try {
        await part("C3", `途中で帰る 1 名 →「${LEAVE_SHARE_LABEL}」→ 会計 B の入金の窓（押さない）`, async () => {
          const ck = await chkRow(chk); const fut = jstHm(new Date(ck.started_at).getTime() + Math.max(ck.set_min, 30) * 60_000);
          await regOpen(p, seat.name);
          if (!(await clickOk(p.locator(REG.LEAVE_OPEN), "「途中で帰る」"))) { ok("C3 入口「途中で帰る」がある（2 名）", false); return; }
          await waitUp(p, REG.LEAVE_MODAL); await typeTime(p, REG.LEAVE_MODAL, fut);
          const res = await pressN(g, [N.SHARE], isRpc("check_leave_share"), 1, null, () => p.locator(REG.LEAVE_SHARE).first().click());
          await settle(p, 2000);
          const lv = await one<{ g: string | null }>("select pay_group g from public.check_leaves where check_id = $1 order by created_at desc limit 1", [chk]);
          ok(`C3 「${LEAVE_SHARE_LABEL}」＝check_leave_share 1 回・記録 1 行`, allOk(res) && !!lv, resText(res));
          const grp = lv?.g ?? "B";
          if (!(await p.locator(REG.PAY_SUBMIT).count()) && !(await openPayWindow(p, seat.name, grp))) { ok(`C3 会計 ${grp} の入金の窓が開いた`, false); return; }
          const w = await payWinOf(p); const nB = await linesIn(chk, grp);
          const want = nB > 0 ? `入金（会計${grp}）` : "入金";
          seen("C3", "途中で帰る方の窓", { w, nB, want });
          ok(`C3 途中で帰る方の窓の題＝「${want}」（会計 ${grp} の明細の行 ${nB} 行）`, !!w && w.title === want, `題「${w?.title ?? ""}」`);
          await snapAt(p, "C3", "ws_C3_leave_window_owner_w1280_prod", p.locator(`${REG.MODAL}:has(${REG.PAY_SUBMIT})`), "途中で帰る方の入金の窓");
          ok("C3 入金の窓を閉じた（入金しない）", await closeModal(p, REG.PAY_SUBMIT));
        });
        await part("C3", "先払いの時刻（今＋3 分）→ 時刻を過ぎるまで待つ → 卓の全員の帯", async () => {
          await regOpen(p, seat.name);
          if (!(await clickOk(p.locator(REG.END_OPEN), "「先払い」"))) { ok("C3 「先払い」がある（会計 A に入金の前）", false); return; }
          await waitUp(p, REG.END_MODAL);
          const endMs = Date.now() + 3 * 60_000; const hm = jstHm(endMs);
          await typeTime(p, REG.END_MODAL, hm);
          const res = await pressN(g, [N.END], isRpc("check_set_end_at"), 1, null, () => p.locator(REG.END_SAVE).first().click());
          await settle(p, 1500);
          ok(`C3 先払いの時刻 ${hm}＝check_set_end_at 1 回`, allOk(res), resText(res));
          const endAt = (await chkRow(chk)).end_at; if (!endAt) return;
          const until = new Date(endAt).getTime() + 25_000;
          L(`  C3 時刻を過ぎるまで待つ（時刻はずらさない・約 ${Math.round((until - Date.now()) / 1000)} 秒）`);
          while (Date.now() < until && !midStop()) await p.waitForTimeout(5000);
          await regOpen(p, seat.name);
          const row = p.locator(`${REG.BANNER} [data-overstay-left="table"]`);
          const bt = await txtOf(p.locator(REG.BANNER));
          ok(`C3 卓の全員の帯（「${overstayBannerOf(jstHm(new Date(endAt).getTime()))}」・「${OVERSTAY_LEFT}」）が出た`, (await row.count()) === 1 && bt.includes(overstayBannerOf(jstHm(new Date(endAt).getTime()))), bt.slice(0, 120));
          await snapAt(p, "C3", "ws_C3_overstay_table_band_owner_w1280_prod", p.locator(REG.BANNER), "卓の全員の帯");
        });
      } finally {
        if (!(await uiVoid("C3", g, seat.name, chk))) {
          const r2 = await pressN(g, [N.OVSET], isRpc("check_overstay_settle"), 1, null, () => p.locator(`${REG.BANNER} [data-overstay-left="table"]`).first().click());
          rec(`C3 後始末：帯に答えてから取消し直す（${resText(r2)}）`); await uiVoid("C3", g, seat.name, chk);
        }
      }
    }, s1.id);
  });
  // C4 s270・s35・s108・s9（walk_e17 の形・店はサンプル店・行が無い時は「見えない」と記録）
  await part("C4a", "s270：ノルマ設定の行が無い店の norm_on（保存は控えて止める）", async () => {
    if (await one("select 1 x from public.penalty_config where store_id = $1", [s1.id])) { rec(`C4a ${s1.name} にペナルティの行がある（初期設定が作った）＝行の無い店の既定は見えない（ほかの会社へは行かない）`); return; }
    await withPage({ key: "C4a", rules: [], capture: ["set_penalty_config"] }, "owner", "C4a 控除・ペナルティ（オーナー）", async (g) => {
      const p = g.p; if (!(await go(p, "/master/cast-comp/deduction", 4500))) return;
      const panel = p.locator("[data-penalty-detect-panel]");
      if (!(await panel.count())) { ok("C4a 「遅刻・当欠の検知」の欄がある", false, urlNow(p)); return; }
      ok("C4a 行の無い店＝「未設定（既定値・保存で作成）」", (await txtOf(panel)).includes("未設定（既定値・保存で作成）"));
      await snapAt(p, "C4a", "ws_C4a_penalty_unset_owner_w1280_prod", panel, "遅刻・当欠の検知の欄");
      await clickOk(panel.locator("button", { hasText: exact("保存") }), "「保存」（控えて止める）"); await p.waitForTimeout(1500);
      const b = (g.cap.set_penalty_config ?? [])[0] ?? null;
      ok("C4a 送る値の p_norm_on は false・本番に届いていない", !!b && b.p_norm_on === false && b.p_store_id === s1.id, b ? `p_norm_on ${String(b.p_norm_on)}` : "★控えが無い");
    }, s1.id);
  });
  const staffMids = async () => (await q<{ mid: string }>("select m.id::text mid from public.memberships m where m.store_id = $1 and m.role = 'staff' and m.is_active order by m.created_at", [s1.id])).map((r) => r.mid);
  await part("C4b", "s35：スタッフの日の修正の窓の休憩の直し（開くだけ）", async () => {
    await withPage({ key: "C4b", rules: [] }, "mgr", "C4b 給与 › 勤怠（スタッフ）（店長）", async (g) => {
      const p = g.p; if (!(await go(p, "/payroll?tab=attendance&who=staff", 4000))) return;
      let btn = p.locator("[data-staff-daily] [data-kintai-break-edit]");
      for (const mid of await staffMids()) { if (await btn.count()) break; await go(p, `/payroll?tab=attendance&who=staff&mem=${mid}`, 3500); btn = p.locator("[data-staff-daily] [data-kintai-break-edit]"); }
      if (!(await btn.count())) { rec("C4b 出勤の打刻がある日が無い（作ったばかりの人）＝休憩の直しは見えない"); return; }
      const day = (await btn.first().getAttribute("data-kintai-break-edit")) ?? "";
      await clickOk(btn, "「休憩を直す」"); await p.waitForTimeout(900);
      const ed = p.locator(`[data-staff-break-edit="${day}"]`);
      ok("C4b 日の修正の窓に休憩の直し（data-staff-break-edit）が出る", (await ed.count()) === 1);
      await snapAt(p, "C4b", "ws_C4b_staff_break_edit_mgr_w1280_prod", ed, "休憩の直しの欄");
      await closeModal(p, "[data-staff-day-edit]");
    }, s1.id);
  });
  await part("C4c", "s108：スタッフ勤怠の「確定を解除」の確かめの窓（断る）", async () => {
    await withPage({ key: "C4c", rules: [] }, "mgr", "C4c 給与 › 勤怠（スタッフ）（店長）", async (g) => {
      const p = g.p; if (!(await go(p, "/payroll?tab=attendance&who=staff", 4000))) return;
      let btn = p.locator("[data-staff-att-unlock]");
      outer: for (const mid of ["", ...(await staffMids())]) {
        if (mid) await go(p, `/payroll?tab=attendance&who=staff&mem=${mid}`, 3500);
        for (let i = 0; i < 4; i++) { btn = p.locator("[data-staff-att-unlock]"); if (await btn.count()) break outer; await clickOk(p.locator('button[aria-label="前の月"]'), "「前の月」"); await settle(p, 1200); }
      }
      if (!(await btn.count())) { rec("C4c 確定済みの月が 4 か月の内に無い＝窓は見えない"); return; }
      g.dlgOk = /のスタッフ勤怠の確定を解除しますか/; const n0 = g.dlgSeen.length;
      await btn.first().click().catch(() => undefined); await p.waitForTimeout(1200); g.dlgOk = null;
      seen("C4c", "確定を解除の確かめの窓", g.dlgSeen[n0] ?? "");
      ok("C4c 確かめの窓が出た・断った（解除しない）", !!g.dlgSeen[n0]);
    }, s1.id);
  });
  await part("C4d", "s9：割り当ての同じ月の「変更」（送る値を控えて止める）", async () => {
    const cur = jstYmd(Date.now()).slice(0, 7);
    const cps = await q<{ cid: string; name: string; vf: string }>(`select k.id::text cid, k.name, cp.valid_from::text vf from public.cast_plan cp join public.casts k on k.id = cp.cast_id
       where k.store_id = $1 and k.is_active and cp.valid_to is null and to_char(cp.valid_from, 'YYYY-MM') between $2 and $3 order by cp.valid_from desc, k.name`, [s1.id, cur, ymAdd(cur, 12)]);
    if (!cps.length) { rec("C4d 今の割り当ての月が今月〜12 か月先のキャストが居ない（キャストにプランを付けていない）＝見えない"); return; }
    const tg = cps[0]; const ym = tg.vf.slice(0, 7);
    await withPage({ key: "C4d", rules: [], capture: ["set_cast_plan"] }, "mgr", "C4d 待遇 › 割り当て（店長）", async (g) => {
      const p = g.p; if (!(await go(p, "/master/cast-comp/plan?tab=assign", 4500))) return;
      const row = p.locator("#assign tr", { hasText: tg.name, has: p.locator("[data-month-step]") }).first();
      if (!(await row.count())) { ok("C4d 割り当ての表にそのキャストの行がある", false); return; }
      const ms = row.locator("[data-month-step]").first();
      for (let i = 0; i < 14; i++) { const v = (await ms.getAttribute("data-month-step")) ?? ""; if (v === ym) break; const b = ms.locator(`button[aria-label="${v > ym ? "前の月" : "次の月"}"]`); if (await b.isDisabled().catch(() => true)) break; await b.click().catch(() => undefined); await p.waitForTimeout(250); }
      if (((await ms.getAttribute("data-month-step")) ?? "") !== ym) { rec(`C4d 月の部品で ${ym} を選べない＝見えない`); return; }
      await snapAt(p, "C4d", "ws_C4d_assign_same_month_mgr_w1280_prod", row, `割り当ての行（${ym}）`);
      await clickOk(row.locator("button", { hasText: exact("変更") }), "「変更」（控えて止める）"); await p.waitForTimeout(1500);
      const b = (g.cap.set_cast_plan ?? [])[0] ?? null;
      ok("C4d 同じ月の「変更」＝送る値の p_valid_from が null・本番に届いていない", !!b && b.p_cast_id === tg.cid && b.p_valid_from === null, b ? `p_valid_from ${JSON.stringify(b.p_valid_from)}` : "★控えが無い");
    }, s1.id);
  });
  // C5 未52 の「確かめだけ」のうちサンプル店で撮れる物
  await part("C5a", "#52 店舗設定 › シフトと打刻 の「休憩の打刻」の注", async () => {
    await withPage({ key: "C5a", rules: [] }, "owner", "C5a 店舗設定 › シフトと打刻（オーナー）", async (g) => {
      const p = g.p; if (!(await go(p, "/master/store-profile?tab=shift", 4000))) return;
      await pickStoreSelect(p, s1.id);
      const want = "休憩中もレジは使えます。";
      ok(`C5a 注に「${want}」（BREAK_PUNCH_NOTE）`, (await bodyText(p)).includes(flat(BREAK_PUNCH_NOTE)));
      await snapAt(p, "C5a", "ws_C5a_break_punch_note_owner_w1280_prod", p.getByText(want, { exact: false }), "休憩の打刻の注");
    }, s1.id);
  });
  await part("C5b", "#9 マスタ › スタッフ・システム › キオスク端末の発行の欄の注（開くだけ）", async () => {
    await withPage({ key: "C5b", rules: [] }, "owner", "C5b キオスク端末（オーナー）", async (g) => {
      const p = g.p; if (!(await go(p, "/master/system", 4000))) return;
      const note = p.getByText(/認証情報は発行時に一度だけ表示されます（上限＝/).first();
      ok("C5b 発行の欄の注（上限＝…台）が出る", (await note.count()) > 0);
      await snapAt(p, "C5b", "ws_C5b_kiosk_note_owner_w1280_prod", note, "発行の欄の注");
    }, s1.id);
  });
  await part("C5c", "#10 スタッフ › ＋ スタッフを追加 で「招待」を選ぶだけ（送らない）", async () => {
    await withPage({ key: "C5c", rules: [] }, "mgr", "C5c スタッフの追加の窓（店長）", async (g) => {
      const p = g.p; if (!(await go(p, "/staff", 3500))) return;
      if (!(await clickOk(p.locator("[data-staff-add]"), "「スタッフ追加」"))) { ok("C5c 「スタッフ追加」がある（店長）", false); return; }
      await waitUp(p, "[data-staff-register]");
      await clickOk(p.locator('[data-staff-login-card="invite"]'), "ログインの方法「招待」（選ぶだけ）"); await p.waitForTimeout(600);
      ok("C5c 招待の時は電話・LINE ID の欄が出ない", (await p.locator("[data-staff-tel], [data-staff-line]").count()) === 0);
      await snapAt(p, "C5c", "ws_C5c_staff_add_invite_mgr_w1280_prod", p.locator(".nox-modal-card").last(), "スタッフの追加の窓");
      ok("C5c 窓を閉じた（送らない）", await closeModal(p, "[data-staff-register]"));
    }, s1.id);
  });
  await part("C5d", "#26 顧客 › 詳細 › 匿名化の窓（開くだけ・匿名化は押さない）", async () => {
    const cu = await one<{ id: string }>("select id::text id from public.customers where store_id = $1 and name = $2", [s1.id, NAME.cust]);
    if (!cu) { ok("C5d 顧客 A が在る（段 B）", false); return; }
    await withPage({ key: "C5d", rules: [] }, "owner", "C5d 顧客の詳細（オーナー）", async (g) => {
      const p = g.p; if (!(await go(p, `/customers/${cu.id}`, 4000))) return;
      if (!(await clickOk(p.locator("button", { hasText: exact("匿名化") }), "「匿名化」（窓を開くだけ）"))) { ok("C5d 「匿名化」がある", false); return; }
      const md = p.locator(".nox-modal-card", { has: p.locator(".nox-formmodal-head", { hasText: "を匿名化" }) });
      await waitUp(p, ".nox-modal-card");
      ok("C5d 匿名化の窓が出た", (await md.count()) > 0);
      await snapAt(p, "C5d", "ws_C5d_anonymize_window_owner_w1280_prod", md, "匿名化の窓");
      await clickOk(md.locator('button[aria-label="閉じる"]'), "窓の ×"); await p.waitForTimeout(400);
      ok("C5d 窓を閉じた（匿名化しない）", (await md.count()) === 0);
    }, s1.id);
  });
  await part("C5e", "#55 キャスト › 詳細 ›「待遇・バック」の月を選ぶボタン（開くだけ）", async () => {
    await withPage({ key: "C5e", rules: [] }, "owner", "C5e キャストの詳細（オーナー）", async (g) => {
      const p = g.p; if (!(await go(p, "/casts", 3500))) return;
      if (!(await clickOk(p.locator(".nox-ccard", { hasText: NAME.castA }), `キャスト「${NAME.castA}」`))) { ok("C5e キャスト A の札がある", false); return; }
      await settle(p, 1000);
      await clickOk(p.locator("button", { hasText: exact("待遇・バック") }), "タブ「待遇・バック」"); await settle(p, 1000);
      // ★12/10 12:20：月の部品は「割り当てる」で開く切替のフォームの中（casts-board.tsx:1447・1486）＝押してフォームを開くだけ（保存しない・見込みの誤り＝決まり a）
      if (!(await p.locator("[data-month-step]").count())) await clickOk(p.locator("button", { hasText: exact("割り当てる") }), "「割り当てる」（フォームを開くだけ・保存しない）");
      await p.waitForTimeout(800);
      const ms = p.locator("[data-month-step]").first();
      ok("C5e 月を選ぶ部品（data-month-step）が出る", (await ms.count()) > 0);
      await snapAt(p, "C5e", "ws_C5e_cast_plan_month_owner_w1280_prod", ms, "月を選ぶボタン");
    }, s1.id);
  });
  await part("C5f", "#54 レジのフロアの「会計済みの伝票（今日の営業日）」", async () => {
    const n = (await one<{ n: number }>("select count(*)::int n from public.checks where store_id = $1 and status = 'closed' and public.biz_date_of(store_id, started_at) = public.biz_date_of($1, now())", [s1.id]))?.n ?? 0;
    if (!n) { rec("C5f 今日の営業日に会計済みの伝票が無い（この台本は会計まで進めない＝お金を動かさない）＝見えない"); return; }
    await withPage({ key: "C5f", rules: [] }, "owner", "C5f レジのフロア（オーナー）", async (g) => {
      if (!(await go(g.p, "/register", 4500))) return;
      await snapAt(g.p, "C5f", "ws_C5f_closed_checks_owner_w1280_prod", g.p.getByText("会計済みの伝票", { exact: false }), "会計済みの伝票");
    }, s1.id);
  });
}

// ═════════════════════════════ 段 D ═════════════════════════════
async function stageD(): Promise<void> {
  const s2 = X.s2;
  setFence({ stage: "D", S: s2.id, allow: [s2.id] }); // 1 店目への書込を止める
  const dn = await doneOf(); // ★12/10 決め 1：前の判定は --dry でも同じに通す
  if (!isDone(dn, X.s1.name) || isDone(dn, s2.name)) { ok(`D の前：${X.s1.name} は済み・${s2.name} は前`, false); return; }
  if (DRY) { await dryChecks(s2, X.s1); return; }
  const cnt = async () => (await one<{ n: number }>("select count(*)::int n from public.setup_drafts where store_id = $1", [s2.id]))?.n ?? -1;
  const n0 = await cnt(); rec(`D 前：${s2.name} の setup_drafts の行 ${n0}`);
  L(`D md5（前）：${md5Text(await md5Rows())}`);
  await part("D2", `${s2.name} の初期設定（/setup?store=<2号店>・写す元なし・STEP ごとの写し）`, async () => {
    await wizard("D2", s2, { holidayDow: null, timeMode: "手動", tax: "税別", roundUnit: "1,000 円", roundMode: "切り上げ", slide: null, punch: head("打刻しない"), castReg: "使わない", okuri: "送りなし" });
  });
  rec(`D 後：${s2.name} の setup_drafts の行 ${n0} → ${await cnt()}（完了で消える見込み）`);
  if (NG > 0 || FATAL) return;
  setFence({ stage: "E", S: s2.id, allow: [s2.id] }); // 2 店とも済み＝送りは起きない・書くのは 2 号店だけ
  await setStore("D3", s2, ["ar", "reopen"]);
  rec("D3 ウィザードで入れた物＝延長手動・税別・丸め 1,000 円切り上げ・打刻しない・キャストのレジ使用「使わない」。台本で入れない物（README 4 節）＝人数単位・課税事業者の確かめ・ドリンク申告 ON・保持年数・席種 1・サ料の値");
  await part("D4", "基準の md5（2 号店）", async () => {
    const rs = await md5Rows(); L(`D4 基準の md5：${md5Text(rs)}`);
    const prev = (() => { try { return JSON.parse(fs.readFileSync(F_MD5, "utf8")) as Record<string, string>; } catch { return {}; } })();
    fs.writeFileSync(F_MD5, JSON.stringify({ ...prev, [s2.name]: rs.find((r) => r.name === s2.name)?.m ?? "", at_D4: jst() }, null, 2) + "\n");
  });
}

// ═════════════════════════════ 段 E ═════════════════════════════
async function transferUi(K: string, x: Person, to: StoreR): Promise<boolean> {
  const N = `${K} 異動（rpc staff_transfer_store）`;
  let r = false;
  await withPage({ key: K, rules: [{ name: N, rpc: "staff_transfer_store", when: (b) => !!b && b.p_membership_id === x.mid && b.p_new_store_id === to.id }] }, "owner", `${K} 異動 → ${to.name}（オーナー）`, async (g) => {
    const p = g.p; if (!(await go(p, "/staff", 3500))) return;
    const row = p.locator(".nox-srow2", { hasText: x.name }).first();
    if (!(await clickOk(row, `スタッフ「${x.name}」`))) return;
    await waitUp(p, ".nox-formmodal-foot");
    if (!(await segPick(p, "異動先", to.name))) { ok(`${K} 異動先「${to.name}」を選べる`, false); return; }
    const res = await pressN(g, [N], isRpc("staff_transfer_store"), 1, /へ異動しますか/, () => p.locator("[data-staff-transfer] button", { hasText: exact("異動を実行") }).first().click());
    await settle(p, 1500);
    seen(K, "異動の確かめの窓", g.dlgSeen.slice(-1)[0] ?? "");
    const now = await one<{ s: string }>("select m.store_id::text s from public.memberships m join public.users u on u.id = m.user_id where u.name = $1 and m.is_active and m.role = 'staff' order by m.created_at desc limit 1", [x.name]);
    r = allOk(res) && now?.s === to.id;
    ok(`${K} 異動＝staff_transfer_store 1 回・在籍の店が ${to.name}`, r, resText(res));
  }, null);
  return r;
}
const kioskGate = (K: string, x: Person | null): Gate => ({
  key: K,
  rules: [
    { name: `${K} 端末の固定（rpc kiosk_device_bind）`, rpc: "kiosk_device_bind", noArm: true, when: (b) => !!b && typeof b.p_device_fp === "string" },
    { name: `${K} PIN で解除（rpc kiosk_unlock）`, rpc: "kiosk_unlock", when: (b) => !!b && typeof b.p_pin === "string" && (nul(b.p_membership_id) || b.p_membership_id === x?.mid) },
    { name: `${K} 打刻（rpc staff_punch・出勤）`, rpc: "staff_punch", when: (b) => !!b && b.p_membership_id === x?.mid && b.p_kind === "in" },
    ...regRules(K),
  ],
  api: [
    { name: `${K} 本人セッション（POST /api/kiosk/person-session）`, path: "/api/kiosk/person-session", when: (b) => !!b && Object.keys(b).every((k) => k === "device_fp") },
    { name: `${K} 本人セッションの見張り（POST /api/kiosk/person-touch）`, path: "/api/kiosk/person-touch", noArm: true, when: () => true },
    { name: `${K} 本人セッションの終わり（POST /api/kiosk/person-end）`, path: "/api/kiosk/person-end", when: (b) => !!b && Object.keys(b).every((k) => k === "reason") },
  ],
});
async function pinIn(p: Page, pin: string): Promise<void> { for (const d of pin) { await p.locator(".nox-pinpad button.k", { hasText: exact(d) }).last().click().catch(() => undefined); await p.waitForTimeout(120); } }
/** 端末で PIN を入れて本人セッションへ（tile＝"register" など・null＝「本人でログイン」） */
async function kioskEnter(K: string, g: PG, x: Person, tile: string | null): Promise<boolean> {
  const p = g.p; if (!(await go(p, "/kiosk", 4500))) return false;
  const entry = tile ? p.locator(`[data-kiosk-tile="${tile}"]`) : p.locator("[data-kiosk-person-pin]");
  if (!(await clickOk(entry, tile ? `タイル「${tile}」` : "「本人でログイン」"))) { ok(`${K} 端末の入口がある`, false); return false; }
  await waitUp(p, "[data-kiosk-person-entry]");
  const N = kioskGate(K, x).rules[1].name, NS = `${K} 本人セッション（POST /api/kiosk/person-session）`;
  await pinIn(p, pinOf(x.name)); // PIN の字はログに出さない
  const res = await pressN(g, [N, NS], isRpc("kiosk_unlock"), 1, null, () => p.locator("[data-kiosk-unlock-go]").first().click());
  await p.waitForTimeout(4000); await settle(p, 1500);
  rec(`${K} 端末で PIN の解除＝${resText(res)}・行き先 ${urlNow(p)}`);
  return allOk(res);
}
async function stageE(): Promise<void> {
  const { s1, s2 } = X;
  const dn = await doneOf();
  if (!isDone(dn, s1.name) || !isDone(dn, s2.name)) { ok("E の前：2 店とも setup_done true", false, dn.map((x) => `${x.name} ${x.setup_done ?? "なし"}`).join("・")); return; }
  setFence({ stage: "E", S: s1.id, allow: [s1.id, s2.id] });
  await part("E1", `キャスト D（${s2.name}）`, () => makeCast("E1", s2, NAME.castD));
  rec("E1 兼務（店長→2 号店・会計の許可なしのスタッフ→2 号店）＝兼務を足す画面の押し方を読めていない＝この台本では作らない（README 3 節）");
  await part("E2", `入金の窓の内訳（外税・丸め 1,000 円切り上げ＝397）（${s2.name}）`, async () => {
    const why = await preReg(s2.id, 5); if (why) { rec(`E2 流さない：${why}`); return; }
    const seat = (await freeSeat(s2.id))!;
    await withPage({ key: "E2", rules: regRules("E2") }, "owner", `E2 レジ（${s2.name}・オーナー）`, async (g) => {
      const p = g.p; const chk = await openCheckUi("E2", g, s2.id, seat, 1); if (!chk) return;
      try {
        await regOpen(p, seat.name); await clickOk(p.locator(REG.TABS, { hasText: "会計" }), "タブ「会計」"); await settle(p, 1000);
        const fold = p.locator(REG.FOLD).first();
        if (!(await fold.evaluate((e) => (e as HTMLDetailsElement).open).catch(() => false))) { await clickOk(fold.locator("summary"), "「カスタム明細を追加」"); await p.waitForTimeout(400); }
        await fold.locator('input[placeholder="名称（例 貸切料金）"]').first().fill(`${PREFIX} 料金`).catch(() => undefined);
        await fold.locator('input[aria-label="金額"]').first().fill(String(LINE_PRICE)).catch(() => undefined);
        const res = await pressN(g, [WN("E2").LINE], isRpc("check_add_line"), 1, null, () => fold.locator("button", { hasText: exact("追加") }).first().click());
        ok(`E2 料金の行 ¥${LINE_PRICE}＝check_add_line 1 回`, allOk(res), resText(res));
        if (!(await openPayWindow(p, seat.name, "A"))) { ok("E2 会計 A の入金の窓を開けた", false); return; }
        const w = await payWinOf(p); seen("E2", "会計 A の入金の窓（外税）", w);
        const keys = (w?.rows ?? []).map((r) => r.key);
        ok("E2 外税の内訳の段（net・tax）と端数調整（rounding）の行が出る・内訳の和がある", keys.includes("net") && keys.includes("tax") && keys.includes("rounding") && w?.bdSum !== null, `行 ${keys.join(",")}・和 ${w?.bdSum ?? "-"}`);
        await snapAt(p, "E2", "ws_E2_paywin_excl_rounding_owner_w1280_prod", p.locator(`${REG.MODAL}:has(${REG.PAY_SUBMIT})`), "入金の窓（外税）");
        ok("E2 入金の窓を閉じた（入金しない）", await closeModal(p, REG.PAY_SUBMIT));
      } finally { await uiVoid("E2", g, seat.name, chk); }
    }, s2.id);
  });
  const x = PEOPLE.get("staffReg");
  if (!x || !PEOPLE.get("kiosk")) { ok("E3 スタッフ X と端末が居る（段 B）", false); return; }
  const t0 = new Date().toISOString();
  await part("E3", "P14 本人セッションのロック（kiosk-person-guard の「ロック（端末へ戻る）」）", async () => {
    await withPage(kioskGate("E3", x), "kiosk", "E3 端末（サンプル店）", async (g) => {
      if (!(await kioskEnter("E3", g, x, null))) { ok("E3 本人でログインに入れた", false); return; }
      const lock = g.p.locator("[data-kiosk-person-lock]");
      if (!(await lock.count())) { ok("E3 帯に「ロック（端末へ戻る）」がある", false, urlNow(g.p)); return; }
      await snapAt(g.p, "E3", "ws_E3_person_bar_kiosk_w1280_prod", lock, "ロックのボタン");
      const res = await pressN(g, [`E3 本人セッションの終わり（POST /api/kiosk/person-end）`], isApiU("/api/kiosk/person-end"), 1, null, () => lock.first().click(), false);
      await g.p.waitForTimeout(4000);
      ok("E3 ロック＝person-end 1 回・端末の画面へ戻った", allOk(res) && /\/kiosk/.test(g.p.url()), `${resText(res)}・${urlNow(g.p)}`);
      await snap(g.p, "E3", "ws_E3_after_lock_kiosk_w1280_prod", "view");
    }, s1.id);
    const ks = await one<{ started_at: string; ended_at: string | null }>("select started_at::text started_at, ended_at::text ended_at from public.kiosk_sessions where membership_id = $1 order by started_at desc limit 1", [x.mid]);
    const au = await q<{ action: string; n: number }>("select action, count(*)::int n from public.audit_logs where org_id = $1 and at >= $2::timestamptz and action like 'kiosk%' group by 1 order by 1", [X.org, t0]);
    seen("E3", "本人セッションの行と監査（読むだけ）", { ks, au });
    rec(`E3 本人セッションの行＝始め ${ks?.started_at ?? "-"}・終わり ${ks?.ended_at ?? "なし"}／監査 ${au.map((a) => `${a.action} ${a.n}`).join("・") || "なし"}`);
  });
  await part("E4", "P12 異動-1 本人セッション：本人でログインのまま異動 → /mine の店の名前・帯", async () => {
    await withPage(kioskGate("E4", x), "kiosk", "E4 端末（サンプル店）", async (g) => {
      if (!(await kioskEnter("E4", g, x, null))) { ok("E4 本人でログインに入れた", false); return; }
      if (!(await transferUi("E4", x, s2))) return;
      await go(g.p, "/mine", 4000);
      const t = await bodyText(g.p);
      rec(`E4 異動の後の /mine＝店の名前「${t.includes(s2.name) ? s2.name : t.includes(s1.name) ? s1.name : "どちらも出ない"}」・帯「端末で…として操作中」${t.includes("として操作中") ? "あり" : "なし"}・行き先 ${urlNow(g.p)}（mig 0309 の前＝直す前の形）`);
      await snap(g.p, "E4", "ws_E4_mine_after_transfer_kiosk_w1280_prod", "view");
    }, s1.id);
    await withPage({ key: "E4", rules: [] }, "owner", "E4 オーナーのスタッフの画面（LINE の欄）", async (g) => {
      if (!(await go(g.p, "/staff", 3500))) return;
      await clickOk(g.p.locator(".nox-srow2", { hasText: x.name }).first(), `スタッフ「${x.name}」`); await waitUp(g.p, ".nox-formmodal-foot");
      rec(`E4 編集の窓の LINE の欄「未連携」＝${(await bodyText(g.p)).includes("未連携") ? "出る" : "出ない"}`);
      await snap(g.p, "E4", "ws_E4_owner_staff_line_owner_w1280_prod", "view");
      await closeModal(g.p, ".nox-formmodal-foot");
    }, s2.id);
    await transferUi("E4b", x, s1); // 戻す（P11 の前）
  });
  await part("E5", "P11 異動-1 レジ：端末でレジを開いたまま異動 → 伝票を開く（通った伝票は取消す）", async () => {
    const why = await preReg(s1.id, 5); if (why) { rec(`E5 流さない：${why}`); return; }
    const seat = (await freeSeat(s1.id))!;
    await withPage(kioskGate("E5", x), "kiosk", "E5 端末（サンプル店）", async (g) => {
      if (!(await kioskEnter("E5", g, x, "register"))) { ok("E5 タイル「レジ」→ PIN で入れた", false); return; }
      if (!(await transferUi("E5", x, s2))) return;
      const chk = await openCheckUi("E5", g, s1.id, seat, 1);
      rec(`E5 異動の後に端末で開卓＝${chk ? "通った（直す前の形）" : "通らない"}・支払う・印刷は押さない（お金を動かさない＝README 3 節）`);
      await snap(g.p, "E5", "ws_E5_register_after_transfer_kiosk_w1280_prod", "view");
      if (chk) await uiVoid("E5", g, seat.name, chk);
    }, s1.id);
    await transferUi("E5b", x, s1);
  });
  await part("E6", "P13 異動-3 PIN：A→B→A の後に前の PIN で打刻", async () => {
    if (!(await transferUi("E6a", x, s2))) return;
    if (!(await transferUi("E6b", x, s1))) return;
    const pin0 = await one<{ n: number }>("select count(*)::int n from public.staff_punches where membership_id = $1", [x.mid]).catch(() => undefined);
    await withPage(kioskGate("E6", x), "kiosk", "E6 端末（サンプル店）の打刻", async (g) => {
      const p = g.p; if (!(await go(p, "/kiosk", 4500))) return;
      if (!(await clickOk(p.locator("button", { hasText: x.name }).first(), `「${x.name}」`))) { rec("E6 打刻の名前の一覧にスタッフ X が出ない（PIN が消えた＝直した後の形か、押し方の違い）"); await snap(p, "E6", "ws_E6_kiosk_names_kiosk_w1280_prod", "view"); return; }
      await p.waitForTimeout(800); await pinIn(p, pinOf(x.name));
      const res = await pressN(g, ["E6 打刻（rpc staff_punch・出勤）"], isRpc("staff_punch"), 1, null, () => p.locator("button", { hasText: exact("出勤") }).first().click());
      await settle(p, 1500);
      rec(`E6 前の PIN で出勤の打刻＝${resText(res)}（mig 0309 の前＝通れば直す前の形・通った打刻は残る＝戻すのは人が勤怠の画面で）`);
      await snap(p, "E6", "ws_E6_punch_old_pin_kiosk_w1280_prod", "view");
    }, s1.id);
    rec(`E6 打刻の行の数（読めた時）：前 ${pin0?.n ?? "読めない"}`);
  });
}

// ═════════════════════════════ 段 G（門 3 の本番の写し・12/10 相談役 17:20 の 1） ═════════════════════════════
//   書かない段：rules は全部空＝書く送りは名簿の外で止めて NG。開くだけ（保存・発行・切り替えを押さない）。
//   ヘルプ（ログインなし）は cookie の無い文脈で開く。ログインした形の /help はサンプル店のオーナー。
const HELP_SEARCH = "延長";
const ADV_NOTE = ADVANCE_WITHHOLDING_NOTE;
async function openAnon(gate: Gate, w: number): Promise<PG> {
  const p = await pageWith(w, null, L);
  const g: PG = { p, gate, who: "owner", armed: new Set(), blocked: [], expected: [], wrote: [], perr: [], dlg: [], dlgArm: null, dlgOk: null, dlgSeen: [], cap: {}, bag: {}, prev: "" };
  p.on("pageerror", (e) => { g.perr.push(String(e).slice(0, 160)); });
  p.on("download", (d) => { L("  ！ダウンロードが始まった＝止めた（保存しない）"); void d.cancel().catch(() => undefined); });
  p.removeAllListeners("dialog");
  p.on("dialog", (d) => { g.dlg.push(d.message()); L(`  確かめの窓（${d.type()}）：「${d.message().replace(/\n/g, " ⏎ ")}」→ 断った`); void d.dismiss().catch(() => undefined); });
  p.on("framenavigated", (f) => onNav(g, f));
  await p.route("**/*", (route) => handle(g, route));
  return g;
}
/** ヘルプは店の文脈（nox_store）に関わらない公開のページ＝go の店の柵を通さずに開く（文書の柵 1・2 段目は効いたまま） */
async function goHelp(p: Page, u: string, wait = 1500): Promise<number> {
  if (FATAL) return 0;
  const r = await p.goto(`${BASE}${u}`, { waitUntil: "networkidle" }).catch((e) => { L(`  ！${u} を開けない ${String(e).slice(0, 100)}`); return null; });
  await p.waitForTimeout(wait);
  return r?.status() ?? 0;
}
async function withAnon(label: string, w: number, fn: (g: PG) => Promise<void>): Promise<void> {
  const g = await openAnon({ key: "G1", rules: [] }, w); const ng0 = NG;
  try { await fn(g); } finally {
    noStray(g, label);
    if (NG > ng0 && !DRY) { NG_SHOTS++; await snap(g.p, "G1", `ws_G1_ng_${NG_SHOTS}`, "view").catch(() => false); }
    await g.p.context().close().catch(() => undefined);
  }
}
/** 段の表・シフトの時間の欄の主ボタンの組の中心と、いちばん近いカードの内側の中心の差（actions-center-probe.ts と同じ測り方の要約） */
async function centerGaps(p: Page, scope: string): Promise<{ rows: number; gaps: number[]; inTable: number; names: string[] }> {
  return p.evaluate(`(() => {
    var root = document.querySelector(${JSON.stringify(scope)}); if (!root) return { rows: -1, gaps: [], inTable: 0, names: [] };
    var out = { rows: 0, gaps: [], inTable: 0, names: [] };
    root.querySelectorAll("button").forEach(function (b) {
      var bg = getComputedStyle(b).backgroundColor; var tx = (b.textContent || "").trim();
      if (tx !== "保存") return;
      out.rows++; out.names.push(tx);
      if (b.closest("table")) { out.inTable++; return; }
      var grp = b.parentElement; var card = grp.closest(".nox-panel, .nox-card, .nox-inset, .nox-modal-card, [data-card], section, form, [role=dialog]");
      var gr = grp.getBoundingClientRect(); var cr = card.getBoundingClientRect(); var cs = getComputedStyle(card);
      var inner = (cr.left + parseFloat(cs.paddingLeft) + cr.right - parseFloat(cs.paddingRight)) / 2;
      out.gaps.push(Math.round((gr.left + gr.right) / 2 - inner));
    });
    return out; })()`) as Promise<{ rows: number; gaps: number[]; inTable: number; names: string[] }>;
}
async function stageG(): Promise<void> {
  const s1 = X.s1;
  setFence({ stage: "B", S: s1.id, allow: [s1.id] });
  const md0 = md5Text(await md5Rows());
  const bill = await one<{ status: string; nosub: boolean }>("select status, stripe_subscription_id is null nosub from public.org_billing where org_id = $1", [X.org]);
  rec(`G 課金の行：status ${bill?.status ?? "-"}・契約 ${bill?.nosub ? "なし" : "★あり"}（17:15 に Agoora がテスターの印＝active の見込み）`);
  ok("G 契約なし（Stripe の subscription が無い）", !!bill && bill.nosub);
  const set1 = await one<{ ps: string | null; fh: string | null; cyc: string | null; ar: boolean | null }>(
    "select settings_json->>'pay_split' ps, settings_json->>'first_half_pay_day' fh, settings_json->>'settlement_cycle' cyc, ar_enabled ar from public.stores where id = $1", [s1.id]).catch(() => undefined);
  rec(`G サンプル店の設定の読み：支払いの回数 ${set1?.ps ?? "鍵なし（月 1 回）"}・前半分の支払日 ${set1?.fh ?? "鍵なし"}・精算方式 ${set1?.cyc ?? "-"}・売掛 ${set1?.ar ?? "-"}`);
  // ── G1 ヘルプ（ログインなし）390・1280
  for (const w of [390, 1280]) {
    await part(`G1_w${w}`, `ヘルプ（ログインなし・${w}）：/help・探す欄に「${HELP_SEARCH}」・/help/1・存在しない番号の 404`, async () => {
      await withAnon(`G1 ヘルプ（ログインなし・${w}）`, w, async (g) => {
        const p = g.p;
        const st = await goHelp(p, "/help");
        const s = (await p.evaluate(`(() => ({ idx: !!document.querySelector('[data-help-index="1"]'), links: document.querySelectorAll("[data-help-article]").length,
          made: (document.querySelector("[data-help-made-on]") || { getAttribute: function () { return null; } }).getAttribute("data-help-made-on"),
          head: (document.querySelector("[data-help-head]") || { getAttribute: function () { return null; } }).getAttribute("data-help-head"),
          href: (document.querySelector("[data-help-head]") || { getAttribute: function () { return null; } }).getAttribute("href"),
          over: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          robots: (document.querySelector('meta[name="robots"]') || { getAttribute: function () { return ""; } }).getAttribute("content") }))()`)) as { idx: boolean; links: number; made: string | null; head: string | null; href: string | null; over: number; robots: string };
        const ck = (await p.context().cookies()).length;
        seen(`G1_w${w}`, "/help の読み", { st, ...s, ck });
        ok(`G1 /help（${w}）：200・ログインへ送られない・一覧・記事 ${s.links} 本・右上「ログイン」→ /login・はみ出し 0・noindex・cookie 0`, st === 200 && new URL(p.url()).pathname === "/help" && s.idx && s.links > 0 && s.head === "login" && s.href === "/login" && s.over <= 0 && /noindex/.test(s.robots ?? "") && ck === 0,
          `作った日 ${s.made}・はみ出し ${s.over}・robots ${s.robots}・cookie ${ck}`);
        await snap(p, `G1_w${w}`, `ws_G1_help_index_anon_w${w}_prod`, "view");
        let sent = 0; const onReq = () => { sent++; }; p.on("request", onReq);
        await p.fill("[data-help-search]", HELP_SEARCH).catch(() => undefined); await p.waitForTimeout(500);
        const k = (await p.evaluate(`(() => ({ n: Number((document.querySelector("[data-help-count]") || { getAttribute: function () { return "-1"; } }).getAttribute("data-help-count")), ids: Array.prototype.map.call(document.querySelectorAll("[data-help-article]"), function (x) { return x.getAttribute("data-help-article"); }) }))()`)) as { n: number; ids: string[] };
        p.off("request", onReq);
        seen(`G1_w${w}`, "探す欄の読み", k);
        ok(`G1 探す欄に「${HELP_SEARCH}」（${w}）：当たる記事が 1 本以上・送り 0（探すのは画面の中だけ）`, k.n >= 1 && k.ids.length === k.n && sent === 0, `${k.n} 本（ids ${k.ids.join(",")}）・送り ${sent}`);
        await snap(p, `G1_w${w}`, `ws_G1_help_search_anon_w${w}_prod`, "view");
        const st1 = await goHelp(p, "/help/1");
        const a = (await p.evaluate(`(() => ({ page: (document.querySelector("[data-help-article-page]") || { getAttribute: function () { return null; } }).getAttribute("data-help-article-page"), h1: ((document.querySelector("h1") || {}).textContent || "").trim(), secs: document.querySelectorAll("[data-help-sec]").length, over: document.documentElement.scrollWidth - document.documentElement.clientWidth }))()`)) as { page: string | null; h1: string; secs: number; over: number };
        seen(`G1_w${w}`, "/help/1 の読み", { st1, ...a });
        ok(`G1 /help/1（${w}）：200・記事 1・節がある・はみ出し 0`, st1 === 200 && a.page === "1" && a.h1.length > 0 && a.secs >= 1 && a.over <= 0, `「${a.h1}」・節 ${a.secs}`);
        await snap(p, `G1_w${w}`, `ws_G1_help_article1_anon_w${w}_prod`, "full");
        const st4 = await goHelp(p, "/help/9999");
        const nf = (await p.locator('[data-not-found="1"]').count()) > 0;
        ok(`G1 存在しない番号 /help/9999（${w}）：404・「見つからない」の画面`, st4 === 404 && nf, `status ${st4}`);
        await snap(p, `G1_w${w}`, `ws_G1_help_404_anon_w${w}_prod`, "view");
      });
    });
  }
  // ── G2 ログインした形の /help（サンプル店のオーナー）
  await part("G2", "ログインした形の /help（確かめ 6・サンプル店のオーナー・右上は「ログイン」のまま＝記録）", async () => {
    await withPage({ key: "G2", rules: [] }, "owner", "G2 ヘルプ（オーナー）", async (g) => {
      const p = g.p; const st = await goHelp(p, "/help");
      const head = await p.locator("[data-help-head]").first().getAttribute("data-help-head").catch(() => null);
      ok("G2 ログインした形で /help が開く（200・ログインや店の画面へ送られない）", st === 200 && new URL(p.url()).pathname === "/help" && (await p.locator('[data-help-index="1"]').count()) > 0, `status ${st}・${urlNow(p)}`);
      rec(`G2 右上の印＝${head ?? "無い"}（1 本目の作り＝ログイン中も「ログイン」のまま・2 本目で「← 店の画面へ」に替わる見込み＝NG にしない）`);
      await snap(p, "G2", "ws_G2_help_index_owner_w1280_prod", "view");
    }, s1.id);
  });
  // ── F1 店舗設定 › 給与の「支払いの回数」「前半分の支払日」（開くだけ・保存しない）
  await part("F1", "店舗設定 › 給与の「支払いの回数」と「前半分の支払日」（開くだけ・保存しない）", async () => {
    await withPage({ key: "F1", rules: [] }, "owner", "F1 店舗設定 › 給与（オーナー）", async (g) => {
      const p = g.p; if (!(await go(p, `/master/store-profile?tab=pay`, 4500))) return;
      const ps = p.locator('[data-pay-split="1"]').first();
      if (!(await ps.count())) { ok("F1 欄「支払いの回数」（data-pay-split）がある", false, urlNow(p)); return; }
      const cur = await ps.locator('button[aria-pressed="true"], button.on').first().textContent().catch(() => null);
      ok("F1 欄「支払いの回数」がある（月 1 回／月 2 回）", (await ps.locator("button").count()) >= 2, `今の値「${flat(cur ?? "")}」`);
      await snapAt(p, "F1", "ws_F1_pay_split_owner_w1280_prod", ps.locator("xpath=ancestor::label[1]"), "支払いの回数の欄");
      let fh = p.locator('[data-first-half-pay-day="1"]').first();
      if (!(await fh.count())) {
        // 月 1 回の店は前半分の支払日の欄が出ない＝画面の中だけ「月 2 回」を選んで欄を出す（保存は押さない・ページを閉じて捨てる）
        await clickOk(ps.locator("button", { hasText: /2/ }), "「月 2 回」（画面の中だけ・保存しない）"); await p.waitForTimeout(600);
        rec("F1 前半分の支払日の欄は「月 2 回」の時だけ出る＝画面の中だけ「月 2 回」を選んだ（保存は押さない・文脈ごと捨てる）");
        fh = p.locator('[data-first-half-pay-day="1"]').first();
      }
      ok("F1 欄「前半分の支払日」（当月 16〜31 日）がある", (await fh.count()) > 0);
      if (await fh.count()) await snapAt(p, "F1", "ws_F1_first_half_pay_day_owner_w1280_prod", fh.locator("xpath=ancestor::label[1]"), "前半分の支払日の欄");
    }, s1.id);
  });
  // ── F2 日払いの窓の前払の源泉の字（開くだけ・発行しない）
  await part("F2", "キャスト A の詳細 › 日払いの発行の前払の源泉の字（開くだけ・発行しない）", async () => {
    await withPage({ key: "F2", rules: [] }, "owner", "F2 日払いの発行（オーナー）", async (g) => {
      const p = g.p; if (!(await go(p, "/casts", 3500))) return;
      if (!(await clickOk(p.locator(".nox-ccard", { hasText: NAME.castA }), `キャスト「${NAME.castA}」`))) { ok("F2 キャスト A の札がある", false); return; }
      await settle(p, 1500);
      const note = p.locator('[data-advance-wh-note="1"]').first();
      if (!(await note.count())) { ok("F2 前払の源泉の字（data-advance-wh-note）がある", false, `種別 ${await p.locator("[data-daily-pay-kind]").first().getAttribute("data-daily-pay-kind").catch(() => "-")}`); return; }
      const tx = await txtOf(note);
      ok("F2 前払の源泉の字＝ADVANCE_WITHHOLDING_NOTE と同じ（金額は入れない・発行しない）", tx === flat(ADV_NOTE), tx.slice(0, 60));
      const box = p.locator("div", { has: p.locator("h3", { hasText: exact("日払いの発行") }) }).last();
      await snapAt(p, "F2", "ws_F2_daily_pay_advance_wh_owner_w1280_prod", (await box.count()) ? box : note, "日払いの発行の欄");
    }, s1.id);
  });
  // ── T 営業時間のページの「出勤の時刻の段」と「シフトの時間」（保存の組が中央）390・1280
  for (const w of [1280, 390]) {
    await part(`T_w${w}`, `営業時間のページの「出勤の時刻の段」と「シフトの時間」（${w}・保存の組が中央）`, async () => {
      await withPage({ key: `T_w${w}`, rules: [] }, "owner", `T 営業時間（オーナー・${w}）`, async (g) => {
        const p = g.p; if (!(await go(p, "/master/business-hours", 4500))) return;
        const tier = p.locator('[data-shift-tier-table="1"]').first(), hours = p.locator('[data-shift-hours-card="0293"]').first();
        ok(`T（${w}）：「出勤の時刻の段」の表（data-shift-tier-table）がある`, (await tier.count()) > 0);
        ok(`T（${w}）：「シフトの時間」の欄（data-shift-hours-card）がある`, (await hours.count()) > 0);
        const a = await centerGaps(p, '[data-shift-tier-table="1"]'), b = await centerGaps(p, '[data-shift-hours-card="0293"]');
        seen(`T_w${w}`, "保存の組の中心の差", { tier: a, hours: b });
        ok(`T（${w}）段の表：行の保存の組の中心がカードの内側の中心から ±8px（${a.gaps.length} 組）`, a.gaps.every((x) => Math.abs(x) <= 8), `差 ${a.gaps.join(",") || "保存の組なし"}・表の中 ${a.inTable}`);
        rec(`T（${w}）シフトの時間の欄：保存 ${b.rows} 個（表の行の中 ${b.inTable}＝決まりの例外）・表の外の組の差 ${b.gaps.join(",") || "なし"}`);
        ok(`T（${w}）シフトの時間の欄：表の外の保存の組があれば中央（±8px）`, b.gaps.every((x) => Math.abs(x) <= 8));
        if (await tier.count()) await snapAt(p, `T_w${w}`, `ws_T_shift_tier_table_owner_w${w}_prod`, tier, "出勤の時刻の段");
        if (await hours.count()) await snapAt(p, `T_w${w}`, `ws_T_shift_hours_card_owner_w${w}_prod`, hours, "シフトの時間");
      }, s1.id, w);
    });
  }
  // ── AR 店舗設定 › 税と請求の「売掛」の節（天引きの方針の欄・押さない）
  await part("AR", "店舗設定 › 税と請求の「売掛」の節（天引きの方針の欄・押さない）", async () => {
    await withPage({ key: "AR", rules: [] }, "owner", "AR 税と請求（オーナー）", async (g) => {
      const p = g.p; if (!(await go(p, "/master/store-profile?tab=tax", 4500))) return;
      const sw = p.locator("[data-receivable-switch]").first();
      if (!(await sw.count())) { ok("AR 売掛の切り替え（data-receivable-switch）がある", false, urlNow(p)); return; }
      const v = await sw.getAttribute("data-receivable-switch");
      const cast = await p.locator('[data-ar-row="cast"]').count(), cap = await p.locator('[data-ar-row="cap"]').count();
      seen("AR", "売掛の節", { v, cast, cap });
      ok("AR 売掛を使う＝ON・2 段目「キャストの給与から天引きできる」の欄がある（押さない）", v === "on" && cast === 1, `売掛 ${v}・天引き ${cast}・4 分の 1 ${cap}`);
      rec(`AR 「雇用のキャストは 4 分の 1 まで」の欄＝${cap ? "出ている" : "出ていない（天引きが OFF の時は出ない作り＝receivable-switch.tsx:86）"}`);
      await snapAt(p, "AR", "ws_AR_receivable_policy_owner_w1280_prod", sw.locator("xpath=ancestor::section[1]"), "売掛の節");
    }, s1.id);
  });
  const md1 = md5Text(await md5Rows());
  ok("G 後始末：2 店の設定の md5 が始めと同じ（書いていない）", md0 === md1, md1);
  rec("OPS 運営の画面は撮らない（相談役が Agoora の写しで見た）／段 C の 410（¥0 の入金の窓）はまだ直っていない＝撮らない");
}

// ═════════════════════════════ 台本に足す 43 場面（写しの頼み_台本に足す60 版 3・相談役 12/10 20:00 の 9） ═════════════════════════════
//   段 H＝分け 1（開くだけ 4）／段 I＝分け 2（店の設定 9・撮る前の md5 → 保存して撮る → 戻して md5 が同じか）
//   段 J＝分け 3（伝票 14・★下書きだけ＝流さない：前の条件の読みで、この会社の伝票が「伝票の指紋」（money_ext2 の全伝票 4,452 件）と 0301〜0303 の当てる会社の範囲に入っていた＝README の頭）
//   段 K＝分け 4c（名前だけの人・窓を開くだけ・保存しない 16）／段 Z＝終わりの片づけ（段 J で作った伝票を「伝票取消」理由「写しの材料の片づけ」で閉じる・★段 J と同じく下書きだけ）
//   名簿の足し（版 3 の 0 節 1〜5）：仮の人は「写し キャスト◯」「写し スタッフ◯」・プランは「写し プラン◯」だけ。今いる人（店長 1・スタッフ 2・キャスト 3・顧客 1・端末 1）は変えない。
//   2 号店には書かない（柵の allow はサンプル店だけ）。お金の書込（送り・日払い・前借り・給与）の口は名簿に入れない（4b は流さない）。PIN・パスワード・メールは入れない（4a は Agoora の手の紙）。
const ADD = { castT: "写し キャスト1", castR: "写し キャスト2", staffT: "写し スタッフ1", staffU: "写し スタッフ2", plan1: "写し プラン1", plan2: "写し プラン2" } as const;
const VOID_REASON = "写しの材料の片づけ";
const KEEP_PEOPLE = { mem: 4, casts: 3, customers: 1, devices: 1 }; // 12/10 夜の読み（前の条件の読み・pre9_read）：店長 1・スタッフ 2・オーナー 1＝memberships 4
type PeopleN = { mem: number; casts: number; customers: number; devices: number };
const peopleOf = async (): Promise<PeopleN> => (await one<PeopleN>(`select
   (select count(*) from public.memberships m join public.stores s on s.id = m.store_id where s.org_id = $1 and m.is_active)::int mem,
   (select count(*) from public.casts x join public.stores s on s.id = x.store_id where s.org_id = $1 and x.is_active)::int casts,
   (select count(*) from public.customers x join public.stores s on s.id = x.store_id where s.org_id = $1)::int customers,
   (select count(*) from public.kiosk_devices d where d.org_id = $1 and d.is_active)::int devices`, [X.org]))!;
const peopleText = (n: PeopleN) => `人 ${n.mem}・キャスト ${n.casts}・顧客 ${n.customers}・端末 ${n.devices}`;
/** 撮る前と後で控える物（版 3 の 0 節 5）：人の数と 2 店の設定の md5 */
async function beforeAfter(K: string, fn: () => Promise<void>): Promise<void> {
  const n0 = await peopleOf(), m0 = await md5Rows();
  rec(`${K} 前：${peopleText(n0)}／md5 ${md5Text(m0)}`);
  try { await fn(); } finally {
    const n1 = await peopleOf(), m1 = await md5Rows();
    rec(`${K} 後：${peopleText(n1)}／md5 ${md5Text(m1)}`);
    const s2a = m0.find((r) => r.name === S2_NAME)?.m, s2b = m1.find((r) => r.name === S2_NAME)?.m;
    ok(`${K} 2 号店の md5 が動いていない（${S2_MD5.slice(0, 8)}…）`, s2a === S2_MD5 && s2b === S2_MD5, `${s2a ?? "-"} → ${s2b ?? "-"}`);
  }
}
/** 今いる人を変えていない（版 3 の 0 節 3）：仮の人の名前の外の memberships・casts の更新の時刻が、始めの時刻より前のまま */
async function keepNow(K: string, t: string): Promise<void> {
  const r = await one<{ m: number; c: number }>(`select
     (select count(*) from public.memberships m join public.users u on u.id = m.user_id join public.stores s on s.id = m.store_id
        where s.org_id = $1 and u.name not like '写し スタッフ%' and m.updated_at >= $2::timestamptz)::int m,
     (select count(*) from public.casts x join public.stores s on s.id = x.store_id where s.org_id = $1 and x.name not like '写し キャスト%' and x.updated_at >= $2::timestamptz)::int c`, [X.org, t]).catch(() => undefined);
  ok(`${K} 今いる人（店長・スタッフ・キャスト）の行を変えていない`, !!r && r.m === 0 && r.c === 0, r ? `memberships ${r.m}・casts ${r.c}` : "読めない（updated_at の列が無い表＝流す前に列を確かめる）");
}

// ───────── 段 H：分け 1（開くだけ・書込 0） ─────────
async function stageH(): Promise<void> {
  const s1 = X.s1;
  setFence({ stage: "B", S: s1.id, allow: [s1.id] });
  await beforeAfter("H", async () => {
    for (const w of [390, 1280]) {
      await part(`S2-67_w${w}`, `マスタ › 商品管理 › 一括登録の注（開くだけ・取り込みは押さない）`, async () => {
        await withPage({ key: `S2-67_w${w}`, rules: [] }, "owner", `S2-67 一括登録（オーナー・${w}）`, async (g) => {
          if (!(await go(g.p, "/master/products", 4000))) return;
          await clickOk(g.p.locator("button", { hasText: /一括登録/ }), "「一括登録」");
          await settle(g.p, 800);
          const ta = g.p.locator(".nox-modal-card textarea").first();
          if (await ta.count()) await ta.fill("グラス,写し テスト,ドリンク,1,480"); // 画面の中の入力だけ（取り込みは押さない＝送らない）
          await clickOk(g.p.locator(".nox-modal-card button", { hasText: /確認|読み込む|プレビュー/ }), "「確認」（画面の中の読み）");
          await settle(g.p, 800);
          rec(`S2-67（${w}）窓の字＝${(await txtOf(g.p.locator(".nox-modal-card"))).slice(0, 200)}`);
          await snap(g.p, `S2-67_w${w}`, `wa_S2-67_bulk_owner_w${w}_prod`, "view");
        }, s1.id, w);
      });
      await part(`S2-74_w${w}`, "マスタ › 料金・会計 › 会計 の一番下の字・時間料金の注（開くだけ）", async () => {
        await withPage({ key: `S2-74_w${w}`, rules: [] }, "owner", `S2-74 料金・会計（オーナー・${w}）`, async (g) => {
          if (!(await go(g.p, "/master/pricing?tab=checkout", 4000))) return; // ★12/10 21:35 決まり d：時間料金と一番下の字は「会計」のタブ（pricing-board.tsx:1726）
          await g.p.evaluate("window.scrollTo(0, document.body.scrollHeight)").catch(() => undefined); await settle(g.p, 600);
          await snap(g.p, `S2-74_w${w}`, `wa_S2-74_pricing_bottom_owner_w${w}_prod`, "full");
        }, s1.id, w);
      });
      await part(`S2-75_w${w}`, "時間料金の「人数単位」の注（開くだけ・1280 は e17 に在る＝390 を主に）", async () => {
        await withPage({ key: `S2-75_w${w}`, rules: [] }, "owner", `S2-75 時間料金（オーナー・${w}）`, async (g) => {
          if (!(await go(g.p, "/master/pricing?tab=checkout", 4000))) return; // ★12/10 21:35 決まり d：時間料金と一番下の字は「会計」のタブ（pricing-board.tsx:1726）
          const note = g.p.locator("text=人数単位").first();
          if (await note.count()) await snapAt(g.p, `S2-75_w${w}`, `wa_S2-75_time_pricing_note_owner_w${w}_prod`, note.locator("xpath=ancestor::section[1]"), "人数単位の注");
          else ok(`S2-75（${w}）「人数単位」の字がある`, false);
        }, s1.id, w);
      });
      await part(`S2-76_w${w}`, "/terms（ログイン無し）の札と本文（撮るだけ・本文に触らない）", async () => {
        await withAnon(`S2-76 /terms（${w}）`, w, async (g) => {
          const st = await goHelp(g.p, "/terms");
          const t = await bodyText(g.p);
          ok(`S2-76（${w}）/terms が 200`, st === 200, `status ${st}`);
          rec(`S2-76（${w}）札「版:」${t.includes("版:") || t.includes("版：") ? "あり" : "なし"}・【弁護士確認】${t.includes("弁護士確認") ? "★あり" : "なし"}・「雛形」${t.includes("雛形") ? "★あり" : "なし"}・「裁定」${t.includes("裁定") ? "★あり" : "なし"}`);
          await snap(g.p, `S2-76_w${w}`, `wa_S2-76_terms_anon_w${w}_prod`, "full");
        });
      });
    }
  });
}

// ───────── 段 I：分け 2（店の設定・前の値と md5 を控え → 保存して撮る → 戻して md5 が同じか） ─────────
//   md5 は settings_json の外の表（必要人数・端末の機能・プランの節）も見る＝場面ごとに extra の読みを持つ。
//   戻した後の md5 が前と違えば、その場面は「足さない」に移して報告する（版 3 の 1 節）＝NG にして止まる。
type Perms = { can_shift: boolean; can_register: boolean; can_crm: boolean; can_view_backs: boolean; can_close: boolean; can_reopen: boolean };
const S350: { mid: string | null; before: boolean; rest: Perms | null } = { mid: null, before: false, rest: null };
const s350Read = (mid: string) => one<Perms>("select can_shift, can_register, can_crm, can_view_backs, can_close, can_reopen from public.memberships where id = $1", [mid]);
const s350Same = (b: Record<string, unknown>) => !!S350.rest && b.p_can_register === S350.rest.can_register && b.p_can_crm === S350.rest.can_crm && b.p_can_view_backs === S350.rest.can_view_backs && b.p_can_close === S350.rest.can_close && b.p_can_reopen === S350.rest.can_reopen;
type SetScene = { K: string; label: string; who: Who; url: string; extra?: string; rules: (sid: string) => WriteRule[]; change: (g: PG) => Promise<boolean>; restore: (g: PG) => Promise<boolean>; shot: (g: PG, w: number) => Promise<void>; afterJ?: boolean };
async function extraMd5(sql: string | undefined): Promise<string> { if (!sql) return "-"; return (await one<{ m: string }>(sql, [X.s1.id]))?.m ?? "読めない"; }
async function setScene(sc: SetScene): Promise<void> {
  const s1 = X.s1;
  await part(sc.K, sc.label, async () => {
    if (sc.afterJ) { rec(`${sc.K} 段 J（伝票）の後に撮る場面＝段 J の伝票が無い間は流さない（版 3 の 1 節の順）`); return; }
    if (!CONFIRMED_I.has(sc.K)) { rec(`${sc.K} 流さない：保存の押す所を確かめていない（README 2 節 3）＝押すと別の欄を書く恐れ`); return; }
    const m0 = await md5Of(S1_NAME), e0 = await extraMd5(sc.extra);
    rec(`${sc.K} 前：サンプル店 ${m0}・ほかの表 ${e0}`);
    await withPage({ key: sc.K, rules: sc.rules(s1.id) }, sc.who, `${sc.K} 保存して撮る（${WHO_JA[sc.who]}）`, async (g) => {
      if (!(await go(g.p, sc.url, 4000))) return;
      if (!(await sc.change(g))) { ok(`${sc.K} 変えて保存した`, false); return; }
      for (const w of [1280, 390]) { await g.p.setViewportSize({ width: w, height: 900 }); await settle(g.p, 800); await sc.shot(g, w); }
      await g.p.setViewportSize({ width: 1280, height: 900 });
      if (!(await go(g.p, sc.url, 3000))) return;
      ok(`${sc.K} 戻して保存した`, await sc.restore(g));
    }, s1.id);
    const m1 = await md5Of(S1_NAME), e1 = await extraMd5(sc.extra);
    const same = m0 === m1 && e0 === e1;
    ok(`${sc.K} 戻した後の md5 が前と同じ（違えば「足さない」に移して報告）`, same, `${m0}→${m1}・${e0}→${e1}`);
  });
}
/** 保存の rpc を名前で 1 回ずつ通す（店はサンプル店だけ）。押す間だけ arm する＝pressN の名前 */
const storeRule = (name: string, rpc: string, sid: string): WriteRule => ({ name, rpc, when: (b) => !!b && (!("p_store_id" in b) || b.p_store_id === sid) });
async function saveBy(g: PG, name: string, rpc: string, btn: Locator): Promise<boolean> {
  const res = await pressN(g, [name], isRpc(rpc), 1, null, () => btn.first().click());
  await settle(g.p, 1200);
  return allOk(res);
}
async function stageI(): Promise<void> {
  const s1 = X.s1;
  setFence({ stage: "B", S: s1.id, allow: [s1.id] });
  const S: SetScene[] = [
    { K: "S3-50", label: "シフト › スタッフ（シフトの許可のあるスタッフ・枠の ◯× と説明）", who: "owner", url: "/staff",
      extra: "select md5(string_agg(m.id::text || ':' || m.can_shift::text, ',' order by m.id)) m from public.memberships m where m.store_id = $1",
      // ★相談役 12/10 20:25 の決め 2：今いる人を変えない決まりの例外＝この 1 場面の、「写し1209S スタッフ会計なし」のシフトの許可（can_shift）1 つだけ。
      //   撮る前の値を読む → ON にして撮る → 元へ戻す → 戻した値が前と同じかを読む。同じでなければその場で止める（NG＝次の場面を流さない）。ほかの許可（会計・顧客・締め・取消）は送る値が前と同じ時だけ通す。
      rules: () => [{ name: "S3-50 シフトの許可 ON（rpc set_staff_perms）", rpc: "set_staff_perms", when: (b) => !!b && !!S350.mid && b.p_membership_id === S350.mid && b.p_can_shift === true && s350Same(b) },
        { name: "S3-50 戻す（rpc set_staff_perms）", rpc: "set_staff_perms", when: (b) => !!b && !!S350.mid && b.p_membership_id === S350.mid && b.p_can_shift === S350.before && s350Same(b) }],
      change: async (g) => {
        const mid = await memOf(NAME.staffNoReg); if (!mid) { ok(`S3-50 「${NAME.staffNoReg}」が在る`, false); return false; }
        const r0 = await s350Read(mid); if (!r0) { ok("S3-50 撮る前の許可を読めた", false); return false; }
        S350.mid = mid; S350.before = r0.can_shift; S350.rest = r0;
        rec(`S3-50 撮る前：シフトの許可 ${r0.can_shift}・会計 ${r0.can_register}・顧客 ${r0.can_crm}・締め ${r0.can_close}・取消 ${r0.can_reopen}`);
        if (r0.can_shift) { rec("S3-50 もう ON＝押さない（撮るだけ・戻す物なし）"); return true; }
        return saveBy(g, "S3-50 シフトの許可 ON（rpc set_staff_perms）", "set_staff_perms", g.p.locator(".nox-srow2", { hasText: NAME.staffNoReg }).locator('.nox-perms button[title="シフト権限を切り替え"]') /* ★12/10 21:39 決まり d：札は「シフト」＋注の印「*」＝字の頭で探す */);
      },
      restore: async (g) => {
        if (!S350.mid) return false;
        const now = await s350Read(S350.mid);
        if (now && now.can_shift !== S350.before) { const okp = await saveBy(g, "S3-50 戻す（rpc set_staff_perms）", "set_staff_perms", g.p.locator(".nox-srow2", { hasText: NAME.staffNoReg }).locator('.nox-perms button[title="シフト権限を切り替え"]') /* ★12/10 21:39 決まり d：札は「シフト」＋注の印「*」＝字の頭で探す */); if (!okp) L(`  ★S3-50 戻すの送りが通らない`); }
        const r1 = await s350Read(S350.mid);
        const same = !!r1 && !!S350.rest && (["can_shift", "can_register", "can_crm", "can_view_backs", "can_close", "can_reopen"] as const).every((k) => r1[k] === S350.rest![k]);
        rec(`S3-50 戻した後：シフトの許可 ${r1?.can_shift}・会計 ${r1?.can_register}・顧客 ${r1?.can_crm}・締め ${r1?.can_close}・取消 ${r1?.can_reopen}`);
        ok("S3-50 戻した許可が撮る前と同じ（違えばここで止める＝相談役に報告）", same);
        if (!same) FATAL = "S3-50 戻した許可が前と違う（今いる人の例外の場面）";
        return same;
      },
      shot: async (g, w) => { rec(`S3-50（${w}）スタッフのログインの画面は A-0（Agoora の手で初回のパスワード変更）の後＝ここはオーナーの側の許可の欄だけ撮る`); await snap(g.p, "S3-50", `wa_S3-50_staff_perm_shift_owner_w${w}_prod`, "view"); } },
    { K: "S3-49", label: "シフト作成 › ② シフト配置 › 必要人数（曜日・時間帯別）", who: "mgr", url: "/shift",
      extra: "select md5(coalesce(string_agg(to_jsonb(n)::text, ',' order by n.id), '')) m from public.staffing_needs n where n.store_id = $1",
      rules: (sid) => [storeRule("S3-49 必要人数（rpc set_staffing_need）", "set_staffing_need", sid), storeRule("S3-49 戻す（rpc set_staffing_need）", "set_staffing_need", sid)],
      change: async (g) => { await clickOk(g.p.locator("button", { hasText: /シフト配置/ }), "「② シフト配置」"); g.armed.add("S3-49 必要人数（rpc set_staffing_need）"); return saveBy(g, "S3-49 必要人数（rpc set_staffing_need）", "set_staffing_need", g.p.locator("button", { hasText: exact("保存") })); },
      restore: async (g) => { await clickOk(g.p.locator("button", { hasText: /シフト配置/ }), "「② シフト配置」"); g.armed.add("S3-49 戻す（rpc set_staffing_need）"); return saveBy(g, "S3-49 戻す（rpc set_staffing_need）", "set_staffing_need", g.p.locator("button", { hasText: exact("保存") })); },
      shot: async (g, w) => snap(g.p, "S3-49", `wa_S3-49_staffing_need_mgr_w${w}_prod`, "full").then(() => undefined) },
    { K: "S3-17", label: "店舗設定 › キャスト画面 › 休みの希望の締切", who: "owner", url: "/master/store-profile?tab=mine",
      rules: (sid) => [storeRule("S3-17 締切（rpc set_store_mine_settings）", "set_store_mine_settings", sid), storeRule("S3-17 戻す（rpc set_store_mine_settings）", "set_store_mine_settings", sid)],
      change: async (g) => { g.armed.add("S3-17 締切（rpc set_store_mine_settings）"); return saveBy(g, "S3-17 締切（rpc set_store_mine_settings）", "set_store_mine_settings", g.p.locator("button", { hasText: exact("保存") })); },
      restore: async (g) => { g.armed.add("S3-17 戻す（rpc set_store_mine_settings）"); return saveBy(g, "S3-17 戻す（rpc set_store_mine_settings）", "set_store_mine_settings", g.p.locator("button", { hasText: exact("保存") })); },
      shot: async (g, w) => snap(g.p, "S3-17", `wa_S3-17_off_deadline_owner_w${w}_prod`, "view").then(() => undefined) },
    { K: "S3-36", label: "ホーム・月報 TOP5（売上の基準「小計」の店の注）", who: "mgr", url: "/dashboard", afterJ: true, rules: () => [], change: async () => false, restore: async () => false, shot: async () => undefined },
    { K: "S3-14", label: "日報 › 売掛 タブ（「売掛を使う」が OFF の店）", who: "mgr", url: "/report", afterJ: true, rules: () => [], change: async () => false, restore: async () => false, shot: async () => undefined },
    { K: "S3-68", label: "マスタ › 店舗設定 › シフト（打刻の 3 択の側の赤い 1 行・打刻は選ぶだけ・判定方法の保存を戻す）", who: "owner", url: "/master/store-profile?tab=shift",
      rules: (sid) => [storeRule("S3-68 判定方法（rpc set_store_pay_time_basis）", "set_store_pay_time_basis", sid), storeRule("S3-68 戻す（rpc set_store_pay_time_basis）", "set_store_pay_time_basis", sid)],
      change: async (g) => { g.armed.add("S3-68 判定方法（rpc set_store_pay_time_basis）"); return saveBy(g, "S3-68 判定方法（rpc set_store_pay_time_basis）", "set_store_pay_time_basis", g.p.locator("button", { hasText: exact("保存") })); },
      restore: async (g) => { g.armed.add("S3-68 戻す（rpc set_store_pay_time_basis）"); return saveBy(g, "S3-68 戻す（rpc set_store_pay_time_basis）", "set_store_pay_time_basis", g.p.locator("button", { hasText: exact("保存") })); },
      shot: async (g, w) => snap(g.p, "S3-68", `wa_S3-68_punch_red_owner_w${w}_prod`, "view").then(() => undefined) },
    { K: "S3-82", label: "店舗設定 › キャスト画面 のシフトの提出の方式の ⓘ（オーナーの側だけ）", who: "owner", url: "/master/store-profile?tab=mine",
      rules: (sid) => [storeRule("S3-82 提出の方式（rpc set_cast_shift_request_mode）", "set_cast_shift_request_mode", sid), storeRule("S3-82 戻す（rpc set_cast_shift_request_mode）", "set_cast_shift_request_mode", sid)],
      change: async (g) => { g.armed.add("S3-82 提出の方式（rpc set_cast_shift_request_mode）"); return saveBy(g, "S3-82 提出の方式（rpc set_cast_shift_request_mode）", "set_cast_shift_request_mode", g.p.locator("button", { hasText: exact("保存") })); },
      restore: async (g) => { g.armed.add("S3-82 戻す（rpc set_cast_shift_request_mode）"); return saveBy(g, "S3-82 戻す（rpc set_cast_shift_request_mode）", "set_cast_shift_request_mode", g.p.locator("button", { hasText: exact("保存") })); },
      shot: async (g, w) => { await clickOk(g.p.locator("button[aria-label*='説明'], .nox-info").first(), "ⓘ"); await snap(g.p, "S3-82", `wa_S3-82_request_mode_info_owner_w${w}_prod`, "view"); } },
    { K: "S3-93", label: "マスタ › スタッフ・システム › キオスク端末 ›「この端末で使う機能」の保存の後の字", who: "owner", url: "/master/system",
      extra: "select md5(coalesce(string_agg(d.id::text || ':' || coalesce(to_jsonb(d)->>'features', '') , ',' order by d.id), '')) m from public.kiosk_devices d where d.store_id = $1",
      rules: () => [], change: async (g) => { rec("S3-93 端末の機能の保存の口は流す前に確かめる（POST /api/kiosk/* の名前を api に足す）＝下書きでは押さない"); void g; return false; }, restore: async () => false,
      shot: async (g, w) => snap(g.p, "S3-93", `wa_S3-93_kiosk_features_owner_w${w}_prod`, "view").then(() => undefined) },
    { K: "S3-97", label: "マスタ › 待遇プラン ›「前借り（貸付）の取扱いに同意」（「基本・保証」を OFF にして撮り、戻す）", who: "owner", url: "/master/cast-comp/systems",
      rules: (sid) => [storeRule("S3-97 使う制度（rpc set_comp_component）", "set_comp_component", sid), storeRule("S3-97 戻す（rpc set_comp_component）", "set_comp_component", sid)],
      change: async (g) => { g.armed.add("S3-97 使う制度（rpc set_comp_component）"); return saveBy(g, "S3-97 使う制度（rpc set_comp_component）", "set_comp_component", g.p.locator("button", { hasText: /基本・保証/ })); },
      restore: async (g) => { g.armed.add("S3-97 戻す（rpc set_comp_component）"); return saveBy(g, "S3-97 戻す（rpc set_comp_component）", "set_comp_component", g.p.locator("button", { hasText: /基本・保証/ })); },
      shot: async (g, w) => { await go(g.p, "/master/cast-comp/plan", 3000); await snap(g.p, "S3-97", `wa_S3-97_advance_consent_owner_w${w}_prod`, "full"); } },
  ];
  await beforeAfter("I", async () => { for (const sc of S) await setScene(sc); });
  rec(`I 分け 2＝${S.length} 場面（うち段 J の後 ${S.filter((x) => x.afterJ).length}＝S3-36・S3-14）`);
}

// ───────── 段 J：分け 3（伝票 14・★下書きだけ） ─────────
//   入金は現金と売掛だけ（カード・Stripe の道は名簿に入れない）。作った伝票は段 Z で「伝票取消」理由「写しの材料の片づけ」。
//   会計済み・取消済みの形（S4-6）は撮った後に閉じる。S4-6 の退店したキャストの形は段 K の S5-13 の後。
const J_DRAFT_ONLY = false; // ★相談役 12/10 21:25 の 3：門 4 の後に流してよい（前は true）
const CONFIRMED_I = new Set(["S3-50"]); // ★12/10 21:4x：押す所を確かめた段 I の場面だけ押す（README 2 節 3）
const SKIP_K0 = true; // ★12/10 21:4x：仮の人を使う場面が A-0 待ち・押す所の未確かめで流れない＝人だけ増やさない // ★前の条件の読み（README の頭）：この会社の伝票は「伝票の指紋」と 0301〜0303 の当てる会社の範囲に入っている＝相談役の合図まで流さない
const JN = (K: string) => ({ ...WN(K), EXT: `${K} 延長（rpc check_extension_add）`, NOM: `${K} 指名（rpc check_set_nominations）`, START: `${K} 着席の時刻（rpc check_set_started_at）`,
  TEND: `${K} ◯時で終わり（rpc check_set_time_end）`, PAY: `${K} 入金（rpc check_pay・現金か売掛だけ）`, CLOSE: `${K} 会計を完了（rpc check_close）`, KEEP: `${K} 会計前のキープ（rpc bottle_keep_register）`,
  OVADD: `${K} まだいらっしゃる（rpc check_overstay_add）` });
function jRules(K: string): WriteRule[] {
  const N = JN(K);
  return [
    ...regRules(K).filter((r) => r.rpc !== "check_void"),
    { name: N.VOID, rpc: "check_void", when: (b, g) => !!b && inChks(g, b.p_check_id) && b.p_reason === VOID_REASON },
    { name: N.EXT, rpc: "check_extension_add", when: (b, g) => !!b && inChks(g, b.p_check_id) },
    { name: N.NOM, rpc: "check_set_nominations", when: (b, g) => !!b && inChks(g, b.p_check_id) },
    { name: N.START, rpc: "check_set_started_at", when: (b, g) => !!b && inChks(g, b.p_check_id) },
    { name: N.TEND, rpc: "check_set_time_end", when: (b, g) => !!b && inChks(g, b.p_check_id) },
    { name: N.PAY, rpc: "check_pay", when: (b, g) => !!b && inChks(g, b.p_check_id) && (b.p_method === "cash" || b.p_method === "ar") && nul(b.p_method_detail) },
    { name: N.CLOSE, rpc: "check_close", when: (b, g) => !!b && inChks(g, b.p_check_id) && isKey(b.p_idem_key) },
    { name: N.KEEP, rpc: "bottle_keep_register", when: (b) => !!b && b.p_store_id === X.s1.id },
    { name: N.OVADD, rpc: "check_overstay_add", when: (b, g) => !!b && inChks(g, b.p_check_id) },
  ];
}
const J_SCENES: { K: string; label: string; need: string }[] = [
  { K: "S4-37", label: "「着席の時刻を直す」を開く場所・スタッフとキャストの伝票にボタンが出ない形", need: "開卓" },
  { K: "S4-38", label: "「着席の時刻を直す」と「◯時で終わり」の窓（延長が手動の店）", need: "開卓" },
  { K: "S4-40", label: "「◯時で終わり」を保存した後の上の段のボタンの札", need: "開卓・◯時で終わり" },
  { K: "S4-39", label: "「着席の時刻を直す」入金の後（現金）", need: "開卓・現金の入金" },
  { K: "S4-43", label: "「◯時で終わり」入金の後（現金）", need: "開卓・現金の入金" },
  { K: "S4-44", label: "「まだいらっしゃる」の「追加の額を出して入金へ」の後（現金）", need: "開卓・まだいらっしゃる・現金の入金" },
  { K: "S4-45", label: "下の固定の帯の「会計を完了」（先払いの答えの無い時）", need: "開卓・会計の完了" },
  { K: "S4-6", label: "レジ › 会計済みの伝票（退店したキャストの伝票は段 K の S5-13 の後）", need: "会計済み・取消済みの伝票" },
  { K: "S4-5", label: "上の段の −／＋（セットの時間を過ぎた後の「＋」）＝入れるかは今の形で決める", need: "開卓（時間を過ぎる）" },
  { K: "S4-34", label: "顧客 › 詳細 › 来店状況「キープ / 売掛」・日報 › 売掛", need: "売掛の入金・会計前のキープ" },
  { K: "S4-24", label: "会計設定の登録番号 → 紙の領収書・台帳・プリンタ", need: "登録番号（2 の形で戻す）・会計済み" },
  { K: "S4-80", label: "レジ › 指名・席 の ⓘ", need: "開卓" },
  { K: "S4-81", label: "レジ › 会計 ›「カスタム明細を追加」の折りたたみの札（開くだけ）", need: "開卓" },
  { K: "S4-79", label: "入金のある伝票で指名料を変えた時の断り", need: "開卓・指名・現金の入金" },
];
async function stageJ(): Promise<void> {
  if (J_DRAFT_ONLY) { ok("J 段 J は下書きだけ（前の条件の読みで伝票の指紋・0301〜0303 の当てる会社の範囲に入っていた＝相談役の合図まで流さない）", false); return; }
  const s1 = X.s1;
  setFence({ stage: "B", S: s1.id, allow: [s1.id] });
  await beforeAfter("J", async () => {
    for (const sc of J_SCENES) {
      await part(sc.K, `${sc.label}（要る物：${sc.need}）`, async () => {
        const why = await preReg(s1.id, 30); if (why) { rec(`${sc.K} 流さない：${why}`); return; }
        const seat = (await freeSeat(s1.id))!;
        await withPage({ key: sc.K, rules: jRules(sc.K) }, "mgr", `${sc.K}（店長）`, async (g) => {
          const chk = await openCheckUi(sc.K, g, s1.id, seat, 1);
          if (!chk) return;
          J_MADE.push({ K: sc.K, chk, seat: seat.name });
          for (const w of [1280, 390]) { await g.p.setViewportSize({ width: w, height: 900 }); await settle(g.p, 800); await snap(g.p, sc.K, `wa_${sc.K}_mgr_w${w}_prod`, "view"); }
        }, s1.id);
      });
    }
  });
}
const J_MADE: { K: string; chk: string; seat: string }[] = [];

// ───────── 段 K：分け 4c（16） ─────────
async function stageK(): Promise<void> {
  const s1 = X.s1;
  setFence({ stage: "B", S: s1.id, allow: [s1.id] });
  const tK = new Date().toISOString();
  await beforeAfter("K", async () => {
    // 名簿の足し（0 節 1〜3）：仮の人をサンプル店に作る（メール無し・PIN 無し＝初期パスワードの窓は閉じるだけ・撮らない）
    await part("K0", "仮の人を作る（写し キャスト1・2／写し スタッフ1・2・メール無し・PIN 無し）", async () => {
      if (SKIP_K0) { rec("K0 作らない：仮の人を使う場面（S5-13・11・12・105・69）が A-0 待ちか押す所の未確かめで流れない＝人だけ増やさない"); return; }
      await makeCast("K0a", s1, ADD.castT); await makeCast("K0b", s1, ADD.castR);
      await makeStaff("K0c", s1, ADD.staffT, "staff", false); await makeStaff("K0d", s1, ADD.staffU, "staff", false);
    });
    const open1 = (K: string, label: string, who: Who, url: string, after?: (g: PG, w: number) => Promise<void>) => part(K, label, async () => {
      for (const w of [1280, 390]) await withPage({ key: `${K}_w${w}`, rules: [] }, who, `${K}（${WHO_JA[who]}・${w}）`, async (g) => {
        if (!(await go(g.p, url, 4000))) return;
        if (after) await after(g, w); else await snap(g.p, K, `wa_${K}_w${w}_prod`, "view");
      }, s1.id, w);
    });
    await open1("S5-92", "自分のシフト › スタッフシフトの板（◯× は押さない）", "staffNoReg", "/shift/mine");
    await part("S5-95", "ホーム「本日の同伴」", async () => { rec("S5-95 0 以外の数は段 J の同伴の伝票の後＝段 J が下書きだけの間は 0 の形だけ撮る"); });
    await open1("S5-95a", "ホーム「本日の同伴」（レジを開けるスタッフ・0 の形）", "staffReg", "/dashboard");
    await open1("S5-95b", "ホーム「本日の同伴」（レジを開けないスタッフ・0 の形）", "staffNoReg", "/dashboard");
    await open1("S5-94", "給与 › 勤怠（スタッフ）› 「＋ 日を追加・修正」の暦で「›」（開くだけ）", "mgr", "/payroll?tab=attendance-staff", async (g, w) => {
      await clickOk(g.p.locator("button", { hasText: /日を追加・修正/ }), "「＋ 日を追加・修正」"); await settle(g.p, 600);
      await clickOk(g.p.locator(".nox-modal-card button", { hasText: exact("›") }), "暦の「›」"); await settle(g.p, 600);
      await snap(g.p, "S5-94", `wa_S5-94_cal_next_mgr_w${w}_prod`, "view");
      await closeModal(g.p, ".nox-modal-card");
    });
    await part("S5-104", "シフト作成 › 承認待ちの見出し「承認待ちなし（確認待ち N 件）」", async () => {
      rec("S5-104 確認待ち 1 件以上の形はキャストの書込（確定シフトの確認）が要る＝4a の見込み・ここは 0 件の形を開くだけ");
    });
    await open1("S5-104a", "シフト作成の見出し（0 件の形）", "mgr", "/shift");
    await part("S5-105", "ホーム › 本日の出勤・今日のシフト（調整中のシフトを置いて撮り、消す）", async () => {
      const cid = await one<{ id: string }>("select id::text id from public.casts where store_id = $1 and name = $2", [s1.id, ADD.castT]);
      if (!cid) { if (SKIP_K0) { rec(`S5-105 流さない：仮の人「${ADD.castT}」を作っていない（K0）`); return; } ok(`S5-105 「${ADD.castT}」が在る`, false); return; }
      const N = { SET: "S5-105 シフトを置く（rpc shift_set）", RM: "S5-105 シフトを消す（rpc shift_remove）" };
      await withPage({ key: "S5-105", rules: [{ name: N.SET, rpc: "shift_set", when: (b) => !!b && b.p_cast_id === cid.id }, { name: N.RM, rpc: "shift_remove", when: (b) => !!b && (b.p_cast_id === cid.id || isKey(b.p_shift_id)) }] }, "mgr", "S5-105（店長）", async (g) => {
        if (!(await go(g.p, "/shift", 4000))) return;
        rec("S5-105 シフトを置く押す所（今日の行の「写し キャスト1」）は流す前に確かめる＝下書きは押す口と名前だけ");
        await go(g.p, "/dashboard", 3000);
        for (const w of [1280, 390]) { await g.p.setViewportSize({ width: w, height: 900 }); await settle(g.p, 600); await snap(g.p, "S5-105", `wa_S5-105_today_mgr_w${w}_prod`, "view"); }
      }, s1.id);
    });
    await part("S5-47", "レジ › 伝票 ›「指名・席」タブ（指名を付ける＝伝票が要る）", async () => { rec("S5-47 開いている伝票が要る＝段 J の後（段 J が下書きだけの間は流さない）"); });
    for (const [K, who, nm] of [["S5-19", "mgr", ADD.plan1], ["S5-77", "owner", ADD.plan2]] as const) {
      await part(K, `待遇プランを作って複製（${nm}・今いる人に付けない・撮った後に消せる物は消す）`, async () => {
        const N = { MK: `${K} プランを作る（rpc set_comp_plan）`, DUP: `${K} 複製（rpc comp_plan_duplicate）` };
        await withPage({ key: K, rules: [{ name: N.MK, rpc: "set_comp_plan", when: (b) => !!b && b.p_store_id === s1.id && b.p_name === nm }, { name: N.DUP, rpc: "comp_plan_duplicate", when: (b) => !!b && isKey(b.p_plan_id) }] }, who, `${K}（${WHO_JA[who]}）`, async (g) => {
          if (!(await go(g.p, "/master/cast-comp/plan", 4000))) return;
          rec(`${K} 作る・複製の押す所は流す前に確かめる（名前「${nm}」・複製の名前は画面の既定＝「${nm}」を含む見込み）`);
          for (const w of [1280, 390]) { await g.p.setViewportSize({ width: w, height: 900 }); await settle(g.p, 600); await snap(g.p, K, `wa_${K}_plan_dup_w${w}_prod`, "full"); }
        }, s1.id);
        const left = await q<{ name: string }>("select name from public.comp_plans where store_id = $1 and name like '写し プラン%'", [s1.id]).catch(() => [] as { name: string }[]);
        rec(`${K} 残ったプラン（消す道が無ければ残す＝記録）：${left.map((r) => r.name).join("・") || "なし"}`);
      });
    }
    await part("S5-13", `キャスト › 詳細 › 状態 › 退店（${ADD.castR} だけ）`, async () => {
      rec(`S5-13 退店の口（POST /api/auth/retire）は「${ADD.castR}」の cast_id の時だけ通す＝流す前に送る形を確かめる`);
    });
    await part("S5-11", `スタッフ › 編集 › 働き方（${ADD.staffT} だけ・保存して戻す）`, async () => { rec("S5-11 働き方の保存の口（rpc staff_contract_set）を仮の人の membership の時だけ通す"); });
    await part("S5-12", `スタッフ › 編集 › 在籍を解除（${ADD.staffU} だけ）`, async () => { rec("S5-12 在籍の解除の口（POST /api/auth/retire）を仮の人の membership の時だけ通す"); });
    await part("S5-1", "レジの断り（打刻しない店の字・2 の形で戻す・押すのは断られる）", async () => { rec("S5-1 店を「打刻しない」にする保存は段 I の形（md5 を戻す）＝スタッフのログインは A-0 の後"); });
    await part("S5-3", "ホーム（打刻しない店）の「確定シフトの時間内にレジが使えます」", async () => { rec("S5-3 #1 と同じ店の設定（2 の形で戻す）"); });
    await part("S5-69", `監査 › 機微アクセス と 役割の変更の行（${ADD.staffT} を店長にして戻す・オーナーにしない）`, async () => {
      const N = { R1: "S5-69 役割（rpc set_membership_role・店長へ）", R0: "S5-69 役割（rpc set_membership_role・スタッフへ戻す）" };
      const mid = await memOf(ADD.staffT); if (!mid) { if (SKIP_K0) { rec(`S5-69 役割の変更は流さない：仮の人「${ADD.staffT}」を作っていない（K0）＝監査の画面を開くだけ`); } else { ok(`S5-69 「${ADD.staffT}」が在る`, false); return; } }
      await withPage({ key: "S5-69", rules: [{ name: N.R1, rpc: "set_membership_role", when: (b) => !!b && b.p_membership_id === mid && b.p_role === "manager" }, { name: N.R0, rpc: "set_membership_role", when: (b) => !!b && b.p_membership_id === mid && b.p_role === "staff" }] }, "owner", "S5-69（オーナー）", async (g) => {
        if (!(await go(g.p, "/audit", 4000))) return;
        rec("S5-69 役割を変える押す所はスタッフの編集の窓＝流す前に確かめる・機微情報を開く読みは QUIET_STOP で止まる（監査に「見た」を残さない）");
        for (const w of [1280, 390]) { await g.p.setViewportSize({ width: w, height: 900 }); await settle(g.p, 600); await snap(g.p, "S5-69", `wa_S5-69_audit_owner_w${w}_prod`, "view"); }
      }, s1.id);
    });
    await open1("S5-98", "待遇プラン › スライド・ポイントの段の注意（保存しない）", "owner", "/master/cast-comp/plan");
    await open1("S5-102", "給与 › 勤怠（キャスト）の 1 日の直しの窓の区分のボタン（開くだけ）", "mgr", "/payroll?tab=attendance-cast");
    await keepNow("K", tK);
  });
}

// ───────── 段 Z：終わりの片づけ（★段 J と同じく下書きだけ） ─────────
async function stageZ(): Promise<void> {
  if (J_DRAFT_ONLY) { ok("Z 段 Z は下書きだけ（段 J を流さない間は作った伝票が無い）", false); return; }
  const s1 = X.s1;
  setFence({ stage: "B", S: s1.id, allow: [s1.id] });
  const open = await q<{ id: string; seat: string }>(`select c.id::text id, coalesce(s.name, '') seat from public.checks c left join public.seats s on s.id = c.seat_id
     where c.org_id = $1 and c.store_id = $2 and c.status = 'open' order by c.started_at`, [X.org, s1.id]);
  rec(`Z 開いている伝票 ${open.length} 件（この会社・サンプル店）`);
  for (const o of open) {
    await withPage({ key: "Z", rules: [{ name: "Z 伝票取消（rpc check_void）", rpc: "check_void", when: (b) => !!b && b.p_check_id === o.id && b.p_reason === VOID_REASON }] }, "mgr", `Z 伝票取消 ${o.id.slice(0, 8)}`, async (g) => {
      await regOpen(g.p, o.seat);
      await clickOk(g.p.locator(".nox-checkview button", { hasText: exact("伝票取消") }), "「伝票取消」"); await g.p.waitForTimeout(500);
      const md = g.p.locator(REG.MODAL, { has: g.p.locator("h3", { hasText: "伝票を取消します" }) }).first();
      await md.locator("input").first().fill(VOID_REASON).catch(() => undefined);
      g.armed.add("Z 伝票取消（rpc check_void）");
      const res = await pressN(g, ["Z 伝票取消（rpc check_void）"], isRpc("check_void"), 1, null, () => md.locator("button", { hasText: exact("取消する") }).first().click());
      await settle(g.p, 1500);
      ok(`Z ${o.id.slice(0, 8)} を「伝票取消」（理由「${VOID_REASON}」）`, allOk(res), resText(res));
    }, s1.id);
  }
  const left = await one<{ n: number }>("select count(*)::int n from public.checks where org_id = $1 and status = 'open'", [X.org]);
  ok("Z 終わり：この会社の開いている伝票 0（0301〜0303 の柵「延長の行のある開いている伝票 0」を壊さない）", left?.n === 0, `${left?.n ?? "-"} 件`);
}

// ═════════════════════════════ 本体 ═════════════════════════════
const t0 = new Date().toISOString();
let ctxOk = false;
try {
  L(`walk_add43_1210 段 ${STAGE}${FROM_A5 ? "（--from=A5）" : ""}${DRY ? "（--dry）" : ""}・置き場 ${OUT.replace(os.homedir(), "~")}・印 ${MARK_IN_REPO ? "repo の docs/tmp" : "repo の外"}`);
  await loadCtx(); ctxOk = true;
  await loadStable();
  await loadPeople();
  if (!PEOPLE.get("owner")) throw new Error("オーナーが居ない＝止める");
  L(`md5（始め）：${md5Text(await md5Rows())}`);
  await launch();
  if (STAGE === "A") await stageA();
  else if (STAGE === "B") { if (DRY) setFence({ stage: "B", S: X.s1.id, allow: [X.s1.id] }); await stageB(); }
  else if (STAGE === "C") await stageC();
  else if (STAGE === "D") await stageD();
  else if (STAGE === "G") await stageG();
  else if (STAGE === "H") await stageH();
  else if (STAGE === "I") await stageI();
  else if (STAGE === "J") await stageJ();
  else if (STAGE === "K") await stageK();
  else if (STAGE === "Z") await stageZ();
  else await stageE();
} catch (e) {
  ok("台本のエラー（止めた）", false, String((e as Error).message ?? e).slice(0, 300));
} finally {
  // 後始末の読み（NG・柵で止めた時も走る）
  try {
    if (ctxOk) {
      L(`後始末の読み：md5（終わり）：${md5Text(await md5Rows())}`);
      await readIRoHa("後始末の読み");
      const au = await q<{ action: string; n: number }>("select action, count(*)::int n from public.audit_logs where org_id = $1 and at >= $2::timestamptz group by 1 order by 1", [X.org, t0]);
      L(`既定で止めた送り＝set_cast_guarantee（引数が全部 null）と payroll/preview（NG に数えない・本番に届いていない）：${CASTS_QUIET.length} 本${CASTS_QUIET.length ? "＝" + [...new Set(CASTS_QUIET)].map((x) => `${x}×${CASTS_QUIET.filter((y) => y === x).length}`).join("・") : ""}`);
      L(`後始末の読み：この回の監査（この会社）＝${au.map((a) => `${a.action} ${a.n}`).join("・") || "なし"}`);
    }
  } catch (e) { L(`！後始末の読みの失敗 ${String(e).slice(0, 160)}`); }
  // ★12/10 11:50 相談役の答え 1：終わりの片づけで止まる件＝1 つずつ時間を測り、30 秒で打ち切る（止まっても後始末の読みは済んでいる）
  const tclean = async (label: string, fn: () => Promise<unknown>, ms = 30000) => {
    const t = Date.now(); let to: ReturnType<typeof setTimeout> | undefined;
    const r = await Promise.race([fn().then(() => "済み", (e) => `失敗 ${String(e).slice(0, 80)}`), new Promise<string>((res) => { to = setTimeout(() => res(`★${ms / 1000} 秒で打ち切り`), ms); })]);
    clearTimeout(to); LG.L(`  片づけ ${label}：${r}（${Date.now() - t} ms）`);
  };
  for (const [i, s] of sessions.entries()) await tclean(`セッションの終わり ${i + 1}／${sessions.length}`, () => endSession(s));
  await tclean("ブラウザを閉じる", () => closeAll(), 10000); // ★12/10：walk_1125_common.mts:41 の browser.close() が戻らない（msedge headless）＝10 秒で打ち切り、最後に process.exit で終える（playwright は終わりの時に起こしたブラウザを消す）
  await tclean("DB の接続を閉じる", () => c.end());
  const ngs = Object.entries(R).filter(([, v]) => !v).length;
  L(`終わり：段 ${STAGE}${FROM_A5 ? "（--from=A5）" : ""}${DRY ? "（--dry）" : ""}・判定 ${Object.keys(R).length}・NG ${ngs}・BLOCKED ${BLOCKS.length} 行${FATAL ? `・★柵で止めた（${FATAL}）` : ""}`);
  unmark();
  process.exitCode = ngs > 0 || FATAL ? 1 : 0;
  const hs = (process as unknown as { _getActiveHandles: () => { constructor?: { name?: string } }[] })._getActiveHandles().map((h) => h.constructor?.name ?? "?");
  LG.L(`  片づけの後に残った物（数）：${hs.length ? Object.entries(hs.reduce<Record<string, number>>((a, k) => ((a[k] = (a[k] ?? 0) + 1), a), {})).map(([k, n]) => `${k} ${n}`).join("・") : "なし"}`);
  process.exit(process.exitCode); // ★12/10：「終わり」の後も node が残った（ブラウザの子のプロセス）＝ここで終える
}
