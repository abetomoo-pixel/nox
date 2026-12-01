// walk_h2.mts（束 H-2 の「本番の画面」の写し・場面 259・137・263・40・121・273a・273b・155・119）— 起草＝補助（2026-12-01）。流すのは開発の CC（補助は 1 度も流していない・DB にもブラウザにも繋いでいない・型も流していない）。
//   本番 https://noxapp.jp。束 H-2（commit 41cd28ad・mig 0263 receipt_regdate_119／0264 kiosk_reissue_revoke_121 は Agoora が本番へ）がもう本番に出ている前提＝patch を当てたり戻したりしない（作業ツリーには触らない・git も呼ばない）。
//   枠（頭の柵・頭の読み・店 A1 の控えとの照らし・made／before／restore・W()・通り道・--only・--dry・--restore-only・写しの帯・札・拡大の範囲）は docs/tmp/walk_h1b_1130/walk_h1b.mts と同じ（字もほぼ同じ）。違う所は WALK_H2.md の 0-4。
//   ★h1b の本番の下稽古で足した物を最初から入れた：READ_COMMON に pricing_resolve・auth_cast_id／137 の色の比べ＝同じ画面のほかの主のボタンの実際の背景色（var() は .nox-dark の外で透明に読める＝log には残す）。
//   ★控えと写しの置き場＝docs/tmp/walk_h2_runs/（台本のフォルダ docs/tmp/walk_h2_1201/ には 1 つも書かない）。
//     回ごとに docs/tmp/walk_h2_runs/<時刻>_<場面>/ を新しく作り、log.txt・restore.txt・写し・dialogs.json をそこへ書く。made.txt と before.txt は docs/tmp/walk_h2_runs/ の直下（今の回の控え）。
//     次の回の頭で、戻し済みの made.txt と before.txt だけを、その回のフォルダへ移す（消さない）。開発の CC が tee で書いたログ（walk_h2_runs/ の直下の別の名前）は動かさない。
//   人＝検査用の会社 NOX-VERIFY-A の seed の人（オーナー nox-verify-owner-a／店 A1 の店長 nox-verify-manager-a1）。共通部の admin の generateLink → verifyOtp のセッション（パスワードも PIN も入れない）。新しい auth の人は作らない。
//     スタッフ nox-verify-staff-a1 はログインしない（273a／273b の材料のシフトの持ち主＝所属の番号を読むだけ）。119 の公開ページはログインしていない端末（cookie なし）で開くだけ。
//   書く先＝NOX-VERIFY-A の店 A1 の中だけ。本物の店・公開デモ・TEST CLUB・NOX-VERIFY-B には書かない。
//   ★画面からの書込：GET／HEAD／OPTIONS のほかは既定で全部止める。**通す書込は名前で並べた物だけ**（押す間・送る形・1 回ずつ）：
//     119（旗 --119-issue の時）＝領収書の発行 receipt_issue 2 本／121（12/01 作り替え）＝端末の route /api/kiosk/provision の provision・reissue・deactivate・delete 4 本。ほかの場面は 0 本。
//     確かめの窓（window.confirm）は既定で断る。進めるのは 121 の 3 つ（再発行＝新しい字と 1 字も違わない時・無効化＝形・削除＝字）だけ。155 の席の移動の窓は全部断る。
//   ★台本が本番に commit する直の文は W() だけが送る（材料の行と、店 A1 の設定の一時の切替＝273a の punch_mode・155 の time_mode・119 のインボイスの 3 列・273b の旗 staff_shift の店の行）。関数は直に呼ばない。
//   ★★残る監査の行の見込み＝119（--119-issue の時）の receipt_issue 2 行（＋off_duty_exempt 0〜2 行）・121 の kiosk_provision・kiosk_reissue_revoke・kiosk_deactivate・kiosk_delete 4 行。ほかは 0 行。
//   ★121 の端末のパスワード・ログインのメールは台本の変数の中だけ（SECRETS）＝log・made.txt・写しに出さない。
//   変える前の値＝before.txt／作った物＝made.txt（書く前に番号を保存）／場面の後すぐ戻す・終わり（finally）にもう 1 回戻す／戻した後に SELECT で前と比べて restore.txt。
//   途中で落ちて戻しが走らなかったとき：npx tsx docs/tmp/walk_h2_1201/walk_h2.mts --restore-only（made.txt と before.txt から戻すだけ・ブラウザもセッションも無し）。
//   使い方（repo の根から）: npx tsx docs/tmp/walk_h2_1201/walk_h2.mts [--only=259,137,…] [--dry] [--no-tx] [--restore-only] [--baseline-any] [場面の旗＝--119-issue・--155-no-auto・--155-skip-closed・--273a-no-store-mode]（--121-device は 12/01 に外した）
//     --dry＝下稽古＝本番に 1 行も commit しない：頭の読み → 場面ごとに、材料と読みと戻しの順を BEGIN…ROLLBACK の中で通す（--no-tx で飛ばす）→ 画面を読みだけで開く（書込は 1 本も通さない）。
//     --baseline-any＝店 A1 の控え（設定の md5・伝票 13・キャスト 2・打刻 218・シフト 1・領収書 0）と違っても進む（既定は材料を作る前に止まる）。
//     WALK_EXPECT=<束 H-2 のビルドにだけ入る文字> を付けると、/login の HTML にその文字がある事を先に見る（無ければ材料を作る前に止まる）。
import { BASE, logger, db, sessionOf, endSession, cookiesOf, launch, closeAll, pageWith, shot, type Sess } from "../walk_1125_common.mts";
import type { Page, Request as PwRequest } from "playwright-core";
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";

// ───────── 流さない時（walk_h1b.mts の頭と同じ形） ─────────
const T = "docs/tmp/"; const MARKNAME = "TRIAL_RUNNING_walk_h2_1201"; const MARK = T + MARKNAME;
if (!fs.existsSync(T + "walk_1125_common.mts")) { console.error("repo の根から流す（docs/tmp/walk_1125_common.mts が見えない）"); process.exit(2); }
const args = process.argv.slice(2);
const SCENE_KEYS = ["259", "137", "263", "40", "121", "273a", "273b", "155", "119"] as const; // 流す順（読みだけ → 材料の行だけの画面 → 店の設定を一時に変える場面（273a・155）→ 画面から書く 119 を最後）
type SceneKey = (typeof SCENE_KEYS)[number];
const BASE_FLAGS = ["--restore-only", "--dry", "--no-tx", "--baseline-any"];
const KEY_RE = SCENE_KEYS.join("|");
{ const bad = args.filter((a) => !BASE_FLAGS.includes(a) && !new RegExp(`^--only=(${KEY_RE})(,(${KEY_RE}))*$`).test(a) && !new RegExp(`^--(${KEY_RE})-[a-z0-9-]+$`).test(a)); if (bad.length) { console.error(`知らない引数：${bad.join(" ")}（使える物＝--only=${SCENE_KEYS.join(",")} ${BASE_FLAGS.join(" ")} と、場面の旗 --<場面>-<名前>）`); process.exit(2); } }
const stopNow = () => fs.existsSync(T + "F0_RUNNING") || fs.readdirSync(T).some((f) => f.startsWith("APPLYING_") || (f.startsWith("TRIAL_RUNNING_") && f !== MARKNAME));
if (stopNow()) { console.error("印がある（F0_RUNNING・APPLYING_・ほかの TRIAL_RUNNING_）＝流さない"); process.exit(2); }
{ const j = new Date(Date.now() + 9 * 3600_000); const hm = j.getUTCHours() * 60 + j.getUTCMinutes(); if (hm >= 345 && hm <= 400) { console.error("05:45〜06:40＝流さない（営業日の切り替わりと朝の入れ直しの前後）"); process.exit(2); } }
const RESTORE_ONLY = args.includes("--restore-only");
const DRY = args.includes("--dry");
const NO_TX = args.includes("--no-tx");
const BASELINE_ANY = args.includes("--baseline-any");
/** 場面の旗（--<場面>-<名前>）が付いているか。場面は flags に名前と訳を並べる（並べていない旗は頭で断る） */
const opt = (f: string) => args.includes(f);
const ONLY = (() => { const a = args.find((x) => x.startsWith("--only=")); return a ? new Set(a.slice(7).split(",").map((x) => x.trim() as SceneKey)) : null; })();
const wants = (k: SceneKey) => !ONLY || ONLY.has(k);

const SUPA = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").replace(/\/+$/, ""); // 共通部が .env.local を読んだ後の値（log には書かない）
const jst = () => new Date().toLocaleString("ja-JP", { timeZone: "Asia/Tokyo", hour12: false });
const stampOf = () => new Date(Date.now() + 9 * 3600_000).toISOString().replace(/[-:]/g, "").replace("T", "-").slice(0, 15); // JST の YYYYMMDD-HHMMSS
// ★控えと写しは台本のフォルダの外（docs/tmp/walk_h2_runs/）。台本のフォルダ（docs/tmp/walk_h2_1201/）にはこの台本は 1 つも書かない
const RUNS = "docs/tmp/walk_h2_runs";
const F_BEFORE = path.join(RUNS, "before.txt"), F_MADE = path.join(RUNS, "made.txt"); // 今の回の控え（戻すための正本）
const RUN_TAG = RESTORE_ONLY ? "restore" : `${ONLY ? [...ONLY].join("_") : "all"}${DRY ? "_dry" : ""}`;
const OUT = path.join(RUNS, `${stampOf()}_${RUN_TAG}`);                                // この回の物（log.txt・restore.txt・写し・dialogs.json）
const F_RESTORE = path.join(OUT, "restore.txt"), F_DIALOGS = path.join(OUT, "dialogs.json");

// ───────── 共通の定数 ─────────
const PREFIX = "写し1201H";                                    // 材料の名前の頭（キャスト・席・シフトの型・プラン・端末の名前など、名前の列がある物は必ずこの頭で始める）
const A1_ID = "0f748408-659a-4a94-8efd-8b093efb9dbd";         // 店 NOX-VERIFY-A1（名前で引いた番号と照らす）
const CTRL = { settings_md5: "0d8804a82a7eafaf39e59b2395030e66", checks: 13, casts: 2, punches: 218, shifts: 1, receipts: 0 }; // 開発の CC の控え（11/30 19:14 の after_check の値・h1b の回の後）。★12/01 の後に変わっていれば --baseline-any（推測＝head_read.sql で先に見る）
type Who = "owner" | "mgr" | "cast" | "staff";
const EMAIL: Record<Who, string> = { owner: "nox-verify-owner-a@example.com", mgr: "nox-verify-manager-a1@example.com", cast: "nox-verify-cast-a1a@example.com", staff: "nox-verify-staff-a1@example.com" };
const ROLE_OF: Record<Who, string> = { owner: "owner", mgr: "manager", cast: "cast", staff: "staff" };
const WHO_JA: Record<Who, string> = { owner: "オーナー", mgr: "店長", cast: "キャスト", staff: "スタッフ" };
const yen = (n: number) => "¥" + n.toLocaleString("ja-JP");
const monthAdd = (ym: string, n: number) => { const [y, m] = ym.split("-").map(Number); const d = new Date(Date.UTC(y, m - 1 + n, 1)); return d.toISOString().slice(0, 7); };
const ymdAdd = (ymd: string, n: number) => { const d = new Date(ymd + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const flat = (s: string) => s.replace(/\s+/g, " ").trim();
/** 長い文の照らし＝空白（改行・字の間の空き）だけを除いて、ほかの字は 1 字も略さず比べる */
const nows = (s: string) => s.replace(/\s+/g, "");
const sameText = (a: string | null | undefined, b: string) => a != null && nows(a) === nows(b);
const uniq = (a: string[]) => [...new Set(a)];
const IDENT = /^[a-z_][a-z0-9_]*$/;
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const exact = (s: string) => new RegExp("^\\s*" + esc(s) + "\\s*$");
const hmToMin = (s: string): number | null => { const m = /(\d+):(\d{2})/.exec(s); return m ? Number(m[1]) * 60 + Number(m[2]) : null; };

// ───────── 場面の型（walk_h1b.mts と同じ） ─────────
type Bag = { ids: Record<string, string[]>; v: Record<string, string | number | boolean | null> };
type M = Bag & { id: (table: string) => string; keep: (table: string, ...ids: string[]) => void; note: (k: string, v: string | number | boolean | null) => void };
type Exec = (label: string, s: string, a?: unknown[]) => Promise<number>;
type Body = Record<string, unknown> | null;
type ReadApi = { path: string; when: (b: Body, g: PG) => boolean; note: string };
type WriteRule = { name: string; rpc?: string; api?: string; rest?: string; method?: string; when: (b: Body, g: PG) => boolean; note: string; noArm?: boolean };
type Step = (label: string, fn: () => Promise<string | void>) => Promise<void>;
type Scene = {
  key: SceneKey; title: string; who: Who[];
  flags?: Record<string, string>;
  needCols: Record<string, string[]>; needFns: string[];
  counts: Record<string, string>;
  readRpc: string[]; readApi?: ReadApi[]; writeRules: WriteRule[];
  writeList: string[];
  expectBlocked?: (label: string) => boolean;
  pre?: () => Promise<string | null>;
  build?: (ex: Exec, m: M) => Promise<void>;
  txCheck?: (m: M) => Promise<void>;
  run: (m: M) => Promise<void>;
  dry?: (m: M) => Promise<void>;
  restore: (m: Bag, step: Step) => Promise<void>;
  left: (m: Bag) => Promise<Record<string, number>>;
  audits: string;
  auditAllow?: string[];
};

fs.mkdirSync(RUNS, { recursive: true });
fs.writeFileSync(MARK, `walk_h2_1201 ${new Date().toISOString()} pid ${process.pid}\n`);
const unmark = () => { try { fs.unlinkSync(MARK); } catch { /* 無ければよい */ } };
process.on("exit", unmark);
let aborted = false;
process.on("SIGINT", () => { aborted = true; console.error("止める合図を受けた＝今の場面で切り上げて、戻しへ進む"); });
process.on("unhandledRejection", (e) => { console.error("拾っていない失敗（続ける＝戻しを走らせるため）", String(e).slice(0, 200)); });
const midStop = () => aborted || stopNow();

// ───────── 作った物の控え（書く前に番号を保存する＝途中で落ちても --restore-only で戻せる） ─────────
type Made = { at: string; t0: string; dir: string; restored: boolean; dry: boolean; store_changed: boolean; store_cols: string[]; scenes: Partial<Record<SceneKey, Bag>> };
const newMade = (): Made => ({ at: jst(), t0: new Date().toISOString(), dir: OUT, restored: false, dry: DRY, store_changed: false, store_cols: [], scenes: {} });
const readJson = <V,>(f: string): V | null => { try { return JSON.parse(fs.readFileSync(f, "utf8")) as V; } catch { return null; } };
{
  const prev = readJson<Made>(F_MADE);
  if (!RESTORE_ONLY && prev && prev.restored === false) { console.error(`前の回の made.txt（${prev.at}）がまだ戻っていない＝先に --restore-only を流す`); unmark(); process.exit(2); }
  if (RESTORE_ONLY && !prev) { console.error("made.txt が無い＝戻す物が分からない"); unmark(); process.exit(2); }
  if (!RESTORE_ONLY && !DRY && prev) {
    const dir = typeof prev.dir === "string" && path.normalize(prev.dir).startsWith(path.normalize(RUNS)) ? prev.dir : path.join(RUNS, "prev_" + stampOf()); fs.mkdirSync(dir, { recursive: true });
    for (const f of [F_MADE, F_BEFORE]) if (fs.existsSync(f)) fs.renameSync(f, path.join(dir, path.basename(f)));
  }
}
fs.mkdirSync(OUT, { recursive: true });
const LG = logger(OUT); const R = LG.R;
/** ★121（12/01 の直し）：隠す字（端末の初期パスワード・再発行後のパスワード・端末のログインのメール）。log に出る字は全部ここを通して抜く（walk_121.mts と同じ形）・写しは mask が黒く塗る */
const SECRETS = new Set<string>();
const hide = (...xs: (string | null | undefined)[]) => { for (const x of xs) if (x && x.length >= 6) SECRETS.add(x); };
const scrub = (t: string) => { let o = t; for (const x of SECRETS) o = o.split(x).join("（隠した字）"); return o; };
const L = (t: string) => LG.L(scrub(t));
const ok = (k: string, v: boolean, info = "") => LG.ok(scrub(k), v, scrub(info));
const made: Made = RESTORE_ONLY ? { ...newMade(), ...(readJson<Made>(F_MADE) as Made) } : newMade();
const saveMade = () => { if (!DRY) fs.writeFileSync(F_MADE, JSON.stringify(made, null, 2) + "\n"); };
function bagOf(key: SceneKey, persist = true): M {
  const b: Bag = persist ? (made.scenes[key] ??= { ids: {}, v: {} }) : { ids: {}, v: {} };
  const save = () => { if (persist) saveMade(); };
  return Object.assign(b, {
    id: (table: string) => { const id = randomUUID(); (b.ids[table] ??= []).push(id); save(); return id; },
    keep: (table: string, ...ids: string[]) => { const a = (b.ids[table] ??= []); for (const i of ids) if (i && !a.includes(i)) a.push(i); save(); },
    note: (k: string, v: string | number | boolean | null) => { b.v[k] = v; save(); },
  }) as M;
}
const idsOf = (m: Bag, table: string): string[] => m.ids[table] ?? [];
/** 窓の文の控え（dialogs.json＝この回のフォルダ）。native の確かめの窓は写しに写らない＝文はここと log に残す */
const DIALOGS: { at: string; scene: string; what: string; said: string | null; want: string; same: boolean; action: string }[] = [];
const saveDialogs = () => { try { fs.writeFileSync(F_DIALOGS, JSON.stringify(DIALOGS, null, 2) + "\n"); } catch { /* 写しの控え＝書けなくても続ける */ } };

// ───────── DB（読む・材料を作る・戻す。台本が本番に commit する直の文は W() だけが送る） ─────────
const c = await db();
let inTx = false;
async function q<Row = Record<string, unknown>>(s: string, a: unknown[] = []): Promise<Row[]> { return (await c.query(s, a)).rows as Row[]; }
async function one<Row = Record<string, unknown>>(s: string, a: unknown[] = []): Promise<Row | undefined> { return (await q<Row>(s, a))[0]; }
const writes: string[] = [];
const W: Exec = async (label, s, a = []) => {
  if (DRY) throw new Error(`--dry の回に commit する文を送ろうとした（台本の誤り）：${label}`);
  const r = await c.query(s, a); writes.push(label); L(`  本番に書いた（検査用の会社の中・commit）：${label}（${r.rowCount ?? 0} 行）`); return r.rowCount ?? 0;
};
const TX: Exec = async (label, s, a = []) => { if (!inTx) throw new Error(`取引の外で TX を呼んだ（台本の誤り）：${label}`); const r = await c.query(s, a); L(`  試し（取引の中・後で ROLLBACK）：${label}（${r.rowCount ?? 0} 行）`); return r.rowCount ?? 0; };
const D = async (s: string, a: unknown[] = []): Promise<number> => { if (DRY && !inTx) throw new Error("--dry の回に、取引の外で戻しの文を送ろうとした（台本の誤り）"); return (await c.query(s, a)).rowCount ?? 0; };
async function readAs<Row = Record<string, unknown>>(auid: string, s: string, a: unknown[] = []): Promise<Row[] | string> {
  await c.query(inTx ? "savepoint walk_h_read_as" : "begin");
  try {
    await c.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: auid, role: "authenticated" })]);
    await c.query("select set_config('request.jwt.claim.sub', $1, true)", [auid]);
    await c.query("set local role authenticated");
    return (await c.query(s, a)).rows as Row[];
  } catch (e) { return String((e as Error).message); }
  finally { await c.query(inTx ? "rollback to savepoint walk_h_read_as" : "rollback").catch(() => undefined); }
}
const resetRole = async (): Promise<void> => { await c.query("reset role"); };

type Person = { email: string; uid: string; auid: string; name: string; mid: string; role: string; store_id: string; cast_id: string | null };
type Store = { id: string; org_id: string; name: string };
type Today = { report: "無い" | "締め済み" | "解除中"; reportId: string | null; flagStore: boolean | null; flagOrg: boolean | null; flagOn: boolean };
type Ctx = { orgId: string; A1: Store; stores: Store[]; owner: Person | null; mgr: Person | null; cast: Person | null; staff: Person | null; cut: string; punchMode: string; bizToday: string; jstToday: string; today: Today };
let X = null as unknown as Ctx;
const personOf = (w: Who): Person | null => X[w];
async function todayOf(orgId: string, biz: string): Promise<Today> {
  const r = (await one<{ id: string | null; st: string | null; fs: boolean | null; fo: boolean | null }>(`select
      (select d.id::text from public.daily_reports d where d.store_id = $1 and d.biz_date = $2::date) id,
      (select case when d.reopened_at is not null and d.reclosed_at is null then '解除中' else '締め済み' end from public.daily_reports d where d.store_id = $1 and d.biz_date = $2::date) st,
      (select f.enabled from public.feature_flags f where f.org_id = $3 and f.store_id = $1 and f.key = 'reopen_flow' limit 1) fs,
      (select f.enabled from public.feature_flags f where f.org_id = $3 and f.store_id is null and f.key = 'reopen_flow' limit 1) fo`, [A1_ID, biz, orgId]))!;
  return { report: (r.st as Today["report"] | null) ?? "無い", reportId: r.id, flagStore: r.fs, flagOrg: r.fo, flagOn: r.fs ?? r.fo ?? false };
}
async function loadCtx(): Promise<Ctx> {
  const proof = await one<{ k: string; n: number }>("select 'nox-project-proof' k, count(*)::int n from public.orgs");
  L(`貼り先の証明：${JSON.stringify(proof)}`);
  const org = await one<{ id: string; is_demo: boolean }>("select id, is_demo from public.orgs where name = 'NOX-VERIFY-A'");
  if (!org || org.is_demo) throw new Error("NOX-VERIFY-A が無い・またはデモの会社になっている＝止める");
  const stores = await q<Store>("select s.id, s.org_id, s.name from public.stores s where s.org_id = $1 order by s.name", [org.id]);
  const A1 = stores.find((s) => s.name === "NOX-VERIFY-A1");
  if (!A1 || A1.id !== A1_ID) throw new Error(`NOX-VERIFY-A1 が無い・または番号が控え（${A1_ID.slice(0, 8)}…）と違う＝止める`);
  const people = await q<Person>(`select u.email, u.id uid, u.auth_user_id::text auid, coalesce(u.name, u.email) name, m.id mid, m.role, m.store_id, (select k.id::text from public.casts k where k.user_id = u.id and k.is_active and k.store_id = m.store_id limit 1) cast_id
     from public.memberships m join public.users u on u.id = m.user_id join public.stores s on s.id = m.store_id
    where s.org_id = $1 and m.is_active and u.is_active and u.email = any($2::text[])`, [org.id, Object.values(EMAIL)]);
  const P = (w: Who): Person | null => { const p = people.filter((x) => x.email === EMAIL[w] && x.role === ROLE_OF[w]); return p.length === 1 && (w === "owner" || p[0].store_id === A1.id) ? p[0] : null; };
  const st = (await one<{ cut: string; pm: string }>("select coalesce(nullif(trim(coalesce(s.settings_json, '{}'::jsonb) ->> 'biz_cutoff_hm'), ''), '06:00') cut, coalesce(s.settings_json ->> 'punch_mode', 'punch') pm from public.stores s where s.id = $1", [A1.id]))!;
  const cal = (await one<{ biz: string; today: string }>("select public.biz_date_of($1::uuid, now())::text biz, ((now() at time zone 'Asia/Tokyo')::date)::text today", [A1.id]))!;
  const today = await todayOf(org.id, cal.biz);
  X = { orgId: org.id, A1, stores, owner: P("owner"), mgr: P("mgr"), cast: P("cast"), staff: P("staff"), cut: st.cut, punchMode: st.pm, bizToday: cal.biz, jstToday: cal.today, today };
  return X;
}

// ───────── 店 A1 の設定の一時の切替（walk_h1b.mts と同じ。273a＝punch_mode・155＝time_mode・119＝invoice_status／invoice_reg_no／invoice_registered_on） ─────────
type Before = { at: string; snap: Snap; settings_text: string | null; store_row: Record<string, unknown>; audit_n: number; audit_max_at: string | null };
let before: Before | null = null;
async function storePatch(ex: Exec, label: string, o: { settings?: Record<string, unknown>; unset?: string[]; cols?: Record<string, string | number | boolean | null> }): Promise<void> {
  const cols = Object.keys(o.cols ?? {});
  for (const k of cols) if (!IDENT.test(k) || ["id", "org_id", "name", "settings_json"].includes(k)) throw new Error(`storePatch：変えてはいけない列・列の名前でない字（${k}）`);
  if (ex === W) { made.store_changed = true; for (const k of cols) if (!made.store_cols.includes(k)) made.store_cols.push(k); saveMade(); }
  if (o.settings && Object.keys(o.settings).length) await ex(`stores の settings_json に ${JSON.stringify(o.settings)}（店 A1・一時・${label}）`, "update public.stores set settings_json = coalesce(settings_json, '{}'::jsonb) || $3::jsonb where id = $1 and org_id = $2", [A1_ID, X.orgId, JSON.stringify(o.settings)]);
  if (o.unset?.length) await ex(`stores の settings_json から鍵 ${o.unset.join("・")} を外す（店 A1・一時・${label}）`, "update public.stores set settings_json = coalesce(settings_json, '{}'::jsonb) - $3::text[] where id = $1 and org_id = $2", [A1_ID, X.orgId, o.unset]);
  for (const k of cols) await ex(`stores.${k}＝${String(o.cols![k])}（店 A1・一時・${label}）`, `update public.stores s set "${k}" = r."${k}" from jsonb_populate_record(null::public.stores, $3::jsonb) r where s.id = $1 and s.org_id = $2`, [A1_ID, X.orgId, JSON.stringify({ [k]: o.cols![k] })]);
}
const settingsMd5 = async () => (await one<{ m: string }>("select md5(coalesce(settings_json, '{}'::jsonb)::text) m from public.stores where id = $1", [A1_ID]))!.m;
async function restoreStore(): Promise<string> {
  if (!before) throw new Error("before.txt が無い＝店 A1 の設定を戻せない（手で見る）");
  await D("update public.stores set settings_json = $2::jsonb where id = $1 and org_id = $3", [A1_ID, before.settings_text, X.orgId]);
  for (const k of made.store_cols) { if (!IDENT.test(k)) continue; await D(`update public.stores s set "${k}" = r."${k}" from jsonb_populate_record(null::public.stores, $3::jsonb) r where s.id = $1 and s.org_id = $2`, [A1_ID, X.orgId, JSON.stringify({ [k]: before.store_row[k] ?? null })]); }
  const m = await settingsMd5();
  if (m !== before.snap.store.settings_md5) throw new Error(`戻した後の md5 ${m.slice(0, 8)}… が控え ${before.snap.store.settings_md5.slice(0, 8)}… と違う`);
  const now = (await one<{ j: Record<string, unknown> }>("select to_jsonb(s) j from public.stores s where s.id = $1", [A1_ID]))!.j;
  const row0 = before.store_row;
  const diff = Object.keys(row0).filter((k) => k !== "updated_at" && JSON.stringify(now[k]) !== JSON.stringify(row0[k]));
  if (diff.length) throw new Error(`戻した後の店の行が控えと違う列＝${diff.join("・")}`);
  return `md5 ${m.slice(0, 8)}…＝控えと同じ・列 ${Object.keys(before.store_row).length} 個（updated_at のほか）も控えと同じ`;
}

// ───────── 戻しの部品（walk_h1b.mts と同じ） ─────────
type Ref = { t: string; col: string; del: string; n: number };
const bare = (s: string) => s.replace(/^public\./, "").replace(/"/g, "");
async function refsOf(parent: string, ids: string[]): Promise<Ref[]> {
  if (!ids.length) return [];
  const fks = await q<{ t: string; col: string; del: string }>(`select c.conrelid::regclass::text t, a.attname::text col, c.confdeltype::text del
      from pg_constraint c join lateral unnest(c.conkey, c.confkey) as k(ck, fk) on true
      join pg_attribute a on a.attrelid = c.conrelid and a.attnum = k.ck
      join pg_attribute fa on fa.attrelid = c.confrelid and fa.attnum = k.fk
     where c.contype = 'f' and c.confrelid = $1::regclass and fa.attname = 'id' order by 1, 2`, ["public." + parent]);
  const out: Ref[] = [];
  for (const f of fks) { const n = (await one<{ n: number }>(`select count(*)::int n from ${f.t} where "${f.col}" = any($1::uuid[])`, [ids]))!.n; if (n > 0) out.push({ t: f.t, col: f.col, del: f.del, n }); }
  return out;
}
const refsText = (rs: Ref[]) => rs.map((r) => `${bare(r.t)}.${r.col} ${r.n} 行（${r.del === "c" ? "親と一緒に消える" : r.del === "n" ? "null になる" : "先に消す"}）`).join("・") || "なし";
async function purge(parent: string, ids: string[], known: string[] = [], guard = ""): Promise<string> {
  if (!ids.length) return "無い";
  if (!IDENT.test(parent) || known.some((k) => !IDENT.test(k))) throw new Error("purge：表の名前でない字");
  const refs = (await refsOf(parent, ids)).filter((r) => bare(r.t) !== parent);
  const unknown = refs.filter((r) => r.del !== "c" && r.del !== "n" && !known.includes(bare(r.t)));
  if (unknown.length) throw new Error(`知らない表に参照がある＝消さない（手で見る）：${refsText(unknown)}`);
  const cnt: string[] = [];
  for (const t of known) for (const r of refs.filter((x) => bare(x.t) === t && x.del !== "n")) { const n = await D(`delete from ${r.t} where "${r.col}" = any($1::uuid[])`, [ids]); if (n) cnt.push(`${t} ${n}`); }
  const n = guard ? await D(`delete from public.${parent} where id = any($1::uuid[]) and ${guard}`, [ids, A1_ID]) : await D(`delete from public.${parent} where id = any($1::uuid[])`, [ids]);
  return `${parent} ${n} 行${cnt.length ? "・" + cnt.join("・") : ""}（消す前に指していた表＝${refsText(refs)}）`;
}
const countIds = async (table: string, ids: string[], col = "id"): Promise<number> => { if (!ids.length) return 0; if (!IDENT.test(table) || !IDENT.test(col)) throw new Error("countIds：名前でない字"); return (await one<{ n: number }>(`select count(*)::int n from public.${table} where "${col}" = any($1::uuid[])`, [ids]))!.n; };
const stepper = (done: string[], errs: string[]): Step => async (label, fn) => {
  try { const r = await fn(); done.push(`${label}${r ? "：" + r : ""}`); L(`  戻した：${label}${r ? "：" + r : ""}`); } catch (e) { errs.push(`${label}：${(e as Error).message}`); L(`  ★戻せなかった：${label}：${(e as Error).message}`); }
};

// ───────── 頭の読みの部品：店 A1 に何も無い、終わった月（walk_h1b.mts と同じ＝137 が給与の画面を開く月） ─────────
type MonthRow = { p: string; punches: number; shifts: number; attendance: number; checks: number; runs: number; payslips: number; daily_pays: number; daily_reports: number };
const MONTHS = { rows: [] as MonthRow[], taken: new Map<string, SceneKey>() };
const cleanOf = (m: MonthRow | undefined) => !!m && m.punches + m.shifts + m.attendance + m.checks + m.runs + m.payslips + m.daily_pays + m.daily_reports === 0;
async function loadMonths(): Promise<void> {
  MONTHS.rows = await q<MonthRow>(`with m as (
      select to_char(d, 'YYYY-MM') p, d::date ps, (d + interval '1 month' - interval '1 day')::date pe
        from generate_series(date_trunc('month', $2::date) - interval '24 months', date_trunc('month', $2::date) - interval '1 month', interval '1 month') d)
    select m.p,
      (select count(*)::int from public.punches x where x.store_id = $1 and x.punched_at >= ((m.ps::timestamp + $3::interval) at time zone 'Asia/Tokyo') and x.punched_at < (((m.pe + 1)::timestamp + $3::interval) at time zone 'Asia/Tokyo')) punches,
      (select count(*)::int from public.shifts x where x.store_id = $1 and x.date between m.ps and m.pe) shifts,
      (select count(*)::int from public.attendance x where x.store_id = $1 and x.date between m.ps and m.pe) attendance,
      (select count(*)::int from public.checks x where x.store_id = $1 and x.started_at >= ((m.ps::timestamp + $3::interval) at time zone 'Asia/Tokyo') and x.started_at < (((m.pe + 1)::timestamp + $3::interval) at time zone 'Asia/Tokyo')) checks,
      (select count(*)::int from public.payroll_runs x where x.store_id = $1 and x.period = m.p) runs,
      (select count(*)::int from public.payslips x where x.store_id = $1 and x.period = m.p) payslips,
      (select count(*)::int from public.daily_pays x where x.store_id = $1 and (x.biz_date between m.ps and m.pe or x.settle_period = m.p)) daily_pays,
      (select count(*)::int from public.daily_reports x where x.store_id = $1 and x.biz_date between (m.ps - 1) and m.pe) daily_reports
    from m order by m.p desc`, [A1_ID, X.bizToday, X.cut + ":00"]);
  const busy = MONTHS.rows.filter((m) => !cleanOf(m)).map((m) => `${m.p}（打刻 ${m.punches}・シフト ${m.shifts}・伝票 ${m.checks}・記録 ${m.runs}・明細 ${m.payslips}・日払い ${m.daily_pays}・日報 ${m.daily_reports}）`);
  L(`頭の読み：店 A1 の終わった月 ${MONTHS.rows.length} か月のうち、何かある月＝${busy.join("／") || "なし"}`);
}
function takeMonths(key: SceneKey, n = 1): string[] | null {
  const by = new Map(MONTHS.rows.map((m) => [m.p, m]));
  const free = (p: string) => cleanOf(by.get(p)) && !MONTHS.taken.has(p);
  for (const m of MONTHS.rows) { const run = Array.from({ length: n }, (_, i) => monthAdd(m.p, -(n - 1) + i)); if (run.every(free)) { for (const p of run) MONTHS.taken.set(p, key); L(`頭の読み：場面 ${key} の材料の月＝${run.join("・")}（店 A1 に何も無い月）`); return run; } }
  return null;
}

// ───────── セッション（作るのは使う時＝--restore-only では作らない） ─────────
const sessions: Sess[] = [];
type Ck = Awaited<ReturnType<typeof cookiesOf>>;
const ckMap = new Map<Who, Promise<Ck>>();
const ckOf = (who: Who): Promise<Ck> => { let v = ckMap.get(who); if (!v) { v = (async () => { const s = await sessionOf(EMAIL[who]); sessions.push(s); return cookiesOf(s); })(); ckMap.set(who, v); } return v; };

// ───────── ブラウザ（GET・HEAD・OPTIONS のほかは既定で止める・通すのは場面が名前で並べた読みと、119 の書込 2 本だけ・確かめの窓は全部断る） ─────────
/** どの画面でも通す読みの rpc（全部 STABLE・本文に書込も監査も無い＝walk_h1b の 8 本＝h1b の下稽古で足した pricing_resolve・auth_cast_id を最初から） */
const READ_COMMON = ["auth_role", "auth_org_id", "auth_store_id", "auth_membership_id", "flag_enabled", "biz_date_of",
  "pricing_resolve", "auth_cast_id",   // ★11/30 19:00 開発の CC（h1b の下稽古の「★止めた」）：どちらも STABLE・書込の文なし
  "line_push_month_summary", "get_cast_ranking", "get_cast_sales"];   // ★12/01 16:28 開発の CC（121 の /audit で止めた 3 本）：3 本とも STABLE・書込の文なし（pg_proc で読んだ 16:27）
type PG = {
  p: Page; scene: Scene; who: Who | null;
  dlg: string[]; dlgArm: string | RegExp | null; dlgAccepted: number;   // ★121：字（1 字も違わない）か形（無効化の窓＝用途の括弧の有無が旗で変わる）
  armed: Set<string>;
  blocked: string[]; expected: string[]; passed: Set<string>; wrote: string[];
  perr: string[]; gets: string[];
  bag: Record<string, unknown>;
};
async function open(s: Scene, who: Who | null, w = 1280, o: { init?: string; watch?: RegExp } = {}): Promise<PG> {
  const p = await pageWith(w, who ? await ckOf(who) : null, L);
  const g: PG = { p, scene: s, who, dlg: [], dlgArm: null, dlgAccepted: 0, armed: new Set<string>(), blocked: [], expected: [], passed: new Set<string>(), wrote: [], perr: [], gets: [], bag: {} };
  if (o.init) await p.addInitScript(o.init);
  p.on("pageerror", (e) => { g.perr.push(String(e)); });
  p.on("download", (d) => { L(`  ！ダウンロードが始まった（${d.suggestedFilename()}）＝止めた（保存しない）`); void d.cancel().catch(() => undefined); });
  p.removeAllListeners("dialog"); // 共通部は全部 accept する作り＝外して付け替える（この台本は全部断る）
  p.on("dialog", (d) => {
    const m = d.message(); g.dlg.push(m);
    if (!DRY && d.type() === "confirm" && g.dlgArm !== null && (typeof g.dlgArm === "string" ? m === g.dlgArm : g.dlgArm.test(m))) { g.dlgArm = null; g.dlgAccepted++; L(`  確かめの窓（confirm）の文：「${m.replace(/\n/g, " ⏎ ")}」→ 進めた（台本が押した 1 回だけ）`); void d.accept().catch(() => undefined); return; }
    L(`  確かめの窓（${d.type()}）の文：「${m.replace(/\n/g, " ⏎ ")}」→ 断った（dismiss・何も進めていない）`); void d.dismiss().catch(() => undefined);
  });
  await p.route("**/*", (route) => {
    const r: PwRequest = route.request(); const m = r.method(); const u = r.url();
    if (m === "GET" || m === "HEAD" || m === "OPTIONS") { if (o.watch && o.watch.test(u)) g.gets.push(u); return route.continue(); }
    const mine = SUPA !== "" && u.startsWith(SUPA + "/");
    const rpc = mine ? /\/rest\/v1\/rpc\/([a-z0-9_]+)/.exec(u)?.[1] : undefined;
    const rest = mine && !rpc ? /\/rest\/v1\/([a-z0-9_]+)/.exec(u)?.[1] : undefined;
    const api = u.startsWith(BASE + "/") ? u.slice(BASE.length).replace(/\?.*$/, "") : undefined;
    const body = (): Body => { try { return r.postDataJSON() as Record<string, unknown>; } catch { return null; } };
    const label = rpc ? `rpc ${rpc}` : rest ? `${m} 表 ${rest}` : api ? `${m} ${api}` : `${m} ${u.replace(SUPA, "").replace(/\?.*$/, "").slice(0, 110)}`;
    const stop = (why: string, expected = false) => { if (expected) { g.expected.push(label); L(`  止めた（既定で止める物）：${label}（${why}）`); } else { g.blocked.push(label); L(`  ★止めた：${label}（${why}）`); } return route.abort(); };
    if (m === "POST" && rpc && (READ_COMMON.includes(rpc) || s.readRpc.includes(rpc))) { g.passed.add(rpc); return route.continue(); }
    if (m === "POST" && api) for (const ra of s.readApi ?? []) if (ra.path === api && ra.when(body(), g)) { g.passed.add(api); return route.continue(); }
    const rules = s.writeRules.filter((wr) => (wr.rpc !== undefined && wr.rpc === rpc) || (wr.api !== undefined && wr.api === api && (wr.method ?? "POST") === m) || (wr.rest !== undefined && wr.rest === rest && (wr.method ?? "POST") === m));
    if (rules.length) {
      if (DRY) return stop("下稽古＝書込は 1 本も通さない", true);
      const b = body();
      for (const wr of rules) if ((wr.noArm || g.armed.has(wr.name)) && wr.when(b, g)) { if (!wr.noArm) g.armed.delete(wr.name); g.wrote.push(wr.name); L(`  通した（名前で）：${wr.name}＝${label}`); return route.continue(); }
      return stop("押す間ではない・または送る形が台本の形でない");
    }
    if (mine && m === "POST" && /\/storage\/v1\/object\/sign\//.test(u)) return stop("storage・読み＝写真は出ない", true);
    if (s.expectBlocked?.(label)) return stop("場面が「止まる」と並べた物", true);
    return stop("名前で通した物の外");
  });
  return g;
}
/** 写しの前に黒く塗る：マイナンバーの桁・公開ページや招待のリンク・QR（walk_h1b と同じ＋★レジの領収書の QR（.nox-rcpt-qr）・印字実体の QR・台本の印字の写しの QR） */
async function mask(p: Page): Promise<number> {
  return p.evaluate(`(() => {
    var re = /(https?:\\/\\/[^\\s"']*\\/(i|kq|invite|join|r|l|bind)\\/[A-Za-z0-9_-]{6,})|token=|[?&]code=|liff\\.line\\.me|line\\.me\\/R/;
    var num = /(^|\\D)\\d{4}[\\s-]?\\d{4}[\\s-]?\\d{4}(\\D|$)/;
    function paint(el) { var s = el.style; s.setProperty("background", "#000", "important"); s.setProperty("color", "#000", "important"); s.setProperty("filter", "brightness(0)", "important"); }
    var n = 0;
    ["[data-mynumber-shown]", "[data-receipt-public]", "[data-staff-invites]", "[data-staff-invite-url]", "[data-staff-invite-result]", "[data-staff-line-bind-url]", "[data-staff-pw-once]", "canvas", 'img[alt*="QR"]', 'img[alt*="qr"]', "[data-qr]", "svg[data-qr]",
     ".nox-rcpt-qr", ".nox-qrfull", "[data-receipt-print] svg", "#__walkH_print svg"].forEach(function (sel) { document.querySelectorAll(sel).forEach(function (e) { paint(e); n++; }); });
    document.querySelectorAll("input,textarea").forEach(function (e) { if (re.test(e.value || "") || num.test(e.value || "")) { paint(e); n++; } });
    document.querySelectorAll("a,span,p,code,div,td,li,small,b").forEach(function (e) { if (e.children.length === 0 && (re.test(e.textContent || "") || num.test(e.textContent || ""))) { paint(e); n++; } });
    document.querySelectorAll("a[href]").forEach(function (e) { if (re.test(e.href)) { paint(e); n++; } });
    var S = ${JSON.stringify([...SECRETS])};   // ★121：端末のパスワード・ログインのメールの字が入っている葉と入力欄・パスワードの欄
    document.querySelectorAll('input[type="password"]').forEach(function (e) { paint(e); n++; });
    if (S.length) document.querySelectorAll("span,b,p,code,div,td,small,input,li,a").forEach(function (e) {
      var t = e.tagName === "INPUT" ? (e.value || "") : (e.children.length === 0 ? (e.textContent || "") : "");
      if (!t) return; for (var i = 0; i < S.length; i++) if (t.indexOf(S[i]) >= 0) { if (e.tagName === "INPUT") e.value = ""; else e.textContent = "（隠した字）"; paint(e); n++; break; } }); // 字そのものを消してから塗る（写しに 1 字も残さない）
    return n;
  })()`) as Promise<number>;
}
const bandOn = (p: Page, scene: string) => p.evaluate(`(() => { var o = document.getElementById("__walkH_band"); if (o) o.remove(); var d = document.createElement("div"); d.id = "__walkH_band";
  d.textContent = ${JSON.stringify("本番の画面 noxapp.jp ・ 検査用の会社 NOX-VERIFY-A ・ ")} + ${JSON.stringify(jst())} + ${JSON.stringify(" ・ 束 H-2 の写し（場面 " + scene + "）")};
  d.setAttribute("style", "position:absolute;top:0;left:50%;transform:translateX(-50%);z-index:2147483647;background:#b00020;color:#fff;font:700 12px/1.7 sans-serif;padding:1px 14px;border-radius:0 0 6px 6px;pointer-events:none;white-space:nowrap");
  document.documentElement.appendChild(d); return 1; })()`).catch(() => 0);
const bandOff = (p: Page) => p.evaluate(`(() => { var o = document.getElementById("__walkH_band"); if (o) o.remove(); return 1; })()`).catch(() => 0);
const nameShim = (p: Page) => p.evaluate("window.__name = window.__name || ((f) => f)").catch(() => undefined);
void nameShim; // 部品として置く（今の台本は locator.evaluate を使っていない）
const scrollOf = async (p: Page) => ((await p.evaluate("({ x: window.scrollX, y: window.scrollY })").catch(() => ({ x: 0, y: 0 }))) as { x: number; y: number });
type ZoomPart = string | [string, number];
async function zoomUnion(p: Page, name: string, parts: ZoomPart[], maxH = 2600): Promise<void> {
  const sc = await scrollOf(p);
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, n = 0; const seen: string[] = [];
  for (const part of parts) {
    const [sel, lim] = typeof part === "string" ? [part, 12] : part;
    const loc = p.locator(sel); const k = Math.min(await loc.count().catch(() => 0), lim); let hit = 0;
    for (let i = 0; i < k; i++) { const b = await loc.nth(i).boundingBox().catch(() => null); if (!b || b.width < 1 || b.height < 1) continue; hit++; n++; x0 = Math.min(x0, b.x + sc.x); y0 = Math.min(y0, b.y + sc.y); x1 = Math.max(x1, b.x + sc.x + b.width); y1 = Math.max(y1, b.y + sc.y + b.height); }
    seen.push(`${sel}（${hit}）`);
  }
  if (!n) { L(`  ！拡大の枠が見つからない（${seen.join(" ＋ ")}）`); return; }
  const pad = 10; const clip = { x: Math.max(0, x0 - pad), y: Math.max(0, y0 - pad), width: Math.max(1, x1 - x0 + pad * 2), height: Math.max(1, Math.min(y1 - y0 + pad * 2, maxH)) };
  await p.screenshot({ path: path.join(OUT, `${name}_zoom.png`), fullPage: true, clip }).then(() => L(`  写し ${name}_zoom.png（本番の画面・${seen.join(" ＋ ")} を合わせた範囲 ${Math.round(clip.width)}×${Math.round(clip.height)}px）`)).catch((e) => L(`  ！拡大の写しに失敗 ${String(e).slice(0, 100)}`));
}
async function snap(p: Page, scene: string, name: string, el?: string | ZoomPart[]): Promise<void> {
  const n = await mask(p).catch(() => 0); if (n) L(`  マイナンバーの桁・リンク・QR を ${n} か所 黒く塗った`);
  await bandOn(p, scene);
  await shot(p, OUT, name, L).catch((e) => L(`  ！写しに失敗 ${name} ${String(e).slice(0, 100)}`));
  await bandOff(p);
  if (Array.isArray(el)) { await zoomUnion(p, name, el); return; }
  if (el) {
    const loc = p.locator(el).first();
    if (await loc.count()) { await loc.scrollIntoViewIfNeeded().catch(() => undefined); await loc.screenshot({ path: path.join(OUT, `${name}_zoom.png`) }).then(() => L(`  写し ${name}_zoom.png（本番の画面・${el} の枠）`)).catch((e) => L(`  ！拡大の写しに失敗 ${String(e).slice(0, 100)}`)); }
    else L(`  ！拡大の枠 ${el} が見つからない`);
  }
}
/** 画面に出ない字（native の確かめの窓・閉じた選びの中身・GET の道の名簿・印字実体）を、撮る間だけ枠の真下に重ねる札（「画面の部品ではない」と書く・撮った後に外す） */
const NOTE = "#__walkH_note";
async function noteAt(p: Page, text: string, anchor?: string): Promise<void> {
  let top: number | null = null, left: number | null = null;
  if (anchor) { const b = await p.locator(anchor).first().boundingBox().catch(() => null); if (b) { const sc = await scrollOf(p); top = Math.round(b.y + sc.y + b.height + 6); left = Math.round(b.x + sc.x); } }
  await p.evaluate(`(() => { var o = document.getElementById("__walkH_note"); if (o) o.remove(); var d = document.createElement("div"); d.id = "__walkH_note";
    d.textContent = ${JSON.stringify("台本が写しに重ねた控え（画面の部品ではない）：")} + ${JSON.stringify(text)};
    var top = ${top === null ? "Math.max(document.documentElement.scrollHeight, window.innerHeight)" : String(top)};
    var vw = document.documentElement.clientWidth; var w = Math.min(920, vw - 24); var left = ${left === null ? "Math.round((vw - w) / 2)" : `Math.max(8, Math.min(${left}, vw - w - 8))`};
    d.setAttribute("style", "position:absolute;left:" + left + "px;top:" + top + "px;z-index:2147483646;width:" + w + "px;box-sizing:border-box;background:#fff;color:#111;border:2px solid #b00020;font:600 13px/1.7 sans-serif;padding:8px 14px;pointer-events:none;white-space:normal;word-break:break-all");
    document.documentElement.appendChild(d); return 1; })()`).catch(() => 0);
}
const noteOff = (p: Page) => p.evaluate(`(() => { var o = document.getElementById("__walkH_note"); if (o) o.remove(); return 1; })()`).catch(() => 0);
/** ★119：印字実体（.nox-print-only＝画面では見えない）の中身を、撮る間だけ枠の真下に見える箱で重ねる（QR の svg は外す・「画面の部品ではない」と書く）。html＝印字実体の innerHTML */
const PRINTBOX = "#__walkH_print";
async function printBoxAt(p: Page, title: string, html: string, anchor?: string): Promise<void> {
  let top: number | null = null, left: number | null = null;
  if (anchor) { const b = await p.locator(anchor).first().boundingBox().catch(() => null); if (b) { const sc = await scrollOf(p); top = Math.round(b.y + sc.y + b.height + 6); left = Math.round(b.x + sc.x); } }
  await p.evaluate(`(() => { var o = document.getElementById("__walkH_print"); if (o) o.remove(); var d = document.createElement("div"); d.id = "__walkH_print";
    var h = document.createElement("div"); h.textContent = ${JSON.stringify("台本が写しに重ねた控え（画面の部品ではない）：")} + ${JSON.stringify(title)};
    h.setAttribute("style", "font:700 12px/1.6 sans-serif;color:#b00020;margin:0 0 6px");
    var body = document.createElement("div"); body.innerHTML = ${JSON.stringify(html)};
    body.querySelectorAll("svg").forEach(function (s) { var r = document.createElement("span"); r.textContent = "［QR は写しから外した］"; r.setAttribute("style", "font:600 10px sans-serif;color:#555"); s.replaceWith(r); });
    d.appendChild(h); d.appendChild(body);
    var top = ${top === null ? "Math.max(document.documentElement.scrollHeight, window.innerHeight)" : String(top)};
    var vw = document.documentElement.clientWidth; var w = Math.min(620, vw - 24); var left = ${left === null ? "Math.round((vw - w) / 2)" : `Math.max(8, Math.min(${left}, vw - w - 8))`};
    d.setAttribute("style", "position:absolute;left:" + left + "px;top:" + top + "px;z-index:2147483646;width:" + w + "px;box-sizing:border-box;background:#fff;color:#000;border:2px solid #b00020;padding:8px 12px;pointer-events:none");
    document.documentElement.appendChild(d); return 1; })()`).catch(() => 0);
}
const printBoxOff = (p: Page) => p.evaluate(`(() => { var o = document.getElementById("__walkH_print"); if (o) o.remove(); return 1; })()`).catch(() => 0);
const go = async (p: Page, u: string, wait = 2500) => { await p.goto(`${BASE}${u}`, { waitUntil: "networkidle" }).catch((e) => L(`  ！goto ${u} ${String(e).slice(0, 100)}`)); await p.waitForTimeout(wait); };
const pathOf = (p: Page) => p.url().replace(BASE, "").replace(/#.*$/, "");
const settle = async (p: Page, ms = 1500) => { await p.waitForLoadState("networkidle").catch(() => undefined); await p.waitForTimeout(ms); };
const txtOf = async (p: Page, sel: string) => flat(await p.locator(sel).first().innerText().catch(() => ""));
const noStray = (g: PG, label: string, o: { dismissed?: number; writes?: number } = {}) => { const wd = o.dismissed ?? 0, ww = o.writes ?? 0; return ok(`${label}：画面からの書込＝名前で通した ${ww} 本だけ（ほかの POST・PATCH・DELETE・PUT を 1 本も通していない・断った窓 ${g.dlg.length - g.dlgAccepted} 回）`, g.blocked.length === 0 && g.wrote.length === ww && g.dlg.length - g.dlgAccepted === wd,
  `通した書込 ${g.wrote.length} 本${g.wrote.length ? "＝" + g.wrote.join("・") : ""}${g.blocked.length ? `／★止めた＝${uniq(g.blocked).join("・")}` : ""}${g.expected.length ? `／既定で止めた物＝${uniq(g.expected).join("・")}` : ""}${g.passed.size ? `／通した読み＝${[...g.passed].join("・")}` : ""}`); };
const auditSince = async (since = made.t0) => q<{ action: string; n: number }>("select action, count(*)::int n from public.audit_logs where org_id = $1 and at >= $2::timestamptz group by 1 order by 1", [X.orgId, since]);
const auditText = (a: { action: string; n: number }[]) => a.map((x) => `${x.action} ${x.n}`).join("・") || "なし";
/** 確かめの窓（window.confirm）が出るのを待つ。返り＝出た文（出なければ null） */
async function waitDlg(g: PG, n0: number): Promise<string | null> { for (let i = 0; i < 40 && g.dlg.length <= n0; i++) await g.p.waitForTimeout(250); return g.dlg.length > n0 ? g.dlg[g.dlg.length - 1] : null; }
/** ★121：本番のビルドの JS（今のページが読んだ /_next/static/chunks/*.js）に、その字があるか（GET だけ・字のままと \\uXXXX の形の両方で探す）。返り＝字ごとの当たったチャンクの名前 */
async function chunksWith(p: Page, needles: string[]): Promise<{ n: number; hit: Record<string, string[]> }> {
  const escU = (s: string) => s.split("").map((ch) => (ch.charCodeAt(0) > 127 ? "\\u" + ch.charCodeAt(0).toString(16).padStart(4, "0") : ch)).join("");
  const pairs = needles.map((n) => [n, escU(n), escU(n).toUpperCase().replace(/\\U/g, "\\u")]);
  return (await p.evaluate(`(async () => {
    var urls = {}; performance.getEntriesByType("resource").forEach(function (e) { if (/\\/_next\\/static\\/chunks\\/.+\\.js(\\?|$)/.test(e.name)) urls[e.name] = 1; });
    document.querySelectorAll("script[src]").forEach(function (s) { if (/\\/_next\\/static\\/chunks\\//.test(s.src)) urls[s.src] = 1; });
    var pairs = ${JSON.stringify(pairs)}; var hit = {}; pairs.forEach(function (x) { hit[x[0]] = []; });
    var list = Object.keys(urls);
    for (var i = 0; i < list.length; i++) { try { var t = await (await fetch(list[i])).text(); pairs.forEach(function (x) { if (t.indexOf(x[0]) >= 0 || t.indexOf(x[1]) >= 0 || t.indexOf(x[2]) >= 0) hit[x[0]].push(list[i].split("/").pop()); }); } catch (e) { /* 読めないチャンクは飛ばす */ } }
    return { n: list.length, hit: hit };
  })()`).catch(() => ({ n: 0, hit: {} }))) as { n: number; hit: Record<string, string[]> };
}

// ───────── 画面ごとの読みの rpc の名簿（walk_h1b と同じ＋この台本で足した物＝推測を含む・下稽古の「★止めた」で足す） ─────────
const READ_REGISTER = ["register_open_categories", "product_stock_totals", "auth_register_access", "auth_staff_can_register", "auth_staff_can_crm", "check_customer_names"];
const READ_PAYROLL = ["advances_open_balance", "payroll_run_deduction_overrides_of", "payroll_attentions_of"];
/** ★推測：シフトの画面（/shift）が開いた時に呼ぶ読み。キャストの面の部品が呼ぶ物は下稽古で出る＝名簿に足すか決める */
const READ_SHIFT = ["cast_unavailable_list", "auth_staff_can_shift"];
const CASTS_BLOCKED = (label: string) => label === "POST /api/payroll/preview" || label === "rpc set_cast_guarantee";
void CASTS_BLOCKED;
const CAST_INS = "insert into public.casts (id, org_id, store_id, name, is_active, left_on, joined_on, employment) values ($1, $2, $3, $4, $5, $6::date, '2020-01-01', '雇用')";
const CAST_KIDS = ["cast_plan", "cast_tax_profiles", "cast_employment"];

// ───────── レジの部品（155・119。walk_h1b の 155 と同じ字・同じセレクタ） ─────────
const REG = {
  FLOOR_TILE: ".nox-seatgrid.floor button.nox-seat",
  VIEW: ".nox-checkview", HEAD_SEAT: ".nox-backbar .t", HEAD_TOTAL: ".nox-backbar .total", TABS: ".nox-dtabs button",
  PICK_TILE: ".nox-modal-card .nox-seatgrid button.nox-seat", PICK_H3: "移動先の卓を選択", MOVE_BTN: "席を移動", BACK: "← フロア", MODAL: ".nox-modal-card",
  SEAT_CARD: "div.nox-cardtop:has(> h3:text-is(\"席\"))",
  SEAT_INS: "insert into public.seats (id, org_id, store_id, name, kind, sort_order, is_active) values ($1, $2, $3, $4, $5, 999, true)",
  /** 開いている伝票（walk_h1b と同じ）。入店＝$7 分前（今日の営業日の頭より前には置かない） */
  CHECK_INS: `insert into public.checks (id, org_id, store_id, seat_id, status, people, nom_type, service_rate, round_unit, round_mode,
       set_min, set_fee, ext_min, ext_fee, time_per, created_by, ext_menu_snap, opened_by_membership, ext_rule_id,
       business_tax_status, price_display, tax_rounding, set_unit, ext_unit, first_visit, set_price_mode, time_end, started_at, total)
     select $1, st.org_id, st.id, $4, 'open', 1, 'free',
       case when jsonb_typeof(st.service_rate_by_seat) = 'object' then coalesce(nullif(trim(st.service_rate_by_seat ->> '卓'), '')::int, st.service_rate) else st.service_rate end,
       st.round_unit, st.round_mode, 60, 5000, 30, 3000, 'table', $5, '[]'::jsonb, $6, null,
       st.business_tax_status, st.price_display, st.tax_rounding, 'table', 'table', $9::boolean, 'base', 'extend',
       greatest((($8::date::timestamp + ($10::text || ':00')::interval) at time zone 'Asia/Tokyo') + interval '1 minute', now() - make_interval(mins => $7::int)), 0
       from public.stores st where st.id = $3 and st.org_id = $2`,
  /** ★119：会計済みの伝票（同じ列＋closed_at・status＝closed）。開いた時刻＝$7・閉じた時刻＝$8（JS で決めた時刻） */
  CHECK_CLOSED_INS: `insert into public.checks (id, org_id, store_id, seat_id, status, people, nom_type, service_rate, round_unit, round_mode,
       set_min, set_fee, ext_min, ext_fee, time_per, created_by, ext_menu_snap, opened_by_membership, ext_rule_id,
       business_tax_status, price_display, tax_rounding, set_unit, ext_unit, first_visit, set_price_mode, time_end, started_at, closed_at, total)
     select $1, st.org_id, st.id, $4, 'closed', 1, 'free',
       case when jsonb_typeof(st.service_rate_by_seat) = 'object' then coalesce(nullif(trim(st.service_rate_by_seat ->> '卓'), '')::int, st.service_rate) else st.service_rate end,
       st.round_unit, st.round_mode, 60, 5000, 30, 3000, 'table', $5, '[]'::jsonb, $6, null,
       st.business_tax_status, st.price_display, st.tax_rounding, 'table', 'table', false, 'base', 'extend', $7::timestamptz, $8::timestamptz, 0
       from public.stores st where st.id = $3 and st.org_id = $2`,
  SET_LINE: `insert into public.check_lines (id, org_id, store_id, check_id, product_id, kind, pay_group, name_snapshot, unit_price_snapshot, qty, line_total, back_snapshot, sort_order, time_auto, fee_kind, block_no, all_in)
     values ($1, $2, $3, $4, null, 'time', 'A', 'セット料金(60分)', 5000, 1, 5000, null, 1, true, 'set', 0, false)`,
  EXT_LINE: `insert into public.check_lines (id, org_id, store_id, check_id, product_id, kind, pay_group, name_snapshot, unit_price_snapshot, qty, line_total, back_snapshot, sort_order, time_auto, fee_kind)
     values ($1, $2, $3, $4, null, 'time', 'A', '延長料金(30分)', 3000, 1, 3000, null, 2, false, 'extension')`,
  TOTAL_UPD: "update public.checks c set total = public.check_group_due(c.id, 'A') where c.id = $1 and c.store_id = $2 and c.status = 'open'",
  TOTAL_UPD_CLOSED: "update public.checks c set total = public.check_group_due(c.id, 'A') where c.id = $1 and c.store_id = $2 and c.status = 'closed'", // ★119：読むだけの内部の計算（STABLE）の値を入れるだけ
  RATE: "サービス料は移動時点から移動先の率（移動前の分は今の率のまま）。",
  /** ★束 H-2（155 の追記・seat-move.ts:31）：VIP 料金の行の 2 文（3 つの枝で同じ） */
  VIPL: "この卓に当たる VIP 料金のルールがあれば、VIP 料金の行がまだ無いときに 1 行足します。VIP 料金が「セットごと」のルールで、VIP 用の延長パターンが無いときは、延長 1 回ごとに「VIP 料金（延長）」の行も足します（移した時に進んでいる延長があれば、その分も）。",
  VIPL_H1A: "この卓に当たる VIP 料金のルールがあれば、VIP 料金の行がまだ無いときに 1 行足します。", // 束 H-1a〜H-1b の字（直す前）
};
const regTile = (p: Page, name: string) => p.locator(REG.FLOOR_TILE, { has: p.locator(".nm", { hasText: exact(name) }) }).first();
const regPickTile = (p: Page, name: string) => p.locator(REG.PICK_TILE, { has: p.locator(".nm", { hasText: exact(name) }) }).first();
const regToTab = async (p: Page, label: string) => { await p.locator(REG.TABS, { hasText: label }).first().click().catch((e) => L(`  ！タブ「${label}」を押せない ${String(e).slice(0, 80)}`)); await settle(p, 800); };
async function regOpen(p: Page, name: string): Promise<boolean> {
  const t = regTile(p, name);
  await t.waitFor({ state: "visible", timeout: 30000 }).catch(() => undefined);
  if (!(await t.count())) return false;
  await t.scrollIntoViewIfNeeded().catch(() => undefined);
  await t.click().catch((e) => L(`  ！卓の札を押せない ${String(e).slice(0, 80)}`));
  await p.locator(REG.VIEW).first().waitFor({ state: "visible", timeout: 20000 }).catch(() => undefined);
  await settle(p, 1200);
  return (await p.locator(REG.VIEW).count()) > 0 && (await txtOf(p, REG.HEAD_SEAT)) === name;
}
const regBack = async (p: Page, first: string) => { await p.getByRole("button", { name: REG.BACK, exact: true }).first().click().catch((e) => L(`  ！「${REG.BACK}」を押せない ${String(e).slice(0, 80)}`)); await regTile(p, first).waitFor({ state: "visible", timeout: 20000 }).catch(() => undefined); };
async function regPick(p: Page): Promise<boolean> {
  await regToTab(p, "指名・席");
  const b = p.getByRole("button", { name: REG.MOVE_BTN, exact: true }).first();
  await b.waitFor({ state: "visible", timeout: 15000 }).catch(() => undefined);
  if (!(await b.count()) || (await b.isDisabled().catch(() => true))) return false;
  await b.click().catch((e) => L(`  ！「${REG.MOVE_BTN}」を押せない ${String(e).slice(0, 80)}`));
  await p.getByText(REG.PICK_H3, { exact: true }).first().waitFor({ state: "visible", timeout: 15000 }).catch(() => undefined);
  await p.waitForTimeout(500);
  return (await p.getByText(REG.PICK_H3, { exact: true }).count()) > 0;
}
/** native の窓の文を、撮る間だけ anchor（無ければ「移動先の卓を選択」の窓か「席」の枠）の真下に札で重ねて撮る（拡大＝その枠＋札） */
async function snapDialog(p: Page, scene: string, name: string, text: string, anchor?: string): Promise<void> {
  const a = anchor ?? ((await p.locator(REG.MODAL).count()) && (await p.locator(REG.MODAL).first().isVisible().catch(() => false)) ? REG.MODAL : REG.SEAT_CARD);
  await noteAt(p, text, a);
  await snap(p, scene, name, [a, NOTE]);
  await noteOff(p);
}

// ───────── スタッフの勤怠（273a）・シフト（273b）の部品 ─────────
const STAFF = {
  DAILY: (mid: string) => `/payroll?tab=attendance&who=staff&mem=${mid}`,           // payroll/page.tsx:47（日ごとの勤怠）
  PAT_INS: "insert into public.staff_shift_patterns (id, org_id, store_id, name, start_hm, end_hm, effective_from, sort_order, created_by) values ($1, $2, $3, $4, $5, $6, '2020-01-01', 999, $7)", // 列＝0136_staff_shift.sql:91-104
  SHIFT_INS: "insert into public.staff_shifts (id, org_id, store_id, staff_id, biz_date, pattern_id, start_hm, end_hm, status, confirmed_by, confirmed_at, created_by) values ($1, $2, $3, $4, $5::date, $6, $7, $8, 'confirmed', $9, now(), $9)", // 列＝0136_staff_shift.sql:104-117
};
const punchModeNow = async () => (await one<{ pm: string }>("select coalesce(s.settings_json ->> 'punch_mode', 'punch') pm from public.stores s where s.id = $1", [A1_ID]))!.pm;
/** 店 A1 の、その所属の打刻・シフト・区分・希望が無い日。from から dir の向きへ n 日（同じ暦の月の中だけ） */
async function freeStaffDays(mid: string, from: string, n: number, dir: 1 | -1): Promise<string[]> {
  const r = await q<{ d: string }>(`select d::date::text d from generate_series($2::date, case when $4::int > 0 then (date_trunc('month', $2::date) + interval '1 month' - interval '1 day')::date else date_trunc('month', $2::date)::date end, make_interval(days => $4::int)) d
     where not exists (select 1 from public.staff_punches x where x.membership_id = $1::uuid and x.biz_date = d::date)
       and not exists (select 1 from public.staff_shifts x where x.staff_id = $1::uuid and x.biz_date = d::date)
       and not exists (select 1 from public.staff_attendance_days x where x.membership_id = $1::uuid and x.biz_date = d::date)
       and not exists (select 1 from public.staff_shift_wishes x where x.staff_id = $1::uuid and x.biz_date = d::date)
     order by case when $4::int > 0 then d end asc, case when $4::int < 0 then d end desc limit $3`, [mid, from, n, dir]);
  return r.map((x) => x.d);
}
/** 店 A1 のスタッフシフトの旗（staff_shift・店の行＞会社の行＞無い＝OFF） */
const staffShiftFlag = async () => (await one<{ v: boolean | null }>("select coalesce((select f.enabled from public.feature_flags f where f.org_id = $2 and f.store_id = $1 and f.key = 'staff_shift' limit 1), (select f.enabled from public.feature_flags f where f.org_id = $2 and f.store_id is null and f.key = 'staff_shift' limit 1)) v", [A1_ID, X.orgId]))?.v ?? null;

// ═════════════════════════════ 場面（1 つずつ・Scene を 1 つ返す） ═════════════════════════════
const ALL_SCENES: Scene[] = [];

// ───────── 場面 259：機密・税務情報の「アクセス権限」の表＝幅 375 と 1280 で、左の札「店長」が 1 行（束 H-2＝.nox-access-table の左の札だけ縮めない） ─────────
//   直す前に困っていた形＝h1b の写し（11/30）で「店長」が 2 行に割れた（左の t.bdKey に縮まない指定が無い・day_1130.md 8-4）。
//   今＝sensitive-tax-panel.tsx:454 の className="nox-access-table"・globals.css:3420「.nox-access-table > div > span:first-child { flex-shrink: 0; white-space: nowrap; margin-right: 10px; }」。材料なし・読みだけ。
ALL_SCENES.push((() => {
  const K = "259";
  const ACCESS = 'section.nox-cardtop:has(> h3:text-is("アクセス権限"))';
  const KEYS4 = ["管理者", "店長", "スタッフ", "退店した人"];
  const ROWS_JS = `(() => { var t = document.querySelector(".nox-access-table"); if (!t) return null;
    return Array.prototype.slice.call(t.children).map(function (r) { var k = r.firstElementChild; if (!k) return null; var rg = document.createRange(); rg.selectNodeContents(k);
      var tops = {}; Array.prototype.slice.call(rg.getClientRects()).forEach(function (c) { if (c.width > 0) tops[Math.round(c.top)] = 1; });
      var cs = getComputedStyle(k); var b = k.getBoundingClientRect();
      return { key: (k.textContent || "").trim(), lines: Object.keys(tops).length, h: Math.round(b.height), w: Math.round(b.width), ws: cs.whiteSpace, fs: cs.flexShrink }; }); })()`;
  type Row = { key: string; lines: number; h: number; w: number; ws: string; fs: string } | null;
  async function look(g: PG, width: number, judge: boolean): Promise<void> {
    const p = g.p; const tag = judge ? K : `下稽古 ${K}`;
    await go(p, "/master/system?tab=secrets#secrets", 3500);
    await p.locator(".nox-access-table").first().waitFor({ state: "visible", timeout: 20000 }).catch(() => undefined);
    await p.locator(ACCESS).first().scrollIntoViewIfNeeded().catch(() => undefined);
    const rows = ((await p.evaluate(ROWS_JS).catch(() => null)) as Row[] | null) ?? [];
    const mgr = rows.find((r) => r?.key === "店長") ?? null; const adm = rows.find((r) => r?.key === "管理者") ?? null;
    L(`  ${tag}（幅 ${width}）：アクセス権限の表＝${rows.map((r) => (r ? `${r.key}（${r.lines} 行・高さ ${r.h}・幅 ${r.w}・white-space ${r.ws}・flex-shrink ${r.fs}）` : "？")).join("／") || "（表が無い）"}`);
    if (!judge) return;
    // ★12/01 16:15 相談役：高さの条件は外す（右の字が折れると行が高くなり、左の札は flex の既定でその高さまで伸びる＝割れていなくても高さは管理者と違う）。残す＝左の札が 4 つとも 1 行・縮めない指定が効いている
    ok(`259-${width === 375 ? "ア" : "イ"} ★幅 ${width}：アクセス権限の表の左の札が 4 つとも 1 行（2 行に割れない）・「店長」に縮めない指定（white-space nowrap・flex-shrink 0）が効いている`,
      rows.length === 4 && rows.every((r) => !!r && r.lines === 1) && !!mgr && mgr.ws === "nowrap" && mgr.fs === "0", mgr ? `${rows.map((r) => (r ? `${r.key} ${r.lines} 行` : "？")).join("・")}・店長 ${mgr.ws}・${mgr.fs}（参考：高さ 店長 ${mgr.h}／管理者 ${adm?.h ?? "？"}）` : "店長の札が無い");
    ok(`259-${width === 375 ? "ア" : "イ"} 幅 ${width}：表は 4 行（${KEYS4.join("・")}）のまま`, JSON.stringify(rows.map((r) => r?.key)) === JSON.stringify(KEYS4), rows.map((r) => r?.key ?? "？").join("・"));
    await noteAt(p, `左の札の行の数（Range.getClientRects の行の頭の数・幅 ${width}）＝${rows.map((r) => (r ? `${r.key} ${r.lines} 行` : "？")).join("・")}`, ACCESS);
    await snap(p, K, `wh_259_w${width}_access_table_prod`, [ACCESS, NOTE]);
    await noteOff(p);
  }
  const scene: Scene = {
    key: "259", title: "機密・税務情報のアクセス権限の表＝幅 375 と 1280 で「店長」が 1 行（読みだけ）", who: ["owner"],
    needCols: {}, needFns: [], counts: {},
    readRpc: [], writeRules: [], writeList: [],
    // 機密の窓は開くと先頭のキャストの機密を読む（監査に read_cast_sensitive を書く関数）＝通さない（h1b の 259 と同じ）
    expectBlocked: (label) => ["rpc get_cast_sensitive_ext", "rpc get_cast_sensitive", "rpc cast_mynumber_discard_status", "rpc get_cast_mynumber_masked"].includes(label),
    run: async () => { for (const w of [375, 1280]) { const g = await open(scene, "owner", w); try { await look(g, w, true); noStray(g, `${K}（幅 ${w}）`); } finally { await g.p.context().close().catch(() => undefined); } } },
    dry: async () => { for (const w of [375, 1280]) { const g = await open(scene, "owner", w); try { await look(g, w, false); noStray(g, `下稽古 ${K}（幅 ${w}）`); } finally { await g.p.context().close().catch(() => undefined); } } },
    restore: async () => { /* 材料なし */ }, left: async () => ({}),
    audits: "0 行（機密を読む関数は通さない）",
  };
  return scene;
})());

// ───────── 場面 137：給与 › 貸付残高一覧の説明の頭「未回収の前借り」（束 H-2）・「記録する」の色（h1b の 19:14 の直しの比べ方を最初から） ─────────
//   直す前＝「open の前借り（額−天引き済み）の合計。…」（DB の状態の値が文に出ていた・day_1130.md 8-4）。今＝payroll-board.tsx:1342「未回収の前借り（額−天引き済み）の合計。…」。
//   材料＝h1b の 137 と同じ（キャスト 1・前の年の 12 月 10 日の未回収の前借り ¥50,000・天引き済み ¥20,000）。「現金で返してもらう」は欄を開くだけ・「記録する」は押さない（色を読んで「やめる」）。
ALL_SCENES.push((() => {
  const K = "137";
  const CAST = `${PREFIX} 貸付137`;
  const DESC_NEW = "未回収の前借り（額−天引き済み）の合計。年を越しても同じ行で天引きを続けます。現金で返してもらったときは下の「現金で返してもらう」で記録します（貸倒にする画面はありません）。";
  const DESC_OLD_HEAD = "open の前借り";
  const LOAN_CARD = 'section.nox-cardtop:has(> h3:text-is("貸付残高一覧（前借り（貸付）の未回収）"))';
  const LIST = "[data-loan-repay]";
  const P = { ym: "" };
  // ★h1b 19:14 の直し：比べ先＝同じ画面に出ている、ほかの主のボタン（t.btnGold＝inline の var(--primary-fill)／.nox-btn.gold）の実際の背景色。var() の読みは .nox-dark の外＝透明（log に残すだけ）
  const COLORS_JS = (adv: string) => `(() => {
    var row = document.querySelector('[data-loan-open="${adv}"]');
    var rec = row ? Array.prototype.slice.call(row.querySelectorAll("button")).find(function (b) { return (b.textContent || "").trim() === "記録する"; }) : null;
    function bg(el) { return el ? getComputedStyle(el).backgroundColor : null; }
    function varColor(v) { var d = document.createElement("div"); d.style.background = "var(" + v + ")"; document.body.appendChild(d); var c = getComputedStyle(d).backgroundColor; d.remove(); return c; }
    var others = Array.prototype.slice.call(document.querySelectorAll("button")).filter(function (b) { var s = b.getAttribute("style") || ""; return b !== rec && (s.indexOf("--primary-fill") >= 0 || b.classList.contains("gold")); }).slice(0, 12)
      .map(function (b) { var s = b.getAttribute("style") || ""; return { text: (b.textContent || "").trim().slice(0, 24), bg: bg(b), how: s.indexOf("--primary-fill") >= 0 ? "t.btnGold" : ".nox-btn.gold", disabled: b.disabled }; });
    return { rec: bg(rec), recInline: rec ? (rec.getAttribute("style") || "").indexOf("var(--primary-fill)") >= 0 : null, primary: varColor("--primary-fill"), gold1: varColor("--gold1"), others: others };
  })()`;
  type Colors = { rec: string | null; recInline: boolean | null; primary: string; gold1: string; others: { text: string; bg: string | null; how: string; disabled: boolean }[] };
  const scene: Scene = {
    key: "137", title: "給与の貸付残高一覧の説明の頭「未回収の前借り」と「記録する」の色（記録は押さない）", who: ["mgr"],
    needCols: {
      casts: ["id", "org_id", "store_id", "name", "is_active", "left_on", "joined_on", "employment"],
      advances: ["id", "org_id", "store_id", "cast_id", "amount", "deducted_amount", "status", "advanced_on", "note", "created_by"],
      cast_loans: ["id", "store_id", "cast_name", "biz_date", "amount", "repaid", "remaining", "status"],
    },
    needFns: [], counts: { advances_a1: "select count(*)::int from public.advances where store_id = $1::uuid" },
    readRpc: READ_PAYROLL,
    readApi: [{ path: "/api/payroll/preview", when: (b, g) => !!b && b.storeId === A1_ID && typeof b.period === "string" && Array.isArray(g.bag.periods) && (g.bag.periods as string[]).includes(b.period), note: "店 A1・給与の記録が無い材料の月だけ（記録が無ければ読むだけ＝h1b の 137 と同じ）" }],
    writeRules: [], writeList: [], expectBlocked: (label) => label === "rpc set_cast_guarantee",
    pre: async () => { const ms = takeMonths("137", 1); if (!ms) return "店 A1 に何も無い、終わった月が無い（給与の画面を開く月＝下書きの計算が記録を書かない月）"; P.ym = ms[0]; return null; },
    build: async (ex, m) => {
      const y = Number(X.bizToday.slice(0, 4)) - 1, on = `${y}-12-10`; m.note("advanced_on", on); m.note("ym", P.ym);
      const cast = m.id("casts");
      await ex(`casts に 1 行（${CAST}・在籍・ログインの人なし）`, CAST_INS, [cast, X.orgId, A1_ID, CAST, true, null]);
      await ex(`advances に 1 行（${CAST}・${on}・${yen(50000)}・天引き済み ${yen(20000)}・未回収＝年を越した前借り）`, "insert into public.advances (id, org_id, store_id, cast_id, amount, deducted_amount, status, advanced_on, note, created_by) values ($1, $2, $3, $4, 50000, 20000, 'open', $5::date, $6, $7)", [m.id("advances"), X.orgId, A1_ID, cast, on, `${PREFIX} 137`, X.mgr!.uid]);
    },
    txCheck: async (m) => {
      const r = await readAs<{ n: number; rem: number }>(X.mgr!.auid, "select count(*)::int n, coalesce(sum(remaining), 0)::int rem from public.cast_loans where id = $1 and status = 'open'", [idsOf(m, "advances")[0]]);
      ok("下稽古（取引の中）137：店長の役で貸付台帳（cast_loans）に材料の未回収の行が読める・残り ¥30,000", Array.isArray(r) && r[0]?.n === 1 && r[0]?.rem === 30000, Array.isArray(r) ? JSON.stringify(r[0]) : r);
    },
    run: async (m) => {
      const adv = idsOf(m, "advances")[0] ?? ""; const ym = String(m.v.ym ?? P.ym);
      const g = await open(scene, "mgr", 1440); const p = g.p; g.bag.periods = [ym];
      try {
        await go(p, `/payroll?store=${A1_ID}&period=${ym}`, 3000);
        const row = p.locator(`[data-loan-open="${adv}"]`).first();
        await row.waitFor({ state: "visible", timeout: 45000 }).catch(() => undefined); await settle(p, 1000);
        const desc = await txtOf(p, `${LOAN_CARD} > p`);
        const rt = (await row.count()) ? flat(await row.innerText().catch(() => "")) : "";
        L(`  137 カードの説明「${desc}」／材料の行「${rt}」`);
        ok("137-ア ★貸付残高一覧のカードの説明の頭＝「未回収の前借り（額−天引き済み）の合計。…」（直す前の「open の前借り」ではない）", sameText(desc, DESC_NEW) && !desc.includes(DESC_OLD_HEAD), desc.includes(DESC_OLD_HEAD) ? `★直す前の字のまま「${desc}」` : `「${desc}」`);
        if (!rt) { await snap(p, K, "wh_137_0_no_row_prod", LOAN_CARD); noStray(g, K); return; }
        await row.getByRole("button", { name: "現金で返してもらう", exact: true }).first().click().catch((e) => L(`  ！「現金で返してもらう」を押せない ${String(e).slice(0, 80)}`)); // 欄を開くだけ（書込なし）
        await p.waitForTimeout(600);
        const col = (await p.evaluate(COLORS_JS(adv)).catch(() => null)) as Colors | null;
        const others = col?.others ?? []; const same = others.filter((o) => o.bg === col?.rec);
        L(`  137-イ 色の値：「記録する」＝${col?.rec ?? "？"}（inline の var(--primary-fill)＝${String(col?.recInline)}）／var(--primary-fill) の読み＝${col?.primary ?? "？"}・var(--gold1)＝${col?.gold1 ?? "？"}（どちらも .nox-dark の外＝透明に読める見込み＝比べに使わない）`);
        L(`  137-イ 同じ画面のほかの主のボタン＝${others.map((o) => `「${o.text}」${o.bg}（${o.how}${o.disabled ? "・押せない" : ""}）`).join("・") || "（見えている物なし）"}`);
        ok("137-イ 「記録する」の色＝同じ画面に出ている、ほかの主のボタン（t.btnGold／.nox-btn.gold）の実際の背景色と同じ値", !!col && !!col.rec && others.length > 0 && same.length === others.length, col ? `記録する ${col.rec}・同じ値のほかのボタン ${same.length}/${others.length}` : "読めない");
        await noteAt(p, `色の値（getComputedStyle の background-color）：「記録する」＝${col?.rec ?? "？"}／ほかの主のボタン＝${others.map((o) => `「${o.text}」${o.bg}`).join("・") || "なし"}`, LIST);
        await snap(p, K, "wh_137_1_loan_desc_record_btn_prod", [LOAN_CARD, NOTE]);
        await noteOff(p);
        await row.getByRole("button", { name: "やめる", exact: true }).first().click().catch(() => undefined);
        const a1 = await one<{ st: string; d: number }>("select status st, deducted_amount d from public.advances where id = $1", [adv]);
        ok("137 「記録する」は押していない＝前借りの行は未回収のまま・天引き済み ¥20,000 のまま（DB）", a1?.st === "open" && a1.d === 20000, JSON.stringify(a1));
        noStray(g, K);
      } finally { await p.context().close().catch(() => undefined); }
    },
    dry: async () => {
      const g = await open(scene, "mgr", 1440); const p = g.p; g.bag.periods = P.ym ? [P.ym] : [];
      try {
        if (!P.ym) { ok("下稽古 137：材料の月がある", false, "頭の読みで月が取れていない"); return; }
        await go(p, `/payroll?store=${A1_ID}&period=${P.ym}`, 3000); await settle(p, 1000);
        L(`  下稽古 137：給与（${P.ym}）の貸付残高一覧の説明「${await txtOf(p, `${LOAN_CARD} > p`)}」`);
        noStray(g, `下稽古 ${K}`);
      } finally { await p.context().close().catch(() => undefined); }
    },
    restore: async (m, step) => {
      if (idsOf(m, "advances").length) await step("137 材料の前借り（advances・番号で）", () => purge("advances", idsOf(m, "advances"), [], "store_id = $2"));
      if (idsOf(m, "casts").length) await step("137 材料のキャスト（casts）", () => purge("casts", idsOf(m, "casts"), [...CAST_KIDS, "advances"], "store_id = $2"));
    },
    left: async (m) => ({ advances: await countIds("advances", idsOf(m, "advances")), advances_of_cast: await countIds("advances", idsOf(m, "casts"), "cast_id"), casts: await countIds("casts", idsOf(m, "casts")) }),
    audits: "0 行（「記録する」は押さない）",
  };
  return scene;
})());

// ───────── 場面 263：待遇プランの「報酬率の段」の注（PAY_RATE_NOT_APPLIED_NOTE・束 H-2） ─────────
//   直す前＝「…続いたときだけ成立し、店が「適用」すると金額に効きます。」（「適用」の入口が無い）。今＝lib/nox/comp/pay-rate-tiers.ts:87 の字を pay-rate-tiers-editor.tsx:47 の <b data-pay-rate-not-applied="1"> に。
//   段の欄はプランの報酬の軸が報酬率（reward_axis＝pay_rate）の時だけ出る＝材料のプラン 1 つ（comp_plans・reward_axis pay_rate・段なし）。入れない・保存しない（comp_plan_ext_set は押さない）。
ALL_SCENES.push((() => {
  const K = "263";
  const PLAN = `${PREFIX} 263 報酬率`;
  const NOTE263 = "今は段の UP・査定・バック率・総報酬の率は金額に効きません（店が「適用」する画面は、まだありません）";
  const OLD263 = "店が「適用」すると金額に効きます";
  const BOX = '[data-pay-rate-tiers="1"]', NOTE_EL = '[data-pay-rate-not-applied="1"]';
  const scene: Scene = {
    key: "263", title: "待遇プラン › スライドの「報酬率の段」の注（今は金額に効かない・オーナー・入れない）", who: ["owner"],
    needCols: { comp_plans: ["id", "org_id", "store_id", "name", "reward_axis", "is_active"] }, needFns: [],
    counts: { comp_plans_by_name: "select count(*)::int from public.comp_plans where name like $2::text" },
    readRpc: ["get_cast_sales"], // ★12/01 開発の CC の下稽古で「★止めた」：STABLE・書込の文なし・authenticated に実行権あり（pg_proc で読んだ）＝読みとして通す
    writeRules: [], writeList: [],
    build: async (ex, m) => { await ex(`comp_plans に 1 行（${PLAN}・報酬の軸＝報酬率 pay_rate・段なし・割り当てなし）`, "insert into public.comp_plans (id, org_id, store_id, name, reward_axis, is_active) values ($1, $2, $3, $4, 'pay_rate', true)", [m.id("comp_plans"), X.orgId, A1_ID, PLAN]); },
    txCheck: async (m) => {
      const r = await readAs<{ n: number }>(X.owner!.auid, "select count(*)::int n from public.comp_plans where id = $1 and reward_axis = 'pay_rate'", [idsOf(m, "comp_plans")[0]]);
      ok("下稽古（取引の中）263：オーナーの役で材料のプラン（報酬率）が読める", Array.isArray(r) && r[0]?.n === 1, Array.isArray(r) ? JSON.stringify(r[0]) : r);
    },
    run: async (m) => {
      const pid = idsOf(m, "comp_plans")[0] ?? "";
      const g = await open(scene, "owner", 1280); const p = g.p;
      try {
        await go(p, "/master/cast-comp/plan?tab=slides", 3500);
        const chip = p.locator(`[data-plan-chip="${pid}"]`).first();
        await chip.waitFor({ state: "visible", timeout: 20000 }).catch(() => undefined);
        await chip.click().catch((e) => L(`  ！材料のプランの札を押せない ${String(e).slice(0, 80)}`)); await settle(p, 1200);
        await p.locator(NOTE_EL).first().waitFor({ state: "visible", timeout: 15000 }).catch(() => undefined);
        const note = await txtOf(p, NOTE_EL); const para = await txtOf(p, `${BOX} > p`);
        L(`  263：道 ${pathOf(p)}・段の欄 ${await p.locator(BOX).count()} 個／注「${note}」／説明の段落「${para}」`);
        ok(`263-ア ★報酬率の段の説明の注＝「${NOTE263}」（「ただし、…。」の中）・直す前の「${OLD263}」が無い`, note === NOTE263 && para.includes(`ただし、${NOTE263}。`) && !para.includes(OLD263), para.includes(OLD263) ? `★直す前の字「${para}」` : `「${note || "（無い）"}」`);
        await snap(p, K, "wh_263_1_pay_rate_tiers_note_prod", BOX);
        noStray(g, K);
      } finally { await p.context().close().catch(() => undefined); }
    },
    dry: async () => {
      const g = await open(scene, "owner", 1280); const p = g.p;
      try { await go(p, "/master/cast-comp/plan?tab=slides", 3500); L(`  下稽古 263：道 ${pathOf(p)}・プランの札 ${await p.locator("[data-plan-chip]").count()} 個・段の欄 ${await p.locator(BOX).count()} 個（報酬率のプランが無ければ 0＝本番の回の材料で出る）`); noStray(g, `下稽古 ${K}`); }
      finally { await p.context().close().catch(() => undefined); }
    },
    restore: async (m, step) => { if (idsOf(m, "comp_plans").length) await step("263 材料のプラン（comp_plans）", () => purge("comp_plans", idsOf(m, "comp_plans"), ["comp_plan_components", "plan_rate_bands"], "store_id = $2")); },
    left: async (m) => ({ comp_plans: await countIds("comp_plans", idsOf(m, "comp_plans")) }),
    audits: "0 行（入れない・保存しない）",
  };
  return scene;
})());

// ───────── 場面 40：紹介者 › 紹介料の支払（未払一覧）の画面（読みだけ）。緑の帯（支払を確定した後）は撮らない＝WALK の問い 3 ─────────
//   直しの中身＝referrers-board.tsx:115 afterPay＝先に loadUnpaid()（頭で帯を消す）・その後に緑の帯（day_1130.md 11-2）。帯を出すには「支払う」（referral_payout_pay＝書込・監査・日報の紹介料(現金)に入る）が要る＝押さない。
//   ここで撮るのは「未払を表示」（referral_payouts_unpaid＝STABLE・0155:649-652）を押した後の一覧と帯の場所だけ。
ALL_SCENES.push((() => {
  const K = "40";
  const CARD = 'div[data-card="1"]:has(> h3:text-is("紹介料の支払（未払一覧）"))';
  const scene: Scene = {
    key: "40", title: "紹介者の「紹介料の支払（未払一覧）」（読みだけ・支払は押さない＝緑の帯は撮らない）", who: ["owner"],
    needCols: {}, needFns: ["referral_payouts_unpaid"], counts: {},
    readRpc: ["referral_payouts_unpaid"], writeRules: [], writeList: [],
    run: async () => {
      const g = await open(scene, "owner", 1280); const p = g.p;
      try {
        await go(p, "/master/referrers", 3500);
        await p.locator(CARD).first().waitFor({ state: "visible", timeout: 20000 }).catch(() => undefined);
        await p.locator(CARD).getByRole("button", { name: "未払を表示", exact: true }).first().click().catch((e) => L(`  ！「未払を表示」を押せない ${String(e).slice(0, 80)}`)); await settle(p, 1500);
        const rows = await p.locator(`${CARD} tbody tr`).count(); const empty = await p.locator(`${CARD} p`, { hasText: "この期間の未払はありません。" }).count();
        const nUnpaid = (await one<{ n: number }>("select count(*)::int n from public.referral_payouts where store_id = $1 and status = 'unpaid'", [A1_ID]).catch(() => undefined))?.n;
        L(`  40：道 ${pathOf(p)}・未払一覧の行 ${rows}・「未払はありません」${empty}（DB の店 A1 の未払 ${nUnpaid ?? "？（列の名前は推測）"}）／緑の帯は「支払う」の後だけ＝押さない`);
        ok("40-ア 紹介料の支払（未払一覧）のカードが開き、「未払を表示」で一覧か「この期間の未払はありません。」が出る（読みだけ）", pathOf(p).startsWith("/master/referrers") && (rows > 0 || empty > 0), `行 ${rows}・空 ${empty}`);
        await noteAt(p, "緑の帯（「支払を確定しました: …」）は「この 1 件を支払う」「選択をまとめて支払う」の後にだけ出る＝支払は書込（referral_payout_pay・監査・日報の紹介料(現金)）＝この写しでは押していない（WALK_H2.md の問い 3）", CARD);
        await snap(p, K, "wh_40_1_referral_unpaid_card_prod", [CARD, NOTE]);
        await noteOff(p);
        noStray(g, K);
      } finally { await p.context().close().catch(() => undefined); }
    },
    dry: async () => {
      const g = await open(scene, "owner", 1280); const p = g.p;
      try { await go(p, "/master/referrers", 3500); L(`  下稽古 40：道 ${pathOf(p)}・未払一覧のカード ${await p.locator(CARD).count()} 個`); noStray(g, `下稽古 ${K}`); }
      finally { await p.context().close().catch(() => undefined); }
    },
    restore: async () => { /* 材料なし */ }, left: async () => ({}),
    audits: "0 行（「未払を表示」は STABLE の読み・支払は押さない）",
  };
  return scene;
})());

// ───────── 場面 121（12/01 作り替え・相談役 15:55 の答え 2・4＝Agoora 11/29 19:20 の決め「検査用の店に端末を 1 台作って確かめ、後で消す」） ─────────
//   道（walk_121.mts＝11/29 の本番の読みの道と名簿を写した）：店長の画面（/master/system・▣ キオスク端末）で
//     ア「アカウントを発行」（POST /api/kiosk/provision・action provision＝route.ts:198-257・auth の利用者を作る＝ログインできる本物の端末）
//     イ 端末の行の「認証情報を再発行」→ 確かめの窓の文を控え、新しい字と 1 字も違わない時だけ進める（accept）→ action reissue（route.ts:133-150・中で rpc kiosk_reissue_revoke＝監査 1 行）
//        → 成功の帯「認証情報を再発行しました（新しいパスワードはこの画面だけ）」（kiosk-device-panel.tsx:161）
//     ウ 最近の操作（kiosk-device-panel.tsx:369-386）と監査の一覧（/audit）の「端末の認証情報を再発行」の行
//     エ「無効化」（action deactivate・route.ts:102-130）→「削除」（action delete・route.ts:178-196＝端末の行と auth の利用者を消す）
//   端末のログインはしない（kiosk_sessions も auth のセッションもできない見込み＝終わりに 0 を数える）。
//   ★初期パスワード・再発行後のパスワード・ログインのメールは台本の変数の中だけ（SECRETS）。log・made.txt・写しに出さない（mask が字を消して塗る・返りの JSON は鍵の名前と長さだけ）。
//   発行の道が通らない時は止まらず、字の読み（本番のビルドの JS に確かめの文と語が在るか）に落として「画面を見ていない」と 1 行。
//   戻し：場面の後と終わり（finally）に、made.txt の端末（か印つきのラベルの端末）が残っていれば、同じ route を店長のセッションで台本から呼ぶ（無効化 → 削除）。DB に直の文では消さない（auth の利用者が残るため）。
ALL_SCENES.push((() => {
  const K = "121";
  const API = "/api/kiosk/provision";
  const LABEL = `${PREFIX} 121 端末`;
  const H_ISSUE = "端末アカウントを発行", BTN_ISSUE = "アカウントを発行", PH_LABEL = "例: 入口タブレット";   // kiosk-device-panel.tsx:331・363・360
  const M_ISSUED = "キオスク端末を発行しました";                                                           // 同 :394
  const MSG_REISSUED = "認証情報を再発行しました（新しいパスワードはこの画面だけ）", MSG_NG = "操作担当の解除を終えられませんでした"; // 同 :161
  const MSG_DEACT = "端末を無効化しました", MSG_DEL = "端末を削除しました";                               // 同 :142・204
  const ISSUE_CARD = `section.nox-cardtop:has(h3:text-is("${H_ISSUE}"))`;
  const DEACT_RE = /^NOX-VERIFY-A1 のキオスク端末(（[^）]*）)?を無効化しますか？（この端末では利用できなくなります）$/; // 同 :132（0192 の旗で用途の括弧の有無が変わる）
  const delWant = (label: string) => `NOX-VERIFY-A1 のキオスク端末（${label}）を削除しますか？（端末アカウントも消えます・履歴は監査ログに残ります）`; // 同 :198
  const WR_P = "121 端末の発行（provision）", WR_R = "121 認証情報の再発行（reissue）", WR_D = "121 端末の無効化（deactivate）", WR_X = "121 端末の削除（delete）";
  const HIST_ROWS = 'section.nox-panel:has(> h3:has-text("履歴")) .nox-arow';                             // audit-board.tsx（h1b の 315 と同じ）
  const dev = { id: "", uid: "", email: "", pw: "", pwOld: "" };                                           // ★pw・email はここだけ
  const shapeOf = (j: Record<string, unknown>) => `欄＝${Object.keys(j).join("・")}${typeof j.initial_password === "string" ? `・パスワードの長さ ${(j.initial_password as string).length}` : ""}${typeof j.login_email === "string" ? `・ログイン ID の形 ${/^k-[0-9a-f]{8}@o-[0-9a-f]{8}\.nox\.local$/.test(j.login_email as string) ? "k-（8 字）@o-（8 字）.nox.local" : "★違う形"}` : ""}${"operator_closed" in j ? `・operator_closed＝${String(j.operator_closed)}` : ""}`;
  type DevRow = { id: string; store_id: string; label: string | null; is_active: boolean; uid: string };
  const DEV_SQL = "select k.id::text id, k.store_id::text store_id, k.label, k.is_active, k.auth_user_id::text uid from public.kiosk_devices k";
  const devById = (id: string) => one<DevRow>(`${DEV_SQL} where k.id = $1::uuid and k.org_id = $2`, [id, X.orgId]);
  const devsByLabel = () => q<DevRow>(`${DEV_SQL} where k.store_id = $1 and k.label like $2`, [A1_ID, `${PREFIX} 121%`]);
  const leftOf = async (devId: string, uid: string) => (await one<{ dev: number; users: number; sess: number; ks: number }>(`select (select count(*)::int from public.kiosk_devices where id = $1::uuid) dev,
      (select count(*)::int from auth.users where id = $2::uuid) users, (select count(*)::int from auth.sessions where user_id = $2::uuid) sess,
      (select count(*)::int from public.kiosk_sessions where device_id = $1::uuid) ks`, [devId || null, uid || null]))!;
  /** 台本から route を呼ぶ（戻しの控えだけ・無効化と削除だけ・相手は店 A1 の印つきのラベルの端末だけ・店長のセッション）＝walk_121.mts の routePost と同じ */
  async function routePost(action: "deactivate" | "delete", deviceId: string): Promise<{ status: number; body: Record<string, unknown> }> {
    const row = await devById(deviceId);
    if (!row || row.store_id !== A1_ID || !String(row.label ?? "").startsWith(PREFIX)) throw new Error("柵：相手がこの台本の作った端末（店 A1・印つきのラベル）でない＝送らない");
    const ck = (await ckOf("mgr")).map((x) => `${x.name}=${x.value}`).join("; ");
    const r = await fetch(`${BASE}${API}`, { method: "POST", headers: { "content-type": "application/json", cookie: ck, origin: BASE }, body: JSON.stringify({ action, deviceId }) });
    const body = (await r.json().catch(() => ({}))) as Record<string, unknown>;
    writes.push(`POST ${API}（${action}・戻しの控え）`);
    L(`  台本から送った（戻しの控え・名前で 1 本）：POST ${API}（${action}・端末 ${deviceId.slice(0, 8)}）→ ${r.status} ${JSON.stringify(body).slice(0, 160)}`);
    return { status: r.status, body };
  }
  /** 店長の画面で route を 1 本だけ通して押す（押す間・窓は dlg の字／形の時だけ進める）。返り＝応答（パスワードが入る＝log に出さない） */
  async function press(g: PG, name: string, dlg: string | RegExp | null, click: () => Promise<void>): Promise<{ status: number; j: Record<string, unknown> } | null> {
    g.armed.add(name); g.dlgArm = dlg;
    try {
      const [res] = await Promise.all([g.p.waitForResponse((r) => r.url().replace(/\?.*$/, "") === BASE + API && r.request().method() === "POST", { timeout: 30000 }), click()]);
      return { status: res.status(), j: (await res.json().catch(() => ({}))) as Record<string, unknown> };
    } catch (e) { L(`  ！${name} の応答を受け取れなかった（窓を断った・押せない・通らない）${String(e).slice(0, 100)}`); return null; }
    finally { g.armed.delete(name); g.dlgArm = null; }
  }
  /** 隠す字が画面に残っていないかを見て、残っていなければ撮る（残っていれば撮らない） */
  async function snapSafe(p: Page, name: string, el?: string | ZoomPart[]): Promise<void> {
    await mask(p).catch(() => 0);
    const left = (await p.evaluate(`(() => { var S = ${JSON.stringify([...SECRETS])}; var t = document.body ? document.body.innerText : ""; var v = Array.prototype.slice.call(document.querySelectorAll("input,textarea")).map(function (e) { return e.value || ""; }).join("\\n"); return S.filter(function (s) { return t.indexOf(s) >= 0 || v.indexOf(s) >= 0; }).length; })()`).catch(() => -1)) as number;
    if (left !== 0) { L(`  ！写し ${name} は撮らない（隠す字が画面に残っている・または数えられない＝${left}）`); return; }
    await snap(p, K, name, el);
  }
  async function closeModal(p: Page): Promise<void> {
    await p.locator(`${REG.MODAL} button:text-is("閉じる")`).first().click({ timeout: 8000 }).catch(() => undefined); await p.waitForTimeout(400);
    if (await p.locator(".nox-modal-overlay").count()) { await p.keyboard.press("Escape").catch(() => undefined); await p.waitForTimeout(400); }
  }
  async function devicesTab(p: Page): Promise<void> { await go(p, "/master/system#devices", 3500); const t = p.locator('[data-system-tab="devices"]'); if (await t.count()) { await t.first().click().catch(() => undefined); await p.waitForTimeout(800); } }
  /** 発行の道が通らない時の落とし先＝字の読み（今までの形）。画面を見ていない事を 1 行 */
  async function fallback(p: Page, why: string): Promise<void> {
    L(`  ★121：画面を見ていない（${why}）＝字の読み（本番のビルドの JS）に落とした`);
    await devicesTab(p);
    const ch = await chunksWith(p, [WORD, "最大 24 時間ほど打刻が通ることがあります"]);
    ok(`121（字の読み）/master/system のビルドに確かめの文の一部と「${WORD}」がある`, (ch.hit[WORD] ?? []).length > 0 && (ch.hit["最大 24 時間ほど打刻が通ることがあります"] ?? []).length > 0, `チャンク ${ch.n} 本`);
    await go(p, "/audit", 3000);
    const ch2 = await chunksWith(p, [WORD]);
    ok(`121（字の読み）/audit のビルドに「${WORD}」がある`, (ch2.hit[WORD] ?? []).length > 0, `チャンク ${ch2.n} 本`);
  }
  const TAIL_NEW = "（今のパスワードはすぐ使えなくなり、ログイン中の端末は読み込み直すとログインの画面に戻ります。開いたままの画面では、最大 24 時間ほど打刻が通ることがあります。無くした・盗まれた端末は先に「無効化」してください）";
  const TAIL_OLD = "（今のパスワードはすぐ使えなくなります）";
  const TAIL_ALT = "（今のパスワードはすぐ使えなくなり、ログイン中の端末は次の操作か読み込み直しでログインの画面に戻ります。無くした・盗まれた端末は先に「無効化」してください）"; // 別の形（121_confirm_alt.patch）
  const WORD = "端末の認証情報を再発行";
  const LIST_CARD = 'section.nox-cardtop:has(h3:text-is("登録端末"))';
  const RECENT = 'section.nox-cardtop:has(> h3:text-is("最近の操作"))';
  const want = (label: string) => `NOX-VERIFY-A1 のキオスク端末（${label}）の認証情報を再発行しますか？${TAIL_NEW}`;
  const bodyIs = (b: Body, action: string, g: PG) => !!b && b.action === action && typeof g.bag.dev === "string" && b.deviceId === g.bag.dev && Object.keys(b).length === 2;
  const scene: Scene = {
    key: "121", title: "キオスク端末を 1 台発行 →「認証情報を再発行」（窓の文・成功の帯・監査の行）→ 無効化 → 削除（店長・画面の道だけ・最近の操作と監査の一覧はオーナー）", who: ["mgr", "owner"],
    needCols: { kiosk_devices: ["id", "org_id", "store_id", "auth_user_id", "label", "is_active"], kiosk_sessions: ["device_id"] }, needFns: ["kiosk_reissue_revoke", "kiosk_provision", "kiosk_deactivate", "kiosk_delete"],
    counts: {
      kiosk_devices_a1: "select count(*)::int from public.kiosk_devices where store_id = $1::uuid",
      kiosk_sessions_a1: "select count(*)::int from public.kiosk_sessions s join public.kiosk_devices k on k.id = s.device_id where k.store_id = $1::uuid",
      device_accounts_org: "select count(*)::int from auth.users where email like 'k-%@o-' || left(replace((select st.org_id::text from public.stores st where st.id = $1::uuid), '-', ''), 8) || '.nox.local'", // 端末アカウント（合成メール・route.ts:39-41）の数＝読むだけ
    },
    readRpc: [],
    // ★通す書込＝route の 4 つの action だけ（押す間・体の形・1 回ずつ）。ほかの POST は今までどおり止める
    writeRules: [
      { name: WR_P, api: API, note: "kiosk-device-panel.tsx:110-128 の provision（店 A1・印つきのラベル・punch）", when: (b) => !!b && b.action === "provision" && b.storeId === A1_ID && b.label === LABEL && b.purpose === "punch" && typeof b.idemKey === "string" },
      { name: WR_R, api: API, note: "同 :152-164 の reissue（作った端末だけ）", when: (b, g) => bodyIs(b, "reissue", g) },
      { name: WR_D, api: API, note: "同 :130-149 の deactivate（作った端末だけ）", when: (b, g) => bodyIs(b, "deactivate", g) },
      { name: WR_X, api: API, note: "同 :196-207 の delete（作った端末だけ）", when: (b, g) => bodyIs(b, "delete", g) },
    ],
    writeList: ["端末の route POST /api/kiosk/provision の action provision・reissue・deactivate・delete（店 A1 の印つきの端末 1 台に 1 回ずつ・計 4 本。reissue の中で rpc kiosk_reissue_revoke）"],
    pre: async () => {
      const lf = await devsByLabel();
      const n = (await one<{ n: number }>("select count(*)::int n from public.kiosk_devices where store_id = $1 and is_active", [A1_ID]))!.n;
      L(`頭の読み（121）：店 A1 の有効な端末＝${n} 台（上限 3）／印つきのラベル（${PREFIX} 121…）の端末の残り＝${lf.length}`);
      if (lf.length) return `前の回の印つきの端末が残っている（${lf.map((d) => d.id.slice(0, 8)).join("・")}）＝先に --restore-only`;
      if (n >= 3) return "店 A1 の有効な端末が上限 3 台＝発行できない（端末には触らない）";
      return null;
    },
    run: async (m) => {
      const g = await open(scene, "mgr", 1280); const p = g.p; const t1 = (await one<{ t: string }>("select now()::text t"))!.t;
      try {
        await devicesTab(p);
        const card = p.locator(ISSUE_CARD).first(); await card.waitFor({ state: "visible", timeout: 30000 }).catch(() => undefined);
        if (!(await card.count())) { await fallback(p, "「端末アカウントを発行」のカードが出ない"); noStray(g, K); return; }
        await card.locator("select").first().selectOption(A1_ID).catch(() => undefined);
        if (midStop()) throw new Error("止める印が出た＝発行を押す前に止めた");
        m.note("label", LABEL);
        await card.locator(`input[placeholder="${PH_LABEL}"]`).first().fill(LABEL).catch((e) => L(`  ！ラベルの欄に入れられない ${String(e).slice(0, 80)}`));
        // ── ア 発行 ──
        const r1 = await press(g, WR_P, null, () => card.getByRole("button", { name: BTN_ISSUE, exact: true }).first().click());
        if (r1 && r1.status === 200 && typeof r1.j.device_id === "string") {
          dev.id = r1.j.device_id as string; dev.email = String(r1.j.login_email ?? ""); dev.pw = String(r1.j.initial_password ?? ""); hide(dev.pw, dev.email);
          m.keep("kiosk_devices", dev.id); g.bag.dev = dev.id;
          const row = await devById(dev.id); if (row) { dev.uid = row.uid; m.note("auth_uid", row.uid); }
        }
        ok("121-ア 発行が通った（200・端末の番号・ログイン ID・初期パスワードが 1 回だけ返る）・DB に店 A1 の印つきの有効な端末の行", !!dev.id && !!dev.uid && dev.pw.length >= 8, r1 ? `${r1.status} ${r1.status === 200 ? shapeOf(r1.j) : JSON.stringify(r1.j).slice(0, 160)}` : "応答なし");
        if (!dev.id) { await fallback(p, `発行の道が通らない（応答 ${r1?.status ?? "なし"}）`); noStray(g, K, { writes: g.wrote.length }); return; }
        await p.getByText(M_ISSUED).first().waitFor({ timeout: 15000 }).catch(() => undefined);
        await snapSafe(p, "wh_121_1_issued_modal_prod", REG.MODAL);
        await closeModal(p);
        // ── イ 再発行（窓は新しい字と 1 字も違わない時だけ進める） ──
        await devicesTab(p);
        const btn = p.locator(`[data-kiosk-reissue="${dev.id}"]`).first(); await btn.waitFor({ state: "visible", timeout: 30000 }).catch(() => undefined);
        const n0 = g.dlg.length, acc0 = g.dlgAccepted;
        const r2 = await press(g, WR_R, want(LABEL), () => btn.click());
        const said = g.dlg.length > n0 ? g.dlg[g.dlg.length - 1] : null; const accepted = g.dlgAccepted === acc0 + 1;
        DIALOGS.push({ at: jst(), scene: "121-イ", what: "キオスク端末の認証情報を再発行", said, want: want(LABEL), same: said === want(LABEL), action: accepted ? "進めた" : "断った" }); saveDialogs();
        ok("121-イ ★「認証情報を再発行」の確かめの窓の文＝「NOX-VERIFY-A1 のキオスク端末（…）の認証情報を再発行しますか？（今のパスワードはすぐ使えなくなり、…最大 24 時間ほど打刻が通ることがあります。無くした・盗まれた端末は先に「無効化」してください）」と 1 字も違わない → 進めた",
          said === want(LABEL) && accepted, said === null ? "窓が出ない" : said.endsWith(TAIL_OLD) ? `★直す前の字（断った）：「${said}」` : said.endsWith(TAIL_ALT) ? `★別の形（121_confirm_alt）の字（断った）：「${said}」` : `「${said}」`);
        if (r2 && r2.status === 200 && typeof r2.j.initial_password === "string") { dev.pwOld = dev.pw; dev.pw = r2.j.initial_password as string; hide(dev.pw); }
        ok("121-イ 再発行が通った（200・reissued・operator_closed＝true＝kiosk_reissue_revoke が通った・新しいパスワードが前と違う）", !!r2 && r2.status === 200 && r2.j.reissued === true && r2.j.operator_closed === true && dev.pw !== dev.pwOld, r2 ? `${r2.status} ${r2.status === 200 ? shapeOf(r2.j) : JSON.stringify(r2.j).slice(0, 160)}` : "応答なし（窓を断った）");
        await p.getByText("認証情報を再発行しました").first().waitFor({ timeout: 15000 }).catch(() => undefined);
        await snapSafe(p, "wh_121_2_reissued_modal_prod", REG.MODAL);
        await closeModal(p);
        const band = await p.getByText(MSG_REISSUED).count(), ng = await p.getByText(MSG_NG, { exact: false }).count();
        ok(`121-イ ★終わった後の文＝成功の帯「${MSG_REISSUED}」（失敗の帯「${MSG_NG}…」は出ない）`, band > 0 && ng === 0, `成功 ${band}・失敗 ${ng}`);
        await snapDialog(p, K, "wh_121_3_reissue_confirm_text_band_prod", `「認証情報を再発行」を押した時の確かめの窓（ブラウザの window.confirm・写しに写らない）の文＝「${said ?? "（出ない）"}」→ ${accepted ? "進めた（1 回）" : "断った"}`, LIST_CARD);
        // ── ウ 監査の行「端末の認証情報を再発行」 ──
        const au = await one<{ n: number }>("select count(*)::int n from public.audit_logs where org_id = $1 and action = 'kiosk_reissue_revoke' and at >= $2::timestamptz", [X.orgId, t1]);
        ok("121-ウ DB：kiosk_reissue_revoke の監査の行が 1 行増えた（関数の中の audit_log_write）", au?.n === 1, `${au?.n ?? "？"} 行`);
        // ★12/01 16:28 相談役：「最近の操作」と監査の一覧はオーナーの役で見る（audit_logs の SELECT はオーナーと管理者だけ＝0002:78-83）。押す 4 つは店長のまま
        { const go2 = await open(scene, "owner", 1280); const p2 = go2.p;
          try {
            await devicesTab(p2); await settle(p2, 1000);
            const recent = await txtOf(p2, RECENT);
            ok(`121-ウ ★端末の画面の「最近の操作」に「${WORD}」の行（kiosk-device-panel.tsx:226・オーナーの役）`, recent.includes(WORD), recent.slice(0, 200));
            await snap(p2, K, "wh_121_4_recent_ops_owner_prod", RECENT);
            await go(p2, "/audit", 3500);
            const rows = (await p2.locator(HIST_ROWS).allInnerTexts().catch(() => [] as string[])).map(flat);
            const hit = rows.findIndex((r) => r.includes(WORD));
            ok(`121-ウ ★監査の一覧（/audit）の履歴に「${WORD}」の行（辞書 lib/nox/audit/action-label.ts:35・オーナーの役）`, hit >= 0, hit >= 0 ? `「${rows[hit].slice(0, 120)}」` : `先頭 ${rows.length} 行に無い`);
            await snap(p2, K, "wh_121_5_audit_list_owner_prod", [[HIST_ROWS, Math.max(3, hit + 1)]]);
            noStray(go2, `${K}（オーナーの役で見た所）`);
          } finally { await p2.context().close().catch(() => undefined); } }
        // ── エ 無効化 → 削除（画面の道） ──
        await devicesTab(p);
        const rowLoc = p.locator(`tr:has([data-kiosk-reissue="${dev.id}"])`).first(); await rowLoc.waitFor({ state: "visible", timeout: 30000 }).catch(() => undefined);
        const r3 = await press(g, WR_D, DEACT_RE, () => rowLoc.locator('button:text-is("無効化")').first().click());
        ok("121-エ 無効化が通った（200・deactivated・auth の側も止めた）・帯「端末を無効化しました」", !!r3 && r3.status === 200 && r3.j.deactivated === true && (await p.getByText(MSG_DEACT).count()) > 0, r3 ? `${r3.status} ${JSON.stringify(r3.j).slice(0, 160)}` : "応答なし");
        const delBtn = p.locator(`[data-kiosk-delete="${dev.id}"]`).first(); await delBtn.waitFor({ state: "visible", timeout: 20000 }).catch(() => undefined);
        const r4 = await press(g, WR_X, delWant(LABEL), () => delBtn.click());
        ok("121-エ 削除が通った（200・deleted・auth_deleted＝端末アカウントも消えた）・帯「端末を削除しました」", !!r4 && r4.status === 200 && r4.j.deleted === true && r4.j.auth_deleted === true && (await p.getByText(MSG_DEL).count()) > 0, r4 ? `${r4.status} ${JSON.stringify(r4.j).slice(0, 160)}` : "応答なし");
        await snapSafe(p, "wh_121_6_after_delete_prod", LIST_CARD);
        const lf = await leftOf(dev.id, dev.uid);
        ok("121-エ ★消した後の残り＝端末の行 0・端末アカウント（auth の利用者）0・auth のセッション 0・kiosk_sessions 0（番号で数えた・auth は読むだけ）", lf.dev === 0 && lf.users === 0 && lf.sess === 0 && lf.ks === 0, JSON.stringify(lf));
        noStray(g, K, { writes: 4, dismissed: 0 });
        ok("121 通した書込＝発行・再発行・無効化・削除の 4 本だけ（この順）・進めた窓 3 回", JSON.stringify(g.wrote) === JSON.stringify([WR_P, WR_R, WR_D, WR_X]) && g.dlgAccepted === 3, g.wrote.join("・"));
      } finally { await p.context().close().catch(() => undefined); }
    },
    dry: async () => {
      const g = await open(scene, "mgr", 1280); const p = g.p;
      try { await devicesTab(p); L(`  下稽古 121：道 ${pathOf(p)}・「端末アカウントを発行」のカード ${await p.locator(ISSUE_CARD).count()} 個・登録端末のカード ${await p.locator(LIST_CARD).count()} 個（押さない）`); noStray(g, `下稽古 ${K}`); }
      finally { await p.context().close().catch(() => undefined); }
    },
    // 戻し：made.txt の端末（か印つきのラベルの端末）が残っていれば、route で無効化 → 削除（DB に直の文で消さない＝auth の利用者が残るため）
    restore: async (m, step) => {
      const ids = uniq([...idsOf(m, "kiosk_devices"), ...(await devsByLabel()).map((d) => d.id)]);
      for (const id of ids) await step(`121 端末 ${id.slice(0, 8)}（残っていれば route で無効化 → 削除）`, async () => {
        const row = await devById(id); if (!row) return "無い（画面の道で消えている）";
        if (DRY) throw new Error("下稽古の回に端末が在る（台本は下稽古で端末を作らない＝手で見る）");
        if (row.is_active) { const r = await routePost("deactivate", id); if (r.status !== 200) throw new Error(`無効化が ${r.status} ${String(r.body.error ?? "")}`); }
        const r2 = await routePost("delete", id); if (r2.status !== 200) throw new Error(`削除が ${r2.status} ${String(r2.body.error ?? "")}`);
        return `削除 ${r2.status}・端末アカウントの削除＝${String(r2.body.auth_deleted)}`;
      });
    },
    left: async (m) => { const lf = await leftOf(idsOf(m, "kiosk_devices")[0] ?? "", String(m.v.auth_uid ?? "")); return { kiosk_devices: lf.dev, auth_users: lf.users, auth_sessions: lf.sess, kiosk_sessions: lf.ks, devices_by_label: (await devsByLabel()).length }; },
    audits: "kiosk_provision 1・kiosk_reissue_revoke 1・kiosk_deactivate 1・kiosk_delete 1＝4 行（消さない・端末のログインはしない＝kiosk_device_bind は 0 の見込み）",
    auditAllow: ["kiosk_provision", "kiosk_reissue_revoke", "kiosk_deactivate", "kiosk_delete"],
  };
  return scene;
})());

// ───────── 場面 273a：打刻しない店で、同じ日に確定シフト 2 本＝給与 › 勤怠 › スタッフ の日ごとの行の確定シフトの字（束 H-2） ─────────
//   直す前＝その日の 1 本目だけ（DB の返す順）が出た（時刻は 1 本・実働は 2 本の和＝食い違って見えた・day_1130.md 9-2）。
//   今＝store-mode-hours.ts:62-73（開始の早い順に全部）→ attendance-sheet.ts:211 shiftCellOf＝「17:00–22:00・21:00–翌02:00」（hm47Ja＝min2hm の 2 桁）。★紙の字「翌2:00」とは 0 の有無が違う（推測＝コードの字を正にした）。
//   材料＝スタッフ（nox-verify-staff-a1）のシフトの型 2（早 17:00–22:00・遅 21:00–26:00）・確定シフト 2（今月の空いた日 1 つ・遅を先に入れる＝並びの直しを見る）＋店 A1 を一時に「打刻しない店」に（場面の後に枠が戻す）。
ALL_SCENES.push((() => {
  const K = "273a";
  const PATS: [string, string, string][] = [[`${PREFIX} 273a 遅`, "21:00", "26:00"], [`${PREFIX} 273a 早`, "17:00", "22:00"]]; // 遅を先に入れる
  const CELL = "17:00–22:00・21:00–翌02:00";
  const CELL_ALT = "17:00–22:00・21:00–翌2:00"; // 紙（day_1130.md 11-2）の字＝出たら log に出す
  const P = { d: "" };
  const scene: Scene = {
    key: "273a", title: "打刻しない店の同じ日の確定シフト 2 本＝日ごとの行の確定シフトの字（17:00–22:00・21:00–翌02:00）", who: ["owner"],
    flags: { "--273a-no-store-mode": "店 A1 を打刻しない店に切り替えない（日ごとの行に出ない＝字は見られない）" },
    needCols: { staff_shift_patterns: ["id", "org_id", "store_id", "name", "start_hm", "end_hm", "effective_from", "sort_order", "created_by"], staff_shifts: ["id", "org_id", "store_id", "staff_id", "biz_date", "pattern_id", "start_hm", "end_hm", "status", "confirmed_by", "confirmed_at", "created_by"], staff_punches: ["membership_id", "biz_date"], staff_attendance_days: ["membership_id", "biz_date"], staff_shift_wishes: ["staff_id", "biz_date"] },
    needFns: [],
    counts: { staff_shifts_a1: "select count(*)::int from public.staff_shifts where store_id = $1::uuid", staff_shift_patterns_by_name: "select count(*)::int from public.staff_shift_patterns where name like $2::text" },
    readRpc: [], writeRules: [], writeList: [],
    pre: async () => {
      if (!X.staff) return `スタッフ（${EMAIL.staff}）が店 A1 に居ない（新しい人は作らない）`;
      if (X.bizToday.slice(0, 7) !== X.jstToday.slice(0, 7)) return "暦の月と営業日の月が違う時間（1 日の 0 時〜切替）＝材料の日を置かない";
      const ds = await freeStaffDays(X.staff.mid, X.bizToday, 1, -1);
      L(`頭の読み（273a）：スタッフ ${X.staff.name}（所属 ${X.staff.mid.slice(0, 8)}…）／店 A1 の punch_mode＝${await punchModeNow()}／今月の空いた日（今日の営業日から前へ）＝${ds.join("・") || "なし"}`);
      if (!ds.length) return "今月に、スタッフの打刻・シフト・区分・希望の無い日が無い＝材料の日を置けない";
      P.d = ds[0]; return null;
    },
    build: async (ex, m) => {
      const o = X.orgId, mm = X.mgr!.mid, sid = X.staff!.mid; m.note("d", P.d);
      for (const [nm, s, e] of PATS) {
        const pid = m.id("staff_shift_patterns");
        await ex(`staff_shift_patterns に 1 行（${nm}・${s}〜${e}）`, STAFF.PAT_INS, [pid, o, A1_ID, nm, s, e, mm]);
        await ex(`staff_shifts に 1 行（${X.staff!.name}・${P.d}・${s}〜${e}・確定）`, STAFF.SHIFT_INS, [m.id("staff_shifts"), o, A1_ID, sid, P.d, pid, s, e, mm]);
      }
    },
    txCheck: async (m) => {
      const r = await readAs<{ n: number }>(X.owner!.auid, "select count(*)::int n from public.staff_shifts where id = any($1::uuid[]) and status = 'confirmed'", [idsOf(m, "staff_shifts")]);
      ok("下稽古（取引の中）273a：オーナーの役で材料の確定シフト 2 本が読める", Array.isArray(r) && r[0]?.n === 2, Array.isArray(r) ? JSON.stringify(r[0]) : r);
    },
    run: async (m) => {
      const mid = X.staff!.mid; const d = String(m.v.d ?? P.d);
      const mode0 = await punchModeNow();
      if (mode0 !== "store") {
        if (opt("--273a-no-store-mode")) { L("  273a：--273a-no-store-mode＝店 A1 を打刻しない店に切り替えない＝日ごとの行に確定シフトの日は出ない（見ない）"); return; }
        await storePatch(W, "273a 店 A1 を一時に「打刻しない店」（settings_json.punch_mode＝store）に", { settings: { punch_mode: "store" } });
      }
      const g = await open(scene, "owner", 1440); const p = g.p;
      try {
        await go(p, STAFF.DAILY(mid), 3500); await p.locator("[data-staff-daily-total]").first().waitFor({ state: "visible", timeout: 20000 }).catch(() => undefined); await settle(p, 800);
        const rows = (await p.locator("tr", { hasText: /17:00–22:00/ }).allInnerTexts().catch(() => [] as string[])).map(flat);
        const row = rows.find((r) => r.includes(CELL)) ?? rows.find((r) => r.includes(CELL_ALT)) ?? rows[0] ?? "";
        L(`  273a 日ごとの勤怠（${d}・道 ${pathOf(p)}）：17:00–22:00 を含む行＝${rows.join(" ｜ ") || "なし"}`);
        ok(`273a-ア ★打刻しない店の同じ日に確定シフト 2 本（遅を先に入れた）＝日ごとの行の確定シフトの字が「${CELL}」（開始の早い順・2 本とも・日をまたぐ終わりは「翌」）`, row.includes(CELL), row.includes(CELL_ALT) ? `★字が「翌2:00」（紙の字）：「${row}」` : `「${row || "（行が無い）"}」`);
        L(`  273a 同じ行の実働（2 本の和＝5 時間＋5 時間＝10 時間・重なる 1 時間も足す＝裁定565-1 の 273-3 の見込み）＝行の字「${row}」（実働の字の形は推測＝照らさない）`);
        const loc = p.locator("tr", { hasText: CELL }).first();
        if (await loc.count()) await loc.scrollIntoViewIfNeeded().catch(() => undefined);
        await snap(p, K, "wh_273a_1_daily_two_shifts_prod", ["[data-staff-daily-total]", [`tr:has-text("${CELL}")`, 2], [`tr:has-text("${CELL_ALT}")`, 2]]);
        noStray(g, K);
      } finally { await p.context().close().catch(() => undefined); }
    },
    dry: async () => {
      const g = await open(scene, "owner", 1440); const p = g.p;
      try { if (X.staff) { await go(p, STAFF.DAILY(X.staff.mid), 3500); L(`  下稽古 273a：日ごとの勤怠の合計の枠 ${await p.locator("[data-staff-daily-total]").count()} 個`); } noStray(g, `下稽古 ${K}`); }
      finally { await p.context().close().catch(() => undefined); }
    },
    restore: async (m, step) => {
      if (idsOf(m, "staff_shifts").length) await step("273a 材料の確定シフト（staff_shifts）", () => purge("staff_shifts", idsOf(m, "staff_shifts"), [], "store_id = $2"));
      if (idsOf(m, "staff_shift_patterns").length) await step("273a 材料のシフトの型（staff_shift_patterns）", () => purge("staff_shift_patterns", idsOf(m, "staff_shift_patterns"), [], "store_id = $2"));
    },
    left: async (m) => ({ staff_shifts: await countIds("staff_shifts", idsOf(m, "staff_shifts")), staff_shift_patterns: await countIds("staff_shift_patterns", idsOf(m, "staff_shift_patterns")) }),
    audits: "0 行（画面は読みだけ・店の設定の一時の切替は直の文）",
  };
  return scene;
})());

// ───────── 場面 273b：シフト › スタッフ › 日から配置する窓で、同じ人・同じ日のほかのシフトと時刻が重なる時の 1 行（配置は押さない） ─────────
//   今＝staff-place-form.tsx:51・101（data-staff-shift-overlap＝lib/nox/shift/staff-place.ts:178 STAFF_SHIFT_OVERLAP_NOTE）・staff-place-day.tsx:116（その日の配置済みの時刻を渡す）。止めない（配置のボタンは押せるまま）。
//   材料＝スタッフのシフトの型 2（早 17:00–22:00・遅 21:00–26:00）・これからの空いた日 1 つに確定シフト 1（早）。窓で遅を選ぶ → 1 行が出る（配置は押さない）。
//   ★シフトの画面の「キャスト／スタッフ」の切替は旗 staff_shift が店 A1 で ON の時だけ（shift-board.tsx:263-272 の flag_enabled('staff_shift', 自店)）。
//     12/01 の直し（相談役 15:55 の答え 10）：273a の punch_mode と同じく、場面の間だけ店 A1 の旗を ON にして後で戻す。旗の置き場＝feature_flags の表（0135:83-97・店の行＝store_id あり）。
//     店の行だけを書く（会社の行は触らない）＝効くのは店 A1 だけ（flag_enabled は店の行＞会社の行）。店の行が在れば enabled と updated_at を控えて戻す・無ければ 1 行足して後で消す。
ALL_SCENES.push((() => {
  const K = "273b";
  const PAT_E = `${PREFIX} 273b 早`, PAT_L = `${PREFIX} 273b 遅`;
  const NOTE273B = "同じ日の別のシフトと時間が重なっています。重なった時間も実働に数えます";
  const MODAL = ".nox-modal-card", OVER = '[data-staff-shift-overlap="1"]', GO = '[data-staff-place-go="1"]';
  const P = { d: "" };
  const scene: Scene = {
    key: "273b", title: "日から配置する窓で、同じ日のほかのシフトと時刻が重なる時の 1 行（配置は押さない）", who: ["mgr"],
    needCols: { staff_shift_patterns: ["id", "name", "start_hm", "end_hm"], staff_shifts: ["id", "staff_id", "biz_date", "status"], feature_flags: ["id", "org_id", "store_id", "key", "enabled", "updated_at"] }, needFns: ["flag_enabled"],
    counts: { staff_shift_patterns_by_name: "select count(*)::int from public.staff_shift_patterns where name like $2::text" },
    readRpc: READ_SHIFT, writeRules: [], writeList: [],
    expectBlocked: (label) => label === "rpc staff_shift_cancel", // staff-shift-manage.tsx:75 の有無の確かめ（p_id null＝'invalid_input' で断る・書込なし）＝通さない
    pre: async () => {
      if (!X.staff) return `スタッフ（${EMAIL.staff}）が店 A1 に居ない`;
      const fl = await staffShiftFlag();
      const ds = await freeStaffDays(X.staff.mid, ymdAdd(X.bizToday, 1), 1, 1);
      const rows = await q<{ s: string | null; en: boolean }>("select store_id::text s, enabled en from public.feature_flags where org_id = $1 and key = 'staff_shift' and (store_id is null or store_id = $2)", [X.orgId, A1_ID]);
      L(`頭の読み（273b）：店 A1 の旗 staff_shift の効く値＝${fl === null ? "行が無い（OFF）" : fl}（店の行 ${rows.find((r) => r.s)?.en ?? "無い"}／会社の行 ${rows.find((r) => !r.s)?.en ?? "無い"}）＝場面の間だけ店の行を ON にして後で戻す／これからの空いた日（明日の営業日から）＝${ds.join("・") || "なし"}`);
      if (!ds.length) return "明日の営業日からその月の終わりまでに、スタッフのシフト・希望などの無い日が無い（今日の営業日が月の終わりなら次の月の頭から探す＝WALK_H2.md 4 節）";
      P.d = ds[0]; return null;
    },
    build: async (ex, m) => {
      const o = X.orgId, mm = X.mgr!.mid, sid = X.staff!.mid; m.note("d", P.d);
      // ── 旗 staff_shift（店 A1 の店の行だけ・一時） ──
      const ff = await one<{ id: string; en: boolean; upd: string }>("select id::text id, enabled en, updated_at::text upd from public.feature_flags where org_id = $1 and store_id = $2 and key = 'staff_shift'", [o, A1_ID]);
      if (ff) {
        m.note("ff_id", ff.id); m.note("ff_prev", ff.en); m.note("ff_upd", ff.upd);
        if (!ff.en) await ex("feature_flags の店 A1 の staff_shift を一時に true に（店の行・会社の行は触らない）", "update public.feature_flags set enabled = true, updated_at = now() where id = $1 and org_id = $2 and store_id = $3 and key = 'staff_shift'", [ff.id, o, A1_ID]);
        else L("  273b：店 A1 の旗 staff_shift はもう ON＝変えない");
      } else {
        m.note("ff_prev", null);
        await ex("feature_flags に 1 行（店 A1・staff_shift・true・一時＝場面の後に消す）", "insert into public.feature_flags (id, org_id, store_id, key, enabled) values ($1, $2, $3, 'staff_shift', true)", [m.id("feature_flags"), o, A1_ID]);
      }
      const pe = m.id("staff_shift_patterns"), pl = m.id("staff_shift_patterns");
      await ex(`staff_shift_patterns に 1 行（${PAT_E}・17:00〜22:00）`, STAFF.PAT_INS, [pe, o, A1_ID, PAT_E, "17:00", "22:00", mm]);
      await ex(`staff_shift_patterns に 1 行（${PAT_L}・21:00〜26:00）`, STAFF.PAT_INS, [pl, o, A1_ID, PAT_L, "21:00", "26:00", mm]);
      await ex(`staff_shifts に 1 行（${X.staff!.name}・${P.d}・17:00〜22:00・確定）`, STAFF.SHIFT_INS, [m.id("staff_shifts"), o, A1_ID, sid, P.d, pe, "17:00", "22:00", mm]);
    },
    txCheck: async (m) => {
      const r = await readAs<{ n: number }>(X.mgr!.auid, "select count(*)::int n from public.staff_shifts where id = any($1::uuid[])", [idsOf(m, "staff_shifts")]);
      ok("下稽古（取引の中）273b：店長の役で材料の確定シフトが読める", Array.isArray(r) && r[0]?.n === 1, Array.isArray(r) ? JSON.stringify(r[0]) : r);
      const f = await readAs<{ v: boolean | null }>(X.mgr!.auid, "select public.flag_enabled('staff_shift', $1::uuid) v", [A1_ID]);
      ok("下稽古（取引の中）273b：店長の役で flag_enabled('staff_shift', 店 A1)＝true（画面の「スタッフ」の切替が出る形）", Array.isArray(f) && f[0]?.v === true, Array.isArray(f) ? JSON.stringify(f[0]) : f);
    },
    run: async (m) => {
      const d = String(m.v.d ?? P.d); const mid = X.staff!.mid;
      const g = await open(scene, "mgr", 1280); const p = g.p;
      try {
        await go(p, "/shift", 3500);
        await p.locator(".nox-seg button", { hasText: exact("スタッフ") }).first().click().catch((e) => L(`  ！「スタッフ」の切替を押せない ${String(e).slice(0, 80)}`)); await settle(p, 1500);
        if (d.slice(0, 7) !== X.bizToday.slice(0, 7)) { await p.getByRole("button", { name: "次の月", exact: true }).first().click().catch(() => undefined); await settle(p, 1200); }
        const cell = p.locator(".nox-calgrid button.nox-cald", { has: p.locator(".nox-cald-n", { hasText: exact(String(Number(d.slice(8)))) }) }).first();
        await cell.waitFor({ state: "visible", timeout: 20000 }).catch(() => undefined);
        await cell.click().catch((e) => L(`  ！${d} の日の枠を押せない ${String(e).slice(0, 80)}`));
        await p.locator(MODAL).first().waitFor({ state: "visible", timeout: 15000 }).catch(() => undefined); await settle(p, 800);
        await p.locator(`${MODAL} [data-staff-row="${mid}"]`).first().click().catch((e) => L(`  ！スタッフの行を押せない ${String(e).slice(0, 80)}`)); await settle(p, 600);
        const n0 = await p.locator(OVER).count();
        await p.locator(`${MODAL} button[aria-pressed]`, { has: p.locator("b", { hasText: exact(PAT_L) }) }).first().click().catch((e) => L(`  ！枠「${PAT_L}」を押せない ${String(e).slice(0, 80)}`)); await settle(p, 600);
        const note = await txtOf(p, OVER); const goDis = await p.locator(GO).first().isDisabled().catch(() => null);
        L(`  273b ${d} の窓：「${PAT_L}」を選ぶ前の 1 行 ${n0} 個／選んだ後の 1 行「${note}」・「配置」のボタン 押せない＝${String(goDis)}（押さない）`);
        ok(`273b-ア ★日から配置する窓で、同じ日の 17:00–22:00 に重なる 21:00–翌02:00 の枠を選ぶと 1 行「${NOTE273B}」が出る・配置のボタンは止めない`, note === NOTE273B && goDis === false, `「${note || "（無い）"}」・押せない ${String(goDis)}`);
        await snap(p, K, "wh_273b_1_place_overlap_note_prod", MODAL);
        const s1 = await one<{ n: number }>("select count(*)::int n from public.staff_shifts where staff_id = $1 and biz_date = $2::date", [mid, d]);
        ok("273b 配置は押していない＝その日のその人のシフトは材料の 1 本のまま（DB）", s1?.n === 1, JSON.stringify(s1));
        noStray(g, K);
      } finally { await p.context().close().catch(() => undefined); }
    },
    dry: async () => {
      const g = await open(scene, "mgr", 1280); const p = g.p;
      try { await go(p, "/shift", 3500); L(`  下稽古 273b：道 ${pathOf(p)}・「スタッフ」の切替 ${await p.locator(".nox-seg button", { hasText: exact("スタッフ") }).count()} 個（旗 staff_shift が ON の店だけ出る）`); noStray(g, `下稽古 ${K}`); }
      finally { await p.context().close().catch(() => undefined); }
    },
    restore: async (m, step) => {
      if (idsOf(m, "staff_shifts").length) await step("273b 材料の確定シフト（staff_shifts）", () => purge("staff_shifts", idsOf(m, "staff_shifts"), [], "store_id = $2"));
      // 配置を押していなくても、型を指す行があれば番号で消す（押していない見込み＝0 行）
      if (idsOf(m, "staff_shift_patterns").length) await step("273b 材料の型を指すシフト（押していない見込み＝0）", async () => `staff_shifts ${await D("delete from public.staff_shifts where pattern_id = any($1::uuid[]) and store_id = $2", [idsOf(m, "staff_shift_patterns"), A1_ID])} 行`);
      if (idsOf(m, "staff_shift_patterns").length) await step("273b 材料のシフトの型（staff_shift_patterns）", () => purge("staff_shift_patterns", idsOf(m, "staff_shift_patterns"), [], "store_id = $2"));
      // ── 旗 staff_shift を before の形へ（足した行は消す・在った行は enabled と updated_at を控えの値へ） ──
      if (idsOf(m, "feature_flags").length) await step("273b 旗 staff_shift の店の行（足した 1 行を消す）", async () => `feature_flags ${await D("delete from public.feature_flags where id = any($1::uuid[]) and store_id = $2 and key = 'staff_shift'", [idsOf(m, "feature_flags"), A1_ID])} 行`);
      else if (typeof m.v.ff_id === "string" && m.v.ff_prev === false) await step("273b 旗 staff_shift の店の行（enabled を false・updated_at を控えへ）", async () => `feature_flags ${await D("update public.feature_flags set enabled = false, updated_at = $3::timestamptz where id = $1 and store_id = $2 and key = 'staff_shift'", [m.v.ff_id, A1_ID, m.v.ff_upd])} 行`);
      if ("ff_prev" in m.v) {
        const now = await one<{ en: boolean | null; upd: string | null; n: number }>("select (select enabled from public.feature_flags where org_id = $1 and store_id = $2 and key = 'staff_shift') en, (select updated_at::text from public.feature_flags where org_id = $1 and store_id = $2 and key = 'staff_shift') upd, (select count(*)::int from public.feature_flags where org_id = $1 and store_id = $2 and key = 'staff_shift') n", [X.orgId, A1_ID]);
        const same = m.v.ff_prev === null ? now?.n === 0 : now?.en === m.v.ff_prev && (m.v.ff_prev === true || now?.upd === m.v.ff_upd);
        ok("273b 旗の戻し：店 A1 の旗 staff_shift の店の行が控えと同じ（無かった＝0 行・在った＝enabled と updated_at が控えの値）", !!same, `控え ${m.v.ff_prev === null ? "行なし" : `enabled ${String(m.v.ff_prev)}`}／今 ${now?.n ?? "？"} 行・enabled ${String(now?.en)}`);
      }
    },
    left: async (m) => ({ staff_shifts: await countIds("staff_shifts", idsOf(m, "staff_shifts")), staff_shifts_on_patterns: await countIds("staff_shifts", idsOf(m, "staff_shift_patterns"), "pattern_id"), staff_shift_patterns: await countIds("staff_shift_patterns", idsOf(m, "staff_shift_patterns")), feature_flags_added: await countIds("feature_flags", idsOf(m, "feature_flags")) }),
    audits: "0 行（配置は押さない）",
  };
  return scene;
})());

// ───────── 場面 155：VIP 席へ移す時の確かめの文に「VIP 料金が「セットごと」のルールで…」の 1 文（束 H-2・窓の文を読んで断る） ─────────
//   直す前（束 H-1a〜H-1b）＝VIP 料金の行の 1 文だけ（REG.VIPL_H1A）。今＝seat-move.ts:31 の 2 文（3 つの枝で同じ）。
//   材料＝h1b の 155 と同じ＋卓G（セットの中・初回でない）＝枝 3 つ：卓E（延長中）・卓F（初回）・卓G（セットの中）。今の time_mode で 1 回 → 一時に反対にしてもう 1 回（--155-no-auto）。窓は全部断る。
ALL_SCENES.push((() => {
  const K = "155";
  const SEAT_E = `${PREFIX} 155 卓E`, SEAT_F = `${PREFIX} 155 卓F`, SEAT_G = `${PREFIX} 155 卓G`, SEAT_V = `${PREFIX} 155 VIP`;
  const T_EXT_AUTO = `VIP 席へ移動します。入店時のセット料金はそのまま、いま進んでいる延長とこの先の延長が VIP の延長料金になります。${REG.VIPL}${REG.RATE}よろしいですか？`;
  const T_EXT_MANUAL = `VIP 席へ移動します。入店時のセット料金はそのまま、最後に足した延長（VIP の延長料金のほうが高いとき）とこの先の延長が VIP の延長料金になります。${REG.VIPL}${REG.RATE}よろしいですか？`;
  const T_FV = `VIP 席へ移動します。初回料金の区分で開いた卓のため、セット料金の行は VIP のセット料金に差し替えません。延長は、この卓に当たる VIP 用の延長パターンがあるときだけ、この先の延長が VIP の延長料金になります（無いときは今の延長料金のまま）。${REG.VIPL}${REG.RATE}よろしいですか？`;
  const T_SET = `VIP 席へ移動します。セット料金の行を VIP のセット料金に差し替えます（追加ではなく置換）。${REG.VIPL}${REG.RATE}よろしいですか？`;
  type St = { seat_id: string; first_visit: boolean; lines: string | null; total: number };
  const stOf = async (chk: string): Promise<St> => (await one<St>("select c.seat_id::text seat_id, coalesce(c.first_visit, false) first_visit, (select string_agg(coalesce(l.fee_kind, l.kind) || ':' || l.line_total, ',' order by l.sort_order) from public.check_lines l where l.check_id = c.id) lines, c.total from public.checks c where c.id = $1", [chk])) ?? { seat_id: "", first_visit: false, lines: null, total: -1 };
  async function pass(m: Bag, mode: string, n: string): Promise<void> {
    const [cE, cF, cG] = idsOf(m, "checks");
    const g = await open(scene, "mgr"); const p = g.p; let dismissed = 0;
    try {
      await go(p, "/register", 3500);
      const plan: [string, string, string, string, string][] = [
        [SEAT_E, cE, mode === "auto" ? T_EXT_AUTO : T_EXT_MANUAL, "e_extension", `#155 延長中の卓（手で足した延長の行あり）・${mode === "auto" ? "自動延長の店" : "手で延長する店"}`],
        [SEAT_F, cF, T_FV, "f_first_visit", `#156 初回料金の区分の卓（セットの中）・${mode === "auto" ? "自動延長の店" : "手で延長する店"}`],
        [SEAT_G, cG, T_SET, "g_in_set", `セットの時間の中の卓（初回でない）・${mode === "auto" ? "自動延長の店" : "手で延長する店"}`],
      ];
      for (const [seat, chk, want, short, what] of plan) {
        const s0 = await stOf(chk);
        const opened = await regOpen(p, seat);
        const pick = opened && (await regPick(p));
        if (!pick || !(await regPickTile(p, SEAT_V).count())) { ok(`155-${n} ${seat} の伝票 ›「${REG.MOVE_BTN}」で窓が出て、空席に材料の VIP 席がある`, false, `伝票 ${opened}・窓 ${String(pick)}`); await snap(p, K, `wh_155_${n}_${short}_pick_ng_prod`); if (opened) await regBack(p, SEAT_E); continue; }
        const n0 = g.dlg.length;
        await regPickTile(p, SEAT_V).click().catch((e) => L(`  ！VIP 席の札を押せない ${String(e).slice(0, 80)}`));
        const said = await waitDlg(g, n0); if (said !== null) dismissed++;
        await settle(p, 800);
        const s1 = await stOf(chk);
        const oldForm = said !== null && said.includes(REG.VIPL_H1A) && !said.includes(REG.VIPL);
        L(`  155-${n}（${what}）：窓の文「${said ?? "（出ない）"}」`);
        DIALOGS.push({ at: jst(), scene: `155-${n}`, what, said, want, same: said === want, action: "断った" }); saveDialogs();
        ok(`155-${n} ★${what}を VIP 席へ＝確かめの窓の文が束 H-2 の字（「VIP 料金が「セットごと」のルールで、VIP 用の延長パターンが無いときは、…」の 1 文つき）と 1 字も違わない → 断った`, said === want, oldForm ? `★直す前（束 H-1b）の字：「${said}」` : said ?? "窓が出ない");
        ok(`155-${n} 断った後、${seat} の伝票は 1 つも変わらない（席・明細・合計）`, JSON.stringify(s1) === JSON.stringify(s0), JSON.stringify(s1));
        await snapDialog(p, K, `wh_155_${n}_${short}_confirm_text_prod`, `${seat}（${what}）を VIP 席へ移そうとした時の確かめの窓（ブラウザの window.confirm・写しに写らない）の文＝「${said ?? "（出ない）"}」→ 断った（何も進めていない）`);
        if ((await p.locator(REG.MODAL).count()) && (await p.locator(REG.MODAL).first().isVisible().catch(() => false))) await p.locator(REG.MODAL).getByRole("button", { name: "閉じる", exact: true }).first().click().catch(() => undefined);
        await regBack(p, SEAT_E);
      }
      noStray(g, `${K}-${n}（${mode}）`, { dismissed });
    } finally { await p.context().close().catch(() => undefined); }
  }
  const scene: Scene = {
    key: "155", title: "延長中・初回・セットの中の卓を VIP 席へ移す時の確かめの文（「セットごと」の 1 文・窓を読んで断る）", who: ["mgr"],
    flags: { "--155-no-auto": "延長の付け方を反対にした 2 回目を撮らない（店 A1 の time_mode を変えない）", "--155-skip-closed": "今日の営業日が締まっていれば、旗に関わらず飛ばす" },
    needCols: {
      stores: ["time_mode", "service_rate", "service_rate_by_seat", "round_unit", "round_mode", "business_tax_status", "price_display", "tax_rounding"],
      seats: ["id", "org_id", "store_id", "name", "kind", "sort_order", "is_active"],
      checks: ["id", "org_id", "store_id", "seat_id", "status", "first_visit", "set_price_mode", "time_end", "started_at", "total"],
      check_lines: ["id", "org_id", "store_id", "check_id", "fee_kind", "block_no", "all_in", "time_auto"], check_seats: ["seat_id", "check_id"],
    },
    needFns: ["check_group_due"],
    counts: {
      seats_a1: "select count(*)::int from public.seats where store_id = $1::uuid",
      check_lines_a1: "select count(*)::int from public.check_lines where store_id = $1::uuid",
      open_checks_a1: "select count(*)::int from public.checks where store_id = $1::uuid and status = 'open'",
    },
    readRpc: READ_REGISTER, writeRules: [], writeList: [],
    expectBlocked: (label) => label === "rpc check_time_charge_apply" || label === "rpc check_move_seat",
    pre: async () => {
      const t = X.today;
      L(`頭の読み（155）：今日の営業日 ${X.bizToday} の日報＝${t.report}・締め解除フローの旗＝店の行 ${t.flagStore ?? "無い"}／会社の行 ${t.flagOrg ?? "無い"}（効く値 ${t.flagOn ? "ON" : "OFF"}）`);
      if (t.report === "締め済み" && t.flagOn) return `今日の営業日（${X.bizToday}）の日報が締まっていて、締め解除フローの旗が店 A1 で ON＝レジは伝票の操作を先回りで止める＝撮れない（日報の行は触らない）`;
      if (t.report === "締め済み" && opt("--155-skip-closed")) return `今日の営業日（${X.bizToday}）の日報が締まっている（--155-skip-closed）`;
      return null;
    },
    build: async (ex, m) => {
      const o = X.orgId, uid = X.mgr!.uid, mid = X.mgr!.mid;
      const sE = m.id("seats"), sF = m.id("seats"), sG = m.id("seats"), sV = m.id("seats");
      for (const [id, nm, kind] of [[sE, SEAT_E, "卓"], [sF, SEAT_F, "卓"], [sG, SEAT_G, "卓"], [sV, SEAT_V, "VIP"]] as const) await ex(`seats に 1 行（${nm}・${kind}）`, REG.SEAT_INS, [id, o, A1_ID, nm, kind]);
      const cE = m.id("checks"), cF = m.id("checks"), cG = m.id("checks");
      for (const [id, seat, nm, mins, fv, ext] of [[cE, sE, SEAT_E, 70, false, true], [cF, sF, SEAT_F, 30, true, false], [cG, sG, SEAT_G, 30, false, false]] as const) {
        const n = await ex(`checks に 1 行（開いている伝票・席 ${nm}・入店 ${mins} 分前・1 名・セット 60 分 ¥5,000・延長 30 分 ¥3,000${fv ? "・初回の印（first_visit）" : ""}）＝${id.slice(0, 8)}`, REG.CHECK_INS, [id, o, A1_ID, seat, uid, mid, mins, X.bizToday, fv, X.cut]);
        if (n !== 1) throw new Error(`材料の伝票（${nm}）が入らない（${n} 行）`);
        await ex(`check_lines に 1 行（セット料金(60分) ¥5,000・伝票 ${nm}）`, REG.SET_LINE, [m.id("check_lines"), o, A1_ID, id]);
        if (ext) await ex(`check_lines に 1 行（延長料金(30分) ¥3,000・手で足した延長の形・伝票 ${nm}）`, REG.EXT_LINE, [m.id("check_lines"), o, A1_ID, id]);
        await ex(`checks.total（伝票 ${nm}）＝読むだけの内部の計算 check_group_due の値`, REG.TOTAL_UPD, [id, A1_ID]);
      }
    },
    txCheck: async (m) => {
      const [cE, cF, cG] = idsOf(m, "checks");
      const r = await readAs<{ e: string | null; f: boolean | null; g: string | null }>(X.mgr!.auid, "select (select string_agg(coalesce(l.fee_kind, l.kind), ',' order by l.sort_order) from public.check_lines l where l.check_id = $1) e, (select c.first_visit from public.checks c where c.id = $2) f, (select string_agg(coalesce(l.fee_kind, l.kind), ',' order by l.sort_order) from public.check_lines l where l.check_id = $3) g", [cE, cF, cG]);
      ok("下稽古（取引の中）155：店長の役で、卓E＝セットと延長の行・卓F＝初回の印・卓G＝セットの行だけ、が読める", Array.isArray(r) && r[0]?.e === "set,extension" && r[0]?.f === true && r[0]?.g === "set", Array.isArray(r) ? JSON.stringify(r[0]) : r);
    },
    run: async (m) => {
      const mode0 = (await one<{ t: string }>("select time_mode t from public.stores where id = $1", [A1_ID]))!.t;
      await pass(m, mode0, "1");
      if (opt("--155-no-auto")) { L("  155：--155-no-auto＝延長の付け方を反対にした 2 回目は撮らない"); return; }
      if (midStop()) return;
      const other = mode0 === "auto" ? "manual" : "auto";
      await storePatch(W, `155 延長の付け方を一時に ${other} に（文の出し分けのもう片方・場面の後に枠が戻す）`, { cols: { time_mode: other } });
      await pass(m, other, "2");
    },
    dry: async () => {
      const g = await open(scene, "mgr"); const p = g.p;
      try {
        await go(p, "/register", 3500);
        ok("下稽古 155：レジ（/register・店長）が開き、床の卓の札が在る（材料の卓は本番の回で）", pathOf(p).startsWith("/register") && (await p.locator(REG.FLOOR_TILE).count()) > 0, `${pathOf(p)}・札 ${await p.locator(REG.FLOOR_TILE).count()} 個`);
        noStray(g, `下稽古 ${K}`);
      } finally { await p.context().close().catch(() => undefined); }
    },
    restore: async (m, step) => {
      const seats = idsOf(m, "seats");
      await step("155 材料の伝票（と、材料の席の上の伝票）・明細の行", async () => {
        const on = seats.length ? (await q<{ id: string }>("select c.id::text id from public.checks c where c.store_id = $1 and (c.seat_id = any($2::uuid[]) or c.id in (select cs.check_id from public.check_seats cs where cs.seat_id = any($2::uuid[])))", [A1_ID, seats])).map((r) => r.id) : [];
        return purge("checks", uniq([...idsOf(m, "checks"), ...on]), ["check_lines"], "store_id = $2");
      });
      await step("155 材料の席 4 つ", () => purge("seats", seats, [], "store_id = $2"));
    },
    left: async (m) => {
      const seats = idsOf(m, "seats"), checks = idsOf(m, "checks");
      return { checks: await countIds("checks", checks), checks_on_seats: await countIds("checks", seats, "seat_id"), check_lines: await countIds("check_lines", checks, "check_id"), check_seats: await countIds("check_seats", seats, "seat_id"), seats: await countIds("seats", seats) };
    },
    audits: "0 行（窓は断る＝席の移動の関数は呼ばない。店の time_mode の一時の切替は直の文＝監査を書かない）",
  };
  return scene;
})());

// ───────── 場面 119：インボイス登録日より前の会計の領収書に登録番号を出さない（オーナー） ─────────
//   ア（いつも）：店舗設定 › 税と請求 の「インボイス登録日」の ⓘ の字（store-profile-panel.tsx:345）。押すだけ・保存しない。
//   イ〜オ（旗 --119-issue の時だけ＝WALK_H2.md の問い 1）：店 A1 を一時に「登録済み・番号 T9990000001190・登録日＝今日の営業日」（storePatch の cols 3 つ・場面の後に枠が戻す）。
//     材料＝席 1・会計済みの伝票 2（Q＝今日の営業日・登録日の当日＝番号を出す／P＝前の営業日 21:00〜22:00＝登録日より前＝出さない）。
//     イ レジ › 会計済みの伝票（今日）› Q の「領収書」→ 発行（receipt_issue 1 本目）→ 印字実体（.nox-print-only）の字に「登録番号 T…」が在る
//     ウ 営業日を前の日に → P の「領収書」→ 発行（2 本目）→ 印字実体に「登録番号」が無い（レジの会計完了の窓の紙＝regNoForCheckOf）
//     エ QR の先の公開ページ（cookie なし・/r/<token>）：Q は発行者の行に「登録番号 T…」・P は無い（receipt_issue の写し＝mig 0263）
//     オ 領収書の台帳（/receipts）の「印刷」：Q は「登録番号 T…」・P は無い（printedRegNoAtOf）。印刷の窓は台本が window.print を差し替えて開かない＝印字実体の字を控えて札の箱で重ねる
//     レシート（プリンタの polling＝/api/print/poll）は画面ではない＝撮らない（同じ関数 printedRegNoAtOf・WALK の 4 節）。
ALL_SCENES.push((() => {
  const K = "119";
  const REGNO = "T9990000001190";                                   // 検査用の番号（T＋13 桁・regNoValidOf の形・12 桁の黒塗りに当たらない）
  const NOTE119 = "登録日より前の会計の領収書には登録番号を出しません。空欄のときは判定しません（番号を出すかは 料金・会計 › 会計設定 の「インボイス」が「登録済み」かどうかで決まります）";
  const OLD119 = "登録日より前の会計には登録番号を印字しません・空欄＝未登録";
  const TAX_LABEL = 'label:has(> span:has-text("インボイス登録日"))';                // store-profile-panel.tsx:344-347
  const TIP = `${TAX_LABEL} button[data-infotip="1"]`, BODY = `${TAX_LABEL} .nox-infotip-body`;
  const OPS_CARD = 'section.nox-cardtop[aria-label="税と請求"]';                     // store-profile-panel.tsx:339（opsTitle＝税と請求）
  const SEAT = `${PREFIX} 119 卓`;
  const WR = "119 領収書の発行（材料の会計済みの伝票・押す間に 1 枚）";
  const CLOSED = '[data-closed-checks="1"]', MODAL = ".nox-modal-card", FOLD = 'details[data-fold="close-receipt"]', ISSUE = '[data-rcpt-issue="1"]', SHEET = '[data-receipt-print="1"]';
  /** 台帳の「印刷」は 50ms 後に window.print（その後すぐ印字実体を外す）＝ページの頭で window.print を差し替え、呼ばれた時の印字実体の字と中身を控える（印刷の窓は開かない） */
  const PRINT_INIT = `window.__walkPrints = []; window.print = function () { try { var s = document.querySelector('[data-receipt-print="1"]'); window.__walkPrints.push(s ? { text: s.textContent || "", html: s.innerHTML } : null); } catch (e) { window.__walkPrints.push(null); } };`;
  const P = { q0: "", q1: "", p0: "", p1: "", prev: "" };
  type Rcpt = { id: string; check_id: string; serial: number; token: string; reg: string | null; biz: string; voided: boolean };
  const rcptsOf = async (checks: string[]) => q<Rcpt>("select r.id::text id, r.check_id::text check_id, r.serial, r.token::text token, r.issuer_snapshot ->> 'reg_no' reg, r.biz_date::text biz, r.voided from public.receipt_issues r where r.check_id = any($1::uuid[]) order by r.serial", [checks]);
  async function tip(g: PG, judge: boolean): Promise<void> {
    const p = g.p; const tag = judge ? K : `下稽古 ${K}`;
    await go(p, "/master/store-profile?tab=tax", 3500);
    await p.locator(TIP).first().waitFor({ state: "visible", timeout: 20000 }).catch(() => undefined);
    const tips = await p.locator(TIP).count();
    await p.locator(TIP).first().click().catch((e) => L(`  ！ⓘ を押せない ${String(e).slice(0, 80)}`)); await p.waitForTimeout(500);
    const body = await txtOf(p, BODY); const exp = await p.locator(TIP).first().getAttribute("aria-expanded").catch(() => null);
    const dateTxt = await txtOf(p, `${TAX_LABEL} button.nox-time-btn`);
    L(`  ${tag}：店舗設定 › 税と請求 の「インボイス登録日」の ⓘ ${tips} 個・押した後 aria-expanded＝${exp}・中の字「${body}」／日付の欄「${dateTxt}」`);
    if (!judge) return;
    ok("119-ア ★店舗設定 › 税と請求 の「インボイス登録日」の ⓘ を押すと〔文 119〕の案 A（「登録日より前の会計の領収書には登録番号を出しません。空欄のときは判定しません（…「登録済み」かどうかで決まります）」）", tips === 1 && exp === "true" && body === NOTE119, body === OLD119 ? `★直す前の字「${body}」` : `ⓘ ${tips}・開いた ${exp}・「${body || "（無い）"}」`);
    await snap(p, K, "wh_119_1_tax_regdate_info_prod", [OPS_CARD, TAX_LABEL]);
    await p.locator(TIP).first().click().catch(() => undefined); // 閉じる（押すだけ・保存しない）
  }
  /** レジ › 会計済みの伝票 › chk の「領収書」→ 発行 1 枚（押す間）→ 印字実体の字。day＝前の営業日の時だけ日付を選ぶ */
  async function issueAt(g: PG, chk: string, day: string | null, n: string, want: boolean): Promise<string> {
    const p = g.p; const fn = n === "イ" ? "2_q_today" : "3_p_prev"; // 写しの名前は英字（n＝確かめの番号の字）
    await go(p, "/register", 3500);
    const panel = p.locator(CLOSED).first();
    await panel.waitFor({ state: "visible", timeout: 20000 }).catch(() => undefined);
    const tg = panel.locator('button[aria-expanded="false"]').first(); if (await tg.count()) { await tg.click().catch(() => undefined); await settle(p, 1200); }
    if (day) {
      await panel.locator('[data-date-picker="closed-checks-day"] button.nox-time-btn').first().click().catch((e) => L(`  ！営業日の欄を押せない ${String(e).slice(0, 80)}`)); await p.waitForTimeout(400);
      if (day.slice(0, 7) !== X.bizToday.slice(0, 7)) { await panel.locator('[data-date-pop="1"] button[aria-label="前の月"]').first().click().catch(() => undefined); await p.waitForTimeout(300); }
      await panel.locator(`[data-date-pop="1"] [data-date-cell="${day}"]`).first().click().catch((e) => L(`  ！${day} を選べない ${String(e).slice(0, 80)}`)); await settle(p, 1500);
    }
    const row = panel.locator(`[data-closed-check="${chk}"]`).first();
    await row.waitFor({ state: "visible", timeout: 20000 }).catch(() => undefined);
    if (!(await row.count())) { ok(`119-${n} 会計済みの伝票の一覧に材料の伝票（${chk.slice(0, 8)}…${day ? `・${day}` : "・今日"}）がある`, false, "行が無い"); await snap(p, K, `wh_119_${fn}_no_row_prod`, CLOSED); return ""; }
    await row.getByRole("button", { name: "領収書", exact: true }).first().click().catch((e) => L(`  ！「領収書」を押せない ${String(e).slice(0, 80)}`));
    await p.locator(MODAL).first().waitFor({ state: "visible", timeout: 15000 }).catch(() => undefined); await settle(p, 800);
    const head = await txtOf(p, `${MODAL} h3`);
    if (!(await p.locator(`${FOLD}[open]`).count())) { await p.locator(`${FOLD} > summary`).first().click().catch(() => undefined); await p.waitForTimeout(500); }
    const btn = p.locator(ISSUE).first();
    if (!(await btn.count())) { ok(`119-${n} 領収書の窓に「発行」がある`, false, `見出し「${head}」`); await snap(p, K, `wh_119_${fn}_no_issue_prod`, MODAL); return ""; }
    if (midStop()) throw new Error("止める印が出た＝発行を押す前に止めた");
    g.bag.chk = chk; g.armed.add(WR);
    const resp = p.waitForResponse((r) => r.url().includes("/rest/v1/rpc/receipt_issue") && r.request().method() === "POST", { timeout: 30000 }).then((r) => r.status()).catch(() => -1);
    await btn.click().catch((e) => L(`  ！「発行」を押せない ${String(e).slice(0, 80)}`));
    const st = await resp; g.armed.delete(WR); await settle(p, 1500);
    // 印字実体（画面では見えない・発行の後は窓が開いている間ずっと在る）。登録日のある店は会計の営業日を読み終えるまで番号を出さない（h2-3）＝少し待ってから読む
    let text = ""; for (let i = 0; i < 12; i++) { text = flat(await p.locator(SHEET).first().textContent().catch(() => "") ?? ""); if (!want || text.includes(REGNO)) break; await p.waitForTimeout(500); }
    const html = await p.locator(SHEET).first().innerHTML().catch(() => "");
    L(`  119-${n}：窓の見出し「${head}」・receipt_issue の応答 ${st}／印字実体の字「${text.slice(0, 260)}」`);
    ok(`119-${n} 発行＝receipt_issue が 1 回通る（応答 2xx）`, st >= 200 && st < 300, `応答 ${st}`);
    ok(`119-${n} ★レジの領収書の窓の紙（印字実体・regNoForCheckOf）：${want ? `今日の営業日の会計（登録日の当日）＝「登録番号 ${REGNO}」が在る` : "前の営業日の会計（登録日より前）＝「登録番号」の行が無い"}`, want ? text.includes(`登録番号 ${REGNO}`) : text.length > 0 && !text.includes("登録番号"), `「${text.slice(0, 200)}」`);
    await printBoxAt(p, `レジの領収書の窓の印字実体（.nox-print-only・画面では見えない・印刷の窓に渡る中身）＝${want ? "今日の営業日の会計" : "前の営業日の会計"}`, html, MODAL);
    await snap(p, K, `wh_119_${fn}_register_receipt_sheet_prod`, [MODAL, PRINTBOX]);
    await printBoxOff(p);
    // ★推測：印刷の見え方（emulateMedia print）での印字実体の写し（撮れれば付ける・撮れなくても NG にしない）
    await p.emulateMedia({ media: "print" }).catch(() => undefined);
    const sh = p.locator(SHEET).first();
    if (await sh.isVisible().catch(() => false)) { await mask(p).catch(() => 0); await sh.screenshot({ path: path.join(OUT, `wh_119_${fn}_register_receipt_print_media.png`) }).then(() => L(`  写し wh_119_${fn}_register_receipt_print_media.png（印刷の見え方＝emulateMedia print・推測）`)).catch((e) => L(`  ！印刷の見え方の写しに失敗 ${String(e).slice(0, 100)}`)); }
    else L("  （印刷の見え方で印字実体が見えない＝この写しは無し）");
    await p.emulateMedia({ media: "screen" }).catch(() => undefined);
    await p.locator('[data-close-sheet="1"]').first().click().catch(() => undefined); await settle(p, 600);
    return text;
  }
  const scene: Scene = {
    key: "119", title: "インボイス登録日の ⓘ と、登録日より前の会計の領収書（紙・公開ページ・台帳の印刷）に番号を出さない（オーナー）", who: ["owner"],
    flags: { "--119-issue": "店 A1 を一時に登録済み（番号・登録日あり）にして、会計済みの伝票 2 枚に画面から領収書を発行する（receipt_issue 2 本・監査 2 行が残る）。無い時は ⓘ だけ" },
    needCols: {
      stores: ["invoice_status", "invoice_reg_no", "invoice_registered_on", "settings_json"],
      checks: ["id", "org_id", "store_id", "seat_id", "status", "started_at", "closed_at", "total"], check_lines: ["id", "check_id", "tax_category"],
      receipt_issues: ["id", "check_id", "serial", "token", "issuer_snapshot", "biz_date", "voided", "store_id"],
    },
    needFns: ["receipt_issue", "nox_receipt_public", "check_group_due"],
    counts: { receipt_issues_by_check_a1: "select count(*)::int from public.receipt_issues where store_id = $1::uuid", seats_a1: "select count(*)::int from public.seats where store_id = $1::uuid" },
    readRpc: READ_REGISTER,
    writeRules: [{ name: WR, rpc: "receipt_issue", note: "register-board.tsx:2785 の doIssue・材料の会計済みの伝票・押す間に 1 回（金額は空欄＝残額・宛名なし・但し書きは既定）",
      when: (b, g) => !!b && typeof g.bag.chk === "string" && b.p_check_id === g.bag.chk && (b.p_amount === null || b.p_amount === undefined) && JSON.stringify(Object.keys(b).sort()) === JSON.stringify(["p_amount", "p_check_id", "p_proviso", "p_recipient"]) }],
    writeList: ["--119-issue の時だけ：レジの領収書の発行 rpc receipt_issue（材料の会計済みの伝票 Q→P・1 枚ずつ・計 2 回）"],
    expectBlocked: (label) => label === "rpc check_time_charge_apply",
    pre: async () => {
      const fn = await one<{ m: string | null }>("select md5(replace(p.prosrc, chr(13), '')) m from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'receipt_issue'");
      const st = await one<{ s: string | null; r: string | null; d: string | null }>("select invoice_status s, invoice_reg_no r, invoice_registered_on::text d from public.stores where id = $1", [A1_ID]);
      L(`頭の読み（119）：receipt_issue の本文の md5＝${fn?.m ?? "？"}（mig 0263 の後＝34506ebafd3c9a67c070f2f4b6c66497）／店 A1 のインボイス＝${st?.s ?? "null"}・番号 ${st?.r ? "在る" : "無い"}・登録日 ${st?.d ?? "空"}（--119-issue の時は一時に変えて枠が戻す）`);
      if (fn?.m !== "34506ebafd3c9a67c070f2f4b6c66497") L("  ★119：receipt_issue の本文が mig 0263 の後の形でない（md5 が違う）＝公開ページの番号の確かめは NG になる見込み");
      if (!opt("--119-issue")) { L("  119：旗 --119-issue が無い＝ⓘ だけ（発行・紙・公開ページ・台帳は見ない）"); return null; }
      const cm = hmToMin(X.cut); if (cm === null || cm > 20 * 60) return `切替時刻 ${X.cut} が 20:00 より後＝前の営業日の 21:00 の伝票の置き方が合わない（台本の作りの外）`;
      const t = (await one<{ ok: boolean; q0: string; q1: string; p0: string; p1: string }>(`with b as (select (($1::date::timestamp + ($2::text || ':00')::interval) at time zone 'Asia/Tokyo') s)
          select (now() - interval '14 minutes') >= b.s + interval '2 minutes' ok,
                 greatest(b.s + interval '2 minutes', now() - interval '50 minutes')::text q0,
                 least(now() - interval '1 minute', greatest(b.s + interval '2 minutes', now() - interval '50 minutes') + interval '20 minutes')::text q1,
                 ((($1::date - 1)::timestamp + interval '21 hours') at time zone 'Asia/Tokyo')::text p0,
                 ((($1::date - 1)::timestamp + interval '22 hours') at time zone 'Asia/Tokyo')::text p1 from b`, [X.bizToday, X.cut]))!;
      if (!t.ok) return `今日の営業日（${X.bizToday}・切替 ${X.cut}）の頭から 16 分たっていない＝今日の会計済みの伝票を今日の営業日に置けない`;
      P.q0 = t.q0; P.q1 = t.q1; P.p0 = t.p0; P.p1 = t.p1; P.prev = ymdAdd(X.bizToday, -1);
      L(`  119：材料の伝票 Q＝${t.q0} 〜 ${t.q1}（今日の営業日 ${X.bizToday}）／P＝${t.p0} 〜 ${t.p1}（前の営業日 ${P.prev}）／登録日＝${X.bizToday}`);
      return null;
    },
    build: async (ex, m) => {
      if (!opt("--119-issue")) return;
      const o = X.orgId, uid = X.owner!.uid, mid = X.owner!.mid;
      m.note("prev", P.prev);
      await storePatch(ex, "119 店 A1 を一時に「登録済み」・番号・登録日＝今日の営業日に", { cols: { invoice_status: "registered", invoice_reg_no: REGNO, invoice_registered_on: X.bizToday } });
      const sid = m.id("seats"); await ex(`seats に 1 行（${SEAT}・卓）`, REG.SEAT_INS, [sid, o, A1_ID, SEAT, "卓"]);
      const cQ = m.id("checks"), cP = m.id("checks");
      for (const [id, a, b, what] of [[cQ, P.q0, P.q1, `Q＝今日の営業日 ${X.bizToday}`], [cP, P.p0, P.p1, `P＝前の営業日 ${P.prev}`]] as const) {
        const n = await ex(`checks に 1 行（会計済み・${what}・${a} 〜 ${b}・セット 60 分 ¥5,000・入金の行なし）＝${id.slice(0, 8)}`, REG.CHECK_CLOSED_INS, [id, o, A1_ID, sid, uid, mid, a, b]);
        if (n !== 1) throw new Error(`材料の伝票（${what}）が入らない（${n} 行）`);
        await ex(`check_lines に 1 行（セット料金(60分) ¥5,000・税区分は既定 taxable_10・伝票 ${what}）`, REG.SET_LINE, [m.id("check_lines"), o, A1_ID, id]);
        await ex(`checks.total（伝票 ${what}）＝読むだけの内部の計算 check_group_due の値`, REG.TOTAL_UPD_CLOSED, [id, A1_ID]);
      }
    },
    txCheck: async (m) => {
      if (!opt("--119-issue")) return;
      const [cQ, cP] = idsOf(m, "checks");
      // ★12/01 の直し：biz_date_of は authenticated に実行権が無い（ACL＝postgres・service_role だけ＝開発の CC が pg_proc で読んだ）＝オーナーの役では件数と合計だけを読み、会計の営業日は役を外して（reset role の後・postgres のまま・取引の中）読む
      const r = await readAs<{ n: number; t: number }>(X.owner!.auid, "select count(*)::int n, min(total)::int t from public.checks where id = any($1::uuid[]) and status = 'closed'", [[cQ, cP]]);
      await resetRole().catch(() => undefined);
      const d = (await one<{ d: string | null }>("select string_agg(public.biz_date_of(store_id, closed_at)::text, ',' order by closed_at desc) d from public.checks where id = any($1::uuid[]) and status = 'closed'", [[cQ, cP]]))?.d ?? null;
      ok(`下稽古（取引の中）119：オーナーの役で材料の会計済みの伝票 2 枚が読める・合計が入っている／会計の営業日（役を外して読んだ）＝${X.bizToday},${P.prev}`, Array.isArray(r) && r[0]?.n === 2 && (r[0]?.t ?? 0) > 0 && d === `${X.bizToday},${P.prev}`, `${Array.isArray(r) ? JSON.stringify(r[0]) : r}・会計の営業日 ${d ?? "？"}`);
      const s = await one<{ s: string; r: string; d: string }>("select invoice_status s, invoice_reg_no r, invoice_registered_on::text d from public.stores where id = $1", [A1_ID]);
      ok("下稽古（取引の中）119：店 A1 のインボイスの 3 列の一時の値が入る（列の制約に当たらない）", s?.s === "registered" && s.r === REGNO && s.d === X.bizToday, JSON.stringify(s));
    },
    run: async (m) => {
      // ── ア ⓘ ──
      { const g = await open(scene, "owner", 1280); try { await tip(g, true); noStray(g, `${K}-ア`); } finally { await g.p.context().close().catch(() => undefined); } }
      if (!opt("--119-issue")) { L("  119：旗 --119-issue が無い＝イ〜オは見ない（WALK_H2.md の問い 1）"); return; }
      if (midStop()) return;
      const [cQ, cP] = idsOf(m, "checks"); const prev = String(m.v.prev ?? P.prev);
      // ── イ・ウ レジの領収書の窓（発行 2 本） ──
      { const g = await open(scene, "owner", 1280);
        try {
          await issueAt(g, cQ, null, "イ", true);
          if (!midStop()) await issueAt(g, cP, prev, "ウ", false);
          noStray(g, `${K}-イ・ウ`, { writes: g.wrote.length });
          ok("119 通した書込＝receipt_issue 2 回だけ（材料の伝票 Q・P に 1 枚ずつ）", g.wrote.length === 2 && g.wrote.every((w) => w === WR), g.wrote.join("・"));
        } finally { await g.p.context().close().catch(() => undefined); } }
      const rs = await rcptsOf([cQ, cP]); const rQ = rs.find((r) => r.check_id === cQ), rP = rs.find((r) => r.check_id === cP);
      L(`  119 DB：領収書 ${rs.length} 枚＝${rs.map((r) => `R-${String(r.serial).padStart(6, "0")}（${r.check_id === cQ ? "Q" : "P"}・取引日 ${r.biz}・写しの番号 ${r.reg ?? "null"}）`).join("／")}`);
      ok(`119 DB ★receipt_issue の写し（mig 0263）：Q（今日の営業日＝登録日の当日）は reg_no＝${REGNO}・P（前の営業日＝登録日より前）は reg_no＝null`, !!rQ && rQ.reg === REGNO && !!rP && rP.reg === null, rs.map((r) => `${r.check_id === cQ ? "Q" : "P"} ${r.reg ?? "null"}`).join("・"));
      // ── エ QR の先の公開ページ（cookie なし） ──
      { const g = await open(scene, null, 430); const p = g.p;
        try {
          for (const [r, want, nm] of [[rQ, true, "q"], [rP, false, "p"]] as const) {
            if (!r) continue;
            await go(p, `/r/${r.token}`, 2500);
            const iss = await txtOf(p, '[data-issuer="1"]');
            L(`  119-エ 公開ページ（${nm === "q" ? "Q＝今日の営業日" : "P＝前の営業日"}・R-${String(r.serial).padStart(6, "0")}）：発行者の行「${iss || "（無い）"}」`);
            ok(`119-エ ★QR の先の公開ページ（${nm === "q" ? "今日の営業日の会計" : "登録日より前の会計"}）：発行者の行に${want ? `「登録番号 ${REGNO}」が在る` : "「登録番号」が無い"}`, iss !== "" && (want ? iss.includes(`登録番号 ${REGNO}`) : !iss.includes("登録番号")), `「${iss || "（発行者の行が無い＝旗 RULES_0175 の前の形）"}」`);
            await noteAt(p, `QR の先の公開ページ（道の字は写さない）＝${nm === "q" ? `今日の営業日（${X.bizToday}）の会計＝登録日の当日` : `前の営業日（${prev}）の会計＝登録日（${X.bizToday}）より前`}・R-${String(r.serial).padStart(6, "0")}`, '[data-issuer="1"]');
            await snap(p, K, `wh_119_4_${nm}_public_receipt_prod`, ['[data-issuer="1"]', NOTE]);
            await noteOff(p);
          }
          noStray(g, `${K}-エ`);
        } finally { await p.context().close().catch(() => undefined); } }
      // ── オ 領収書の台帳（/receipts）の「印刷」 ──
      { const g = await open(scene, "owner", 1280, { init: PRINT_INIT }); const p = g.p;
        try {
          await go(p, "/receipts", 3500);
          const sel = p.locator('select[aria-label="店舗"]').first(); if (await sel.count()) { await sel.selectOption(A1_ID).catch(() => undefined); await settle(p, 1200); }
          for (const [r, want, nm] of [[rQ, true, "q"], [rP, false, "p"]] as const) {
            if (!r) continue;
            const sn = `R-${String(r.serial).padStart(6, "0")}`;
            const row = p.locator("tr", { has: p.locator('td[data-label="番号"]', { hasText: exact(sn) }) }).first();
            await row.waitFor({ state: "visible", timeout: 15000 }).catch(() => undefined);
            const k0 = ((await p.evaluate("(window.__walkPrints || []).length").catch(() => 0)) as number);
            await row.locator('[data-receipt-print-row="1"]').first().click().catch((e) => L(`  ！${sn} の「印刷」を押せない ${String(e).slice(0, 80)}`));
            for (let i = 0; i < 20 && ((await p.evaluate("(window.__walkPrints || []).length").catch(() => 0)) as number) <= k0; i++) await p.waitForTimeout(250);
            const got = ((await p.evaluate("(window.__walkPrints || []).slice(-1)[0] || null").catch(() => null)) as { text: string; html: string } | null);
            const text = flat(got?.text ?? "");
            L(`  119-オ 台帳の「印刷」（${sn}・${nm === "q" ? "Q" : "P"}）：印刷の窓に渡った印字実体の字「${text.slice(0, 220) || "（window.print が呼ばれない）"}」`);
            ok(`119-オ ★領収書の台帳の「印刷」（${nm === "q" ? "今日の営業日の会計" : "登録日より前の会計"}・printedRegNoAtOf）：印字実体に${want ? `「登録番号 ${REGNO}」が在る` : "「登録番号」の行が無い"}`, text !== "" && (want ? text.includes(`登録番号 ${REGNO}`) : !text.includes("登録番号")), `「${text.slice(0, 160)}」`);
            await printBoxAt(p, `台帳の「印刷」で印刷の窓に渡った印字実体（台本が window.print を差し替えて窓は開いていない）＝${sn}・${nm === "q" ? "今日の営業日の会計" : "前の営業日の会計（登録日より前）"}`, got?.html ?? "", `tr:has(td[data-label="番号"]:text-is("${sn}"))`);
            await snap(p, K, `wh_119_5_${nm}_ledger_print_prod`, [`tr:has(td[data-label="番号"]:text-is("${sn}"))`, PRINTBOX]);
            await printBoxOff(p);
          }
          noStray(g, `${K}-オ`);
        } finally { await p.context().close().catch(() => undefined); } }
      L("  119：レシート（プリンタの polling＝/api/print/poll/[store_token]・route.ts:106）は画面ではない＝撮らない（同じ関数 printedRegNoAtOf・WALK_H2.md 4 節）");
    },
    dry: async () => {
      const g = await open(scene, "owner", 1280); const p = g.p;
      try {
        await tip(g, false);
        await go(p, "/register", 3500);
        L(`  下稽古 119：レジ（オーナー）の会計済みの伝票の枠 ${await p.locator(CLOSED).count()} 個（今日の営業日の一覧・材料の伝票は本番の回で）`);
        noStray(g, `下稽古 ${K}`);
      } finally { await p.context().close().catch(() => undefined); }
    },
    restore: async (m, step) => {
      const seats = idsOf(m, "seats");
      if (idsOf(m, "checks").length || seats.length) await step("119 材料の伝票（と、材料の席の上の伝票）・明細の行・発行した領収書（receipt_issues）", async () => {
        const on = seats.length ? (await q<{ id: string }>("select c.id::text id from public.checks c where c.store_id = $1 and c.seat_id = any($2::uuid[])", [A1_ID, seats])).map((r) => r.id) : [];
        return purge("checks", uniq([...idsOf(m, "checks"), ...on]), ["check_lines", "receipt_issues"], "store_id = $2");
      });
      if (seats.length) await step("119 材料の席", () => purge("seats", seats, [], "store_id = $2"));
    },
    left: async (m) => {
      const seats = idsOf(m, "seats"), checks = idsOf(m, "checks");
      return { checks: await countIds("checks", checks), checks_on_seats: await countIds("checks", seats, "seat_id"), check_lines: await countIds("check_lines", checks, "check_id"), receipt_issues: await countIds("receipt_issues", checks, "check_id"), seats: await countIds("seats", seats) };
    },
    audits: "--119-issue の時だけ receipt_issue 2 行（＋その日に出勤の打刻が無いオーナーは off_duty_exempt 0〜2 行）。無い時は 0 行",
    auditAllow: ["receipt_issue", "off_duty_exempt"],
  };
  return scene;
})());

// ═════════════════════════════ 場面の並び（walk_h1b.mts と同じ） ═════════════════════════════
const SCENES: Scene[] = SCENE_KEYS.map((k) => ALL_SCENES.find((s) => s.key === k)).filter((s): s is Scene => !!s);
{
  const known = new Set(SCENES.flatMap((s) => Object.keys(s.flags ?? {})));
  const bad = args.filter((a) => new RegExp(`^--(${KEY_RE})-`).test(a) && !known.has(a));
  if (bad.length) { console.error(`知らない場面の旗：${bad.join(" ")}（使える物＝${[...known].join(" ") || "なし"}）`); await c.end().catch(() => undefined); unmark(); process.exit(2); }
  const missing = [...(ONLY ?? [])].filter((k) => !SCENES.some((s) => s.key === k));
  if (missing.length) { console.error(`まだ書いていない場面：${missing.join("・")}`); await c.end().catch(() => undefined); unmark(); process.exit(2); }
}
const sceneOn = (s: Scene) => wants(s.key);
const RAN = new Set<SceneKey>();

// ───────── 前と後で比べる値（NOX-VERIFY-A1 の中だけを読む） ─────────
type Snap = { store: { name: string; settings_md5: string }; counts: Record<string, number> };
const BASE_COUNTS: Record<string, string> = {
  checks_a1: "select count(*)::int from public.checks where store_id = $1::uuid",
  casts_a1: "select count(*)::int from public.casts where store_id = $1::uuid",
  punches_a1: "select count(*)::int from public.punches where store_id = $1::uuid",
  shifts_a1: "select count(*)::int from public.shifts where store_id = $1::uuid",
  receipt_issues_a1: "select count(*)::int from public.receipt_issues where store_id = $1::uuid",
  payroll_runs_a1: "select count(*)::int from public.payroll_runs where store_id = $1::uuid",
  payslips_a1: "select count(*)::int from public.payslips where store_id = $1::uuid",
  comp_plans_a1: "select count(*)::int from public.comp_plans where store_id = $1::uuid",
  cast_plan_a1: "select count(*)::int from public.cast_plan where store_id = $1::uuid",
  cast_tax_profiles_a1: "select count(*)::int from public.cast_tax_profiles where store_id = $1::uuid",
  daily_reports_a1_all: "select count(*)::int from public.daily_reports where store_id = $1::uuid",
  advances_a1_all: "select count(*)::int from public.advances where store_id = $1::uuid",
  staff_shifts_a1_all: "select count(*)::int from public.staff_shifts where store_id = $1::uuid",
  staff_punches_a1_all: "select count(*)::int from public.staff_punches where store_id = $1::uuid",
  memberships_a1_all: "select count(*)::int from public.memberships where store_id = $1::uuid",
  kiosk_devices_a1_all: "select count(*)::int from public.kiosk_devices where store_id = $1::uuid",
  referral_payouts_a1_all: "select count(*)::int from public.referral_payouts where store_id = $1::uuid",
  feature_flags_a1_rows: "select count(*)::int from public.feature_flags where store_id = $1::uuid",                    // ★273b（12/01）：旗の店の行の数と ON の数
  feature_flags_a1_on: "select count(*)::int from public.feature_flags where store_id = $1::uuid and enabled",
  casts_by_name: "select count(*)::int from public.casts where name like $2::text",
  seats_by_name: "select count(*)::int from public.seats where name like $2::text",
  staff_shift_patterns_by_name: "select count(*)::int from public.staff_shift_patterns where name like $2::text",
  pricing_rules_by_name: "select count(*)::int from public.pricing_rules where name like $2::text",
  comp_plans_by_name: "select count(*)::int from public.comp_plans where name like $2::text",
  kiosk_devices_by_name: "select count(*)::int from public.kiosk_devices where label like $2::text",
};
const ALL_COUNTS: Record<string, string> = { ...BASE_COUNTS, ...Object.fromEntries(SCENES.flatMap((s) => Object.entries(s.counts).map(([k, v]) => [`${s.key}_${k}`, v]))) };
async function snapshot(): Promise<Snap> {
  const keys = Object.keys(ALL_COUNTS);
  const r = await one<{ j: Snap }>(`select jsonb_build_object(
    'store', (select jsonb_build_object('name', s.name, 'settings_md5', md5(coalesce(s.settings_json, '{}'::jsonb)::text)) from public.stores s where s.id = $1::uuid),
    'counts', ${Array.from({ length: Math.ceil(keys.length / 40) }, (_, i) => keys.slice(i * 40, i * 40 + 40)).map((ks) => `jsonb_build_object(${ks.map((k) => `'${k}', (${ALL_COUNTS[k]})`).join(",\n      ")})`).join(" || ")}) j`, [A1_ID, PREFIX + "%"]);
  return r!.j;
}
async function colsCheck(): Promise<boolean> {
  const need: Record<string, Set<string>> = {}; const fnsNeed = new Set<string>(["biz_date_of", "period_bounds"]);
  const add = (t: string, cols: string[]) => { const s = (need[t] ??= new Set<string>()); for (const x of cols) s.add(x); };
  add("stores", ["id", "org_id", "name", "settings_json", "time_mode"]); add("audit_logs", ["id", "org_id", "store_id", "actor_user_id", "action", "target", "at"]); add("daily_reports", ["store_id", "biz_date", "reopened_at", "reclosed_at"]); add("feature_flags", ["org_id", "store_id", "key", "enabled"]);
  add("advances", ["store_id"]); add("staff_shifts", ["store_id"]); add("staff_punches", ["store_id"]); add("memberships", ["store_id"]); add("staff_shift_patterns", ["name"]); add("pricing_rules", ["name"]); add("comp_plans", ["name", "store_id"]); add("kiosk_devices", ["label", "store_id"]); add("referral_payouts", ["store_id"]); add("receipt_issues", ["store_id"]);
  for (const s of SCENES) { if (!sceneOn(s)) continue; for (const [t, cols] of Object.entries(s.needCols)) add(t, cols); for (const f of s.needFns) fnsNeed.add(f); }
  const rows = await q<{ t: string; col: string }>("select table_name::text t, column_name::text col from information_schema.columns where table_schema = 'public' and table_name = any($1::text[])", [Object.keys(need)]);
  const have = new Set(rows.map((r) => `${r.t}.${r.col}`));
  const miss = Object.entries(need).flatMap(([t, cols]) => [...cols].filter((x) => !have.has(`${t}.${x}`)).map((x) => `${t}.${x}`));
  const fns = await q<{ n: string }>("select proname::text n from pg_proc where pronamespace = 'public'::regnamespace and proname = any($1::text[])", [[...fnsNeed]]);
  const fnMiss = [...fnsNeed].filter((n) => !fns.some((f) => f.n === n));
  ok(`頭の読み：直の文が使う列が本番の表に在る（${Object.keys(need).length} 表・view を含む）・使う関数 ${fnsNeed.size} 本が在る`, miss.length === 0 && fnMiss.length === 0, [...miss, ...fnMiss.map((n) => `関数 ${n}`)].join("・"));
  return miss.length === 0 && fnMiss.length === 0;
}
const auditAllowed = () => new Set(SCENES.filter((s) => RAN.has(s.key) || !!made.scenes[s.key]).flatMap((s) => s.auditAllow ?? []));

// ───────── 戻す（walk_h1b.mts と同じ） ─────────
async function backAll(): Promise<{ done: string[]; errs: string[] }> {
  const done: string[] = []; const errs: string[] = []; const step = stepper(done, errs);
  await c.query("rollback").catch(() => undefined); inTx = false;
  if (made.store_changed) await step("店 A1 の行（settings_json と、一時に変えた列）を控えへ", () => restoreStore());
  for (const s of SCENES) { const m = made.scenes[s.key]; if (!m) continue; try { await s.restore(m, step); } catch (e) { errs.push(`場面 ${s.key} の戻し：${(e as Error).message}`); L(`  ★戻せなかった：場面 ${s.key} の戻し：${(e as Error).message}`); } }
  return { done, errs };
}
async function leftAll(): Promise<Record<string, number>> {
  const out: Record<string, number> = {};
  for (const s of SCENES) { const m = made.scenes[s.key]; if (!m) continue; try { for (const [k, v] of Object.entries(await s.left(m))) out[`${s.key}_${k}`] = v; } catch (e) { out[`${s.key}_left_error`] = 1; L(`  ★残りを数えられない：場面 ${s.key}：${(e as Error).message}`); } }
  return out;
}
async function restoreAll(): Promise<void> {
  const nothing = Object.keys(made.scenes).length === 0 && !made.store_changed;
  if (!before && !RESTORE_ONLY && writes.length === 0 && nothing) { L("==== 戻し：控え（before.txt）を取る前に止まった＝本番には何も書いていない＝戻す物は無い ===="); return; }
  L("==== 戻し（足した行を消す・変えた値を戻す・121 の端末は route で消す）。★監査の行（audit_logs）は消さない決まり＝残る（見込み＝119 の receipt_issue 2 行＋off_duty_exempt 0〜2 行・121 の kiosk_* 4 行） ====");
  const { done, errs } = await backAll();
  const after = await snapshot();
  const same = before ? JSON.stringify(after) === JSON.stringify(before.snap) : false;
  const differs = before ? [...(after.store.settings_md5 !== before.snap.store.settings_md5 ? ["設定の md5"] : []), ...Object.keys(after.counts).filter((k) => after.counts[k] !== before!.snap.counts[k]).map((k) => `${k} ${String(before!.snap.counts[k])} → ${after.counts[k]}`)] : ["（控えが無い）"];
  const left = await leftAll();
  const aud = await auditSince();
  const allow = auditAllowed(); const extra = aud.filter((a) => !allow.has(a.action));
  const leftZero = Object.values(left).every((v) => v === 0);
  fs.writeFileSync(F_RESTORE, JSON.stringify({ at: jst(), same_as_before: same, differs, restored: done, could_not_restore: errs, left, after, audits_left_since_t0: aud, audits_allowed: [...allow],
    not_restored_by_design: "監査の行（audit_logs）は消さない決まり＝この回に増えた分が NOX-VERIFY-A に残る（audits_left_since_t0・見込みは 119 の receipt_issue 2 行＋オーナーが出勤中でなければ off_duty_exempt 0〜2 行＝ほかの検査が並んで流れていなければ）。領収書の番号（serial）は max+1 で採る＝行を消せば次の番号も戻る" }, null, 2) + "\n");
  ok(`戻し：戻した後の値が控え（before.txt）と同じ（店 A1 の設定の md5・件数 ${Object.keys(after.counts).length} 個）`, same, same ? "" : `違う所＝${differs.join("・")}`);
  ok(`戻し：作った物の残り 0（番号で ${Object.keys(left).length} 項目）・戻せなかった物 0`, leftZero && errs.length === 0, `${JSON.stringify(left)}${errs.length ? "・戻せなかった＝" + errs.join(" / ") : ""}`);
  ok(`戻し：この回の間に NOX-VERIFY-A に増えた監査の行＝見込みの操作だけ（${[...allow].join("・") || "0 行の見込み"}）`, extra.length === 0, `${auditText(aud)}${extra.length ? `・★見込みの外＝${auditText(extra)}` : ""}`);
  if (same && leftZero && errs.length === 0) { made.restored = true; saveMade(); for (const f of [F_MADE, F_BEFORE]) if (fs.existsSync(f)) fs.copyFileSync(f, path.join(OUT, path.basename(f))); }
  L(`  restore.txt を書いた（made.txt の restored＝${made.restored}・この回のフォルダ ${OUT}）`);
}

// ───────── --restore-only ─────────
if (RESTORE_ONLY) {
  try { L("==== --restore-only（ブラウザもセッションも無し） ===="); X = await loadCtx(); before = readJson<Before>(F_BEFORE); await restoreAll(); }
  catch (e) { ok("戻しのエラー", false, String((e as Error).stack ?? e).slice(0, 600)); }
  finally { await c.end().catch(() => undefined); const ng = Object.entries(R).filter(([, v]) => !v).map(([k]) => k); L(ng.length ? `★NG ${ng.length}：${ng.join(" / ")}` : `全 ${Object.keys(R).length} 件 OK`); unmark(); process.exit(0); }
}

// ───────── --dry（下稽古＝本番に 1 行も commit しない） ─────────
const SKIP = new Map<SceneKey, string>();
async function txTrial(): Promise<void> {
  L("==== 下稽古 1：場面ごとに、材料と読みと戻しの順を BEGIN … ROLLBACK の中で通す（本番に commit しない） ====");
  await c.query("begin"); inTx = true;
  try {
    for (const s of SCENES) {
      if (!sceneOn(s) || !s.build) continue;
      if (SKIP.has(s.key)) { L(`  場面 ${s.key}：頭の読みで飛ばした（${SKIP.get(s.key)}）＝下稽古もしない`); continue; }
      L(`  ── 場面 ${s.key} の下稽古（取引の中） ──`);
      await c.query(`savepoint walk_h_${s.key}`);
      try {
        const m = bagOf(s.key, false);
        await s.build(TX, m);
        ok(`下稽古（取引の中）${s.key}：材料の文が全部通る`, true, Object.entries(m.ids).map(([t, a]) => `${t} ${a.length}`).join("・") || "材料なし");
        if (s.txCheck) { try { await s.txCheck(m); } finally { await resetRole().catch(() => undefined); } }
        const done: string[] = []; const errs: string[] = [];
        await s.restore(m, stepper(done, errs));
        const left = await s.left(m);
        ok(`下稽古（取引の中）${s.key}：戻しの順で全部消せる・残り 0`, errs.length === 0 && Object.values(left).every((v) => v === 0), `${errs.join(" / ")}${JSON.stringify(left)}`);
      } catch (e) { ok(`下稽古（取引の中）${s.key} の文が通る`, false, String((e as Error).message).slice(0, 500)); }
      finally { await c.query(`rollback to savepoint walk_h_${s.key}`).catch(() => undefined); await resetRole().catch(() => undefined); }
    }
  } finally { await c.query("rollback").catch(() => undefined); inTx = false; L("  ROLLBACK した（取引の確定の文は送っていない）"); }
  const after = await snapshot();
  ok("下稽古（取引の中）：ROLLBACK の後、店 A1 は控えと同じ（設定の md5・件数）", !!before && JSON.stringify(after) === JSON.stringify(before.snap), before ? "" : "控えが無い");
}
async function dryWalk(): Promise<void> {
  L("==== 下稽古 2：画面を読みだけで開く（書込は 1 本も通さない・押すのはタブと開閉だけ） ====");
  await launch();
  for (const s of SCENES) {
    if (!sceneOn(s) || !s.dry) continue;
    if (midStop()) break;
    if (s.who.some((w) => !personOf(w))) { ok(`下稽古 ${s.key}：場面の人（${s.who.map((w) => WHO_JA[w]).join("・")}）が居る`, false, "居ない＝飛ばした"); continue; }
    L(`  ── 場面 ${s.key} の下稽古（画面・読みだけ） ──`);
    try { await s.dry(bagOf(s.key, false)); } catch (e) { ok(`下稽古 ${s.key} の台本のエラー（ほかの場面は続ける）`, false, String((e as Error).stack ?? e).slice(0, 500)); }
  }
}

// ───────── 本体 ─────────
try {
  L(`==== 本番の画面（${BASE}）の写し・束 H-2 12/01（場面 ${SCENES.filter(sceneOn).map((s) => s.key).join("・")}${DRY ? "・--dry＝下稽古（本番に commit しない）" : ""}${BASELINE_ANY ? "・--baseline-any" : ""}${args.filter((a) => new RegExp(`^--(${KEY_RE})-`).test(a)).map((a) => "・" + a).join("")}）・控えと写し＝${OUT} ====`);
  L(`通す書込の名簿（ここに無い POST・PATCH・DELETE・PUT は全部止める）：${SCENES.filter(sceneOn).flatMap((s) => s.writeList.map((w) => `場面 ${s.key}＝${w}`)).join("／") || "なし（この回の場面は 0 本）"}`);
  if (SUPA === "") throw new Error(".env.local の NEXT_PUBLIC_SUPABASE_URL が読めない");
  const expect = process.env.WALK_EXPECT ?? "";
  {
    const html = await (await fetch(`${BASE}/login`, { headers: { "cache-control": "no-cache" } })).text();
    const chunks = [...new Set([...html.matchAll(/\/_next\/static\/chunks\/[A-Za-z0-9_.\-/[\]()%]+\.js/g)].map((m) => m[0].split("/").pop() as string))];
    L(`/login のチャンク ${chunks.length} 個（先の 6 つ）：${chunks.slice(0, 6).join("・")}`);
    if (expect) { const hit = html.includes(expect); ok(`本番のビルドに WALK_EXPECT の文字（${expect}）がある`, hit); if (!hit) throw new Error("本番のビルドが束 H-2 の物でない（WALK_EXPECT の文字が /login の HTML に無い）＝材料を作る前に止めた"); }
    else L("WALK_EXPECT が無い＝本番のビルドの確かめは飛ばした（場面ごとの「束 H-2 の形か」の行で見る）");
  }

  X = await loadCtx();
  L(`検査用の会社 NOX-VERIFY-A・店＝${X.stores.map((s) => s.name).join("・")}／${(["owner", "mgr", "staff"] as Who[]).map((w) => `${WHO_JA[w]}＝${personOf(w) ? personOf(w)!.name : "★居ない"}`).join("／")}／切替時刻 ${X.cut}・勤怠の付け方 ${X.punchMode}／JST の今日 ${X.jstToday}・今日の営業日 ${X.bizToday}`);
  L(`★頭の読み：店 A1 の今日の営業日（${X.bizToday}）の日報＝${X.today.report}${X.today.reportId ? `（${X.today.reportId.slice(0, 8)}…）` : ""}・締め解除フローの旗＝店の行 ${X.today.flagStore ?? "無い"}／会社の行 ${X.today.flagOrg ?? "無い"}（効く値 ${X.today.flagOn ? "ON" : "OFF"}）＝日報の行は触らない`);
  { const fc = await one<{ f: number; t: number; p: number }>("select (select count(*)::int from pg_proc where pronamespace = 'public'::regnamespace) f, (select count(*)::int from pg_tables where schemaname = 'public') t, (select count(*)::int from pg_policy) p"); L(`頭の読み：関数／表／ポリシー＝${fc?.f}／${fc?.t}／${fc?.p}（0264 の後＝534／134／152 の見込み）`); }
  if (!(await colsCheck())) throw new Error("直の文が使う列か関数が本番に無い＝材料を作らずに止めた");

  const snap0 = await snapshot();
  const st0 = await one<{ t: string | null; j: Record<string, unknown> }>("select s.settings_json::text t, to_jsonb(s) j from public.stores s where s.id = $1", [A1_ID]);
  const aud0 = await one<{ n: number; t: string | null }>("select count(*)::int n, max(at)::text t from public.audit_logs where org_id = $1", [X.orgId]);
  before = { at: jst(), snap: snap0, settings_text: st0?.t ?? null, store_row: st0?.j ?? {}, audit_n: aud0?.n ?? 0, audit_max_at: aud0?.t ?? null };
  if (!DRY) { fs.writeFileSync(F_BEFORE, JSON.stringify(before, null, 2) + "\n"); saveMade(); }
  const byName = Object.entries(snap0.counts).filter(([k, v]) => /by_name$/.test(k) && v > 0);
  L(`控えた${DRY ? "（下稽古＝ファイルには書かない）" : ` ${F_BEFORE}`}：店 A1 の設定の md5 ${snap0.store.settings_md5}／件数 ${JSON.stringify(snap0.counts)}／NOX-VERIFY-A の監査の行 ${before.audit_n}`);
  ok(`始めの形：名前「${PREFIX}」の物が無い（件数の鍵の終わりが by_name の物が全部 0）`, byName.length === 0, byName.length ? `前の回の「${PREFIX}」の物が残っている（${JSON.stringify(Object.fromEntries(byName))}）＝先に片づける` : "");
  const ctrlOk = snap0.store.settings_md5 === CTRL.settings_md5 && snap0.counts.checks_a1 === CTRL.checks && snap0.counts.casts_a1 === CTRL.casts && snap0.counts.punches_a1 === CTRL.punches && snap0.counts.shifts_a1 === CTRL.shifts && snap0.counts.receipt_issues_a1 === CTRL.receipts;
  ok(`始めの形：店 A1 が開発の CC の控えと同じ（設定の md5 ${CTRL.settings_md5.slice(0, 8)}…・伝票 ${CTRL.checks}・キャスト ${CTRL.casts}・打刻 ${CTRL.punches}・シフト ${CTRL.shifts}・領収書 ${CTRL.receipts}）`, ctrlOk || BASELINE_ANY, ctrlOk ? "" : `今＝md5 ${snap0.store.settings_md5}・伝票 ${snap0.counts.checks_a1}・キャスト ${snap0.counts.casts_a1}・打刻 ${snap0.counts.punches_a1}・シフト ${snap0.counts.shifts_a1}・領収書 ${snap0.counts.receipt_issues_a1}${BASELINE_ANY ? "（--baseline-any＝進む）" : ""}`);
  if (byName.length > 0 || (!ctrlOk && !BASELINE_ANY)) throw new Error("始めの形が合わない＝材料を作らずに止めた");
  await loadMonths();
  for (const s of SCENES) {
    if (!sceneOn(s)) continue;
    const noOne = s.who.filter((w) => !personOf(w));
    if (noOne.length) { SKIP.set(s.key, `場面の人（${noOne.map((w) => `${WHO_JA[w]} ${EMAIL[w]}`).join("・")}）が居ない・役が違う・2 行ある（新しい人は作らない）`); continue; }
    if (s.pre) { try { const why = await s.pre(); if (why) SKIP.set(s.key, why); } catch (e) { SKIP.set(s.key, `頭の読みのエラー：${String((e as Error).message).slice(0, 300)}`); } }
  }
  for (const [k, why] of SKIP) ok(`場面 ${k}：頭の読みで、撮れる形`, false, `${why}＝この場面は飛ばす`);
  if (midStop()) throw new Error("止める印が出た＝材料を作る前に止めた");

  if (DRY) { if (!NO_TX) await txTrial(); if (!midStop()) await dryWalk(); }
  else {
    await launch();
    for (const s of SCENES) {
      if (!sceneOn(s) || SKIP.has(s.key)) continue;
      if (midStop()) { ok(`場面 ${s.key} の前に止める印が出た＝残りの場面は流さない`, false); break; }
      L(`\n════ 場面 ${s.key}：${s.title} ════`);
      const t1 = new Date().toISOString(); RAN.add(s.key);
      try {
        const m = bagOf(s.key);
        if (s.build) { L(`  ── 場面 ${s.key} の材料を作る ──`); await s.build(W, m); }
        if (midStop()) throw new Error("止める印が出た＝画面を開く前に止めた");
        await s.run(m);
      } catch (e) { ok(`場面 ${s.key} の台本のエラー（ほかの場面は続ける）`, false, String((e as Error).stack ?? e).slice(0, 700)); }
      L(`  ── 場面 ${s.key} の材料を戻す ──`);
      const r = await backAll(); if (r.done.length) writes.push(`場面 ${s.key} の戻し（${r.done.length} 段）`);
      const md5 = await settingsMd5();
      ok(`場面 ${s.key} の後の戻し：戻せなかった物 0・店 A1 の設定の md5 が控えと同じ`, r.errs.length === 0 && md5 === before.snap.store.settings_md5, `${r.errs.join(" / ")}${md5 === before.snap.store.settings_md5 ? "" : `・md5 ${md5}`}`);
      const au = await auditSince(t1); const allow = new Set(s.auditAllow ?? []); const extra = au.filter((a) => !allow.has(a.action));
      ok(`場面 ${s.key} の間に NOX-VERIFY-A に増えた監査の行（消さない＝残る）＝見込みの操作だけ（見込み＝${s.audits}）`, extra.length === 0, `${auditText(au)}${extra.length ? `・★見込みの外＝${auditText(extra)}（ほかの検査が並んで流れていないか）` : ""}`);
    }
  }
} catch (e) { ok("台本のエラー", false, String((e as Error).stack ?? e).slice(0, 700)); }
finally {
  const lim = <V,>(x: Promise<V>, ms = 15000) => Promise.race([x, new Promise((r) => setTimeout(r, ms))]);
  try { if (X && !DRY) await restoreAll(); else if (DRY) L("下稽古＝本番に commit した文は 0 本＝戻す物は無い"); else L("会社の読みの前に止まった＝戻す物は無い"); }
  catch (e) { ok("戻しのエラー（--restore-only で流し直す）", false, String((e as Error).stack ?? e).slice(0, 700)); }
  if (DIALOGS.length) L(`確かめの窓の文の控え＝${F_DIALOGS}（${DIALOGS.length} 件）`);
  L(`台本が本番に commit した直の文（この回・材料と戻し）：${writes.length} 本＝${writes.join(" ／ ") || "なし"}／画面からの書込＝119 の receipt_issue 2 本（--119-issue の時だけ）と 121 の端末の route 4 本の作り`);
  for (const s of sessions) await lim(endSession(s));
  L(`セッションを閉じた（${sessions.length} 本・endSession）`);
  await lim(c.end()); await lim(closeAll());
  const ng = Object.entries(R).filter(([, v]) => !v).map(([k]) => k);
  L(ng.length ? `★NG ${ng.length}：${ng.join(" / ")}` : `全 ${Object.keys(R).length} 件 OK`);
  unmark();
  process.exit(0);
}
