// walk_h1b.mts（束 H-1b の「本番の画面」の写し・場面 315・ops・259・144・323・324・137・279・273・109・155（155／156）・154）— 起草＝補助 walkh1b（2026-11-30 昼）。流すのは開発の CC（補助は 1 度も流していない・DB にもブラウザにも繋いでいない）。
//   本番 https://noxapp.jp。束 H-1b（0a7d9c7f＝docs/tmp/bundle_h_1129/h1b/stack_h1b_full.list の 40 本・mig 0261／0262 は 09:28〜09:29 に本番へ）がもう本番に出ている前提＝patch を当てたり戻したりしない（作業ツリーには触らない・git も呼ばない）。
//   枠（頭の柵・頭の読み・店 A1 の控えとの照らし・made／before／restore・W()・通り道・--only・--dry・--restore-only・写しの帯）は docs/tmp/walk_h1a_1129/walk_h1a.mts と同じ（字もほぼ同じ）。違う所は WALK_H1B.md の 0-4。
//   ★控えと写しの置き場＝docs/tmp/walk_h1b_runs/（台本のフォルダ docs/tmp/walk_h1b_1130/ には 1 つも書かない＝回の頭で台本のフォルダの物を prev_ へ退かす作りをやめた・教訓：h1a で控えのログが prev_ へ動いた）。
//     回ごとに docs/tmp/walk_h1b_runs/<時刻>_<場面>/ を新しく作り、log.txt・restore.txt・写し・dialogs.json をそこへ書く。made.txt と before.txt は docs/tmp/walk_h1b_runs/ の直下（今の回の控え）。
//     次の回の頭で、戻し済みの made.txt と before.txt だけを、その回のフォルダへ移す（消さない）。開発の CC が tee で書いたログ（walk_h1b_runs/ の直下の別の名前）は動かさない。
//   人＝検査用の会社 NOX-VERIFY-A の seed の人（オーナー nox-verify-owner-a／店 A1 の店長 nox-verify-manager-a1／店 A1 のキャスト nox-verify-cast-a1a）。共通部の admin の generateLink → verifyOtp のセッション（パスワードも PIN も入れない）。新しい auth の人は作らない。
//     スタッフ nox-verify-staff-a1 はログインしない（273 の材料のシフトの持ち主＝所属の番号を読むだけ）。運営の画面（ops）はログインしていない端末（cookie なし）で開くだけ。
//   書く先＝NOX-VERIFY-A の店 A1 の中だけ。本物の店・公開デモ・TEST CLUB・NOX-VERIFY-B には書かない。lp_inquiries（検査の相談 3 行）は読むだけ（消さない・変えない）。
//   ★画面からの書込：GET／HEAD／OPTIONS のほかは既定で全部止める。**通す書込は 154 の席の移動 1 本だけ**（walk_f の 154 と同じ「押す間・送る形・1 回」）。ほかの場面は 0 本。
//     確かめの窓（window.confirm）は全部断る。154 だけ、台本が字を置いた 1 回（新しい字と 1 字も違わない時）だけ進める。
//   ★台本が本番に commit する直の文は W() だけが送る（材料の行と、店 A1 の設定の一時の切替＝279 の ranking・273／109 の punch_mode・155／154 の time_mode）。関数は直に呼ばない。
//   ★★残る監査の行の見込み＝154 の 4 行（check_move_seat・check_time_charge_apply・check_move_seat_ext_line・check_move_seat_pricing／店長がその日 出勤中でなければ off_duty_exempt が 2 行足される）。ほかは 0 行。
//   変える前の値＝before.txt／作った物＝made.txt（書く前に番号を保存）／場面の後すぐ戻す・終わり（finally）にもう 1 回戻す／戻した後に SELECT で前と比べて restore.txt。
//   途中で落ちて戻しが走らなかったとき：npx tsx docs/tmp/walk_h1b_1130/walk_h1b.mts --restore-only（made.txt と before.txt から戻すだけ・ブラウザもセッションも無し）。
//   使い方（repo の根から）: npx tsx docs/tmp/walk_h1b_1130/walk_h1b.mts [--only=315,ops,…] [--dry] [--no-tx] [--restore-only] [--baseline-any] [場面の旗＝--273-no-store-mode・--109-user・--109-no-store-mode・--155-no-auto・--155-skip-closed]
//     --dry＝下稽古＝本番に 1 行も commit しない：頭の読み → 場面ごとに、材料と読みと戻しの順を BEGIN…ROLLBACK の中で通す（--no-tx で飛ばす）→ 画面を読みだけで開く（書込は 1 本も通さない）。
//     --baseline-any＝店 A1 の控え（設定の md5・伝票 13・キャスト 2・打刻 218・シフト 1・領収書 0）と違っても進む（既定は材料を作る前に止まる）。
//     WALK_EXPECT=<束 H-1b のビルドにだけ入る文字> を付けると、/login の HTML にその文字がある事を先に見る（無ければ材料を作る前に止まる）。
//   ★154 の頭の読み（walk_f の誤りの直し・相談役 11/30 09:40）：関数 assert_day_open は店の reopen_flow の旗が false なら日報を見ずに通す＝「日報が締まっている」だけでは飛ばさない（walk_f の 332 と同じ判定）。
//     飛ばすのは「今日の営業日の日報が締まっていて、かつ旗が店 A1 で ON」の時だけ。日報の行には触らない（作らない・消さない・開けない）。
import { BASE, logger, db, sessionOf, endSession, cookiesOf, launch, closeAll, pageWith, shot, type Sess } from "../walk_1125_common.mts";
import type { Page, Request as PwRequest } from "playwright-core";
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";

// ───────── 流さない時（walk_h1a.mts の頭と同じ形） ─────────
const T = "docs/tmp/"; const MARKNAME = "TRIAL_RUNNING_walk_h1b_1130"; const MARK = T + MARKNAME;
if (!fs.existsSync(T + "walk_1125_common.mts")) { console.error("repo の根から流す（docs/tmp/walk_1125_common.mts が見えない）"); process.exit(2); }
const args = process.argv.slice(2);
const SCENE_KEYS = ["315", "ops", "259", "144", "323", "324", "137", "279", "273", "109", "155", "154"] as const; // 流す順（読みだけ → 材料の行だけの画面 → 店の設定を一時に変える場面（279・273・109・155）→ 画面から 1 本書く 154 を最後）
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
// ★控えと写しは台本のフォルダの外（docs/tmp/walk_h1b_runs/）。台本のフォルダ（docs/tmp/walk_h1b_1130/）にはこの台本は 1 つも書かない
const RUNS = "docs/tmp/walk_h1b_runs";
const F_BEFORE = path.join(RUNS, "before.txt"), F_MADE = path.join(RUNS, "made.txt"); // 今の回の控え（戻すための正本）
const RUN_TAG = RESTORE_ONLY ? "restore" : `${ONLY ? [...ONLY].join("_") : "all"}${DRY ? "_dry" : ""}`;
const OUT = path.join(RUNS, `${stampOf()}_${RUN_TAG}`);                                // この回の物（log.txt・restore.txt・写し・dialogs.json）
const F_RESTORE = path.join(OUT, "restore.txt"), F_DIALOGS = path.join(OUT, "dialogs.json");

// ───────── 共通の定数 ─────────
const PREFIX = "写し1130H";                                    // 材料の名前の頭（キャスト・席・ユーザー・シフトの型・予約の名前など、名前の列がある物は必ずこの頭で始める）
const A1_ID = "0f748408-659a-4a94-8efd-8b093efb9dbd";         // 店 NOX-VERIFY-A1（名前で引いた番号と照らす）
const CTRL = { settings_md5: "0d8804a82a7eafaf39e59b2395030e66", checks: 13, casts: 2, punches: 218, shifts: 1, receipts: 0 }; // 開発の CC の控え（11/29・h1a の回の後も同じ＝walk_h1a_runs/after_check_result.txt）
type Who = "owner" | "mgr" | "cast" | "staff";
const EMAIL: Record<Who, string> = { owner: "nox-verify-owner-a@example.com", mgr: "nox-verify-manager-a1@example.com", cast: "nox-verify-cast-a1a@example.com", staff: "nox-verify-staff-a1@example.com" };
const ROLE_OF: Record<Who, string> = { owner: "owner", mgr: "manager", cast: "cast", staff: "staff" };
const WHO_JA: Record<Who, string> = { owner: "オーナー", mgr: "店長", cast: "キャスト", staff: "スタッフ" };
const yen = (n: number) => "¥" + n.toLocaleString("ja-JP");
const monthAdd = (ym: string, n: number) => { const [y, m] = ym.split("-").map(Number); const d = new Date(Date.UTC(y, m - 1 + n, 1)); return d.toISOString().slice(0, 7); };
const ymdAdd = (ymd: string, n: number) => { const d = new Date(ymd + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const flat = (s: string) => s.replace(/\s+/g, " ").trim();
/** 長い文の照らし＝空白（改行・字の間の空き）だけを除いて、ほかの字は 1 字も略さず比べる（JSX の改行が空白 1 つになるかどうかで落とさない） */
const nows = (s: string) => s.replace(/\s+/g, "");
const sameText = (a: string | null | undefined, b: string) => a != null && nows(a) === nows(b);
const uniq = (a: string[]) => [...new Set(a)];
const IDENT = /^[a-z_][a-z0-9_]*$/;
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const exact = (s: string) => new RegExp("^\\s*" + esc(s) + "\\s*$");
const hmToMin = (s: string): number | null => { const m = /(\d+):(\d{2})/.exec(s); return m ? Number(m[1]) * 60 + Number(m[2]) : null; };

// ───────── 場面の型（walk_h1a.mts と同じ＋auditAllow） ─────────
/** 場面の材料の控え（made.txt に入る）。ids＝表の名前 → 番号（作った順）／v＝小さい値（月・前の値など） */
type Bag = { ids: Record<string, string[]>; v: Record<string, string | number | boolean | null> };
/** 場面に渡す控え。id(表)＝新しい番号を作り、書く前に made.txt へ保存して返す／keep(表, 番号…)＝後から控える／note(鍵, 値)＝小さい値を控える */
type M = Bag & { id: (table: string) => string; keep: (table: string, ...ids: string[]) => void; note: (k: string, v: string | number | boolean | null) => void };
type Exec = (label: string, s: string, a?: unknown[]) => Promise<number>;
type Body = Record<string, unknown> | null;
/** POST だが読むだけの API（例 /api/payroll/preview）。when が true の時だけ通す */
type ReadApi = { path: string; when: (b: Body, g: PG) => boolean; note: string };
/** 通す書込 1 本（この台本は 154 の 1 本だけ） */
type WriteRule = { name: string; rpc?: string; api?: string; rest?: string; method?: string; when: (b: Body, g: PG) => boolean; note: string; noArm?: boolean };
type Step = (label: string, fn: () => Promise<string | void>) => Promise<void>;
type Scene = {
  key: SceneKey; title: string; who: Who[];
  flags?: Record<string, string>;                       // 場面の旗（--<場面>-<名前> → 訳）
  needCols: Record<string, string[]>; needFns: string[]; // 直の文が使う表の列・関数（頭の読みで本番に在るかを見る）
  counts: Record<string, string>;                       // 前後の照らし：名前 → SQL（$1::uuid＝店 A1・$2::text＝PREFIX || '%'。int を 1 つ返す select を括弧なしで）
  readRpc: string[]; readApi?: ReadApi[]; writeRules: WriteRule[];
  writeList: string[];                                  // 通す書込の名簿（人が読む字・WALK_H1B.md と同じ）
  expectBlocked?: (label: string) => boolean;           // 止まると分かっている物（NG に数えない）
  pre?: () => Promise<string | null>;                   // 頭の読み（読むだけ）：場面が撮れる形か。null＝撮れる／字＝飛ばす訳
  build?: (ex: Exec, m: M) => Promise<void>;            // 材料（本番の回は ex＝W・下稽古は ex＝TX＝取引の中）。番号は m.id(表) で作る
  txCheck?: (m: M) => Promise<void>;                    // 下稽古だけ：build(TX) の後、取引の中でその人の役で読めるかを見る（readAs・asRole）
  run: (m: M) => Promise<void>;                         // 本番の回の場面（画面）
  dry?: (m: M) => Promise<void>;                        // 下稽古だけ：画面を読みだけで開いて、セレクタが在るかを見る（材料は無い）
  restore: (m: Bag, step: Step) => Promise<void>;       // 戻し：made.txt の控えだけから動く・何度呼んでもよい・begin／commit／rollback を送らない
  left: (m: Bag) => Promise<Record<string, number>>;    // 戻した後に残っている数（番号で・全部 0 のはず）
  audits: string;                                       // 残る監査の行の見込み（人が読む字）
  auditAllow?: string[];                                // 残ってよい監査の操作の名前（無い＝0 行のはず）
};

fs.mkdirSync(RUNS, { recursive: true });
fs.writeFileSync(MARK, `walk_h1b_1130 ${new Date().toISOString()} pid ${process.pid}\n`);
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
  if (!RESTORE_ONLY && !DRY && prev) { // 前の回の made.txt と before.txt（戻し済み）だけを、その回のフォルダへ移す（消さない・ほかのファイルは動かさない）
    const dir = typeof prev.dir === "string" && path.normalize(prev.dir).startsWith(path.normalize(RUNS)) ? prev.dir : path.join(RUNS, "prev_" + stampOf()); fs.mkdirSync(dir, { recursive: true }); // Windows の区切り（\）でも照らす
    for (const f of [F_MADE, F_BEFORE]) if (fs.existsSync(f)) fs.renameSync(f, path.join(dir, path.basename(f)));
  }
}
fs.mkdirSync(OUT, { recursive: true });
const { R, L, ok } = logger(OUT);
const made: Made = RESTORE_ONLY ? { ...newMade(), ...(readJson<Made>(F_MADE) as Made) } : newMade();
const saveMade = () => { if (!DRY) fs.writeFileSync(F_MADE, JSON.stringify(made, null, 2) + "\n"); };
/** 場面の控えを出す。persist＝false は下稽古の取引の中（made.txt に入れない） */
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
let inTx = false; // 下稽古の取引の中か（readAs は savepoint で包む）
async function q<Row = Record<string, unknown>>(s: string, a: unknown[] = []): Promise<Row[]> { return (await c.query(s, a)).rows as Row[]; }
async function one<Row = Record<string, unknown>>(s: string, a: unknown[] = []): Promise<Row | undefined> { return (await q<Row>(s, a))[0]; }
const writes: string[] = [];
/** 本番に commit する直の文（--dry の回は呼ばれない作り＝呼ばれたら投げる） */
const W: Exec = async (label, s, a = []) => {
  if (DRY) throw new Error(`--dry の回に commit する文を送ろうとした（台本の誤り）：${label}`);
  const r = await c.query(s, a); writes.push(label); L(`  本番に書いた（検査用の会社の中・commit）：${label}（${r.rowCount ?? 0} 行）`); return r.rowCount ?? 0;
};
/** 取引の中だけの文（--dry の下稽古・必ず ROLLBACK する側が包む） */
const TX: Exec = async (label, s, a = []) => { if (!inTx) throw new Error(`取引の外で TX を呼んだ（台本の誤り）：${label}`); const r = await c.query(s, a); L(`  試し（取引の中・後で ROLLBACK）：${label}（${r.rowCount ?? 0} 行）`); return r.rowCount ?? 0; };
/** 戻しの文（消す・戻す）。本番の回は 1 文ずつ commit／下稽古は取引の中。返り＝行の数 */
const D = async (s: string, a: unknown[] = []): Promise<number> => { if (DRY && !inTx) throw new Error("--dry の回に、取引の外で戻しの文を送ろうとした（台本の誤り）"); return (await c.query(s, a)).rowCount ?? 0; };
/** その人の役で読む（BEGIN … ROLLBACK の中で role と JWT の値を置く。読むだけ・commit しない）。取引の中では savepoint で包む。断られたら文を返す */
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
/** 下稽古の取引の中だけ：この後の文をその人の役で送る（154 の txCheck が関数の道を通す時＝walk_f と同じ）。終わりに必ず resetRole() */
async function asRole(who: Who): Promise<void> {
  if (!inTx) throw new Error("asRole は下稽古の取引の中だけ（本番の回は関数を直に呼ばない）");
  const p = personOf(who); if (!p) throw new Error(`${WHO_JA[who]} が居ない`);
  await c.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: p.auid, role: "authenticated" })]);
  await c.query("select set_config('request.jwt.claim.sub', $1, true)", [p.auid]);
  await c.query("set local role authenticated");
}
const resetRole = async (): Promise<void> => { await c.query("reset role"); };

type Person = { email: string; uid: string; auid: string; name: string; mid: string; role: string; store_id: string; cast_id: string | null };
type Store = { id: string; org_id: string; name: string };
type Today = { report: "無い" | "締め済み" | "解除中"; reportId: string | null; flagStore: boolean | null; flagOrg: boolean | null; flagOn: boolean };
type Ctx = { orgId: string; A1: Store; stores: Store[]; owner: Person | null; mgr: Person | null; cast: Person | null; staff: Person | null; cut: string; punchMode: string; bizToday: string; jstToday: string; today: Today };
let X = null as unknown as Ctx; // loadCtx() が入れる（その前に止まったら null のまま＝戻す物は無い）
const personOf = (w: Who): Person | null => X[w];
/** 店 A1 の今日の営業日の日報の形と、締め解除フローの旗（reopen_flow・店の行＞会社の行＞無い＝OFF＝walk_f の 332 の読みと同じ）。読むだけ */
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

// ───────── 店 A1 の設定の一時の切替（walk_h1a.mts と同じ。279＝ranking の 2 鍵・273／109＝punch_mode・155／154＝time_mode（154 は use_vip も）） ─────────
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
  const row0 = before.store_row; // 型の狭まりは矢印関数の中に届かない＝控えに取ってから比べる
  const diff = Object.keys(row0).filter((k) => k !== "updated_at" && JSON.stringify(now[k]) !== JSON.stringify(row0[k]));
  if (diff.length) throw new Error(`戻した後の店の行が控えと違う列＝${diff.join("・")}`);
  return `md5 ${m.slice(0, 8)}…＝控えと同じ・列 ${Object.keys(before.store_row).length} 個（updated_at のほか）も控えと同じ`;
}

// ───────── 戻しの部品（walk_h1a.mts と同じ・1 段ずつ別＝1 つ失敗してもほかは戻す） ─────────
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
/** 材料の親（public.<parent> の id＝ids）を、知っている子の表ごと消す（子 → 親の順に 1 文ずつ）。知らない表に参照があれば 1 行も消さずに投げる。guard＝親を消す文に足す条件（$2＝店 A1） */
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

// ───────── 頭の読みの部品：店 A1 に何も無い、終わった月（walk_h1a.mts と同じ＝137 が給与の画面を開く月） ─────────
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

// ───────── ブラウザ（GET・HEAD・OPTIONS のほかは既定で止める・通すのは場面が名前で並べた読みと、154 の書込 1 本だけ・確かめの窓は台本が字を置いた 1 回のほか全部断る） ─────────
/** どの画面でも通す読みの rpc（全部 STABLE・本文に書込も監査も無い＝walk_h1a と同じ 6 本） */
const READ_COMMON = ["auth_role", "auth_org_id", "auth_store_id", "auth_membership_id", "flag_enabled", "biz_date_of",
  "pricing_resolve", "auth_cast_id"];   // ★11/30 19:00 開発の CC：下稽古の「★止めた」（144・323＝pricing_resolve／279＝auth_cast_id）を足した。どちらも STABLE・書込の文なし（pg_proc で読んだ）
type PG = {
  p: Page; scene: Scene; who: Who | null;
  dlg: string[];               // 出た窓（alert／confirm／prompt）の文の全部
  dlgArm: string | null;       // この字と 1 字も違わない confirm を 1 回だけ進める（台本が押す直前に置く＝154 だけ）
  dlgAccepted: number;         // 進めた窓の数
  armed: Set<string>;          // 押す間の書込の名前（154 だけ）
  blocked: string[]; expected: string[]; passed: Set<string>; wrote: string[];
  perr: string[];              // ページのエラー（pageerror）の全部
  gets: string[];              // 見張る GET の道（watch に合う物だけ・315 の名簿）
  bag: Record<string, unknown>; // 場面が自由に使う入れ物（when が見る値など）
};
/** 場面の画面を開く前の 1 枚。s＝場面・who＝人（null＝ログインしていない端末＝cookie なし）・w＝幅。init＝ページの頭で動かす文字列の台本・watch＝道を控える GET（正規表現） */
async function open(s: Scene, who: Who | null, w = 1280, o: { init?: string; watch?: RegExp } = {}): Promise<PG> {
  const p = await pageWith(w, who ? await ckOf(who) : null, L);
  const g: PG = { p, scene: s, who, dlg: [], dlgArm: null, dlgAccepted: 0, armed: new Set<string>(), blocked: [], expected: [], passed: new Set<string>(), wrote: [], perr: [], gets: [], bag: {} };
  if (o.init) await p.addInitScript(o.init);
  p.on("pageerror", (e) => { g.perr.push(String(e)); });
  p.on("download", (d) => { L(`  ！ダウンロードが始まった（${d.suggestedFilename()}）＝止めた（保存しない）`); void d.cancel().catch(() => undefined); });
  p.removeAllListeners("dialog"); // 共通部は全部 accept する作り＝外して付け替える（台本が字を置いた 1 回のほかは全部断る）
  p.on("dialog", (d) => {
    const m = d.message(); g.dlg.push(m);
    if (!DRY && d.type() === "confirm" && g.dlgArm !== null && m === g.dlgArm) { g.dlgArm = null; g.dlgAccepted++; L(`  確かめの窓（confirm）の文：「${m.replace(/\n/g, " ⏎ ")}」→ 進めた（台本が押した 1 回だけ・字が 1 字も違わない時）`); void d.accept().catch(() => undefined); return; }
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
    // ① 読みの rpc（共通 6 本と、場面が名前で並べた物）
    if (m === "POST" && rpc && (READ_COMMON.includes(rpc) || s.readRpc.includes(rpc))) { g.passed.add(rpc); return route.continue(); }
    // ② POST だが読むだけの API（場面が名前と形で並べた物）
    if (m === "POST" && api) for (const ra of s.readApi ?? []) if (ra.path === api && ra.when(body(), g)) { g.passed.add(api); return route.continue(); }
    // ③ 書込（154 の 1 本だけ。押す間（g.armed）・送る形（when）・1 回）
    const rules = s.writeRules.filter((wr) => (wr.rpc !== undefined && wr.rpc === rpc) || (wr.api !== undefined && wr.api === api && (wr.method ?? "POST") === m) || (wr.rest !== undefined && wr.rest === rest && (wr.method ?? "POST") === m));
    if (rules.length) {
      if (DRY) return stop("下稽古＝書込は 1 本も通さない", true);
      const b = body();
      for (const wr of rules) if ((wr.noArm || g.armed.has(wr.name)) && wr.when(b, g)) { if (!wr.noArm) g.armed.delete(wr.name); g.wrote.push(wr.name); L(`  通した（名前で）：${wr.name}＝${label}`); return route.continue(); }
      return stop("押す間ではない・または送る形が台本の形でない");
    }
    // ④ 止まると分かっている物（NG に数えない）
    if (mine && m === "POST" && /\/storage\/v1\/object\/sign\//.test(u)) return stop("storage・読み＝写真は出ない", true);
    if (s.expectBlocked?.(label)) return stop("場面が「止まる」と並べた物", true);
    // ⑤ ほかは全部止める
    return stop("名前で通した物の外");
  });
  return g;
}
/** 写しの前に黒く塗る：マイナンバーの桁・公開ページや招待のリンク・QR（walk_h1a と同じ） */
async function mask(p: Page): Promise<number> {
  return p.evaluate(`(() => {
    var re = /(https?:\\/\\/[^\\s"']*\\/(i|kq|invite|join|r|l|bind)\\/[A-Za-z0-9_-]{6,})|token=|[?&]code=|liff\\.line\\.me|line\\.me\\/R/;
    var num = /(^|\\D)\\d{4}[\\s-]?\\d{4}[\\s-]?\\d{4}(\\D|$)/;
    function paint(el) { var s = el.style; s.setProperty("background", "#000", "important"); s.setProperty("color", "#000", "important"); s.setProperty("filter", "brightness(0)", "important"); }
    var n = 0;
    ["[data-mynumber-shown]", "[data-receipt-public]", "[data-staff-invites]", "[data-staff-invite-url]", "[data-staff-invite-result]", "[data-staff-line-bind-url]", "[data-staff-pw-once]", "canvas", 'img[alt*="QR"]', 'img[alt*="qr"]', "[data-qr]", "svg[data-qr]"].forEach(function (sel) { document.querySelectorAll(sel).forEach(function (e) { paint(e); n++; }); });
    document.querySelectorAll("input,textarea").forEach(function (e) { if (re.test(e.value || "") || num.test(e.value || "")) { paint(e); n++; } });
    document.querySelectorAll("a,span,p,code,div,td,li,small,b").forEach(function (e) { if (e.children.length === 0 && (re.test(e.textContent || "") || num.test(e.textContent || ""))) { paint(e); n++; } });
    document.querySelectorAll("a[href]").forEach(function (e) { if (re.test(e.href)) { paint(e); n++; } });
    return n;
  })()`) as Promise<number>;
}
const bandOn = (p: Page, scene: string) => p.evaluate(`(() => { var o = document.getElementById("__walkH_band"); if (o) o.remove(); var d = document.createElement("div"); d.id = "__walkH_band";
  d.textContent = ${JSON.stringify("本番の画面 noxapp.jp ・ 検査用の会社 NOX-VERIFY-A ・ ")} + ${JSON.stringify(jst())} + ${JSON.stringify(" ・ 束 H-1b の写し（場面 " + scene + "）")};
  d.setAttribute("style", "position:absolute;top:0;left:50%;transform:translateX(-50%);z-index:2147483647;background:#b00020;color:#fff;font:700 12px/1.7 sans-serif;padding:1px 14px;border-radius:0 0 6px 6px;pointer-events:none;white-space:nowrap");
  document.documentElement.appendChild(d); return 1; })()`).catch(() => 0);
const bandOff = (p: Page) => p.evaluate(`(() => { var o = document.getElementById("__walkH_band"); if (o) o.remove(); return 1; })()`).catch(() => 0);
/** tsx（esbuild）が関数に足す __name がページに無い＝locator.evaluate（関数を渡す形）の前に文字の形で先に置く（walk_popup_measure.mts の 01:34 の直しと同じ） */
const nameShim = (p: Page) => p.evaluate("window.__name = window.__name || ((f) => f)").catch(() => undefined);
const scrollOf = async (p: Page) => ((await p.evaluate("({ x: window.scrollX, y: window.scrollY })").catch(() => ({ x: 0, y: 0 }))) as { x: number; y: number });
/** 拡大の写しの範囲＝枠の名前（string）か [枠の名前, いくつまで]。いくつかの枠を合わせた長方形で撮る（台本が重ねた控えの札と、確かめる字の枠を 1 枚に入れる） */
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
/** 写し＝黒塗り → 帯 → 共通部の shot()（ページ全体）→ 帯を外す。name＝wh_<場面>_<順>_<何>_prod。el＝拡大（<name>_zoom.png・帯は入らない）：字なら枠 1 つ・配列なら枠を合わせた範囲 */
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
/** 画面に出ない字（native の確かめの窓・閉じた選びの中身・GET の道の名簿・アドレスの欄）を、撮る間だけ枠の真下に重ねる札（「画面の部品ではない」と書く・撮った後に外す）。anchor が無ければページの下 */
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
const go = async (p: Page, u: string, wait = 2500) => { await p.goto(`${BASE}${u}`, { waitUntil: "networkidle" }).catch((e) => L(`  ！goto ${u} ${String(e).slice(0, 100)}`)); await p.waitForTimeout(wait); };
const pathOf = (p: Page) => p.url().replace(BASE, "").replace(/#.*$/, "");
const settle = async (p: Page, ms = 1500) => { await p.waitForLoadState("networkidle").catch(() => undefined); await p.waitForTimeout(ms); };
const txtOf = async (p: Page, sel: string) => flat(await p.locator(sel).first().innerText().catch(() => ""));
const textsOf = (p: Page, sel: string) => p.locator(sel).allInnerTexts().then((a) => a.map(flat)).catch(() => [] as string[]);
/** 名前で通した物の外の POST を 1 本も呼んでいない・通した書込の数と断った窓の数が見込みと同じ（止まると分かっている物は数えない） */
const noStray = (g: PG, label: string, o: { dismissed?: number; writes?: number } = {}) => { const wd = o.dismissed ?? 0, ww = o.writes ?? 0; return ok(`${label}：画面からの書込＝名前で通した ${ww} 本だけ（ほかの POST・PATCH・DELETE・PUT を 1 本も通していない・断った窓 ${g.dlg.length - g.dlgAccepted} 回）`, g.blocked.length === 0 && g.wrote.length === ww && g.dlg.length - g.dlgAccepted === wd,
  `通した書込 ${g.wrote.length} 本${g.wrote.length ? "＝" + g.wrote.join("・") : ""}${g.blocked.length ? `／★止めた＝${uniq(g.blocked).join("・")}` : ""}${g.expected.length ? `／既定で止めた物＝${uniq(g.expected).join("・")}` : ""}${g.passed.size ? `／通した読み＝${[...g.passed].join("・")}` : ""}`); };
const auditSince = async (since = made.t0) => q<{ action: string; n: number }>("select action, count(*)::int n from public.audit_logs where org_id = $1 and at >= $2::timestamptz group by 1 order by 1", [X.orgId, since]);
const auditText = (a: { action: string; n: number }[]) => a.map((x) => `${x.action} ${x.n}`).join("・") || "なし";
/** PostgREST の道の `col=in.(a,b,…)` を読む（無ければ null） */
const inListOf = (u: string, col: string): string[] | null => { let s = u; try { s = decodeURIComponent(u); } catch { /* そのまま */ } const mm = new RegExp(`[?&]${col}=in\\.\\(([^)]*)\\)`).exec(s); return mm ? mm[1].split(",").map((x) => x.trim().replace(/^"|"$/g, "")).filter(Boolean) : null; };
const paramOf = (u: string, col: string, op: string): string | null => { let s = u; try { s = decodeURIComponent(u); } catch { /* そのまま */ } const mm = new RegExp(`[?&]${col}=${op}\\.([^&]*)`).exec(s); return mm ? mm[1] : null; };

// ───────── 画面ごとの読みの rpc の名簿（walk_f・walk_h1a で本番で通った並び＝全部 STABLE か SELECT だけ＝docs/tmp/live_1129/fn） ─────────
const READ_REGISTER = ["register_open_categories", "product_stock_totals", "auth_register_access", "auth_staff_can_register", "auth_staff_can_crm", "check_customer_names"];
const READ_REPORT = ["daily_report_bottles_opened", "daily_report_referral_cash", "okuri_today_summary", "register_cast_roster", "auth_staff_can_close", "auth_staff_can_reopen", "auth_staff_can_shift", "auth_cast_close_ok", "get_cast_sales", "get_store_nom_counts", "period_bounds"];
const READ_PAYROLL = ["advances_open_balance", "payroll_run_deduction_overrides_of", "payroll_attentions_of"];
/** マイページ（/mine・/mine/ranking）は読みをサーバで呼ぶ（RSC）＝ブラウザから出る rpc は少ない見込み（推測）。出たら下稽古の「★止めた」に名前が出る＝名簿に足すか決める */
const READ_MINE = ["get_cast_ranking", "get_cast_sales_rank"];
/** 給与の画面が開く時に止まると分かっている物（walk_h1a の 184・257 と同じ） */
const CASTS_BLOCKED = (label: string) => label === "POST /api/payroll/preview" || label === "rpc set_cast_guarantee";
/** 材料の在籍のキャスト（店 A1・名前の順の先頭＝walk_h1a の 331 と同じ読み） */
const CAST_PICK = "select k.id::text id, k.name from public.casts k where k.store_id = $1 and k.is_active and not (k.name like $2) order by k.name, k.id limit 1";
/** 材料のキャストの直の文（walk_h1a の 257 と同じ列・ログインの人なし） */
const CAST_INS = "insert into public.casts (id, org_id, store_id, name, is_active, left_on, joined_on, employment) values ($1, $2, $3, $4, $5, $6::date, '2020-01-01', '雇用')";
const CAST_KIDS = ["cast_plan", "cast_tax_profiles", "cast_employment"];

// ═════════════════════════════ 場面（1 つずつ・Scene を 1 つ返す） ═════════════════════════════
const ALL_SCENES: Scene[] = [];

// ───────── 場面 315（撮り直し）：監査の画面「取消・巻き戻し」の名簿 17 個・日報の画面の「取消・返金（監査ログ）」の名簿（オーナー・読みだけ） ─────────
//   h1a の写しの直し（相談役 11/30 09:40）：拡大が「アラートの欄」（section.nox-panel の 1 つ目）だった＝17 個の名簿が写っていない。
//   17 個の名簿は画面の字には出ない（audit-board.tsx の VIEW_DEFS は画面が送る GET の道 action=in.(…) にだけ出る）＝道から読んだ 17 個を、撮る間だけ「取消・巻き戻し」の切替の真下に札で重ね、
//   拡大＝切替の帯＋札＋「履歴」の枠の見出しと先頭 8 行（audit-board.tsx:309-312・316-317・357-366）。日報の画面も、件数の枠の真下に、その数を読んだ道の 17 個を札で重ねる。
ALL_SCENES.push((() => {
  const K = "315";
  const BASE12 = ["check_void", "check_remove_line", "drink_claim_void", "drink_claim_void_by_line_delete", "drink_claim_reject", "adv_cancel", "transport_cancel", "incentive_cancel", "daily_report_reclose", "payroll_reopen", "shift_wish_withdraw", "trial_reject"]; // 束 H-1a の前
  const ADD5 = ["approval_approve", "approval_direct", "receipt_issue_void", "report_reopen", "daily_pay_cancel"];                       // ★315（束 H-1a）
  const ALL17 = [...BASE12, ...ADD5];
  const LABEL_DPC = "日払いを取り消し";                                     // lib/nox/audit/action-label.ts の daily_pay_cancel
  const VIEW_BTN = "取消・巻き戻し";                                        // audit-board.tsx:57-66・309-312（.nox-seg のボタン）
  const VIEW_SEG = `.nox-seg:has(> button:text-is("${VIEW_BTN}"))`;         // 切替の帯（すべて／取消・巻き戻し／機微アクセス／権限・端末）
  const HIST = 'section.nox-panel:has(> h3:has-text("履歴"))';             // audit-board.tsx:316-317（★h1a の拡大は section.nox-panel の 1 つ目＝アラートの欄だった）
  const HIST_ROWS = `${HIST} .nox-arow`;                                    // audit-board.tsx:361（行）
  const KPI_RS = '.nox-rs:has(> .l:text-is("取消・返金（監査ログ）"))';    // report-board.tsx:1195-1199（枠）
  const isCancelList = (xs: string[] | null) => !!xs && xs.includes("check_void") && xs.includes("trial_reject");
  const cmp = (xs: string[] | null) => xs === null ? "（送っていない）" : JSON.stringify(xs) === JSON.stringify(ALL17) ? "17 個（今の名簿と同じ字・同じ並び）" : JSON.stringify(xs) === JSON.stringify(BASE12) ? "★12 個（束 H-1a の前の名簿）" : `★違う形 ${xs.length} 個＝${xs.join(",")}`;
  const listText = (xs: string[] | null) => (xs ? xs.map((a, i) => `${i + 1} ${a}`).join("／") : "（送っていない）");
  const dbCounts = async () => q<{ action: string; n: number; n30: number }>("select a.action, count(*)::int n, count(*) filter (where a.at >= now() - interval '30 days')::int n30 from public.audit_logs a where a.org_id = $1 and a.action = any($2::text[]) group by 1 order by 1", [X.orgId, ADD5]);
  async function walk(g: PG, judge: boolean): Promise<void> {
    const p = g.p; const tag = judge ? K : `下稽古 ${K}`;
    // ── 監査（/audit）：頭の件数の読み（KPI）と、「取消・巻き戻し」を押した後の履歴の読み ──
    await go(p, "/audit", 3000);
    const kpiList = g.gets.map((u) => inListOf(u, "action")).filter(isCancelList).pop() ?? null;
    const n0 = g.gets.length;
    await p.locator(".nox-seg button", { hasText: exact(VIEW_BTN) }).first().click().catch((e) => L(`  ！「${VIEW_BTN}」を押せない ${String(e).slice(0, 80)}`));
    await settle(p, 1800);
    const viewList = g.gets.slice(n0).map((u) => inListOf(u, "action")).filter(isCancelList).pop() ?? null;
    const add = await dbCounts();
    const rows = await p.locator(HIST_ROWS).count();
    L(`  ${tag}：/audit の頭の件数（KPI）の名簿＝${cmp(kpiList)}／「${VIEW_BTN}」の履歴の名簿＝${cmp(viewList)}／履歴の行 ${rows}／NOX-VERIFY-A に在る 5 つの操作の行（全部・直近 30 日）＝${add.map((x) => `${x.action} ${x.n}・${x.n30}`).join("／") || "0 行"}`);
    L(`  ${tag}：「${VIEW_BTN}」の名簿の全部（道の字の順）＝${listText(viewList)}`);
    if (judge) {
      ok(`315-ア ★監査の「${VIEW_BTN}」の履歴の絞り＝名簿 17 個（今までの 12 個＋${ADD5.join("・")}・同じ並び）`, pathOf(p).startsWith("/audit") && JSON.stringify(viewList) === JSON.stringify(ALL17), cmp(viewList));
      ok("315-ア 監査の頭の件数（今日の「取消・巻き戻し」）の名簿も同じ 17 個", JSON.stringify(kpiList) === JSON.stringify(ALL17), cmp(kpiList));
      const dpc = (await one<{ n: number }>("select count(*)::int n from (select a.action from public.audit_logs a where a.org_id = $1 and a.action = any($2::text[]) order by a.at desc limit 50) x where x.action = 'daily_pay_cancel'", [X.orgId, ALL17]))!.n; // 履歴の 1 ページ＝50 行（audit-board.tsx:25）
      const panel = flat(await p.locator(HIST).first().innerText().catch(() => ""));
      if (dpc > 0) ok(`315-イ 履歴の 1 ページ目に日払いの取消の行が ${dpc} 行＝種別の字「${LABEL_DPC}」が出る`, panel.includes(LABEL_DPC), panel.slice(0, 200));
      else L(`  315-イ 履歴の 1 ページ目に日払いの取消（daily_pay_cancel）の行が無い＝種別の字「${LABEL_DPC}」は見ていない（材料の監査の行は作らない）`);
      ok("315-ア 拡大に入れる枠（切替の帯・「履歴」の枠）が在る", (await p.locator(VIEW_SEG).count()) > 0 && (await p.locator(HIST).count()) > 0, `帯 ${await p.locator(VIEW_SEG).count()}・履歴の枠 ${await p.locator(HIST).count()}`);
      await noteAt(p, `「${VIEW_BTN}」を押した時に画面が送った読みの名簿（GET の道の action=in.(…)・画面の字には出ない）＝${viewList?.length ?? 0} 個：${listText(viewList)}。頭の件数の名簿＝${cmp(kpiList)}`, VIEW_SEG);
      await snap(p, K, "wh_315_1_audit_cancel_view_prod", [VIEW_SEG, NOTE, `${HIST} > h3`, [HIST_ROWS, 8]]);
      await noteOff(p);
    }
    // ── 日報（/report）：「取消・返金（監査ログ）」の件数の読み（オーナーだけ） ──
    const n1 = g.gets.length;
    await go(p, "/report", 3500);
    const rep = g.gets.slice(n1).filter((u) => isCancelList(inListOf(u, "action")) && paramOf(u, "store_id", "eq") !== null).pop() ?? null;
    const repList = rep ? inListOf(rep, "action") : null; const repStore = rep ? paramOf(rep, "store_id", "eq") : null;
    const gte = rep ? paramOf(rep, "at", "gte") : null, lt = rep ? paramOf(rep, "at", "lt") : null;
    const shown = await txtOf(p, `${KPI_RS} .v`);
    let n17 = -1, n12 = -1;
    if (repStore && gte && lt) { const r = (await one<{ a: number; b: number }>("select count(*) filter (where action = any($4::text[]))::int a, count(*) filter (where action = any($5::text[]))::int b from public.audit_logs where store_id = $1::uuid and at >= $2::timestamptz and at < $3::timestamptz", [repStore, gte, lt, ALL17, BASE12]))!; n17 = r.a; n12 = r.b; }
    L(`  ${tag}：/report の「取消・返金（監査ログ）」の名簿＝${cmp(repList)}・店 ${repStore === A1_ID ? "A1" : repStore ?? "（読めない）"}・営業日の範囲 ${gte ?? "?"} 〜 ${lt ?? "?"}／画面の字「${shown || "（無い）"}」／DB の数＝今の名簿 ${n17} 件・直す前の名簿なら ${n12} 件`);
    if (judge) {
      ok("315-ウ ★日報の「取消・返金（監査ログ）」の名簿＝監査の名簿と同じ 17 個（同じ字・同じ並び）", JSON.stringify(repList) === JSON.stringify(ALL17), cmp(repList));
      ok(`315-ウ 日報の「取消・返金（監査ログ）」の画面の数＝DB の数（今の名簿で ${n17} 件・直す前の名簿なら ${n12} 件）`, n17 >= 0 && shown === `${n17}件`, `画面「${shown}」`);
      await noteAt(p, `この件数（${shown || "？"}）を数えた読みの名簿（GET の道の action=in.(…)・店 ${repStore === A1_ID ? "NOX-VERIFY-A1" : repStore ?? "？"}）＝${repList?.length ?? 0} 個：${listText(repList)}`, KPI_RS);
      await snap(p, K, "wh_315_2_report_cancel_kpi_prod", [KPI_RS, NOTE]);
      await noteOff(p);
    }
  }
  const scene: Scene = {
    key: "315", title: "監査の「取消・巻き戻し」の名簿 17 個・日報の「取消・返金（監査ログ）」の名簿（オーナー・読みだけ・撮り直し）", who: ["owner"],
    needCols: { audit_logs: ["org_id", "store_id", "action", "at"] }, needFns: [], counts: {},
    readRpc: READ_REPORT, writeRules: [], writeList: [],
    run: async () => { const g = await open(scene, "owner", 1280, { watch: /\/rest\/v1\/audit_logs\?/ }); try { await walk(g, true); noStray(g, K); } finally { await g.p.context().close().catch(() => undefined); } },
    dry: async () => { const g = await open(scene, "owner", 1280, { watch: /\/rest\/v1\/audit_logs\?/ }); try { await walk(g, false); noStray(g, `下稽古 ${K}`); } finally { await g.p.context().close().catch(() => undefined); } },
    restore: async () => { /* 材料なし */ }, left: async () => ({}),
    audits: "0 行（読みだけ・CSV の出力は押さない）",
  };
  return scene;
})());

// ───────── 場面 ops：運営あてメールのリンク（相談の 1 件）を、ログインしていない端末で開く → 運営のログインの画面へ・戻り先（next）が保たれる ─────────
//   直す前に困っていた形＝ログインしていないと /ops/login（戻り先なし）へ送られ、ログインと 6 桁の後は運営の最初の画面（/ops）＝元のリンクの先へ戻らない。
//   今＝関所 lib/nox/ops/require-operator.ts が opsLoginPathOf({ next }) へ送る＝/ops/login?next=%2Fops%2Fleads%2F<番号>（lib/nox/ops/ops-next.ts の 5 種類だけ）。
//   ★ログインの後は撮らない：本番の運営者は Agoora 本人の口だけ（パスワードは使わない）・11/29 の決め「検査用の運営者は作らない」・一時の運営者の作り方は検査（scripts/fixtures-ops-admin.ts）に取引の中だけの物しか無い（rollback で消える＝ブラウザのログインには使えない・2 段の認証も要る）。
//   相談の 1 件＝本番に残っている検査の相談 3 行（lp_inquiries・番号の頭 1d09f62e・20196e3f・372156ee・名前「【検査】NOX 相談役 1〜3」）の 1 行目＝読むだけ（消さない・変えない）。
ALL_SCENES.push((() => {
  const K = "ops";
  const HEADS = ["1d09f62e", "20196e3f", "372156ee"];
  const LOGIN = '[data-ops-login="1"]';                                      // app/ops/login/login-form.tsx（<main … data-ops-login="1">＝verify-nox-ops-contrast c(4-2) の控え）
  const P = { id: "", name: "" };
  type Hop = { want: string; path: string; next: string | null; form: boolean };
  async function hop(p: Page, from: string, want: string): Promise<Hop> {
    await go(p, from, 2500);
    let u: URL | null = null; try { u = new URL(p.url()); } catch { u = null; }
    return { want, path: u?.pathname ?? "?", next: u?.searchParams.get("next") ?? null, form: (await p.locator(LOGIN).count()) > 0 };
  }
  const scene: Scene = {
    key: "ops", title: "運営あてメールのリンク（相談の 1 件）をログインしていない端末で開く → ログインの画面へ・戻り先が保たれる（ログインの後は撮らない）", who: [],
    needCols: { lp_inquiries: ["id", "name", "created_at"] }, needFns: [], counts: {},
    readRpc: [], writeRules: [], writeList: [],
    pre: async () => {
      const r = await q<{ id: string; name: string }>("select l.id::text id, l.name from public.lp_inquiries l where left(l.id::text, 8) = any($1::text[]) and l.name like '【検査】NOX 相談役%' order by l.created_at, l.id", [HEADS]);
      L(`頭の読み（ops）：検査の相談の行（番号の頭 ${HEADS.join("・")}）＝${r.length} 行${r.length ? `（${r.map((x) => `${x.id.slice(0, 8)} ${x.name}`).join("・")}）` : ""}／読むだけ（消さない・変えない）`);
      if (!r.length) return "検査の相談の行（番号の頭 1d09f62e・20196e3f・372156ee）が本番に無い＝リンクの先が無い（新しい相談は作らない）";
      P.id = r[0].id; P.name = r[0].name; return null;
    },
    run: async () => {
      const g = await open(scene, null, 1280); const p = g.p; // ★cookie なし＝ログインしていない端末
      try {
        const lead = `/ops/leads/${P.id}`;
        const a = await hop(p, lead, lead);
        const body = flat(await p.locator("body").innerText().catch(() => ""));
        L(`  ops-ア 相談の 1 件のリンク ${lead.replace(P.id, P.id.slice(0, 8) + "…")} → 今の道 ${a.path}・戻り先 next＝${a.next ?? "（無い）"}・ログインの欄 ${a.form}（直す前＝/ops/login・戻り先なし）`);
        ok("ops-ア ★ログインしていない端末で相談の 1 件のリンクを開く → 運営のログインの画面（/ops/login）へ行き、戻り先 next＝そのリンクの道（/ops/leads/<番号>）が保たれる", a.path === "/ops/login" && a.next === lead && a.form, `道 ${a.path}・next ${a.next ?? "なし"}・欄 ${a.form}`);
        ok("ops-ア ログインの画面に相談の中身（名前「【検査】…」）は出ない・メールとパスワードの欄が在る（入れない）", !body.includes("【検査】") && (await p.locator(`${LOGIN} input[type="password"]`).count()) > 0, `パスワードの欄 ${await p.locator(`${LOGIN} input[type="password"]`).count()}`);
        await noteAt(p, `アドレスの欄（写しに入らない）＝${pathOf(p)}（開いたリンク＝${lead}・ログインしていない端末）`, LOGIN);
        await snap(p, K, "wh_ops_1_lead_link_login_next_prod", [LOGIN, NOTE]);
        await noteOff(p);
        for (const [from, n] of [["/ops/leads", "2"], ["/ops/inquiries", "3"]] as const) {
          const b = await hop(p, from, from);
          ok(`ops-${n === "2" ? "イ" : "ウ"} ログインしていない端末で ${from} を開く → /ops/login?next=${from}（決めの 5 種類のうち一覧の 2 つ）`, b.path === "/ops/login" && b.next === from && b.form, `道 ${b.path}・next ${b.next ?? "なし"}`);
        }
        L("  ops：ログインの後（6 桁の後に元の 1 件へ戻る所）は撮らない＝運営者の口が要る（本番は Agoora 本人だけ・検査用の運営者は作らない決め）。字の出どころ＝lib/nox/ops/ops-next.ts・検査 verify-nox-login-land (6-1)〜(6-12)");
        noStray(g, K);
      } finally { await p.context().close().catch(() => undefined); }
    },
    dry: async () => {
      const g = await open(scene, null, 1280); const p = g.p;
      try {
        const b = await hop(p, "/ops/leads", "/ops/leads");
        L(`  下稽古 ops：ログインしていない端末で /ops/leads → ${b.path}・next＝${b.next ?? "（無い）"}・ログインの欄 ${b.form}（束 H-1b の前のビルドなら next が無い）`);
        noStray(g, `下稽古 ${K}`);
      } finally { await p.context().close().catch(() => undefined); }
    },
    restore: async () => { /* 材料なし */ }, left: async () => ({}),
    audits: "0 行（ログインしていない・何も送らない）",
  };
  return scene;
})());

// ───────── 場面 259：機密・税務情報の人の選びに、退店した人は店長には出ない・管理者（オーナー）には「{名前}（退店）」で出る・アクセス権限の表の 4 行目 ─────────
//   直す前に困っていた形＝退店した人の機密を開く入口が、管理者にも無かった（マイナンバーの廃棄ができない）・店長にも開けるかの決めが画面に無かった。
//   今＝app/(manage)/master/system/page.tsx（canPickRetiredSensitiveOf＝owner だけ退店した人も・名前に（退店））＋ sensitive-tax-panel.tsx の「退店した人｜機密情報の表示・編集は管理者だけ ●管理者のみ」。
//   材料＝退店したキャスト 1 人（casts・is_active false・退店日＝今日の営業日・ログインの人なし）。機密の行は作らない（選びに出るかだけを見る・その人は選ばない）。
ALL_SCENES.push((() => {
  const K = "259";
  const CAST = `${PREFIX} 退店259`;
  const PICK = 'select[aria-label="キャスト"]';                                      // sensitive-tax-panel.tsx:327
  const PICK_CARD = `section.nox-cardtop:has(${PICK})`;                              // 左のカード（キャスト機密情報）
  const ACCESS = 'section.nox-cardtop:has(> h3:text-is("アクセス権限"))';            // sensitive-tax-panel.tsx:450-470
  const ROW4 = "退店した人機密情報の表示・編集は管理者だけ●管理者のみ";               // 259-3（空白を除いて照らす）
  const KEYS4 = ["管理者", "店長", "スタッフ", "退店した人"];
  const ROWS_JS = `(() => { var sec = Array.prototype.slice.call(document.querySelectorAll("section.nox-cardtop")).find(function (s) { var h = s.querySelector(":scope > h3"); return h && (h.textContent || "").trim() === "アクセス権限"; });
    if (!sec) return null; var grid = sec.querySelector(":scope > div"); if (!grid) return null;
    return Array.prototype.slice.call(grid.children).map(function (r) { var k = r.firstElementChild; return { key: k ? (k.textContent || "").trim() : "", all: (r.textContent || "").replace(/\\s+/g, "") }; }); })()`;
  async function look(g: PG, judge: boolean): Promise<void> {
    const p = g.p; const who = g.who === "owner" ? "オーナー（管理者）" : "店長"; const tag = judge ? K : `下稽古 ${K}`;
    await go(p, "/master/system?tab=secrets#secrets", 3500);
    await p.locator(PICK).first().waitFor({ state: "visible", timeout: 20000 }).catch(() => undefined);
    const opts = (await p.locator(`${PICK} option`).allTextContents().catch(() => [] as string[])).map(flat);
    const rows = (await p.evaluate(ROWS_JS).catch(() => null)) as { key: string; all: string }[] | null;
    const hit = opts.filter((o) => o.includes(CAST));
    L(`  ${tag}（${who}）：人の選び ${opts.length} 人＝${opts.join("・") || "（無い）"}／アクセス権限の表＝${rows ? rows.map((r) => r.key).join("・") : "（無い）"}`);
    if (!judge) return;
    if (g.who === "mgr") ok(`259-ア ★店長：人の選びに退店した人（${CAST}）が出ない・「（退店）」の付いた名前が 0`, opts.length > 0 && hit.length === 0 && !opts.some((o) => o.endsWith("（退店）")), `選び＝${opts.join("・")}`);
    else { const first = opts.findIndex((o) => o.endsWith("（退店）"));
      ok(`259-イ ★管理者（オーナー）：人の選びに退店した人が「${CAST}（退店）」で出る（在籍の人の後ろ＝退店した人は並びの終わりにまとまる・（退店）の無い同じ名前は無い）`, hit.length === 1 && hit[0] === `${CAST}（退店）` && first >= 0 && opts.slice(first).every((o) => o.endsWith("（退店）")), `選び＝${opts.join("・")}`); }
    ok(`259-ウ ${who}：アクセス権限の表＝4 行（${KEYS4.join("・")}）・4 行目「退店した人｜機密情報の表示・編集は管理者だけ ●管理者のみ」`, !!rows && rows.length === 4 && JSON.stringify(rows.map((r) => r.key)) === JSON.stringify(KEYS4) && rows[3].all === ROW4, rows ? rows.map((r) => r.all).join(" ｜ ") : "表が無い");
    await noteAt(p, `人の選び（閉じた選びの中身は写しに出ない＝台本が画面の部品から読んだ字・${who}）＝${opts.join("・") || "（無い）"}`, PICK_CARD);
    await snap(p, K, `wh_259_${g.who}_picker_access_prod`, [PICK_CARD, NOTE, ACCESS]);
    await noteOff(p);
  }
  const scene: Scene = {
    key: "259", title: "機密・税務情報の人の選び（退店した人は店長に出ない・管理者には（退店）で出る）とアクセス権限の表の 4 行目", who: ["mgr", "owner"],
    needCols: { casts: ["id", "org_id", "store_id", "name", "is_active", "left_on", "joined_on", "employment"] }, needFns: [], counts: {},
    readRpc: [], writeRules: [], writeList: [],
    // 機密の窓は開くと先頭のキャスト（在籍の人）の機密を読む（get_cast_sensitive_ext＝監査に read_cast_sensitive を書く関数）＝通さない（walk_h1a の cast と同じ）
    expectBlocked: (label) => ["rpc get_cast_sensitive_ext", "rpc get_cast_sensitive", "rpc cast_mynumber_discard_status", "rpc get_cast_mynumber_masked"].includes(label),
    build: async (ex, m) => {
      await ex(`casts に 1 行（${CAST}・退店＝is_active false・退店日 ${X.bizToday}・ログインの人なし・機密の行なし）`, CAST_INS, [m.id("casts"), X.orgId, A1_ID, CAST, false, X.bizToday]);
    },
    txCheck: async (m) => {
      const id = idsOf(m, "casts")[0];
      const rm = await readAs<{ n: number }>(X.mgr!.auid, "select count(*)::int n from public.casts where id = $1", [id]);
      const ro = await readAs<{ n: number }>(X.owner!.auid, "select count(*)::int n from public.casts where id = $1 and not is_active", [id]);
      ok("下稽古（取引の中）259：オーナーの役で材料の退店した人が読める（画面の選びの読みと同じ表）", Array.isArray(ro) && ro[0]?.n === 1, `オーナー ${Array.isArray(ro) ? JSON.stringify(ro[0]) : ro}・店長 ${Array.isArray(rm) ? JSON.stringify(rm[0]) : rm}（店長の画面は is_active で絞る＝表の読みは通ってもよい）`);
    },
    run: async (m) => {
      for (const who of ["mgr", "owner"] as Who[]) { const g = await open(scene, who); try { await look(g, true); noStray(g, `${K}（${WHO_JA[who]}）`); } finally { await g.p.context().close().catch(() => undefined); } }
      const id = idsOf(m, "casts")[0];
      if (id) ok("259 DB：材料の退店した人は退店のまま（画面は読みだけ）", (await one<{ n: number }>("select count(*)::int n from public.casts where id = $1 and not is_active", [id]))!.n === 1);
    },
    dry: async () => {
      for (const who of ["mgr", "owner"] as Who[]) { const g = await open(scene, who); try { await look(g, false); noStray(g, `下稽古 ${K}（${WHO_JA[who]}）`); } finally { await g.p.context().close().catch(() => undefined); } }
    },
    restore: async (m, step) => { if (idsOf(m, "casts").length) await step("259 材料の退店したキャスト（casts）", () => purge("casts", idsOf(m, "casts"), CAST_KIDS, "store_id = $2")); },
    left: async (m) => ({ casts: await countIds("casts", idsOf(m, "casts")) }),
    audits: "0 行（機密を読む関数は通さない・退店した人は選ばない）",
  };
  return scene;
})());

// ───────── 場面 144：料金の画面（料金・会計 › 会計）の「VIP 席のサービス料率」の欄（オーナーは入れられる・店長は見るだけ） ─────────
//   直す前に困っていた形＝VIP 席の率（stores.service_rate_by_seat の VIP）は初期設定でしか入れられず、料金の画面に欄が無かった。
//   今＝app/(manage)/master/pricing-panel.tsx の欄（lib/nox/pricing/vip-service-rate.ts の字）。出るのは有効な VIP 席がある店か VIP の率が入っている店だけ＝材料の VIP 席を 1 つ足す（欄を出すため）。
//   入れない・保存しない（保存の set_store_profile は押さない）。
ALL_SCENES.push((() => {
  const K = "144";
  const SEAT = `${PREFIX} 144 VIP`;
  const LABEL = "VIP 席のサービス料率", HINT = "%（空欄＝サービス料率と同じ）";
  const NOTE144 = "VIP 席のサービス料率は、席種「VIP」の席で開いた伝票に使います（空欄のときはサービス料率）。変えた率は、次に開く伝票から反映されます（開いている伝票は開卓のときの率のまま。席種の違う席へ移したときは、移した時点の率になります）。";
  const OWNER_ONLY = "VIP 席のサービス料率を変えられるのはオーナーだけです。";
  const FIELD = '[data-vip-service-rate="1"]', FIELD_NOTE = '[data-vip-service-rate-note="1"]', INPUT = `${FIELD} input[aria-label="${LABEL}"]`;
  const storeNow = async () => (await one<{ sr: number; vip: string }>("select s.service_rate sr, coalesce(case when jsonb_typeof(s.service_rate_by_seat) = 'object' then coalesce(s.service_rate_by_seat ->> 'VIP', s.service_rate_by_seat ->> 'vip') end, '') vip from public.stores s where s.id = $1", [A1_ID]))!;
  async function look(g: PG, judge: boolean): Promise<void> {
    const p = g.p; const owner = g.who === "owner"; const who = owner ? "オーナー" : "店長"; const tag = judge ? K : `下稽古 ${K}`;
    await go(p, "/master/pricing?tab=checkout", 3500);
    await p.locator(FIELD).first().waitFor({ state: "visible", timeout: 20000 }).catch(() => undefined);
    const st = await storeNow();
    const n = await p.locator(FIELD).count();
    const head = n ? flat(((await p.evaluate(`(() => { var e = document.querySelector('[data-vip-service-rate="1"]'); return e && e.firstChild && e.firstChild.nodeType === 3 ? (e.firstChild.textContent || "") : ""; })()`).catch(() => "")) as string)) : ""; // 見出し＝label の頭の字（pricing-panel.tsx の {VIP_SERVICE_RATE_LABEL}）
    const ph = n ? (await p.locator(INPUT).first().getAttribute("placeholder").catch(() => null)) ?? "" : "";
    const val = n ? await p.locator(INPUT).first().inputValue().catch(() => "") : "";
    const dis = n ? await p.locator(INPUT).first().isDisabled().catch(() => false) : false;
    const hint = n ? await txtOf(p, `${FIELD} > span`) : "";
    const note = await txtOf(p, FIELD_NOTE);
    L(`  ${tag}（${who}）：欄 ${n} 個・見出し「${head}」・薄い字「${ph}」（店の率 ${st.sr}）・値「${val}」（DB の VIP の率「${st.vip}」）・入れられない ${dis}・下の字「${hint}」／注「${note}」`);
    if (!judge) return;
    ok(`144-${owner ? "ア" : "イ"} ★${who}：料金・会計 › 会計 に「${LABEL}」の欄・薄い字＝店のサービス料率（${st.sr}）・値＝今の VIP の率・下に「${HINT}」`, n === 1 && head === LABEL && ph === String(st.sr) && val.replace(/,/g, "") === st.vip && hint === HINT, `見出し「${head}」・薄い字「${ph}」・値「${val}」・下「${hint}」`);
    ok(`144-${owner ? "ア" : "イ"} ${who}：欄は${owner ? "入れられる" : "入れられない（見るだけ）"}・注＝${owner ? "VIP 席の率の説明" : "説明＋「変えられるのはオーナーだけです。」"}`, dis === !owner && note === (owner ? NOTE144 : NOTE144 + OWNER_ONLY), `入れられない ${dis}・注「${note}」`);
    await snap(p, K, `wh_144_${g.who}_vip_service_rate_prod`, [`div:has(> ${FIELD})`, FIELD_NOTE]);
  }
  const scene: Scene = {
    key: "144", title: "料金の画面の「VIP 席のサービス料率」の欄（オーナーは入れられる・店長は見るだけ）", who: ["owner", "mgr"],
    needCols: { seats: ["id", "org_id", "store_id", "name", "kind", "sort_order", "is_active"], stores: ["service_rate", "service_rate_by_seat"] }, needFns: [],
    counts: { seats_a1: "select count(*)::int from public.seats where store_id = $1::uuid" },
    readRpc: [], writeRules: [], writeList: [],
    build: async (ex, m) => { await ex(`seats に 1 行（${SEAT}・VIP・有効＝欄を出すため）`, REG.SEAT_INS, [m.id("seats"), X.orgId, A1_ID, SEAT, "VIP"]); },
    txCheck: async (m) => {
      const r = await readAs<{ n: number }>(X.mgr!.auid, "select count(*)::int n from public.seats where store_id = $1 and kind = 'VIP' and is_active and id = $2", [A1_ID, idsOf(m, "seats")[0]]);
      ok("下稽古（取引の中）144：店長の役で材料の VIP 席が読める（欄を出す数え方と同じ読み）", Array.isArray(r) && r[0]?.n === 1, Array.isArray(r) ? JSON.stringify(r[0]) : r);
    },
    run: async () => { for (const who of ["owner", "mgr"] as Who[]) { const g = await open(scene, who); try { await look(g, true); noStray(g, `${K}（${WHO_JA[who]}）`); } finally { await g.p.context().close().catch(() => undefined); } } },
    dry: async () => { for (const who of ["owner", "mgr"] as Who[]) { const g = await open(scene, who); try { await look(g, false); noStray(g, `下稽古 ${K}（${WHO_JA[who]}）`); } finally { await g.p.context().close().catch(() => undefined); } } },
    restore: async (m, step) => { if (idsOf(m, "seats").length) await step("144 材料の VIP 席", () => purge("seats", idsOf(m, "seats"), [], "store_id = $2")); },
    left: async (m) => ({ seats: await countIds("seats", idsOf(m, "seats")) }),
    audits: "0 行（入れない・保存しない）",
  };
  return scene;
})());

// ───────── 場面 323：予約の来店の窓（種別が「同伴」）の 1 行と、料金の画面の「同伴の本指名自動付与」の説明（323-1） ─────────
//   直す前に困っていた形＝来店の窓で同伴の担当・種別を選び直すと画面が「本指名＋同伴」で上書きした（予約どおりの来店は「フリー＋同伴」）・説明の字が「ONにすると、同伴のときフリーを本指名へ自動で昇格」だった。
//   今＝reservation-panel.tsx の「本指名にするかは店の「同伴の本指名自動付与」の設定どおりです。」（裁定558-4 の字）・pricing-board.tsx の説明〔文 323-1〕。
//   材料＝予約 1 行（店 A1・同伴・予約済み・担当＝在籍のキャスト・20 分後）。来店の処理（伝票を開く）は押さない＝窓を開いて字を読んで閉じる。
ALL_SCENES.push((() => {
  const K = "323";
  const GUEST = `${PREFIX} 同伴323`;
  const RSV_NOTE = "本指名にするかは店の「同伴の本指名自動付与」の設定どおりです。";
  const DESC_NEW = "予約から同伴で来店したときに効きます。ON の店は、同伴の相手を本指名にして伝票を開きます。OFF の店はフリー（指名なし）＋同伴で開きます（本指名にするときは、レジの「この卓のキャスト」で「本」に切り替えます）";
  const DESC_OLD = "ONにすると、同伴のときフリー（指名なし）を本指名へ自動で昇格します（場内指名はそのまま）。OFF の店は手動で指名を付けます";
  const TOGGLE = '[data-onoff-row="1"]:has(.nox-onoff-head:text-is("同伴の本指名自動付与"))'; // store-flag-toggle.tsx:62-65
  const TAB_SEG = ".nox-seg button", RSV_LIST = 'section:has(h2:text-is("予約一覧"))', RSV_SEARCH = 'input[placeholder="顧客名・電話で検索"]';
  const VISIT_BTN = '[data-rsv-visit-btn="1"]', VISIT_BOX = '[data-rsv-visit="1"]', DOHAN_NOTE = '[data-rsv-dohan-note="1"]'; // reservation-panel.tsx:657・703・726
  const RSV_INS = "insert into public.reservations (id, org_id, store_id, customer_id, cast_id, guest_name, reserved_at, party_size, nom_type, status, created_by, requested_by_cast) values ($1, $2, $3, null, $4, $5, now() + interval '20 minutes', 1, 'dohan', 'booked', $6, null)"; // 列＝walk_f の 322（try-322.mts:140）
  const rsvOf = async (id: string) => one<{ status: string; check_id: string | null; nom_type: string | null }>("select status, check_id::text check_id, nom_type from public.reservations where id = $1", [id]);
  const scene: Scene = {
    key: "323", title: "予約の来店の窓（同伴）の 1 行と、料金の画面の「同伴の本指名自動付与」の説明（来店の処理は押さない）", who: ["owner", "mgr"],
    needCols: { reservations: ["id", "org_id", "store_id", "customer_id", "cast_id", "guest_name", "reserved_at", "party_size", "nom_type", "status", "created_by", "requested_by_cast", "check_id"] }, needFns: [],
    counts: { reservations_a1: "select count(*)::int from public.reservations where store_id = $1::uuid", reservations_by_name: "select count(*)::int from public.reservations where guest_name like $2::text" },
    readRpc: READ_REGISTER, writeRules: [], writeList: [],
    pre: async () => ((await one<{ id: string }>(CAST_PICK, [A1_ID, PREFIX + "%"])) ? null : "店 A1 に在籍のキャストが居ない＝同伴の相手を置けない"),
    build: async (ex, m) => {
      const k = (await one<{ id: string; name: string }>(CAST_PICK, [A1_ID, PREFIX + "%"]))!; m.note("cast_name", k.name);
      await ex(`reservations に 1 行（${GUEST}・同伴・予約済み・担当 ${k.name}・20 分後・1 名・卓なし）`, RSV_INS, [m.id("reservations"), X.orgId, A1_ID, k.id, GUEST, X.mgr!.uid]);
    },
    txCheck: async (m) => {
      const r = await readAs<{ n: number }>(X.mgr!.auid, "select count(*)::int n from public.reservations where id = $1 and status = 'booked' and nom_type = 'dohan'", [idsOf(m, "reservations")[0]]);
      ok("下稽古（取引の中）323：店長の役で材料の同伴の予約（予約済み）が読める", Array.isArray(r) && r[0]?.n === 1, Array.isArray(r) ? JSON.stringify(r[0]) : r);
    },
    run: async (m) => {
      const rid = idsOf(m, "reservations")[0] ?? "";
      const flag = (await one<{ v: string | null }>("select coalesce(to_jsonb(s) ->> 'dohan_auto_hon', s.settings_json ->> 'dohan_auto_hon') v from public.stores s where s.id = $1", [A1_ID]))?.v ?? null;
      L(`  323 店 A1 の「同伴の本指名自動付与」＝${flag ?? "（値なし）"}（読むだけ・変えない）`);
      // ── ア 料金の画面（オーナー）：説明〔文 323-1〕 ──
      { const g = await open(scene, "owner"); const p = g.p;
        try {
          await go(p, "/master/pricing?tab=master", 3500);
          await p.locator(TOGGLE).first().waitFor({ state: "visible", timeout: 20000 }).catch(() => undefined);
          const d = await txtOf(p, `${TOGGLE} .nox-onoff-body`);
          ok("323-ア ★料金・会計 › 料金マスタ の「同伴の本指名自動付与」の説明＝〔文 323-1〕（「予約から同伴で来店したときに効きます。…」）・前の字（ONにすると…自動で昇格）ではない", d === DESC_NEW, d === DESC_OLD ? `★前の字のまま「${d}」` : `「${d || "（無い）"}」`);
          await snap(p, K, "wh_323_1_pricing_dohan_auto_desc_prod", TOGGLE);
          noStray(g, `${K}-ア（オーナー）`);
        } finally { await p.context().close().catch(() => undefined); } }
      // ── イ レジ（店長）→「予約」→ 材料の予約の「来店済」→ 来店の窓（種別＝同伴）の 1 行 → 閉じる（来店の処理は押さない） ──
      { const g = await open(scene, "mgr"); const p = g.p;
        try {
          await go(p, "/register", 3500);
          const tabR = p.locator(TAB_SEG).filter({ hasText: exact("予約") }).first();
          if (!(await tabR.count())) { ok("323-イ レジに「予約」のタブがある（店長）", false, pathOf(p)); await snap(p, K, "wh_323_2_no_tab_prod"); noStray(g, `${K}-イ`); return; }
          await tabR.click(); await settle(p, 1500);
          await p.locator(RSV_SEARCH).first().fill(GUEST).catch((e) => L(`  ！検索の欄に入れられない ${String(e).slice(0, 80)}`)); // 画面の中だけの絞り込み（書込なし）＝walk_f の 322 と同じ
          let row = p.locator(`${RSV_LIST} div`).filter({ hasText: GUEST }).filter({ has: p.locator(VISIT_BTN) }).last();
          await row.waitFor({ state: "visible", timeout: 15000 }).catch(() => undefined);
          if (!(await row.count())) { await p.locator("button.nox-cat").filter({ hasText: exact("全件") }).first().click().catch(() => undefined); await settle(p, 800); row = p.locator(`${RSV_LIST} div`).filter({ hasText: GUEST }).filter({ has: p.locator(VISIT_BTN) }).last(); L("  323 今日の一覧に材料の予約が出ない＝「全件」に切り替えた"); }
          if (!(await row.count())) { ok(`323-イ 予約一覧に材料の予約（${GUEST}）の行がある`, false, "行が無い"); await snap(p, K, "wh_323_2_no_row_prod"); noStray(g, `${K}-イ`); return; }
          await row.locator(VISIT_BTN).first().click().catch((e) => L(`  ！「来店済」を押せない ${String(e).slice(0, 80)}`)); // 窓を開くだけ（書込なし）
          await p.locator(VISIT_BOX).first().waitFor({ state: "visible", timeout: 15000 }).catch(() => undefined); await settle(p, 800);
          const note = await txtOf(p, `${VISIT_BOX} ${DOHAN_NOTE}`);
          const picks = await p.locator(`${VISIT_BOX} [data-rsv-casts="1"] button`).count();
          ok(`323-イ ★来店の窓（予約の種別＝同伴）の「同伴の相手」の下に「${RSV_NOTE}」（裁定558-4 の字＝「店舗設定の」と書かない）`, note === RSV_NOTE, `「${note || "（無い）"}」・相手の札 ${picks} 個`);
          await snap(p, K, "wh_323_2_visit_dohan_note_prod", VISIT_BOX);
          await p.locator(VISIT_BOX).getByRole("button", { name: "閉じる", exact: true }).first().click().catch(() => undefined); // reservation-panel.tsx:763（閉じるだけ）
          const r1 = await rsvOf(rid);
          ok("323-イ 窓を開いて閉じただけ＝予約は予約済みのまま・伝票は開いていない（DB）", r1?.status === "booked" && r1.check_id === null && r1.nom_type === "dohan", JSON.stringify(r1));
          noStray(g, `${K}-イ（店長）`);
        } finally { await p.context().close().catch(() => undefined); } }
    },
    dry: async () => {
      const g = await open(scene, "owner"); const p = g.p;
      try { await go(p, "/master/pricing?tab=master", 3500); L(`  下稽古 323：料金マスタの「同伴の本指名自動付与」の説明（今のビルド）＝「${await txtOf(p, `${TOGGLE} .nox-onoff-body`)}」`); noStray(g, `下稽古 ${K}`); }
      finally { await p.context().close().catch(() => undefined); }
    },
    restore: async (m, step) => { if (idsOf(m, "reservations").length) await step("323 材料の同伴の予約（reservations）", () => purge("reservations", idsOf(m, "reservations"), [], "store_id = $2")); },
    left: async (m) => ({ reservations: await countIds("reservations", idsOf(m, "reservations")) }),
    audits: "0 行（来店の処理は押さない）",
  };
  return scene;
})());

// ───────── 場面 324：店舗設定 › 給与「体験入店の条件」の「体入中のバック」の ⓘ（324-2）。324 v2 の完了画面は撮らない（WALK の問い） ─────────
//   直す前に困っていた形＝体入の時給が未設定の間は体入の式ごと当たらない（「なし」が効かない）のに、画面にその事が無かった。今＝ⓘ を押すと〔文 324-2〕（lib/nox/cast/trial-terms.ts の TRIAL_BACK_NEEDS_WAGE_NOTE）。
//   324 v2（初期設定の完了画面のキャスト登録の説明）は「確定」を押した後の画面（setup-wizard.tsx の S.step === 9）＝?step= では開けない（1〜9＝0〜8 段）＝撮らない。ⓘ は押すだけ（保存しない）。
ALL_SCENES.push((() => {
  const K = "324";
  const NOTE324 = "体入の時給が店にも本人にも入っていない間は、体入の扱いにならず（プランの時給で計算）、「なし」を選んでもバックは本採用と同じに付きます。バックを付けないときは、体入の時給も入れてください（0 円も入れられます）。";
  const BOX = 'div:has(> [data-trial-back="1"])';                       // trial-terms-panel.tsx:68-71
  const TIP = `${BOX} > span button[data-infotip="1"]`, BODY = `${BOX} .nox-infotip-body`; // components/ui/info-tip.tsx
  const CARD = 'section:has(> h3:text-is("体験入店の条件")), div:has(> h3:text-is("体験入店の条件"))'; // trial-terms-panel.tsx:50
  async function look(g: PG, judge: boolean): Promise<void> {
    const p = g.p; const tag = judge ? K : `下稽古 ${K}`;
    await go(p, "/master/store-profile?tab=pay", 3500);
    await p.locator(BOX).first().waitFor({ state: "visible", timeout: 20000 }).catch(() => undefined);
    const sel = await p.locator('select[aria-label="店舗"]').first().inputValue().catch(() => "");
    const sj = (await one<{ w: string | null; b: string | null; d: string | null }>("select s.settings_json ->> 'trial_wage' w, s.settings_json ->> 'trial_back' b, s.settings_json ->> 'trial_guarantee_days' d from public.stores s where s.id = $1", [A1_ID]))!;
    const tips = await p.locator(`${BOX} > span button[data-infotip="1"]`).count();
    await p.locator(TIP).first().click().catch((e) => L(`  ！ⓘ を押せない ${String(e).slice(0, 80)}`)); await p.waitForTimeout(500);
    const body = await txtOf(p, BODY); const exp = await p.locator(TIP).first().getAttribute("aria-expanded").catch(() => null);
    L(`  ${tag}：体験入店の条件の店の選び＝${sel === A1_ID ? "NOX-VERIFY-A1" : sel || "（選びなし＝1 店）"}／店 A1 の体入の時給 ${sj.w ?? "未設定"}・バック ${sj.b ?? "既定"}・日数 ${sj.d ?? "既定"}／「体入中のバック」の ⓘ ${tips} 個・押した後 aria-expanded＝${exp}・中の字「${body}」`);
    if (!judge) return;
    ok(`324-ア ★店舗設定 › 給与「体験入店の条件」の「体入中のバック」の横の ⓘ を押すと〔文 324-2〕（「体入の時給が店にも本人にも入っていない間は…」）`, tips === 1 && exp === "true" && body === NOTE324, `ⓘ ${tips}・開いた ${exp}・「${body || "（無い）"}」`);
    await snap(p, K, "wh_324_1_trial_back_info_prod", [CARD, BOX]);
    await p.locator(TIP).first().click().catch(() => undefined); // 閉じる（押すだけ・保存しない）
    L("  324-イ 初期設定の完了画面（キャスト登録の説明〔324 v2〕）は撮らない＝「確定」を押した後の画面（S.step 9）・?step= では開けない＝WALK_H1B.md の問い 3");
  }
  const scene: Scene = {
    key: "324", title: "店舗設定「体験入店の条件」の「体入中のバック」の ⓘ（324-2）", who: ["owner"],
    needCols: {}, needFns: [], counts: {},
    readRpc: [], writeRules: [], writeList: [],
    run: async () => { const g = await open(scene, "owner"); try { await look(g, true); noStray(g, K); } finally { await g.p.context().close().catch(() => undefined); } },
    dry: async () => { const g = await open(scene, "owner"); try { await look(g, false); noStray(g, `下稽古 ${K}`); } finally { await g.p.context().close().catch(() => undefined); } },
    restore: async () => { /* 材料なし */ }, left: async () => ({}),
    audits: "0 行（ⓘ を押すだけ・保存しない）",
  };
  return scene;
})());

// ───────── 場面 137：給与 › 貸付残高一覧の「未回収の貸付（現金で返してもらう）」・「記録する」のボタンの色の値（店長） ─────────
//   直す前に困っていた形＝年を越した前借り（貸付）を現金で返してもらう画面が無かった（説明は「貸倒にする場合は当日一覧から取消」＝1 円でも天引きした行は断られる）。
//   今＝app/(manage)/payroll/loan-repay-list.tsx（cast_loan_repay を呼ぶ）・カードの説明の字。「記録する」は t.btnGold＝名前だけ金・色は主の操作の青（var(--primary-fill)・裁定239）＝値を並べて控える。
//   材料＝キャスト 1 人（写し1130H 貸付137）・前借り 1 行（前の年の 12 月 10 日・¥50,000・天引き済み ¥20,000・未回収）。「現金で返してもらう」は欄を開くだけ・「記録する」は押さない（色を読んで「やめる」）。
ALL_SCENES.push((() => {
  const K = "137";
  const CAST = `${PREFIX} 貸付137`;
  const DESC_NEW = "open の前借り（額−天引き済み）の合計。年を越しても同じ行で天引きを続けます。現金で返してもらったときは下の「現金で返してもらう」で記録します（貸倒にする画面はありません）。";
  const LIST_HEAD = "未回収の貸付（現金で返してもらう）";
  const LIST_P = "現金で返してもらったときに記録します（給与の天引きと同じく残りが減り、全額で返済済み）。貸倒にする画面はありません。";
  const LOAN_CARD = 'section.nox-cardtop:has(> h3:text-is("貸付残高一覧（前借り（貸付）の未回収）"))'; // payroll-board.tsx:1339-1342
  const LIST = "[data-loan-repay]";
  const P = { ym: "" };
  const COLORS_JS = (adv: string) => `(() => {
    var row = document.querySelector('[data-loan-open="${adv}"]');
    var rec = row ? Array.prototype.slice.call(row.querySelectorAll("button")).find(function (b) { return (b.textContent || "").trim() === "記録する"; }) : null;
    function bg(el) { return el ? getComputedStyle(el).backgroundColor : null; }
    function varColor(v) { var d = document.createElement("div"); d.style.background = "var(" + v + ")"; document.body.appendChild(d); var c = getComputedStyle(d).backgroundColor; d.remove(); return c; }
    var others = Array.prototype.slice.call(document.querySelectorAll("button")).filter(function (b) { var s = b.getAttribute("style") || ""; return b !== rec && (s.indexOf("--primary-fill") >= 0 || b.classList.contains("gold")); }).slice(0, 12)
      .map(function (b) { var s = b.getAttribute("style") || ""; return { text: (b.textContent || "").trim().slice(0, 24), bg: bg(b), how: s.indexOf("--primary-fill") >= 0 ? "t.btnGold" : ".nox-btn.gold", disabled: b.disabled }; });
    return { rec: bg(rec), recInline: rec ? (rec.getAttribute("style") || "").indexOf("var(--primary-fill)") >= 0 : null, primary: varColor("--primary-fill"), gold1: varColor("--gold1"), gold3: varColor("--gold3"), others: others };
  })()`;
  type Colors = { rec: string | null; recInline: boolean | null; primary: string; gold1: string; gold3: string; others: { text: string; bg: string | null; how: string; disabled: boolean }[] };
  const scene: Scene = {
    key: "137", title: "給与の貸付残高一覧の「未回収の貸付（現金で返してもらう）」と「記録する」のボタンの色の値（記録は押さない）", who: ["mgr"],
    needCols: {
      casts: ["id", "org_id", "store_id", "name", "is_active", "left_on", "joined_on", "employment"],
      advances: ["id", "org_id", "store_id", "cast_id", "amount", "deducted_amount", "status", "advanced_on", "note", "created_by"],
      cast_loans: ["id", "store_id", "cast_name", "biz_date", "amount", "repaid", "remaining", "status"],
    },
    needFns: [], counts: { advances_a1: "select count(*)::int from public.advances where store_id = $1::uuid" },
    readRpc: READ_PAYROLL,
    readApi: [{ path: "/api/payroll/preview", when: (b, g) => !!b && b.storeId === A1_ID && typeof b.period === "string" && Array.isArray(g.bag.periods) && (g.bag.periods as string[]).includes(b.period), note: "店 A1・給与の記録が無い材料の月だけ（記録が無ければ読むだけ＝walk_h1a の 257 と同じ）" }],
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
      const adv = idsOf(m, "advances")[0] ?? ""; const ym = String(m.v.ym ?? P.ym); const on = String(m.v.advanced_on ?? "");
      const g = await open(scene, "mgr", 1440); const p = g.p; g.bag.periods = [ym];
      try {
        await go(p, `/payroll?store=${A1_ID}&period=${ym}`, 3000);
        const row = p.locator(`[data-loan-open="${adv}"]`).first();
        await row.waitFor({ state: "visible", timeout: 45000 }).catch(() => undefined); await settle(p, 1000);
        const desc = await txtOf(p, `${LOAN_CARD} > p`);
        const head = await txtOf(p, `${LIST} > h4`), lp = await txtOf(p, `${LIST} > p`);
        const rt = (await row.count()) ? flat(await row.innerText().catch(() => "")) : "";
        L(`  137 カードの説明「${desc}」／一覧の見出し「${head}」・説明「${lp}」／材料の行「${rt}」`);
        ok("137-ア ★貸付残高一覧のカードの説明＝「…現金で返してもらったときは下の「現金で返してもらう」で記録します（貸倒にする画面はありません）。」", desc === DESC_NEW, `「${desc}」`);
        ok(`137-ア ★「${LIST_HEAD}」の一覧に材料の前借り（${on}）の行＝「年を越した」の札・${CAST}・${yen(50000)}・返済 ${yen(20000)}・残 ${yen(30000)}・「現金で返してもらう」`, head === LIST_HEAD && lp === LIST_P && rt.includes("年を越した") && rt.includes(CAST) && rt.includes(`返済 ${yen(20000)}・残 ${yen(30000)}`) && rt.includes("現金で返してもらう"), `「${rt || "（行が無い）"}」`);
        if (!rt) { await snap(p, K, "wh_137_0_no_row_prod", LOAN_CARD); noStray(g, K); return; }
        await row.getByRole("button", { name: "現金で返してもらう", exact: true }).first().click().catch((e) => L(`  ！「現金で返してもらう」を押せない ${String(e).slice(0, 80)}`)); // 欄を開くだけ（書込なし）
        await p.waitForTimeout(600);
        const amt = await row.locator('input[aria-label="返してもらった額"]').first().inputValue().catch(() => "");
        const col = (await p.evaluate(COLORS_JS(adv)).catch(() => null)) as Colors | null;
        const others = col?.others ?? [];
        const same = others.filter((o) => o.bg === col?.rec);
        L(`  137-イ 色の値（getComputedStyle の background-color）：「記録する」＝${col?.rec ?? "？"}（inline の var(--primary-fill)＝${String(col?.recInline)}）／var(--primary-fill)＝${col?.primary ?? "？"}／金の色 var(--gold1)＝${col?.gold1 ?? "？"}・var(--gold3)＝${col?.gold3 ?? "？"}`);
        L(`  137-イ 同じ画面のほかの主のボタン（t.btnGold／.nox-btn.gold）＝${others.map((o) => `「${o.text}」${o.bg}（${o.how}${o.disabled ? "・押せない" : ""}）`).join("・") || "（見えている物なし）"}`);
        ok("137-イ ★「現金で返してもらう」で欄が開く（返してもらった額＝残り 30000・「記録する」「やめる」）", amt.replace(/,/g, "") === "30000" && !!col?.rec, `額「${amt}」・記録する ${col?.rec ? "在る" : "無い"}`);
        // ★11/30 19:14 開発の CC（相談役 19:07 の指示）：比べ先を var() の読みから「同じ画面に出ている、ほかの主のボタンの実際の背景色」へ。
        //   var の読みは body の直下の div＝変数を決める .nox-dark（app/globals.css:44）の外＝透明（rgba(0, 0, 0, 0)）になるため（log には残す）。
        ok("137-イ ★「記録する」の色＝同じ画面に出ている、ほかの主のボタン（t.btnGold／.nox-btn.gold）の実際の背景色と同じ値", !!col && !!col.rec && others.length > 0 && same.length === others.length, col ? `記録する ${col.rec}・同じ値のほかのボタン ${same.length}/${others.length}（${others.map((o) => `「${o.text}」${o.bg}`).join("・") || "なし"}）` : "読めない");
        await noteAt(p, `色の値（getComputedStyle の background-color）：「記録する」＝${col?.rec ?? "？"}・var(--primary-fill)＝${col?.primary ?? "？"}・金 var(--gold1)＝${col?.gold1 ?? "？"}／ほかの主のボタン＝${others.map((o) => `「${o.text}」${o.bg}`).join("・") || "なし"}`, LIST);
        await snap(p, K, "wh_137_1_loan_repay_record_btn_prod", [LOAN_CARD, NOTE]);
        await noteOff(p);
        await row.getByRole("button", { name: "やめる", exact: true }).first().click().catch(() => undefined); // 欄を閉じるだけ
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
        L(`  下稽古 137：給与（${P.ym}）の貸付残高一覧のカード ${await p.locator(LOAN_CARD).count()} 個・説明「${await txtOf(p, `${LOAN_CARD} > p`)}」・未回収の一覧 ${await p.locator(LIST).count()} 個（未回収の行が無ければ 0＝本番の回の材料で出る）`);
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

// ───────── 場面 279：ランキングを、キャストには店の設定どおりに（「自分の順位のみ」の店の「N 人中」＝在籍キャストの数・「出さない」店ではランキングに入れない） ─────────
//   直す前に困っていた形（mig 0262 の後・束 H-1b の反映の前＝09:29〜）＝「自分の順位のみ」の店で get_cast_ranking がキャストに自分の 1 行だけを返す＝画面の人数が「1人中」になった（READY_279.md の 8 節）。
//   今＝app/mine/ranking/page.tsx と app/mine/page.tsx が在籍キャストの数だけをサーバで数える（lib/nox/mine/rank-total.ts）＝「（自分の順位のみ・N人中）」の N＝店 A1 の在籍キャストの数。
//   材料＝店 A1 の settings_json の ranking・ranking_show_others を一時に変える（自分の順位のみ → 出さない）＝場面の後に枠が before.txt から戻す（md5 と全部の列を照らす）。
ALL_SCENES.push((() => {
  const K = "279";
  const HEAD = 'div:has(> h1:has-text("ランキング（"))';                       // app/mine/ranking/page.tsx:66-68
  const nCasts = async () => (await one<{ n: number }>("select count(*)::int n from public.casts where store_id = $1 and is_active", [A1_ID]))!.n;
  const keysNow = async () => (await one<{ r: string | null; o: string | null }>("select s.settings_json ->> 'ranking' r, s.settings_json ->> 'ranking_show_others' o from public.stores s where s.id = $1", [A1_ID]))!;
  const scene: Scene = {
    key: "279", title: "キャストのランキング：「自分の順位のみ」の店の「N 人中」＝在籍キャストの数・「出さない」店はランキングに入れない（店 A1 の設定を一時に変える）", who: ["cast"],
    needCols: { casts: ["store_id", "is_active"] }, needFns: ["get_cast_ranking", "get_cast_sales_rank"], counts: {},
    readRpc: READ_MINE, writeRules: [], writeList: [],
    pre: async () => { const k = await keysNow(); L(`頭の読み（279）：店 A1 の ranking＝${k.r ?? "（鍵なし＝出さない）"}・ranking_show_others＝${k.o ?? "（鍵なし）"}／在籍キャスト ${await nCasts()} 人`); return null; },
    run: async () => {
      // ── ア 自分の順位のみ（ranking＝on・ranking_show_others＝off） ──
      await storePatch(W, "279 ランキングを「自分の順位のみ」に（ranking＝on・ranking_show_others＝off）", { settings: { ranking: "on", ranking_show_others: "off" } });
      const N = await nCasts();
      { const g = await open(scene, "cast", 375); const p = g.p;
        try {
          await go(p, "/mine/ranking?axis=nom", 3500);
          const head = await txtOf(p, `${HEAD} > p`);
          const own = await p.locator("table tbody tr").count();
          L(`  279-ア 自分の順位のみ・指名の軸：道 ${pathOf(p)}・見出しの下「${head}」・表の行 ${own}（在籍キャスト ${N} 人・直す前（mig の後・反映の前）＝「（自分の順位のみ・1人中）」）`);
          ok(`279-ア ★「自分の順位のみ」の店のキャスト：ランキング（指名）の見出しの下＝「（自分の順位のみ・${N}人中）」（N＝店 A1 の在籍キャストの数）`, pathOf(p).startsWith("/mine/ranking") && head.includes(`（自分の順位のみ・${N}人中）`), `「${head}」`);
          await snap(p, K, "wh_279_1_self_nom_prod", [HEAD, ["table", 1]]);
          await go(p, "/mine/ranking", 3500);
          const sales = await txtOf(p, 'p:has-text("売上の順位:")');
          if (sales) ok(`279-ア 売上の軸の「売上の順位: X位 / ${N}人中」`, sales.endsWith(` / ${N}人中`), `「${sales}」`);
          else L("  279-ア 売上の軸：「売上の順位」の行が出ない（自分の売上の行が無い＝get_cast_sales_rank が自分の行を返さない月）＝見ていない");
          await snap(p, K, "wh_279_2_self_sales_prod", HEAD);
          await go(p, "/mine", 3500);
          const card = (await p.locator(".t.num", { hasText: "人中" }).allInnerTexts().catch(() => [] as string[])).map(flat).find((s) => /位 \/ \d+人中$/.test(s)) ?? "";
          const mm = /^(\d+)位 \/ (\d+)人中$/.exec(card);
          if (mm) ok(`279-ア マイページの売上の順位のカード「X位 / N人中」の N＝max(${N}, 順位)`, Number(mm[2]) === Math.max(N, Number(mm[1])), `「${card}」`);
          else L("  279-ア マイページの売上の順位のカードが出ない（自分の売上の行が無い）＝見ていない");
          noStray(g, `${K}-ア`);
        } finally { await p.context().close().catch(() => undefined); } }
      if (midStop()) return;
      // ── イ 出さない（ranking＝off） ──
      await storePatch(W, "279 ランキングを「表示しない」に（ranking＝off）", { settings: { ranking: "off" } });
      { const g = await open(scene, "cast", 375); const p = g.p;
        try {
          await go(p, "/mine/ranking?axis=nom", 3500);
          const at = pathOf(p);
          ok("279-イ ★「表示しない」の店のキャスト：ランキングの道を直に開いても入れない（/mine へ戻す）", at.startsWith("/mine") && !at.startsWith("/mine/ranking"), `今の道 ${at}`);
          await snap(p, K, "wh_279_3_off_redirect_prod");
          noStray(g, `${K}-イ`);
        } finally { await p.context().close().catch(() => undefined); } }
    },
    dry: async () => {
      const g = await open(scene, "cast", 375); const p = g.p;
      try { await go(p, "/mine/ranking?axis=nom", 3500); L(`  下稽古 279：今の店 A1 の設定のまま /mine/ranking?axis=nom → ${pathOf(p)}・見出しの下「${await txtOf(p, `${HEAD} > p`)}」`); noStray(g, `下稽古 ${K}`); }
      finally { await p.context().close().catch(() => undefined); }
    },
    restore: async () => { /* 店の設定は枠が before.txt から戻す */ }, left: async () => ({}),
    audits: "0 行（設定の一時の切替は直の文＝監査を書かない）",
  };
  return scene;
})());

// ───────── スタッフの勤怠・報酬（給与 › スタッフ）の部品（273・109） ─────────
const STAFF = {
  SUMMARY: "/payroll?who=staff",                                                   // app/(manage)/payroll/page.tsx:50（StaffWorkPanel scope store）
  PANEL: '[data-staff-work="1"]',                                                  // staff-work-panel.tsx:214
  ROW: (mid: string) => `tr[data-staff-work-row="${mid}"]`,                         // staff-work-panel.tsx:233（列＝名前・店・契約・出勤日数・実働・支給見込み・源泉・手取り見込み）
  INACTIVE: (mid: string) => `[data-staff-work-inactive="${mid}"]`,                // ★#109 の「解除」の印
  NOTE: '[data-staff-store-mode-note="1"]',                                         // ★#273 の案内（確定シフトが 1 つも無い打刻しない店だけ）
  DAILY: (mid: string) => `/payroll?tab=attendance&who=staff&mem=${mid}`,           // payroll/page.tsx:47（日ごとの勤怠）
  PAT_INS: "insert into public.staff_shift_patterns (id, org_id, store_id, name, start_hm, end_hm, effective_from, sort_order, created_by) values ($1, $2, $3, $4, $5, $6, '2020-01-01', 999, $7)", // 列＝0136_staff_shift.sql:91-104
  SHIFT_INS: "insert into public.staff_shifts (id, org_id, store_id, staff_id, biz_date, pattern_id, start_hm, end_hm, status, confirmed_by, confirmed_at, created_by) values ($1, $2, $3, $4, $5::date, $6, $7, $8, 'confirmed', $9, now(), $9)", // 列＝0136_staff_shift.sql:104-117
};
type StaffRow = { found: boolean; name: string; contract: string; days: number | null; min: number | null; pay: string; inactive: boolean };
async function staffRowOf(p: Page, mid: string): Promise<StaffRow> {
  const tds = (await p.locator(`${STAFF.ROW(mid)} > td`).allInnerTexts().catch(() => [] as string[])).map(flat);
  const inactive = (await p.locator(STAFF.INACTIVE(mid)).count()) > 0;
  if (tds.length < 6) return { found: false, name: "", contract: "", days: null, min: null, pay: "", inactive };
  return { found: true, name: tds[0], contract: tds[2], days: Number(tds[3]), min: hmToMin(tds[4]), pay: tds[5], inactive };
}
const staffRowText = (r: StaffRow) => (r.found ? `「${r.name}」・契約 ${r.contract}・出勤 ${r.days} 日・実働 ${r.min === null ? "？" : `${Math.floor(r.min / 60)}:${String(r.min % 60).padStart(2, "0")}`}・支給見込み ${r.pay}` : "行が無い");
async function staffSummary(p: Page): Promise<void> { await go(p, STAFF.SUMMARY, 3500); await p.locator(`${STAFF.PANEL} tbody tr`).first().waitFor({ state: "visible", timeout: 30000 }).catch(() => undefined); await settle(p, 1200); }
/** 日ごとの勤怠の合計（data-staff-daily-total＝"日数:分"）と、19:00 などを含む行の字 */
async function staffDaily(p: Page, mid: string): Promise<{ n: number | null; min: number | null; rows: string[] }> {
  await go(p, STAFF.DAILY(mid), 3500); await p.locator("[data-staff-daily-total]").first().waitFor({ state: "visible", timeout: 20000 }).catch(() => undefined); await settle(p, 800);
  const a = (await p.locator("[data-staff-daily-total]").first().getAttribute("data-staff-daily-total").catch(() => null)) ?? "";
  const mm = /^(\d+):(\d+)$/.exec(a);
  const rows = (await p.locator("tr", { hasText: /(17|19|21):00/ }).allInnerTexts().catch(() => [] as string[])).map(flat).slice(0, 6);
  return { n: mm ? Number(mm[1]) : null, min: mm ? Number(mm[2]) : null, rows };
}
const punchModeNow = async () => (await one<{ pm: string }>("select coalesce(s.settings_json ->> 'punch_mode', 'punch') pm from public.stores s where s.id = $1", [A1_ID]))!.pm;
/** 店 A1 の、その所属の打刻・シフト・区分が無い日（今日の営業日から月の頭へ・n 日）。暦の月と営業日の月が違う時間（1 日の 0 時〜切替）は空 */
async function freeStaffDays(mid: string | null, n: number): Promise<string[]> {
  if (X.bizToday.slice(0, 7) !== X.jstToday.slice(0, 7)) return [];
  const r = await q<{ d: string }>(`select d::date::text d from generate_series($2::date, date_trunc('month', $2::date)::date, interval '-1 day') d
     where $1::uuid is null or (not exists (select 1 from public.staff_punches x where x.membership_id = $1::uuid and x.biz_date = d::date)
       and not exists (select 1 from public.staff_shifts x where x.staff_id = $1::uuid and x.biz_date = d::date)
       and not exists (select 1 from public.staff_attendance_days x where x.membership_id = $1::uuid and x.biz_date = d::date))
     order by d desc limit $3`, [mid, X.bizToday, n]);
  return r.map((x) => x.d);
}

// ───────── 場面 273：打刻しない店のスタッフの時間を確定シフトで数える（日をまたぐ 19:00–26:00＝420 分・重なる 2 枠は足す） ─────────
//   直す前に困っていた形＝打刻しない店（settings_json.punch_mode＝store）でも、スタッフの時間は打刻からだけ数えた＝打刻の無いスタッフは 0 円（BEFORE_AFTER_h1b.md 1-1 の (2)：時給 1,500・19:00–26:00 × 3 日＝前 0 円 → 後 31,500 円）。
//   今＝lib/nox/staff/store-mode-hours.ts（spanMinutes＝19:00–26:00 は 420 分・同じ日の 2 枠は足す）→ staff-work-panel.tsx の rows の days。
//   材料＝スタッフ（検証黒服A1・nox-verify-staff-a1）の確定シフト（シフトの型 3 つ・確定の枠 1〜3）＋店 A1 を一時に「打刻しない店」に（場面の後に枠が戻す）。打刻の行・契約は作らない・変えない（前後の差で見る）。
//   日 1＝19:00–26:00（420 分）／日 2＝17:00–22:00 と 21:00–26:00（重なる 1 時間も足す＝600 分・273-3）。日 2 は今月に空いた日が 2 つある時だけ。
ALL_SCENES.push((() => {
  const K = "273";
  const PATS: [string, string, string][] = [[`${PREFIX} 273 夜`, "19:00", "26:00"], [`${PREFIX} 273 早`, "17:00", "22:00"], [`${PREFIX} 273 遅`, "21:00", "26:00"]];
  const P = { dates: [] as string[], exN: 0, exMin: 0 };
  const scene: Scene = {
    key: "273", title: "打刻しない店のスタッフの時間を確定シフトで数える（日をまたぐ 19:00–26:00＝7 時間・重なる 2 枠は足す）", who: ["owner"],
    flags: { "--273-no-store-mode": "店 A1 を打刻しない店に切り替えない（前の形だけを撮る＝直ったかは言えない）" },
    needCols: { staff_shift_patterns: ["id", "org_id", "store_id", "name", "start_hm", "end_hm", "effective_from", "sort_order", "created_by"], staff_shifts: ["id", "org_id", "store_id", "staff_id", "biz_date", "pattern_id", "start_hm", "end_hm", "status", "confirmed_by", "confirmed_at", "created_by"], staff_punches: ["membership_id", "biz_date"], staff_attendance_days: ["membership_id", "biz_date"] },
    needFns: [],
    counts: { staff_shifts_a1: "select count(*)::int from public.staff_shifts where store_id = $1::uuid", staff_shift_patterns_by_name: "select count(*)::int from public.staff_shift_patterns where name like $2::text" },
    readRpc: [], writeRules: [], writeList: [],
    pre: async () => {
      if (!X.staff) return `スタッフ（${EMAIL.staff}）が店 A1 に居ない（新しい人は作らない）`;
      P.dates = await freeStaffDays(X.staff.mid, 2);
      const ct = await one<{ j: Record<string, unknown> | null }>("select to_jsonb(c) j from public.staff_contracts c where c.membership_id = $1", [X.staff.mid]);
      // 今ある確定シフト（打刻の無い日・当欠でない日・今日まで）も、打刻しない店にすると数えに入る＝前後の差の見込みに足す
      const ex0 = (await one<{ n: number; min: number }>(`select count(distinct x.biz_date)::int n, coalesce(sum((split_part(x.end_hm, ':', 1)::int * 60 + split_part(x.end_hm, ':', 2)::int) - (split_part(x.start_hm, ':', 1)::int * 60 + split_part(x.start_hm, ':', 2)::int)), 0)::int min
          from public.staff_shifts x where x.staff_id = $1 and x.status = 'confirmed' and x.biz_date between date_trunc('month', $2::date)::date and $2::date
           and not exists (select 1 from public.staff_punches y where y.membership_id = $1 and y.biz_date = x.biz_date)
           and not exists (select 1 from public.staff_attendance_days z where z.membership_id = $1 and z.biz_date = x.biz_date and z.status = 'absent')`, [X.staff.mid, X.bizToday]))!;
      P.exN = ex0.n; P.exMin = ex0.min;
      L(`頭の読み（273）：スタッフ ${X.staff.name}（所属 ${X.staff.mid.slice(0, 8)}…）・契約＝${ct?.j ? `種類 ${String(ct.j.contract_kind)}・時給 ${String(ct.j.hourly)}・払い方 ${String(ct.j.pay_kind ?? "（列なし）")}` : "無い（契約未登録＝支給見込みは —）"}／店 A1 の punch_mode＝${await punchModeNow()}／今月の空いた日（打刻・シフト・区分なし）＝${P.dates.join("・") || "なし"}／今ある確定シフト（打刻の無い日）＝${ex0.n} 日・${ex0.min} 分（打刻しない店にすると数えに入る＝見込みに足す）`);
      if (!P.dates.length) return "今月に、スタッフの打刻・シフト・区分の無い日が無い（または暦の月と営業日の月が違う時間）＝材料の日を置けない";
      return null;
    },
    build: async (ex, m) => {
      const o = X.orgId, mm = X.mgr!.mid, sid = X.staff!.mid; m.note("dates", P.dates.join(",")); m.note("ex_n", P.exN); m.note("ex_min", P.exMin);
      const pid = PATS.slice(0, P.dates.length === 2 ? 3 : 1).map(([nm, s, e]) => ({ id: m.id("staff_shift_patterns"), nm, s, e }));
      for (const x of pid) await ex(`staff_shift_patterns に 1 行（${x.nm}・${x.s}〜${x.e}）`, STAFF.PAT_INS, [x.id, o, A1_ID, x.nm, x.s, x.e, mm]);
      const plan: [string, number][] = P.dates.length === 2 ? [[P.dates[0], 0], [P.dates[1], 1], [P.dates[1], 2]] : [[P.dates[0], 0]];
      for (const [d, i] of plan) await ex(`staff_shifts に 1 行（${X.staff!.name}・${d}・${pid[i].s}〜${pid[i].e}・確定）`, STAFF.SHIFT_INS, [m.id("staff_shifts"), o, A1_ID, sid, d, pid[i].id, pid[i].s, pid[i].e, mm]);
    },
    txCheck: async (m) => {
      const r = await readAs<{ n: number }>(X.owner!.auid, "select count(*)::int n from public.staff_shifts where id = any($1::uuid[]) and status = 'confirmed'", [idsOf(m, "staff_shifts")]);
      ok("下稽古（取引の中）273：オーナーの役で材料の確定シフトが読める（画面の読みと同じ表）", Array.isArray(r) && r[0]?.n === idsOf(m, "staff_shifts").length, Array.isArray(r) ? JSON.stringify(r[0]) : r);
    },
    run: async (m) => {
      const mid = X.staff!.mid; const dates = String(m.v.dates ?? "").split(",").filter(Boolean);
      const MAT_N = dates.length, MAT_MIN = MAT_N === 2 ? 420 + 600 : 420;                         // 材料の分（日 1＝420・日 2＝300＋300）
      const ND = MAT_N + Number(m.v.ex_n ?? 0), EXP = MAT_MIN + Number(m.v.ex_min ?? 0);             // 前後の差の見込み＝材料＋今ある確定シフト（打刻の無い日）
      const mode0 = await punchModeNow();
      const g = await open(scene, "owner", 1440); const p = g.p;
      try {
        await staffSummary(p); const r0 = await staffRowOf(p, mid);
        L(`  273 前（punch_mode＝${mode0}）：${staffRowText(r0)}`);
        if (!r0.found) { ok(`273 給与 › スタッフ に ${X.staff!.name} の行がある`, false, pathOf(p)); await snap(p, K, "wh_273_0_no_row_prod"); noStray(g, K); return; }
        await snap(p, K, "wh_273_1_before_summary_prod", [`${STAFF.PANEL} thead`, STAFF.ROW(mid)]);
        const d0 = await staffDaily(p, mid);
        L(`  273 前 日ごとの合計＝${d0.n ?? "？"} 日・${d0.min ?? "？"} 分`);
        if (mode0 === "store") { L("  273：店 A1 はもう打刻しない店＝前の形を撮れない（材料の時間はもう入っている）"); ok(`273-ア 打刻しない店で ${X.staff!.name} の実働に材料の確定シフト（${EXP} 分）が入っている（前後の差は見ない）`, (r0.min ?? 0) >= EXP, staffRowText(r0)); noStray(g, K); return; }
        if (opt("--273-no-store-mode")) { L("  273：--273-no-store-mode＝店 A1 を打刻しない店に切り替えない＝前の形だけ（直ったかは言えない）"); noStray(g, K); return; }
        if (midStop()) return;
        await storePatch(W, "273 店 A1 を一時に「打刻しない店」（settings_json.punch_mode＝store）に", { settings: { punch_mode: "store" } });
        await staffSummary(p); const r1 = await staffRowOf(p, mid);
        const note = await p.locator(STAFF.NOTE).count();
        L(`  273 後（punch_mode＝store）：${staffRowText(r1)}／打刻しない店の案内 ${note} 個（確定シフトがある月は出ない）`);
        ok(`273-ア ★打刻しない店のスタッフ（${X.staff!.name}）：確定シフトの時間が実働に入る＝日をまたぐ 19:00–26:00 は 7:00（420 分）${ND === 2 ? "・重なる 17:00–22:00 と 21:00–26:00 は足して 10:00（600 分）" : ""}＝前より ${ND} 日・${EXP} 分ふえる（直す前＝打刻の無い日は 0）`, r1.found && r1.days === (r0.days ?? 0) + ND && r1.min === (r0.min ?? 0) + EXP, `前 ${staffRowText(r0)} → 後 ${staffRowText(r1)}`);
        L(`  273 支給見込み（前 → 後）＝${r0.pay} → ${r1.pay}（契約が時給なら 時給 × ${EXP / 60} 時間 ふえる見込み＝推測・照らさない）`);
        await snap(p, K, "wh_273_2_after_summary_prod", [`${STAFF.PANEL} thead`, STAFF.ROW(mid)]);
        const d1 = await staffDaily(p, mid);
        L(`  273 後 日ごとの合計＝${d1.n ?? "？"} 日・${d1.min ?? "？"} 分／19:00 などを含む行＝${d1.rows.join(" ｜ ") || "なし"}`);
        ok(`273-イ 日ごとの勤怠（給与 › 勤怠 › スタッフ）の合計も同じに ${ND} 日・${EXP} 分ふえる`, d0.min !== null && d1.min === d0.min + EXP && d1.n === (d0.n ?? 0) + ND, `前 ${d0.n}:${d0.min} → 後 ${d1.n}:${d1.min}`);
        await snap(p, K, "wh_273_3_after_daily_prod", ["[data-staff-daily-total]", ["tr:has-text(\"19:00\")", 4]]);
        noStray(g, K);
      } finally { await p.context().close().catch(() => undefined); }
    },
    dry: async () => {
      const g = await open(scene, "owner", 1440); const p = g.p;
      try { await staffSummary(p); L(`  下稽古 273：給与 › スタッフ の行 ${await p.locator(`${STAFF.PANEL} tbody tr`).count()}・${X.staff ? staffRowText(await staffRowOf(p, X.staff.mid)) : "スタッフ無し"}`); noStray(g, `下稽古 ${K}`); }
      finally { await p.context().close().catch(() => undefined); }
    },
    restore: async (m, step) => {
      if (idsOf(m, "staff_shifts").length) await step("273 材料の確定シフト（staff_shifts）", () => purge("staff_shifts", idsOf(m, "staff_shifts"), [], "store_id = $2"));
      if (idsOf(m, "staff_shift_patterns").length) await step("273 材料のシフトの型（staff_shift_patterns）", () => purge("staff_shift_patterns", idsOf(m, "staff_shift_patterns"), [], "store_id = $2"));
    },
    left: async (m) => ({ staff_shifts: await countIds("staff_shifts", idsOf(m, "staff_shifts")), staff_shift_patterns: await countIds("staff_shift_patterns", idsOf(m, "staff_shift_patterns")) }),
    audits: "0 行（画面は読みだけ・店の設定の一時の切替は直の文）",
  };
  return scene;
})());

// ───────── 場面 109（109・109-8）：在籍を解除したスタッフも、その月に打刻か確定シフトがあれば表に並ぶ（「解除」の印） ─────────
//   直す前に困っていた形＝表と月の確定は在籍中の人だけ＝解除した月の打刻・確定シフトの人が並ばず 0 円（BEFORE_AFTER_h1b.md 1-2・1-3）。
//   今＝lib/nox/staff/listed.ts（在籍中＋解除した人のうち打刻か確定額の行がある人）＋store-mode-hours.ts の staffStoreModeShiftMemIdsOf（打刻しない店は確定シフトの日がある人も）＋行の印「解除」。
//   ★材料に「ログインの口の無い users の行」が要る（memberships は user × 店で 1 行＝検査用の人に 2 つ目の所属を足せない）＝WALK_H1B.md の問い 2。旗 --109-user を付けた時だけ流す（無ければ頭で飛ばす）。
//   材料（--109-user の時）＝users 2（auth のユーザーは作らない・auth_user_id は乱数・メールは example.invalid）・解除済みの所属 2（staff・is_active false）・契約 2（時給 1,500）
//     ・所属 1＝打刻 2（20:00〜25:00＝5 時間）／所属 2＝シフトの型 1・確定シフト 1（19:00–26:00＝7 時間・打刻なし）。打刻する店の形 → 店 A1 を一時に打刻しない店にした形、の 2 回。
ALL_SCENES.push((() => {
  const K = "109";
  const NAME_P = `${PREFIX} 解除109 打刻`, NAME_S = `${PREFIX} 解除109 シフト`;
  const PAT = `${PREFIX} 109 夜`;
  const P = { d: "" };
  const USER_INS = "insert into public.users (id, org_id, auth_user_id, email, name, is_active) values ($1, $2, $3, $4, $5, true)";      // 列＝0001（auth_user_id は unique・auth.users への外部キーは無い＝auth のユーザーは作らない）
  const MEM_INS = "insert into public.memberships (id, user_id, store_id, role, is_active) values ($1, $2, $3, 'staff', false)";          // 解除済み（staff_deactivate の後の形＝is_active false）
  const CT_INS = "insert into public.staff_contracts (id, membership_id, org_id, store_id, contract_kind, hourly) values ($1, $2, $3, $4, 'parttime', 1500)";
  const PUNCH_INS = "insert into public.staff_punches (id, membership_id, org_id, store_id, biz_date, kind, punched_at, source, created_by) values ($1, $2, $3, $4, $5::date, $6, $7::timestamptz, 'manual', $8)"; // 列＝0172_settlement_terms_staff.sql
  const scene: Scene = {
    key: "109", title: "在籍を解除したスタッフも、その月に打刻か確定シフト（打刻しない店）があれば表に並ぶ・「解除」の印（--109-user の時だけ）", who: ["owner"],
    flags: { "--109-user": "材料に users の行（ログインの口なし）と解除済みの所属を作ってよい（WALK_H1B.md の問い 2 が「はい」の時だけ付ける）", "--109-no-store-mode": "店 A1 を打刻しない店に切り替えない（109-8 を撮らない）" },
    needCols: { users: ["id", "org_id", "auth_user_id", "email", "name", "is_active"], memberships: ["id", "user_id", "store_id", "role", "is_active"], staff_contracts: ["id", "membership_id", "org_id", "store_id", "contract_kind", "hourly"], staff_punches: ["id", "membership_id", "org_id", "store_id", "biz_date", "kind", "punched_at", "source", "created_by"], staff_shift_patterns: ["id", "name"], staff_shifts: ["id", "staff_id"] },
    needFns: [],
    counts: { users_by_name: "select count(*)::int from public.users where name like $2::text", memberships_a1: "select count(*)::int from public.memberships where store_id = $1::uuid", staff_punches_a1: "select count(*)::int from public.staff_punches where store_id = $1::uuid", staff_contracts_a1: "select count(*)::int from public.staff_contracts where store_id = $1::uuid" },
    readRpc: [], writeRules: [], writeList: [],
    pre: async () => {
      if (!opt("--109-user")) return "材料に users の行（ログインの口なし）と解除済みの所属が要る＝WALK_H1B.md の問い 2 の答え待ち（「はい」なら --109-user を付けて流す）";
      const d = (await freeStaffDays(null, 2)); P.d = d[1] ?? d[0] ?? "";
      L(`頭の読み（109）：材料の日＝${P.d || "なし"}（今日の営業日 ${X.bizToday}・前の日があれば前の日）／店 A1 の punch_mode＝${await punchModeNow()}`);
      return P.d ? null : "暦の月と営業日の月が違う時間（1 日の 0 時〜切替）＝材料の日を置けない";
    },
    build: async (ex, m) => {
      const o = X.orgId, mm = X.mgr!.mid, d = P.d; m.note("d", d); const tag = Date.now().toString(36);
      const ids: { u: string; mem: string; nm: string }[] = [];
      for (const [nm, x] of [[NAME_P, "p"], [NAME_S, "s"]] as const) {
        const u = m.id("users"), mem = m.id("memberships"); ids.push({ u, mem, nm });
        await ex(`users に 1 行（${nm}・ログインの口なし＝auth のユーザーは作らない）`, USER_INS, [u, o, randomUUID(), `walk-1130h-109${x}-${tag}@example.invalid`, nm]);
        await ex(`memberships に 1 行（${nm}・店 A1・staff・解除済み）`, MEM_INS, [mem, u, A1_ID]);
        await ex(`staff_contracts に 1 行（${nm}・アルバイト・時給 ${yen(1500)}）`, CT_INS, [m.id("staff_contracts"), mem, o, A1_ID]);
      }
      m.note("mem_p", ids[0].mem); m.note("mem_s", ids[1].mem);
      await ex(`staff_punches に 1 行（${NAME_P}・${d} 20:00 出勤）`, PUNCH_INS, [m.id("staff_punches"), ids[0].mem, o, A1_ID, d, "in", `${d}T20:00:00+09:00`, X.mgr!.uid]);
      await ex(`staff_punches に 1 行（${NAME_P}・${d} 25:00 退勤）`, PUNCH_INS, [m.id("staff_punches"), ids[0].mem, o, A1_ID, d, "out", `${ymdAdd(d, 1)}T01:00:00+09:00`, X.mgr!.uid]);
      const pat = m.id("staff_shift_patterns");
      await ex(`staff_shift_patterns に 1 行（${PAT}・19:00〜26:00）`, STAFF.PAT_INS, [pat, o, A1_ID, PAT, "19:00", "26:00", mm]);
      await ex(`staff_shifts に 1 行（${NAME_S}・${d}・19:00〜26:00・確定・打刻なし）`, STAFF.SHIFT_INS, [m.id("staff_shifts"), o, A1_ID, ids[1].mem, d, pat, "19:00", "26:00", mm]);
    },
    txCheck: async (m) => {
      const r = await readAs<{ n: number; u: number }>(X.owner!.auid, "select count(*)::int n, (select count(*)::int from public.users where id = any($2::uuid[])) u from public.memberships where id = any($1::uuid[]) and not is_active", [idsOf(m, "memberships"), idsOf(m, "users")]);
      ok("下稽古（取引の中）109：オーナーの役で材料の解除済みの所属 2 つと users 2 行が読める（画面の名前の読みと同じ表）", Array.isArray(r) && r[0]?.n === 2 && r[0]?.u === 2, Array.isArray(r) ? JSON.stringify(r[0]) : r);
    },
    run: async (m) => {
      const mp = String(m.v.mem_p ?? ""), ms = String(m.v.mem_s ?? ""); const mode0 = await punchModeNow();
      const g = await open(scene, "owner", 1440); const p = g.p; let minP: number | null = null;
      try {
        if (mode0 !== "store") {
          await staffSummary(p); const a = await staffRowOf(p, mp), b = await staffRowOf(p, ms); minP = a.min;
          L(`  109-ア 打刻する店（punch_mode＝${mode0}）：打刻の人 ${staffRowText(a)}・印 ${a.inactive}／シフトだけの人 ${staffRowText(b)}（打刻 20:00〜25:00＝5:00 の見込み・店のスタッフの丸めと休憩（0213／0214）が当たれば変わる＝分は照らさない）`);
          ok(`109-ア ★打刻する店：在籍を解除した人（${NAME_P}）も、その月に打刻があれば表に並ぶ・名前の横に「解除」・出勤 1 日・実働が 0 でない（直す前＝並ばない）`, a.found && a.inactive && a.days === 1 && (a.min ?? 0) > 0, staffRowText(a));
          ok(`109-ア 打刻する店：打刻も確定額の行も無い解除した人（${NAME_S}・確定シフトだけ）は並ばない（109-3・109-8 は打刻しない店だけ）`, !b.found, staffRowText(b));
          L(`  109-ア 支給見込み＝${a.pay}（時給 1,500 × 5 時間＝${yen(7500)} の見込み＝推測・照らさない）`);
          await snap(p, K, "wh_109_1_punch_store_inactive_row_prod", [`${STAFF.PANEL} thead`, STAFF.ROW(mp)]);
          if (opt("--109-no-store-mode")) { L("  109：--109-no-store-mode＝109-8（打刻しない店）は撮らない"); noStray(g, K); return; }
          if (midStop()) return;
          await storePatch(W, "109 店 A1 を一時に「打刻しない店」（settings_json.punch_mode＝store）に（109-8）", { settings: { punch_mode: "store" } });
        }
        await staffSummary(p); const a2 = await staffRowOf(p, mp), b2 = await staffRowOf(p, ms);
        L(`  109-イ 打刻しない店：打刻の人 ${staffRowText(a2)}／シフトだけの人 ${staffRowText(b2)}・印 ${b2.inactive}`);
        ok(`109-イ ★打刻しない店（109-8）：解除した人（${NAME_S}）も、その月に確定シフト（今日まで・長さあり・当欠でない）があれば並ぶ・「解除」・出勤 1 日・実働 7:00（19:00–26:00）`, b2.found && b2.inactive && b2.days === 1 && b2.min === 420, staffRowText(b2));
        ok(`109-イ 打刻しない店：打刻のある解除した人（${NAME_P}）は打刻のまま（出勤 1 日・実働は打刻する店の時と同じ）`, a2.found && a2.inactive && a2.days === 1 && (minP === null ? (a2.min ?? 0) > 0 : a2.min === minP), `${staffRowText(a2)}・打刻する店の時の分 ${minP ?? "（見ていない）"}`);
        L(`  109-イ 支給見込み＝${b2.pay}（時給 1,500 × 7 時間＝${yen(10500)} の見込み＝推測・照らさない）`);
        await snap(p, K, "wh_109_2_store_mode_inactive_rows_prod", [`${STAFF.PANEL} thead`, STAFF.ROW(mp), STAFF.ROW(ms)]);
        noStray(g, K);
      } finally { await p.context().close().catch(() => undefined); }
    },
    dry: async () => {
      const g = await open(scene, "owner", 1440); const p = g.p;
      try { await staffSummary(p); L(`  下稽古 109：給与 › スタッフ の行 ${await p.locator(`${STAFF.PANEL} tbody tr`).count()}・「解除」の印 ${await p.locator("[data-staff-work-inactive]").count()}（今の本番の人）`); noStray(g, `下稽古 ${K}`); }
      finally { await p.context().close().catch(() => undefined); }
    },
    restore: async (m, step) => {
      const mems = idsOf(m, "memberships");
      if (idsOf(m, "staff_shifts").length) await step("109 材料の確定シフト（staff_shifts）", () => purge("staff_shifts", idsOf(m, "staff_shifts"), [], "store_id = $2"));
      if (idsOf(m, "staff_shift_patterns").length) await step("109 材料のシフトの型（staff_shift_patterns）", () => purge("staff_shift_patterns", idsOf(m, "staff_shift_patterns"), [], "store_id = $2"));
      if (idsOf(m, "staff_punches").length) await step("109 材料の打刻（staff_punches・番号で）", async () => `${await D("delete from public.staff_punches where id = any($1::uuid[]) and store_id = $2", [idsOf(m, "staff_punches"), A1_ID])} 行を消した`);
      if (mems.length) await step("109 材料の解除済みの所属（memberships・契約ごと）", () => purge("memberships", mems, ["staff_contracts", "staff_punches", "staff_shifts", "staff_attendance_days", "staff_labor_confirmed"], "store_id = $2"));
      if (idsOf(m, "users").length) await step("109 材料の users の行（ログインの口なし）", () => purge("users", idsOf(m, "users"), [], "org_id = (select s.org_id from public.stores s where s.id = $2)"));
    },
    left: async (m) => ({
      users: await countIds("users", idsOf(m, "users")), memberships: await countIds("memberships", idsOf(m, "memberships")), staff_contracts: await countIds("staff_contracts", idsOf(m, "memberships"), "membership_id"),
      staff_punches: await countIds("staff_punches", idsOf(m, "memberships"), "membership_id"), staff_shifts: await countIds("staff_shifts", idsOf(m, "memberships"), "staff_id"), staff_shift_patterns: await countIds("staff_shift_patterns", idsOf(m, "staff_shift_patterns")),
    }),
    audits: "0 行（画面は読みだけ・材料と店の設定の一時の切替は直の文）",
  };
  return scene;
})());

// ───────── レジの場面（155・154）の部品（walk_h1a の 155・walk_f の 154 と同じ字・同じセレクタ） ─────────
const REG = {
  FLOOR_TILE: ".nox-seatgrid.floor button.nox-seat",            // register-board.tsx（名前＝.nm・使用中＝.busy）
  VIEW: ".nox-checkview", HEAD_SEAT: ".nox-backbar .t", HEAD_TOTAL: ".nox-backbar .total", TABS: ".nox-dtabs button",
  PICK_TILE: ".nox-modal-card .nox-seatgrid button.nox-seat", PICK_H3: "移動先の卓を選択", MOVE_BTN: "席を移動", BACK: "← フロア", MODAL: ".nox-modal-card",
  SEAT_CARD: "div.nox-cardtop:has(> h3:text-is(\"席\"))",
  LINES: "table.nox-olines tbody tr",
  SEAT_INS: "insert into public.seats (id, org_id, store_id, name, kind, sort_order, is_active) values ($1, $2, $3, $4, $5, 999, true)",
  /** 開いている伝票（walk_h1a と同じ）。入店＝$7 分前（今日の営業日の頭より前には置かない） */
  CHECK_INS: `insert into public.checks (id, org_id, store_id, seat_id, status, people, nom_type, service_rate, round_unit, round_mode,
       set_min, set_fee, ext_min, ext_fee, time_per, created_by, ext_menu_snap, opened_by_membership, ext_rule_id,
       business_tax_status, price_display, tax_rounding, set_unit, ext_unit, first_visit, set_price_mode, time_end, started_at, total)
     select $1, st.org_id, st.id, $4, 'open', 1, 'free',
       case when jsonb_typeof(st.service_rate_by_seat) = 'object' then coalesce(nullif(trim(st.service_rate_by_seat ->> '卓'), '')::int, st.service_rate) else st.service_rate end,
       st.round_unit, st.round_mode, 60, 5000, 30, 3000, 'table', $5, '[]'::jsonb, $6, null,
       st.business_tax_status, st.price_display, st.tax_rounding, 'table', 'table', $9::boolean, 'base', 'extend',
       greatest((($8::date::timestamp + ($10::text || ':00')::interval) at time zone 'Asia/Tokyo') + interval '1 minute', now() - make_interval(mins => $7::int)), 0
       from public.stores st where st.id = $3 and st.org_id = $2`,
  SET_LINE: `insert into public.check_lines (id, org_id, store_id, check_id, product_id, kind, pay_group, name_snapshot, unit_price_snapshot, qty, line_total, back_snapshot, sort_order, time_auto, fee_kind, block_no, all_in)
     values ($1, $2, $3, $4, null, 'time', 'A', 'セット料金(60分)', 5000, 1, 5000, null, 1, true, 'set', 0, false)`,
  /** 手で足した延長の行（check_extension_add の形・block_no なし・time_auto false＝walk_h1a の 155 と同じ） */
  EXT_LINE: `insert into public.check_lines (id, org_id, store_id, check_id, product_id, kind, pay_group, name_snapshot, unit_price_snapshot, qty, line_total, back_snapshot, sort_order, time_auto, fee_kind)
     values ($1, $2, $3, $4, null, 'time', 'A', '延長料金(30分)', 3000, 1, 3000, null, 2, false, 'extension')`,
  TOTAL_UPD: "update public.checks c set total = public.check_group_due(c.id, 'A') where c.id = $1 and c.store_id = $2 and c.status = 'open'", // 読むだけの内部の計算（STABLE）＝walk_f・walk_h1a と同じ
  RATE: "サービス料は移動時点から移動先の率（移動前の分は今の率のまま）。",                    // lib/nox/register/seat-move.ts（serviceRateTo＝null）
  VIPL: "この卓に当たる VIP 料金のルールがあれば、VIP 料金の行がまだ無いときに 1 行足します。", // seat-move.ts（#155・#156 の後）
};
const regTile = (p: Page, name: string) => p.locator(REG.FLOOR_TILE, { has: p.locator(".nm", { hasText: exact(name) }) }).first();
const regPickTile = (p: Page, name: string) => p.locator(REG.PICK_TILE, { has: p.locator(".nm", { hasText: exact(name) }) }).first();
const regToTab = async (p: Page, label: string) => { await p.locator(REG.TABS, { hasText: label }).first().click().catch((e) => L(`  ！タブ「${label}」を押せない ${String(e).slice(0, 80)}`)); await settle(p, 800); };
/** 床の卓の札を押して伝票を開く（読みだけ）。返り＝頭の卓の名前がその席か */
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
/** 「指名・席」›「席を移動」→「移動先の卓を選択」の窓を出す（開くだけ＝書込なし） */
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
/** 確かめの窓（window.confirm）が出るのを待つ（moveSeat は await の後で confirm を呼ぶ＝押した後に少し遅れて出る）。返り＝出た文（出なければ null） */
async function regWaitDlg(g: PG, n0: number): Promise<string | null> { for (let i = 0; i < 40 && g.dlg.length <= n0; i++) await g.p.waitForTimeout(250); return g.dlg.length > n0 ? g.dlg[g.dlg.length - 1] : null; }
/** ★窓の文の写し：native の confirm は写しに写らない（開いている間はページの描画も止まる＝撮れない）。文は page.on('dialog') で控えた字（d.message()）。
 *   それを、撮る間だけ「移動先の卓を選択」の窓（出ていれば）か「席」の枠の真下に札で重ね、拡大＝その枠＋札（h1a の拡大は「窓を閉じた後の席の欄」だけで文が入っていなかった）。 */
async function regSnapDialog(p: Page, scene: string, name: string, text: string): Promise<void> {
  const anchor = (await p.locator(REG.MODAL).count()) && (await p.locator(REG.MODAL).first().isVisible().catch(() => false)) ? REG.MODAL : REG.SEAT_CARD;
  await noteAt(p, text, anchor);
  await snap(p, scene, name, [anchor, NOTE]);
  await noteOff(p);
}

// ───────── 場面 155（155・156）：延長中・初回の卓を VIP 席へ移す時の確かめの文（窓の文を読んで断る・撮り直し） ─────────
//   字は束 H-1a のまま（h1a の写し 11/30 01:33〜01:34 で 4 通りとも 1 字も違わなかった）。撮り直しの訳＝拡大が「窓を閉じた後の席の欄」で、窓の文が写っていなかった（相談役 11/30 09:40）。
//   今の拡大＝「移動先の卓を選択」の窓（出ていれば）か「席」の枠＋その真下の札（窓の文）。文は dialogs.json にも控える。
//   材料＝席 3（卓E・卓F・VIP）・開いている伝票 2（卓E＝入店 70 分前・セットの行＋手で足した延長の行／卓F＝初回の印・入店 30 分前・セットの行だけ）。窓は断る＝席の移動の関数は呼ばれない（書込 0 本）。
//   出し分けのもう片方（延長の付け方）：店 A1 の今の time_mode で 1 回 → 一時に反対にしてもう 1 回（--155-no-auto で 2 回目を撮らない）。
//   ★今日の営業日の日報が締まっていて、締め解除フローの旗が店 A1 で ON なら、レジは伝票の操作を先回りで止める＝飛ばす（日報の行は触らない）。旗が OFF なら窓は出る（押さないので関数も呼ばない）。
ALL_SCENES.push((() => {
  const K = "155";
  const SEAT_E = `${PREFIX} 155 卓E`, SEAT_F = `${PREFIX} 156 卓F`, SEAT_V = `${PREFIX} 155 VIP`;
  const T_EXT_AUTO = `VIP 席へ移動します。入店時のセット料金はそのまま、いま進んでいる延長とこの先の延長が VIP の延長料金になります。${REG.VIPL}${REG.RATE}よろしいですか？`;
  const T_EXT_MANUAL = `VIP 席へ移動します。入店時のセット料金はそのまま、最後に足した延長（VIP の延長料金のほうが高いとき）とこの先の延長が VIP の延長料金になります。${REG.VIPL}${REG.RATE}よろしいですか？`;
  const T_FV = `VIP 席へ移動します。初回料金の区分で開いた卓のため、セット料金の行は VIP のセット料金に差し替えません。延長は、この卓に当たる VIP 用の延長パターンがあるときだけ、この先の延長が VIP の延長料金になります（無いときは今の延長料金のまま）。${REG.VIPL}${REG.RATE}よろしいですか？`;
  const OLD_EXT = `VIP 席へ移動します。入店時のセット料金はそのまま、この先の延長から VIP の延長料金になります。${REG.RATE}よろしいですか？`;           // 束 H-1a の前
  const OLD_FV = `VIP 席へ移動します。セット料金の行を VIP のセット料金に差し替えます（追加ではなく置換）。${REG.RATE}よろしいですか？`;
  type St = { seat_id: string; first_visit: boolean; lines: string | null; total: number };
  const stOf = async (chk: string): Promise<St> => (await one<St>("select c.seat_id::text seat_id, coalesce(c.first_visit, false) first_visit, (select string_agg(coalesce(l.fee_kind, l.kind) || ':' || l.line_total, ',' order by l.sort_order) from public.check_lines l where l.check_id = c.id) lines, c.total from public.checks c where c.id = $1", [chk])) ?? { seat_id: "", first_visit: false, lines: null, total: -1 };
  /** 1 つの延長の付け方で、卓E（延長中）と卓F（初回）を VIP へ移そうとして、窓の文を読んで断る */
  async function pass(m: Bag, mode: string, n: string): Promise<void> {
    const [cE, cF] = idsOf(m, "checks");
    const g = await open(scene, "mgr"); const p = g.p; let dismissed = 0;
    try {
      await go(p, "/register", 3500);
      for (const [seat, chk, want, old, what] of [[SEAT_E, cE, mode === "auto" ? T_EXT_AUTO : T_EXT_MANUAL, OLD_EXT, `#155 延長中の卓（手で足した延長の行あり）・${mode === "auto" ? "自動延長の店" : "手で延長する店"}`], [SEAT_F, cF, T_FV, OLD_FV, `#156 初回料金の区分の卓（セットの中）・${mode === "auto" ? "自動延長の店" : "手で延長する店"}`]] as const) {
        const s0 = await stOf(chk);
        const opened = await regOpen(p, seat);
        const pick = opened && (await regPick(p));
        const short = seat === SEAT_E ? "e_extension" : "f_first_visit";
        if (!pick || !(await regPickTile(p, SEAT_V).count())) { ok(`155-${n} ${seat} の伝票 ›「${REG.MOVE_BTN}」で窓が出て、空席に材料の VIP 席がある`, false, `伝票 ${opened}・窓 ${String(pick)}`); await snap(p, K, `wh_155_${n}_${short}_pick_ng_prod`); if (opened) await regBack(p, SEAT_E); continue; }
        const n0 = g.dlg.length;
        await regPickTile(p, SEAT_V).click().catch((e) => L(`  ！VIP 席の札を押せない ${String(e).slice(0, 80)}`));
        const said = await regWaitDlg(g, n0); if (said !== null) dismissed++;
        await settle(p, 800);
        const s1 = await stOf(chk);
        L(`  155-${n}（${what}）：窓の文「${said ?? "（出ない）"}」／直す前の文「${old}」`);
        DIALOGS.push({ at: jst(), scene: `155-${n}`, what, said, want, same: said === want, action: "断った" }); saveDialogs();
        ok(`155-${n} ★${what}を VIP 席へ＝確かめの窓の文が束 H-1a の字と 1 字も違わない → 断った`, said === want, said === old ? `★直す前の文が出た：「${said}」` : said ?? "窓が出ない");
        ok(`155-${n} 断った後、${seat} の伝票は 1 つも変わらない（席・明細・合計）`, JSON.stringify(s1) === JSON.stringify(s0), JSON.stringify(s1));
        await regSnapDialog(p, K, `wh_155_${n}_${short}_confirm_text_prod`, `${seat}（${what}）を VIP 席へ移そうとした時の確かめの窓（ブラウザの window.confirm・写しに写らない）の文＝「${said ?? "（出ない）"}」→ 断った（何も進めていない）`);
        if ((await p.locator(REG.MODAL).count()) && (await p.locator(REG.MODAL).first().isVisible().catch(() => false))) await p.locator(REG.MODAL).getByRole("button", { name: "閉じる", exact: true }).first().click().catch(() => undefined); // 窓が残っていれば閉じる（register-board.tsx:2649）
        await regBack(p, SEAT_E);
      }
      noStray(g, `${K}-${n}（${mode}）`, { dismissed });
    } finally { await p.context().close().catch(() => undefined); }
  }
  const scene: Scene = {
    key: "155", title: "延長中・初回の卓を VIP 席へ移す時の確かめの文（#155・#156・窓を読んで断る・拡大に窓の文）", who: ["mgr"],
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
    expectBlocked: (label) => label === "rpc check_time_charge_apply" || label === "rpc check_move_seat", // 時間の反映（自動延長の店）・席の移動（窓を断るので呼ばれない見込み＝呼ばれたら止めて log に出る）
    pre: async () => {
      const t = X.today;
      L(`頭の読み（155）：今日の営業日 ${X.bizToday} の日報＝${t.report}・締め解除フローの旗＝店の行 ${t.flagStore ?? "無い"}／会社の行 ${t.flagOrg ?? "無い"}（効く値 ${t.flagOn ? "ON" : "OFF"}）`);
      if (t.report === "締め済み" && t.flagOn) return `今日の営業日（${X.bizToday}）の日報が締まっていて、締め解除フローの旗が店 A1 で ON＝レジは伝票の操作を先回りで止める（確かめの窓まで行かない）＝撮れない（日報の行は触らない）`;
      if (t.report === "締め済み" && opt("--155-skip-closed")) return `今日の営業日（${X.bizToday}）の日報が締まっている（--155-skip-closed）`;
      if (t.report === "締め済み") L("  155：今日の営業日は締まっているが旗は OFF＝レジは先回りで止めない（窓は画面の中だけで出る・押さないので関数は呼ばない）＝撮る");
      return null;
    },
    build: async (ex, m) => {
      const o = X.orgId, uid = X.mgr!.uid, mid = X.mgr!.mid;
      const sE = m.id("seats"), sF = m.id("seats"), sV = m.id("seats");
      for (const [id, nm, kind] of [[sE, SEAT_E, "卓"], [sF, SEAT_F, "卓"], [sV, SEAT_V, "VIP"]] as const) await ex(`seats に 1 行（${nm}・${kind}）`, REG.SEAT_INS, [id, o, A1_ID, nm, kind]);
      const cE = m.id("checks"), cF = m.id("checks");
      for (const [id, seat, nm, mins, fv] of [[cE, sE, SEAT_E, 70, false], [cF, sF, SEAT_F, 30, true]] as const) {
        const n = await ex(`checks に 1 行（開いている伝票・席 ${nm}・入店 ${mins} 分前・1 名・セット 60 分 ¥5,000・延長 30 分 ¥3,000${fv ? "・初回の印（first_visit）" : ""}）＝${id.slice(0, 8)}`, REG.CHECK_INS, [id, o, A1_ID, seat, uid, mid, mins, X.bizToday, fv, X.cut]);
        if (n !== 1) throw new Error(`材料の伝票（${nm}）が入らない（${n} 行）`);
        await ex(`check_lines に 1 行（セット料金(60分) ¥5,000・伝票 ${nm}）`, REG.SET_LINE, [m.id("check_lines"), o, A1_ID, id]);
        if (!fv) await ex(`check_lines に 1 行（延長料金(30分) ¥3,000・手で足した延長の形・伝票 ${nm}）`, REG.EXT_LINE, [m.id("check_lines"), o, A1_ID, id]);
        await ex(`checks.total（伝票 ${nm}）＝読むだけの内部の計算 check_group_due の値`, REG.TOTAL_UPD, [id, A1_ID]);
      }
    },
    txCheck: async (m) => {
      const [cE, cF] = idsOf(m, "checks");
      const r = await readAs<{ e: string | null; f: boolean | null }>(X.mgr!.auid, "select (select string_agg(coalesce(l.fee_kind, l.kind), ',' order by l.sort_order) from public.check_lines l where l.check_id = $1) e, (select c.first_visit from public.checks c where c.id = $2) f", [cE, cF]);
      ok("下稽古（取引の中）155：店長の役で、卓E の伝票＝セットと延長の行・卓F の伝票＝初回の印、が読める", Array.isArray(r) && r[0]?.e === "set,extension" && r[0]?.f === true, Array.isArray(r) ? JSON.stringify(r[0]) : r);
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
      await step("155 材料の席 3 つ", () => purge("seats", seats, [], "store_id = $2"));
    },
    left: async (m) => {
      const seats = idsOf(m, "seats"), checks = idsOf(m, "checks");
      return { checks: await countIds("checks", checks), checks_on_seats: await countIds("checks", seats, "seat_id"), check_lines: await countIds("check_lines", checks, "check_id"), check_seats: await countIds("check_seats", seats, "seat_id"), seats: await countIds("seats", seats) };
    },
    audits: "0 行（窓は断る＝席の移動の関数は呼ばない。店の time_mode の一時の切替は直の文＝監査を書かない）",
  };
  return scene;
})());

// ───────── 場面 154：自動延長の店で、セットの時間を過ぎた卓（延長の行がまだ無い）を VIP へ移す＝過ぎたブロックは通常の単価で残る・進行中から VIP（walk_f の 154 の撮り直し） ─────────
//   walk_f（11/29 21:xx）は「今日の営業日の日報が締まっている＝席の移動は 'day closed' で断られる」と頭の読みで飛ばした＝★誤り：関数 assert_day_open は店の reopen_flow の旗が false なら日報を見ずに通す
//   （本番の店 A1 は旗 false・旗の行 0＝開発の CC 11/30 09:33 の読み）。walk_f の 332 は同じ形を正しく読んでいた（「解除の流れの旗が無い＝止めは掛からない」）＝その判定に直した（日報の行には触らない）。
//   確かめの窓の字は束 H-1a の後の字（seat-move.ts の seatMoveConfirmTextOf：自動延長の店で延長中＝「いま進んでいる延長とこの先の延長が…」・VIP 料金の行の 1 文つき）。
//   画面から通す書込＝席の移動 1 本だけ（材料の伝票 A → 材料の VIP 席・押す間・送る形・1 回）。窓は字が 1 字も違わない時だけ進める（違えば断って止まる）。ほかの 2 つの窓（卓B＝セットの中・VIP から卓へ戻す）は読んで断る。
//   材料（walk_f の 154 と同じ）＝店 A1 を一時に自動延長（time_mode＝auto・use_vip＝true）・席 3（卓A・卓B・VIP）・料金の行 2（VIP のセット 60 分 ¥10,000・VIP の延長 30 分 ¥8,000）・開いている伝票 2（A＝入店 100 分前・B＝30 分前・セットの行だけ）。
ALL_SCENES.push((() => {
  const K = "154";
  const SEAT_A = `${PREFIX} 154 卓A`, SEAT_B = `${PREFIX} 154 卓B`, SEAT_V = `${PREFIX} 154 VIP`;
  const RULE_SET = `${PREFIX} 154 セット VIP`, RULE_EXT = `${PREFIX} 154 延長 VIP`;
  const SET_MIN = 60, SET_FEE = 5000, EXT_MIN = 30, EXT_FEE = 3000, VIP_SET = 10000, VIP_EXT = 8000;
  const MIN_A = 100, MIN_B = 30;                                                                   // 伝票 A＝入店 100 分前（#1 は済み・#2 が進行中）／伝票 B＝30 分前（セットの中）
  const T_UP_EXT = `VIP 席へ移動します。入店時のセット料金はそのまま、いま進んでいる延長とこの先の延長が VIP の延長料金になります。${REG.VIPL}${REG.RATE}よろしいですか？`; // 自動延長の店・延長中（束 H-1a の後）
  const T_UP_SET = `VIP 席へ移動します。セット料金の行を VIP のセット料金に差し替えます（追加ではなく置換）。${REG.VIPL}${REG.RATE}よろしいですか？`;                         // セットの時間の中（束 H-1a の後＝VIP 料金の行の 1 文つき）
  const T_DOWN = `卓 席へ移動します。VIP 料金の行はそのまま残ります（返金はありません）。この先の延長は 卓 席の延長料金に戻ります（自動延長で延長中なら、いま進行中の延長から）。${REG.RATE}よろしいですか？`;
  const OLD_UP_EXT = `VIP 席へ移動します。入店時のセット料金はそのまま、この先の延長から VIP の延長料金になります。${REG.RATE}よろしいですか？`;                                // 束 F の字（walk_f の T_UP_EXT）
  const MOVED = "席を移動しました。";                                                               // register-board.tsx（moveSeat の後）
  const AUTO_BOX = ".nox-inset:has(b:text-is(\"セット料金（自動）\"))";
  const WR = "154 席の移動（材料の伝票 A → 材料の VIP 席）";
  const RULE_INS = "insert into public.pricing_rules (id, org_id, store_id, fee_kind, seat_kind, amount, duration_min, priority, is_active, name, is_default_ext) values ($1, $2, $3, $4, 'VIP', $5, $6, 10, true, $7, false)"; // 列＝walk_f の 154
  const numOf = (s: string): number | null => { const d = s.replace(/[^0-9]/g, ""); return d === "" ? null : Number(d); };
  const linesNow = async (p: Page) => (await p.locator(REG.LINES).allInnerTexts().catch(() => [] as string[])).map(flat);
  const rowOf = (rows: string[], name: string) => rows.find((x) => x.includes(name)) ?? "";
  type St = { seat_id: string; set_fee: number; ext_fee: number; ext_min: number; rate: number; pre: string; ext_rule_id: string | null; total: number; set_l: string | null; ext_l: string | null; names: string | null; other: string | null; sum: number };
  const stOf = async (chk: string): Promise<St> => (await one<St>(`select c.seat_id::text seat_id, c.set_fee, c.ext_fee, c.ext_min, c.service_rate rate, coalesce(c.service_pre, '{}'::jsonb)::text pre, c.ext_rule_id::text ext_rule_id, c.total,
       (select string_agg(l.line_total::text, ',' order by l.sort_order) from public.check_lines l where l.check_id = c.id and l.fee_kind = 'set') as set_l,
       (select string_agg(coalesce(l.block_no::text, 'm') || ':' || l.line_total, ',' order by l.block_no, l.sort_order) from public.check_lines l where l.check_id = c.id and l.fee_kind = 'extension') as ext_l,
       (select string_agg(l.name_snapshot, '｜' order by l.block_no, l.sort_order) from public.check_lines l where l.check_id = c.id and l.fee_kind = 'extension') as names,
       (select string_agg(coalesce(l.fee_kind, l.kind) || ':' || l.line_total, ',' order by l.sort_order) from public.check_lines l where l.check_id = c.id and coalesce(l.fee_kind, '') not in ('set', 'extension')) as other,
       (select coalesce(sum(l.line_total), 0)::int from public.check_lines l where l.check_id = c.id) as sum
     from public.checks c where c.id = $1`, [chk])) ?? { seat_id: "", set_fee: -1, ext_fee: -1, ext_min: -1, rate: -1, pre: "{}", ext_rule_id: null, total: -1, set_l: null, ext_l: null, names: null, other: null, sum: -1 };
  const stText = (s: St) => `セットの行 ${s.set_l ?? "なし"}・延長の行 ${s.ext_l ?? "なし"}${s.other ? `・ほかの行 ${s.other}` : ""}・この先の延長の単価 ${s.ext_fee}（${s.ext_min} 分）・サービス料率 ${s.rate}%・行の計 ${yen(s.sum)}・合計 ${yen(s.total)}`;
  const rulesInWay = () => q<{ fee_kind: string; seat_kind: string | null; amount: number; priority: number; name: string | null }>(`select fee_kind, seat_kind, amount, priority, name from public.pricing_rules
     where store_id = $1 and is_active and category_id is null and rank_id is null and not (coalesce(name, '') like $2)
       and ((fee_kind in ('set', 'vip_charge') and (seat_kind is null or seat_kind = 'VIP')) or (fee_kind = 'extension' and seat_kind = 'VIP')) order by fee_kind, priority`, [A1_ID, PREFIX + "%"]);
  const said1 = (g: PG, label: string, said: string | null, want: string, action: string) => { DIALOGS.push({ at: jst(), scene: label, what: label, said, want, same: said === want, action }); saveDialogs(); };

  const scene: Scene = {
    key: "154", title: "自動延長の店で、セットの時間を過ぎた卓を VIP へ移す（過ぎたブロックは通常の単価で残る・進行中から VIP・確かめの窓の文の出し分け）", who: ["mgr"],
    needCols: {
      stores: ["time_mode", "use_vip", "service_rate", "service_rate_by_seat", "round_unit", "round_mode", "business_tax_status", "price_display", "tax_rounding"],
      seats: ["id", "org_id", "store_id", "name", "kind", "sort_order", "is_active"],
      pricing_rules: ["id", "org_id", "store_id", "fee_kind", "seat_kind", "amount", "duration_min", "priority", "is_active", "name", "is_default_ext", "category_id", "rank_id"],
      checks: ["id", "org_id", "store_id", "seat_id", "status", "people", "nom_type", "service_rate", "round_unit", "round_mode", "set_min", "set_fee", "ext_min", "ext_fee", "time_per", "created_by", "ext_menu_snap", "opened_by_membership", "ext_rule_id",
        "business_tax_status", "price_display", "tax_rounding", "set_unit", "ext_unit", "first_visit", "set_price_mode", "time_end", "started_at", "total", "service_pre"],
      check_lines: ["id", "org_id", "store_id", "check_id", "product_id", "kind", "pay_group", "name_snapshot", "unit_price_snapshot", "qty", "line_total", "back_snapshot", "sort_order", "time_auto", "fee_kind", "block_no", "all_in"],
      check_seats: ["seat_id", "check_id"], audit_logs: ["before_json", "after_json"],
    },
    needFns: ["check_move_seat", "check_time_charge_apply", "check_group_due", "assert_day_open"],
    counts: {
      seats_a1: "select count(*)::int from public.seats where store_id = $1::uuid",
      pricing_rules_a1: "select count(*)::int from public.pricing_rules where store_id = $1::uuid",
      pricing_rules_by_name: "select count(*)::int from public.pricing_rules where name like $2::text",
      check_lines_a1: "select count(*)::int from public.check_lines where store_id = $1::uuid",
      open_checks_a1: "select count(*)::int from public.checks where store_id = $1::uuid and status = 'open'",
    },
    readRpc: READ_REGISTER,
    writeRules: [{ name: WR, rpc: "check_move_seat", note: "register-board.tsx の moveSeat・材料の伝票 A を材料の VIP 席へ・押す間に 1 回",
      when: (b, g) => !!b && typeof g.bag.chk === "string" && b.p_check_id === g.bag.chk && b.p_to_seat_id === g.bag.to && Object.keys(b).length === 2 }],
    writeList: ["レジの席の移動 rpc check_move_seat（材料の伝票 A → 材料の VIP 席・1 回。中で時間の反映 check_time_charge_apply が動く）"],
    pre: async () => {
      const t = (await one<{ in_day: boolean; time_mode: string; use_vip: boolean }>(`select (now() - make_interval(mins => $3::int)) >= (($2::date::timestamp + ($4::text || ':00')::interval) at time zone 'Asia/Tokyo') in_day,
          (select s.time_mode from public.stores s where s.id = $1) time_mode, (select s.use_vip from public.stores s where s.id = $1) use_vip`, [A1_ID, X.bizToday, MIN_A + 2, X.cut]))!;
      const d = X.today;
      L(`頭の読み（154）：店 A1 の time_mode＝${t.time_mode}・use_vip＝${t.use_vip}／今日の営業日 ${X.bizToday} の頭から ${MIN_A + 2} 分たっている＝${t.in_day}／今日の営業日の日報＝${d.report}・締め解除フローの旗＝店の行 ${d.flagStore ?? "無い"}／会社の行 ${d.flagOrg ?? "無い"}（効く値 ${d.flagOn ? "ON" : "OFF"}）`);
      if (!t.in_day) return `今日の営業日（${X.bizToday}・切替 ${X.cut}）の頭から ${MIN_A + 2} 分たっていない＝材料の伝票の入店（${MIN_A} 分前）が前の営業日に入る`;
      // ★walk_f の誤りの直し（相談役 11/30 09:40）：assert_day_open は旗 reopen_flow が false なら日報を見ずに通す＝「締まっている」だけでは止まらない（walk_f の 332 と同じ判定）
      if (d.report === "締め済み" && d.flagOn) return `店 A1 は今日の営業日（${X.bizToday}）を締めてあり、締め解除フローの旗が ON＝席の移動は 'day closed' で断られる（日報の行は触らない）`;
      if (d.report === "締め済み") L(`  頭の読み 154：今日の営業日（${X.bizToday}）の日報は締めてあるが、解除の流れの旗（reopen_flow）が無い／OFF＝止めは掛からない（assert_day_open は旗が false なら日報を見ない）＝撮る`);
      const fn = await one<{ ok: boolean | null }>("select bool_or(prosrc like '%assert_day_open%') ok from pg_proc where pronamespace = 'public'::regnamespace and proname = 'check_move_seat'");
      L(`  頭の読み 154：check_move_seat の本文に assert_day_open の呼び出し＝${fn?.ok === true ? "在る（旗が ON の店だけ止まる）" : fn?.ok === false ? "無い" : "読めない"}`);
      const rw = await rulesInWay();
      if (rw.length) return `店 A1 に、VIP 席に当たる有効な料金の行がもうある（${rw.map((r) => `${r.fee_kind}・${r.seat_kind ?? "席種なし"}・${yen(r.amount)}・優先 ${r.priority}・${r.name ?? "名前なし"}`).join("／")}）＝材料の VIP の行が当たるか分からない・額が変わる`;
      return null;
    },
    build: async (ex, m) => {
      const st = (await one<{ time_mode: string; use_vip: boolean; sr: number; sbs: string | null }>("select time_mode, use_vip, service_rate sr, service_rate_by_seat::text sbs from public.stores where id = $1 and org_id = $2", [A1_ID, X.orgId]))!;
      L(`  154 店 A1 の今の値（変える前）：time_mode＝${st.time_mode}・use_vip＝${st.use_vip}／読むだけ＝サービス料率 ${st.sr}%・席種ごとの率 ${st.sbs ?? "なし"}`);
      await storePatch(ex, "場面 154＝自動延長の店（VIP 席を出す店）にする", { cols: st.use_vip ? { time_mode: "auto" } : { time_mode: "auto", use_vip: true } });
      const o = X.orgId, uid = X.mgr!.uid, mid = X.mgr!.mid;
      const sA = m.id("seats"), sB = m.id("seats"), sV = m.id("seats");
      for (const [id, nm, kind] of [[sA, SEAT_A, "卓"], [sB, SEAT_B, "卓"], [sV, SEAT_V, "VIP"]] as const) await ex(`seats に 1 行（${nm}・${kind}）`, REG.SEAT_INS, [id, o, A1_ID, nm, kind]);
      const rS = m.id("pricing_rules"), rE = m.id("pricing_rules");
      await ex(`pricing_rules に 1 行（${RULE_SET}・VIP のセット ${SET_MIN} 分 ${yen(VIP_SET)}）`, RULE_INS, [rS, o, A1_ID, "set", VIP_SET, SET_MIN, RULE_SET]);
      await ex(`pricing_rules に 1 行（${RULE_EXT}・VIP の延長 ${EXT_MIN} 分 ${yen(VIP_EXT)}）`, RULE_INS, [rE, o, A1_ID, "extension", VIP_EXT, EXT_MIN, RULE_EXT]);
      const cA = m.id("checks"), cB = m.id("checks");
      for (const [id, seat, nm, mins] of [[cA, sA, SEAT_A, MIN_A], [cB, sB, SEAT_B, MIN_B]] as const) {
        const n = await ex(`checks に 1 行（開いている伝票・席 ${nm}・入店 ${mins} 分前・1 名・セット ${SET_MIN} 分 ${yen(SET_FEE)}・延長 ${EXT_MIN} 分 ${yen(EXT_FEE)}・卓ごと）＝${id.slice(0, 8)}`, REG.CHECK_INS, [id, o, A1_ID, seat, uid, mid, mins, X.bizToday, false, X.cut]);
        if (n !== 1) throw new Error(`材料の伝票（${nm}）が入らない（${n} 行）＝店 A1 の行が読めていない`);
        await ex(`check_lines に 1 行（セット料金(${SET_MIN}分) ${yen(SET_FEE)}・開卓の時の行と同じ形・伝票 ${nm}）`, REG.SET_LINE, [m.id("check_lines"), o, A1_ID, id]);
        await ex(`checks.total（伝票 ${nm}）＝読むだけの内部の計算 check_group_due の値（開卓の時と同じ額）`, REG.TOTAL_UPD, [id, A1_ID]);
      }
    },
    txCheck: async (m) => {
      const [sA, , sV] = idsOf(m, "seats"); const [cA, cB] = idsOf(m, "checks"); const rE = idsOf(m, "pricing_rules")[1];
      const a0 = await stOf(cA), b0 = await stOf(cB);
      ok("下稽古（取引の中）154：材料の伝票 A・B＝セットの行 ¥5,000 の 1 行・延長の行なし・合計が入っている・店は自動延長", a0.seat_id === sA && a0.set_l === String(SET_FEE) && a0.ext_l === null && a0.total > 0 && b0.set_l === String(SET_FEE) && b0.ext_l === null && b0.total === a0.total
        && (await one<{ t: string }>("select time_mode t from public.stores where id = $1", [A1_ID]))?.t === "auto", `A＝${stText(a0)}／B＝${stText(b0)}`);
      await asRole("mgr");
      const mv = await q("select public.check_move_seat($1::uuid, $2::uuid)", [cA, sV]).then(() => "").catch((e) => String((e as Error).message));
      await resetRole();
      const a1 = await stOf(cA);
      ok("下稽古（取引の中）154：★店長の役で check_move_seat（伝票 A＝100 分・反映なし → VIP）が通る（'day closed' で断られない）＝セットの行 ¥5,000 のまま・#1 ¥3,000・#2 ¥8,000・この先の延長 ¥8,000・席＝VIP", mv === "" && a1.seat_id === sV && a1.set_l === String(SET_FEE) && a1.set_fee === SET_FEE && a1.ext_l === `1:${EXT_FEE},2:${VIP_EXT}` && a1.ext_fee === VIP_EXT && a1.ext_min === EXT_MIN && a1.ext_rule_id === rE,
        `${mv ? `★断られた：${mv.slice(0, 160)}／` : ""}前＝${stText(a0)}／後＝${stText(a1)}（${a1.names ?? ""}）`);
      const au = await q<{ action: string; n: number }>("select a.action, count(*)::int n from public.audit_logs a where a.org_id = $1 and (a.target = 'checks:' || $2 or a.before_json ->> 'check_id' = $2 or a.after_json ->> 'check_id' = $2) group by 1 order by 1", [X.orgId, cA]);
      L(`  下稽古（取引の中）154：監査（ROLLBACK で消える）＝${auditText(au)}（見込み＝check_move_seat 1・check_time_charge_apply 1・check_move_seat_ext_line 1・check_move_seat_pricing 1）`);
    },
    run: async (m) => {
      const [sA, sB, sV] = idsOf(m, "seats"); const [cA, cB] = idsOf(m, "checks"); const rE = idsOf(m, "pricing_rules")[1];
      const t1 = (await one<{ t: string }>("select now()::text t"))!.t;
      const g = await open(scene, "mgr"); const p = g.p; g.bag.chk = cA; g.bag.to = sV;
      const bail = async (name: string, el?: string) => { g.dlgArm = null; g.armed.delete(WR); await snap(p, K, name, el); noStray(g, K, { writes: g.wrote.length, dismissed: g.dlg.length - g.dlgAccepted }); };
      try {
        // ── ア レジを開く：床に材料の卓 3 つ ──
        await go(p, "/register", 3500);
        const tA = regTile(p, SEAT_A), tB = regTile(p, SEAT_B), tV = regTile(p, SEAT_V);
        await tA.waitFor({ state: "visible", timeout: 30000 }).catch(() => undefined);
        const cls = async (t: ReturnType<typeof regTile>) => ((await t.count()) ? (await t.getAttribute("class").catch(() => "")) ?? "" : "（無い）");
        const tx = async (t: ReturnType<typeof regTile>) => ((await t.count()) ? flat(await t.innerText().catch(() => "")) : "");
        const [clA, clB, clV, txA, txB, txV] = [await cls(tA), await cls(tB), await cls(tV), await tx(tA), await tx(tB), await tx(tV)];
        const mode = (await one<{ t: string }>("select time_mode t from public.stores where id = $1", [A1_ID]))?.t;
        ok("154-ア レジ（/register）が開き、床に材料の卓 3 つが出る（卓A・卓B＝使用中／VIP＝空席）・店は自動延長（DB）", pathOf(p).startsWith("/register") && clA.includes("busy") && clB.includes("busy") && !clV.includes("busy") && clV !== "（無い）" && mode === "auto",
          `${pathOf(p)}・time_mode＝${String(mode)}・卓A「${txA}」・卓B「${txB}」・VIP「${txV}」`);
        if (!pathOf(p).startsWith("/register") || !clA.includes("busy") || !clB.includes("busy") || clV === "（無い）" || clV.includes("busy")) { await bail("wh_154_0_not_opened_prod"); return; }
        ok("154-ア 卓A の札＝セットの時間を過ぎている（「延長 n 回目」）・卓B の札＝セットの中（「あと n 分で延長」）", /延長 \d+ 回目/.test(txA) && /あと \d+ 分で延長/.test(txB), `卓A「${txA}」・卓B「${txB}」`);
        await snap(p, K, "wh_154_1_floor_prod", ".nox-seatgrid.floor");

        // ── イ 出し分けのもう片方：セットの時間の中の卓（卓B）を VIP へ → 文を読んで断る（書込なし） ──
        const b0 = await stOf(cB);
        const openedB = await regOpen(p, SEAT_B);
        const pickB = openedB && (await regPick(p));
        ok("154-イ 卓B（入店 30 分・セットの中）の伝票 ›「指名・席」›「席を移動」で窓が出て、空席に材料の VIP 席がある", !!pickB && (await regPickTile(p, SEAT_V).count()) === 1, `伝票 ${openedB}・窓 ${String(pickB)}・空席の札 ${await p.locator(REG.PICK_TILE).count()} 個`);
        if (!pickB || !(await regPickTile(p, SEAT_V).count())) { await bail("wh_154_2_pick_ng_prod"); return; }
        { const n0 = g.dlg.length;
          await regPickTile(p, SEAT_V).click().catch((e) => L(`  ！VIP 席の札を押せない ${String(e).slice(0, 80)}`));
          const said = await regWaitDlg(g, n0); await settle(p, 800);
          said1(g, "154-イ 卓B（セットの中）→ VIP", said, T_UP_SET, "断った");
          ok("154-イ セットの時間の中の卓を VIP へ＝確かめの窓の文が「セット料金の行を VIP のセット料金に差し替えます（追加ではなく置換）。」＋VIP 料金の行の 1 文の形（束 H-1a の後）→ 断った", said === T_UP_SET && g.dlgAccepted === 0, said ?? "窓が出ない");
          const b1 = await stOf(cB);
          ok("154-イ 断った後、卓B の伝票は 1 つも変わらない（席・料金・明細・合計）", JSON.stringify(b1) === JSON.stringify(b0) && b1.seat_id === sB, stText(b1));
          await regSnapDialog(p, K, "wh_154_2_in_set_confirm_text_prod", `卓B（セットの時間の中）を VIP 席へ移そうとした時の確かめの窓（ブラウザの window.confirm・写しに写らない）の文＝「${said ?? "（出ない）"}」→ 断った（何も進めていない）`); }
        if ((await p.locator(REG.MODAL).count()) && (await p.locator(REG.MODAL).first().isVisible().catch(() => false))) await p.locator(REG.MODAL).getByRole("button", { name: "閉じる", exact: true }).first().click().catch(() => undefined);
        await regBack(p, SEAT_A);

        // ── ウ 本題：セットの時間を過ぎた卓（卓A・延長の行はまだ無い）を VIP へ ──
        const openedA = await regOpen(p, SEAT_A);
        if (!openedA) { ok("154-ウ 卓A の伝票が開く", false, `${pathOf(p)}・頭の卓＝${await txtOf(p, REG.HEAD_SEAT)}`); await bail("wh_154_3_not_opened_prod"); return; }
        await regToTab(p, "注文");
        const rows0 = await linesNow(p); const total0 = numOf((await txtOf(p, REG.HEAD_TOTAL)).replace("合計", "")); const a0 = await stOf(cA);
        ok("154-ウ 移す前（入店 100 分・会計のタブは開いていない）：明細は セット料金(60分) ¥5,000 の 1 行だけ・延長の行はまだ無い（画面も DB も）",
          rows0.filter((x) => x.includes("延長料金")).length === 0 && rowOf(rows0, `セット料金(${SET_MIN}分)`).includes(`${yen(SET_FEE)} × 1`) && a0.set_l === String(SET_FEE) && a0.ext_l === null && a0.seat_id === sA && a0.ext_fee === EXT_FEE,
          `画面の明細 ${rows0.length} 行＝${rows0.join("｜")}／DB＝${stText(a0)}`);
        ok("154-ウ 移す前の「合計」＝DB の checks.total", total0 !== null && total0 === a0.total, `画面 ${String(total0)}・DB ${a0.total}`);
        await snap(p, K, "wh_154_3_before_prod", "table.nox-olines");
        if (midStop()) throw new Error("止める印が出た＝席の移動を押す前に止めた");
        const pickA = await regPick(p);
        ok("154-ウ 卓A の伝票 ›「指名・席」›「席を移動」で窓が出て、空席に材料の VIP 席がある", pickA && (await regPickTile(p, SEAT_V).count()) === 1, `窓 ${pickA}・空席の札 ${await p.locator(REG.PICK_TILE).count()} 個`);
        if (!pickA || !(await regPickTile(p, SEAT_V).count())) { await bail("wh_154_4_pick_ng_prod"); return; }
        await snap(p, K, "wh_154_4_pick_prod", REG.MODAL);
        const n0 = g.dlg.length, acc0 = g.dlgAccepted;
        g.dlgArm = T_UP_EXT; g.armed.add(WR);   // ★文が束 H-1a の後の形（自動延長の店の延長中の文）と 1 字も違わない時だけ進める。前の形（束 F の字・セットの差し替え）なら断って止まる
        const resp = p.waitForResponse((r) => r.url().includes("/rest/v1/rpc/check_move_seat") && r.request().method() === "POST", { timeout: 30000 }).then((r) => r.status()).catch(() => -1);
        await regPickTile(p, SEAT_V).click().catch((e) => L(`  ！VIP 席の札を押せない ${String(e).slice(0, 80)}`));
        const said = await regWaitDlg(g, n0);
        const accepted = g.dlgAccepted === acc0 + 1;
        said1(g, "154-ウ 卓A（セットを過ぎた・延長の行なし）→ VIP", said, T_UP_EXT, accepted ? "進めた" : "断った");
        ok("154-ウ ★セットの時間を過ぎた卓（延長の行はまだ無い・自動延長の店）を VIP へ＝確かめの窓の文が「入店時のセット料金はそのまま、いま進んでいる延長とこの先の延長が VIP の延長料金になります。」＋VIP 料金の行の 1 文（束 H-1a の後の形）→ 進めた", said === T_UP_EXT && accepted,
          said === T_UP_SET ? `★セットの差し替えの文が出た＝進めていない：「${said}」` : said === OLD_UP_EXT ? `★束 F の字が出た＝進めていない：「${said}」` : said ?? "窓が出ない");
        if (!accepted) { g.dlgArm = null; g.armed.delete(WR); await settle(p, 800); await regSnapDialog(p, K, "wh_154_5_not_new_text_prod", `卓A（セットの時間を過ぎた卓）を VIP 席へ移そうとした時の確かめの窓（window.confirm）の文＝「${said ?? "（出ない）"}」→ 断った（束 H-1a の後の字でない＝進めていない）`); noStray(g, K, { writes: g.wrote.length, dismissed: g.dlg.length - g.dlgAccepted }); return; }
        const status = await resp;
        await p.getByText(MOVED).first().waitFor({ state: "visible", timeout: 20000 }).catch(() => undefined);
        await settle(p, 1500);
        const moved = (await p.getByText(MOVED).count()) > 0;
        ok(`154-ウ 進めた＝check_move_seat が 1 回通る（応答 2xx・'day closed' で断られない）・「${MOVED}」が出る・頭の卓の名前が VIP 席になる`, status >= 200 && status < 300 && moved && (await txtOf(p, REG.HEAD_SEAT)) === SEAT_V, `応答 ${status}・文 ${moved}・頭の卓「${await txtOf(p, REG.HEAD_SEAT)}」`);
        await regSnapDialog(p, K, "wh_154_5_moved_confirm_text_prod", `卓A（セットの時間を過ぎた卓・延長の行はまだ無い）を VIP 席へ移した時の確かめの窓（window.confirm・写しに写らない）の文＝「${said ?? ""}」→ 進めた（1 回）`);

        // ── エ 移した後：DB と画面の明細・請求 ──
        const a1 = await stOf(cA);
        ok("154-エ ★DB：セットの行は ¥5,000 のまま（VIP の ¥10,000 に差し替わらない）・過ぎた延長 #1 は通常の ¥3,000・進行中の #2 から VIP の ¥8,000・この先の延長の単価 ¥8,000・席＝VIP",
          a1.seat_id === sV && a1.set_l === String(SET_FEE) && a1.set_fee === SET_FEE && a1.ext_l === `1:${EXT_FEE},2:${VIP_EXT}` && a1.ext_fee === VIP_EXT && a1.ext_min === EXT_MIN && a1.ext_rule_id === rE,
          `${stText(a1)}（${a1.names ?? ""}）／直す前の形なら セットの行 ${VIP_SET}・延長の行なし（後の反映で 1:${VIP_EXT},2:${VIP_EXT}）`);
        ok("154-エ 行の名前：#1＝「延長料金(30分) #1」のまま・#2＝「延長料金(30分) #2（VIP）」／ほかの行は増えていない・行の計 ¥16,000（直す前の形なら ¥26,000）", a1.names === `延長料金(${EXT_MIN}分) #1｜延長料金(${EXT_MIN}分) #2（VIP）` && a1.other === null && a1.sum === SET_FEE + EXT_FEE + VIP_EXT, `${a1.names ?? ""}・ほか ${a1.other ?? "なし"}・行の計 ${a1.sum}`);
        const due = (await one<{ d: number }>("select public.check_group_due($1::uuid, 'A') d", [cA]))?.d;   // 読むだけ（STABLE）
        const au = await q<{ action: string; n: number }>("select a.action, count(*)::int n from public.audit_logs a where a.org_id = $1 and a.at >= $2::timestamptz and (a.target = 'checks:' || $3 or a.before_json ->> 'check_id' = $3 or a.after_json ->> 'check_id' = $3) group by 1 order by 1", [X.orgId, t1, cA]);
        const auN = (k: string) => au.find((x) => x.action === k)?.n ?? 0;
        ok("154-エ 監査（残る物）：席の移動 1・中の時間の反映 1・延長の行の直し 1・料金 1・セットの行の差し替え 0", auN("check_move_seat") === 1 && auN("check_time_charge_apply") === 1 && auN("check_move_seat_ext_line") === 1 && auN("check_move_seat_pricing") === 1 && auN("check_move_seat_set_line") === 0, auditText(au));
        await regToTab(p, "注文");
        const rows1 = await linesNow(p); const total1 = numOf((await txtOf(p, REG.HEAD_TOTAL)).replace("合計", ""));
        ok("154-エ ★画面の明細（注文のタブ）：セット料金(60分) ¥5,000／延長料金(30分) #1 ¥3,000／延長料金(30分) #2（VIP） ¥8,000",
          rowOf(rows1, `セット料金(${SET_MIN}分)`).includes(`${yen(SET_FEE)} × 1`) && rowOf(rows1, `延長料金(${EXT_MIN}分) #1`).includes(`${yen(EXT_FEE)} × 1`) && rowOf(rows1, `延長料金(${EXT_MIN}分) #2（VIP）`).includes(`${yen(VIP_EXT)} × 1`) && rows1.filter((x) => x.includes("延長料金")).length === 2,
          `画面の明細 ${rows1.length} 行＝${rows1.join("｜")}`);
        ok("154-エ 移した後の「合計」＝DB の checks.total＝読むだけの計算（check_group_due）の値・移す前より大きい", total1 !== null && total1 === a1.total && due === a1.total && a1.total > a0.total, `画面 ${String(total1)}・DB ${a1.total}・計算 ${String(due)}・移す前 ${a0.total}`);
        L(`  ★154 明細（前 → 後）：セットの行 ${a0.set_l ?? "なし"} → ${a1.set_l ?? "なし"}／延長の行 ${a0.ext_l ?? "なし"} → ${a1.ext_l ?? "なし"}／この先の延長の単価 ${yen(a0.ext_fee)} → ${yen(a1.ext_fee)}／サービス料率 ${a0.rate}% → ${a1.rate}%／合計 ${yen(a0.total)} → ${yen(a1.total)}`);
        L(`  154 自動の内訳の枠（画面）：${(await p.locator(AUTO_BOX).count()) ? await txtOf(p, AUTO_BOX) : "（出ていない）"}`);
        await snap(p, K, "wh_154_6_after_lines_prod", "table.nox-olines");

        // ── オ 出し分けの 3 つ目：VIP から通常の席へ → 文を読んで断る（書込なし） ──
        const pickD = await regPick(p);
        ok("154-オ 移した後の伝票（VIP 席）›「席を移動」の窓の空席に、空いた卓A がある", pickD && (await regPickTile(p, SEAT_A).count()) === 1, `窓 ${pickD}・空席の札 ${await p.locator(REG.PICK_TILE).count()} 個`);
        if (pickD && (await regPickTile(p, SEAT_A).count())) {
          const n2 = g.dlg.length, acc2 = g.dlgAccepted;
          await regPickTile(p, SEAT_A).click().catch((e) => L(`  ！卓A の札を押せない ${String(e).slice(0, 80)}`));
          const saidD = await regWaitDlg(g, n2); await settle(p, 800);
          said1(g, "154-オ VIP → 卓A", saidD, T_DOWN, "断った");
          const a2 = await stOf(cA);
          ok("154-オ VIP 席から通常の席へ＝確かめの窓の文は「VIP 料金の行はそのまま残ります（返金はありません）…（自動延長で延長中なら、いま進行中の延長から）」の形 → 断った・伝票は変わらない", saidD === T_DOWN && g.dlgAccepted === acc2 && JSON.stringify(a2) === JSON.stringify(a1), saidD ?? "窓が出ない");
          await regSnapDialog(p, K, "wh_154_7_down_confirm_text_prod", `VIP 席へ移した後の伝票を卓A へ戻そうとした時の確かめの窓（window.confirm・写しに写らない）の文＝「${saidD ?? "（出ない）"}」→ 断った（何も進めていない）`);
        }
        noStray(g, K, { writes: 1, dismissed: 2 });
        ok("154 通した書込＝席の移動 1 回だけ（材料の伝票 A → 材料の VIP 席）・進めた窓 1 回", g.wrote.length === 1 && g.wrote[0] === WR && g.dlgAccepted === 1, g.wrote.join("・"));
      } finally { await p.context().close().catch(() => undefined); }
    },
    dry: async () => {
      const g = await open(scene, "mgr"); const p = g.p;
      try {
        await go(p, "/register", 3500);
        const tiles = await p.locator(REG.FLOOR_TILE).count();
        ok("下稽古 154：レジ（/register・店長）が開き、床の卓の札が在る", pathOf(p).startsWith("/register") && tiles > 0, `${pathOf(p)}・札 ${tiles} 個`);
        noStray(g, `下稽古 ${K}`);
      } finally { await p.context().close().catch(() => undefined); }
    },
    restore: async (m, step) => {
      const seats = idsOf(m, "seats");
      await step("154 材料の伝票（と、材料の席の上の伝票）・明細の行（開卓の行と、席の移動が作った延長の行）", async () => {
        const on = seats.length ? (await q<{ id: string }>("select c.id::text id from public.checks c where c.store_id = $1 and (c.seat_id = any($2::uuid[]) or c.id in (select cs.check_id from public.check_seats cs where cs.seat_id = any($2::uuid[])))", [A1_ID, seats])).map((r) => r.id) : [];
        return purge("checks", uniq([...idsOf(m, "checks"), ...on]), ["check_lines"], "store_id = $2");
      });
      await step("154 材料の料金の行（VIP のセット・VIP の延長）", () => purge("pricing_rules", idsOf(m, "pricing_rules"), [], "store_id = $2"));
      await step("154 材料の席 3 つ", () => purge("seats", seats, [], "store_id = $2"));
    },
    left: async (m) => {
      const seats = idsOf(m, "seats"), checks = idsOf(m, "checks");
      return {
        checks: await countIds("checks", checks), checks_on_seats: await countIds("checks", seats, "seat_id"), check_lines: await countIds("check_lines", checks, "check_id"),
        check_seats: await countIds("check_seats", seats, "seat_id"), pricing_rules: await countIds("pricing_rules", idsOf(m, "pricing_rules")), seats: await countIds("seats", seats),
      };
    },
    audits: "check_move_seat 1・check_time_charge_apply 1（席の移動の中の時間の反映）・check_move_seat_ext_line 1・check_move_seat_pricing 1＝4 行（店長がその日 出勤中でなければ off_duty_exempt が 2 行足されて 6 行）",
    auditAllow: ["check_move_seat", "check_time_charge_apply", "check_move_seat_ext_line", "check_move_seat_pricing", "off_duty_exempt"],
  };
  return scene;
})());

// ═════════════════════════════ 場面の並び（walk_h1a.mts と同じ） ═════════════════════════════
const SCENES: Scene[] = SCENE_KEYS.map((k) => ALL_SCENES.find((s) => s.key === k)).filter((s): s is Scene => !!s);
{
  const known = new Set(SCENES.flatMap((s) => Object.keys(s.flags ?? {})));
  const bad = args.filter((a) => new RegExp(`^--(${KEY_RE})-`).test(a) && !known.has(a));
  if (bad.length) { console.error(`知らない場面の旗：${bad.join(" ")}（使える物＝${[...known].join(" ") || "なし"}）`); await c.end().catch(() => undefined); unmark(); process.exit(2); }
  const missing = [...(ONLY ?? [])].filter((k) => !SCENES.some((s) => s.key === k));
  if (missing.length) { console.error(`まだ書いていない場面：${missing.join("・")}`); await c.end().catch(() => undefined); unmark(); process.exit(2); }
}
const sceneOn = (s: Scene) => wants(s.key);
const RAN = new Set<SceneKey>(); // この回に画面を開いた場面（監査の見込みを決める）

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
  reservations_a1_all: "select count(*)::int from public.reservations where store_id = $1::uuid",
  staff_shifts_a1_all: "select count(*)::int from public.staff_shifts where store_id = $1::uuid",
  staff_punches_a1_all: "select count(*)::int from public.staff_punches where store_id = $1::uuid",
  memberships_a1_all: "select count(*)::int from public.memberships where store_id = $1::uuid",
  lp_inquiries_test: "select count(*)::int from public.lp_inquiries where name like '【検査】NOX 相談役%'",
  casts_by_name: "select count(*)::int from public.casts where name like $2::text",
  seats_by_name: "select count(*)::int from public.seats where name like $2::text",
  users_by_name: "select count(*)::int from public.users where name like $2::text",
  reservations_by_name: "select count(*)::int from public.reservations where guest_name like $2::text",
  staff_shift_patterns_by_name: "select count(*)::int from public.staff_shift_patterns where name like $2::text",
  pricing_rules_by_name: "select count(*)::int from public.pricing_rules where name like $2::text",
};
const ALL_COUNTS: Record<string, string> = { ...BASE_COUNTS, ...Object.fromEntries(SCENES.flatMap((s) => Object.entries(s.counts).map(([k, v]) => [`${s.key}_${k}`, v]))) };
async function snapshot(): Promise<Snap> {
  const keys = Object.keys(ALL_COUNTS);
  const r = await one<{ j: Snap }>(`select jsonb_build_object(
    'store', (select jsonb_build_object('name', s.name, 'settings_md5', md5(coalesce(s.settings_json, '{}'::jsonb)::text)) from public.stores s where s.id = $1::uuid),
    'counts', ${Array.from({ length: Math.ceil(keys.length / 40) }, (_, i) => keys.slice(i * 40, i * 40 + 40)).map((ks) => `jsonb_build_object(${ks.map((k) => `'${k}', (${ALL_COUNTS[k]})`).join(",\n      ")})`).join(" || ")}) j`, [A1_ID, PREFIX + "%"]); // jsonb_build_object は引数 100 まで＝40 個ずつに割って || でつなぐ
  return r!.j;
}
/** 直の文が使う列と関数が、本番に在るか。無ければ材料を作る前に止まる */
async function colsCheck(): Promise<boolean> {
  const need: Record<string, Set<string>> = {}; const fnsNeed = new Set<string>(["biz_date_of", "period_bounds"]);
  const add = (t: string, cols: string[]) => { const s = (need[t] ??= new Set<string>()); for (const x of cols) s.add(x); };
  add("stores", ["id", "org_id", "name", "settings_json", "time_mode"]); add("audit_logs", ["id", "org_id", "store_id", "actor_user_id", "action", "target", "at"]); add("daily_reports", ["store_id", "biz_date", "reopened_at", "reclosed_at"]); add("feature_flags", ["org_id", "store_id", "key", "enabled"]);
  add("advances", ["store_id"]); add("reservations", ["store_id", "guest_name"]); add("staff_shifts", ["store_id"]); add("staff_punches", ["store_id"]); add("memberships", ["store_id"]); add("lp_inquiries", ["name"]); add("users", ["name"]); add("staff_shift_patterns", ["name"]); add("pricing_rules", ["name"]);
  for (const s of SCENES) { if (!sceneOn(s)) continue; for (const [t, cols] of Object.entries(s.needCols)) add(t, cols); for (const f of s.needFns) fnsNeed.add(f); }
  const rows = await q<{ t: string; col: string }>("select table_name::text t, column_name::text col from information_schema.columns where table_schema = 'public' and table_name = any($1::text[])", [Object.keys(need)]);
  const have = new Set(rows.map((r) => `${r.t}.${r.col}`));
  const miss = Object.entries(need).flatMap(([t, cols]) => [...cols].filter((x) => !have.has(`${t}.${x}`)).map((x) => `${t}.${x}`));
  const fns = await q<{ n: string }>("select proname::text n from pg_proc where pronamespace = 'public'::regnamespace and proname = any($1::text[])", [[...fnsNeed]]);
  const fnMiss = [...fnsNeed].filter((n) => !fns.some((f) => f.n === n));
  ok(`頭の読み：直の文が使う列が本番の表に在る（${Object.keys(need).length} 表・view を含む）・使う関数 ${fnsNeed.size} 本が在る`, miss.length === 0 && fnMiss.length === 0, [...miss, ...fnMiss.map((n) => `関数 ${n}`)].join("・"));
  return miss.length === 0 && fnMiss.length === 0;
}
/** 残ってよい監査の操作（この回に画面を開いた場面か、材料を作った場面の auditAllow の和） */
const auditAllowed = () => new Set(SCENES.filter((s) => RAN.has(s.key) || !!made.scenes[s.key]).flatMap((s) => s.auditAllow ?? []));

// ───────── 戻す（walk_h1a.mts と同じ。★取引を開くのは読み（readAs）と下稽古だけ＝どちらも ROLLBACK） ─────────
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
  L("==== 戻し（足した行を消す・変えた値を戻す）。★監査の行（audit_logs）は消さない決まり＝残る（この台本の見込みは 154 の 4〜6 行だけ） ====");
  const { done, errs } = await backAll();
  const after = await snapshot();
  const same = before ? JSON.stringify(after) === JSON.stringify(before.snap) : false;
  const differs = before ? [...(after.store.settings_md5 !== before.snap.store.settings_md5 ? ["設定の md5"] : []), ...Object.keys(after.counts).filter((k) => after.counts[k] !== before!.snap.counts[k]).map((k) => `${k} ${String(before!.snap.counts[k])} → ${after.counts[k]}`)] : ["（控えが無い）"];
  const left = await leftAll();
  const aud = await auditSince();
  const allow = auditAllowed(); const extra = aud.filter((a) => !allow.has(a.action));
  const leftZero = Object.values(left).every((v) => v === 0);
  fs.writeFileSync(F_RESTORE, JSON.stringify({ at: jst(), same_as_before: same, differs, restored: done, could_not_restore: errs, left, after, audits_left_since_t0: aud, audits_allowed: [...allow],
    not_restored_by_design: "監査の行（audit_logs）は消さない決まり＝この回に増えた分が NOX-VERIFY-A に残る（audits_left_since_t0・見込みは 154 の席の移動の 4 行＋店長が出勤中でなければ off_duty_exempt 2 行＝ほかの検査が並んで流れていなければ）" }, null, 2) + "\n");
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
        ok(`下稽古（取引の中）${s.key}：材料の文が全部通る`, true, Object.entries(m.ids).map(([t, a]) => `${t} ${a.length}`).join("・"));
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
  L(`==== 本番の画面（${BASE}）の写し・束 H-1b 11/30（場面 ${SCENES.filter(sceneOn).map((s) => s.key).join("・")}${DRY ? "・--dry＝下稽古（本番に commit しない）" : ""}${BASELINE_ANY ? "・--baseline-any" : ""}${args.filter((a) => new RegExp(`^--(${KEY_RE})-`).test(a)).map((a) => "・" + a).join("")}）・控えと写し＝${OUT} ====`);
  L(`通す書込の名簿（ここに無い POST・PATCH・DELETE・PUT は全部止める）：${SCENES.filter(sceneOn).flatMap((s) => s.writeList.map((w) => `場面 ${s.key}＝${w}`)).join("／") || "なし（この回の場面は 0 本）"}`);
  if (SUPA === "") throw new Error(".env.local の NEXT_PUBLIC_SUPABASE_URL が読めない");
  const expect = process.env.WALK_EXPECT ?? "";
  {
    const html = await (await fetch(`${BASE}/login`, { headers: { "cache-control": "no-cache" } })).text();
    const chunks = [...new Set([...html.matchAll(/\/_next\/static\/chunks\/[A-Za-z0-9_.\-/[\]()%]+\.js/g)].map((m) => m[0].split("/").pop() as string))];
    L(`/login のチャンク ${chunks.length} 個（先の 6 つ）：${chunks.slice(0, 6).join("・")}`);
    if (expect) { const hit = html.includes(expect); ok(`本番のビルドに WALK_EXPECT の文字（${expect}）がある`, hit); if (!hit) throw new Error("本番のビルドが束 H-1b の物でない（WALK_EXPECT の文字が /login の HTML に無い）＝材料を作る前に止めた"); }
    else L("WALK_EXPECT が無い＝本番のビルドの確かめは飛ばした（場面ごとの「束 H-1b の形か」の行で見る）");
  }

  X = await loadCtx();
  L(`検査用の会社 NOX-VERIFY-A・店＝${X.stores.map((s) => s.name).join("・")}／${(["owner", "mgr", "cast", "staff"] as Who[]).map((w) => `${WHO_JA[w]}＝${personOf(w) ? personOf(w)!.name : "★居ない"}`).join("／")}／切替時刻 ${X.cut}・勤怠の付け方 ${X.punchMode}／JST の今日 ${X.jstToday}・今日の営業日 ${X.bizToday}`);
  L(`★頭の読み：店 A1 の今日の営業日（${X.bizToday}）の日報＝${X.today.report}${X.today.reportId ? `（${X.today.reportId.slice(0, 8)}…）` : ""}・締め解除フローの旗＝店の行 ${X.today.flagStore ?? "無い"}／会社の行 ${X.today.flagOrg ?? "無い"}（効く値 ${X.today.flagOn ? "ON" : "OFF"}）＝日報の行は触らない（締まっていても開けない・作らない・消さない）`);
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
  L(`台本が本番に commit した直の文（この回・材料と戻し）：${writes.length} 本＝${writes.join(" ／ ") || "なし"}／画面からの書込＝154 の席の移動 1 本だけの作り`);
  for (const s of sessions) await lim(endSession(s));
  L(`セッションを閉じた（${sessions.length} 本・endSession）`);
  await lim(c.end()); await lim(closeAll());
  const ng = Object.entries(R).filter(([, v]) => !v).map(([k]) => k);
  L(ng.length ? `★NG ${ng.length}：${ng.join(" / ")}` : `全 ${Object.keys(R).length} 件 OK`);
  unmark();
  process.exit(0);
}
