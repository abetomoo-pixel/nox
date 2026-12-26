/*
 * verify:nox-cast-guarantee — 夜間便 N4（裁定282-2／282-3／287-3・2026-09-18）保証時給の表示用純関数 lib/nox/cast/guarantee.ts の係留（DB 不触）。
 *   npm run verify:nox-cast-guarantee（(1)〜(8) は env 不要・(9) は SUPABASE_DB_URL＝seed:f0 済み）。f0 62 段目。
 *  (9) mig0151 ★3 set_cast_guarantee（AG d3 の移植）: (a)／重なり／延長／(b)／検証 3／3 ロール／後続の予定より前は exists（289-6 ②）／no plan／audit（pg tx emulate → ROLLBACK）
 *
 *  (1) guaranteeRowsOf: overrides_json.guarantee===true かつ base が数値の行だけ・valid_from 昇順
 *  (2) daysLeftOf: 今日を含まない差（当日=0・7 日後=7・過去は負・to null は null）
 *  (3) guaranteeStateOf: 0151 ★3 (a) の 3 行形（閉じた C／保証行／戻し行）で current・upcoming・history が分かれる。両端の日を含む
 *  (4) guaranteeBadgeOf: 残り 0〜7 で印・8 と負と期限なしと保証なしは null
 *  (5) guaranteeNoticesOf: 7 日以内だけ・残り日数→名前の順・終了日つき
 *  (6) addDays／mdOf: 既定の終了日＝開始＋29 日（30 日間）・月末／年末をまたぐ・M/D
 *  (7) isRpcMissingError: PostgREST の関数不在文言だけ true（'bad amount'／'forbidden' は false）
 *  (8) 配線（逐語 grep）: casts-board が valid_from／valid_to を読み set_cast_guarantee を呼び、RPC 不在（保存時）で節を隠す・開いた時の探りは無い（食い違い 415）。ホームが guaranteeNoticesOf を通す。
 *      rpc-err が 'guarantee exists'／'no plan'／'bad valid_from' を日本語にする
 *  逆テスト 1 本（手動・1 回）: guaranteeBadgeOf の `> withinDays` を `>= withinDays` にする→gu(4-1) 赤・戻して緑。
 */
import { planSwitchErrJa, planSwitchValidate, NOTE_PLAN_SWITCH } from "../lib/nox/cast/plan-switch"; // ★裁定306-13
import { nextPeriodStartOf as nextPeriodStartOf306 } from "../lib/nox/cast/pay-rule";
import fs306 from "node:fs";
import fs from "node:fs";
import { addDays, daysLeftOf, guaranteeBadgeOf, guaranteeEndNoteOf, guaranteeNoticesOf, guaranteeRowsOf, guaranteeStateOf, mdOf, type PlanRowLike } from "../lib/nox/cast/guarantee"; // ★便 L-3-1: 終了の注記
import { isRpcMissingError, rpcErrJa } from "../lib/nox/ui/rpc-err";
import { Client } from "pg";
import { FIXTURE_USERS, STORE_A1, loadEnvOrExit } from "./fixtures-f0";
import { pgTx } from "./fixtures-pgtx"; // ★0154 (10)／(11)
import { amountKeyOf, laborNoteNeeded, nextPeriodStartOf, overridesWithRule, payRuleLabelOf, payRuleOptionsOf, ruleOfOverrides } from "../lib/nox/cast/pay-rule"; // ★0154 D2／D6

let pass = 0;
const fails: string[] = [];
function check(label: string, ok: boolean, detail?: string) {
  if (ok) pass++;
  else fails.push(`${label}${detail ? `: ${detail}` : ""}`);
}
const T = "2026-09-18";

// (1)
const rows: PlanRowLike[] = [
  { valid_from: "2026-10-01", valid_to: null, overrides_json: { base: 3000 } },                                  // 戻し行（保証なし）
  { valid_from: "2026-09-10", valid_to: "2026-09-30", overrides_json: { base: 4000, guarantee: true } },        // 保証行（現在）
  { valid_from: "2026-01-01", valid_to: "2026-09-09", overrides_json: { base: 3000 } },                        // 閉じた C
  { valid_from: "2025-06-01", valid_to: "2025-06-30", overrides_json: { base: 3500, guarantee: "true" } },      // 文字列 'true' は保証扱いにしない
  { valid_from: "2025-03-01", valid_to: "2025-03-31", overrides_json: { base: 3200, guarantee: true } },        // 履歴
  { valid_from: "2025-01-01", valid_to: "2025-01-31", overrides_json: { guarantee: true } },                    // base 無し＝除外
];
const gs = guaranteeRowsOf(rows);
check("gu(1-1) guarantee===true かつ base 数値の行だけ（2 行）", gs.length === 2, JSON.stringify(gs));
check("gu(1-2) valid_from 昇順", gs[0].from === "2025-03-01" && gs[1].from === "2026-09-10" && gs[1].base === 4000 && gs[1].to === "2026-09-30");
check("gu(1-3) overrides_json 欠損は落ちない（0 行）", guaranteeRowsOf([{ valid_from: "2026-01-01", valid_to: null }]).length === 0);
// (2)
check("gu(2-1) daysLeftOf 当日=0・7 日後=7・12 日後=12", daysLeftOf(T, T) === 0 && daysLeftOf("2026-09-25", T) === 7 && daysLeftOf("2026-09-30", T) === 12);
check("gu(2-2) daysLeftOf 過去は負・null は null", daysLeftOf("2026-09-17", T) === -1 && daysLeftOf(null, T) === null);
// (3)
const st = guaranteeStateOf(rows, T);
check("gu(3-1) current＝今日を含む保証行（¥4000・9/10〜9/30・あと 12 日）", st.current?.base === 4000 && st.current?.from === "2026-09-10" && st.daysLeft === 12, JSON.stringify(st));
check("gu(3-2) upcoming なし（戻し行は保証行ではない）・history＝2025-03 の 1 行", st.upcoming === null && st.history.length === 1 && st.history[0].from === "2025-03-01");
check("gu(3-3) 両端を含む（from の日・to の日とも current）", guaranteeStateOf(rows, "2026-09-10").current !== null && guaranteeStateOf(rows, "2026-09-30").current !== null && guaranteeStateOf(rows, "2026-09-30").daysLeft === 0);
check("gu(3-4) 終了の翌日は current なし・history に落ちる", guaranteeStateOf(rows, "2026-10-01").current === null && guaranteeStateOf(rows, "2026-10-01").history[0]?.from === "2026-09-10");
check("gu(3-5) 開始前は upcoming（予定）・current なし", guaranteeStateOf(rows, "2026-09-09").current === null && guaranteeStateOf(rows, "2026-09-09").upcoming?.from === "2026-09-10");
check("gu(3-6) 期限なし（to null）の保証は current で daysLeft null", guaranteeStateOf([{ valid_from: "2026-01-01", valid_to: null, overrides_json: { base: 5000, guarantee: true } }], T).daysLeft === null && guaranteeStateOf([{ valid_from: "2026-01-01", valid_to: null, overrides_json: { base: 5000, guarantee: true } }], T).current?.base === 5000);
check("gu(3-7) 行なし＝すべて空", JSON.stringify(guaranteeStateOf([], T)) === JSON.stringify({ current: null, upcoming: null, history: [], daysLeft: null }));
// (4)
const one = (to: string | null) => guaranteeStateOf([{ valid_from: "2026-09-01", valid_to: to, overrides_json: { base: 4000, guarantee: true } }], T);
check("gu(4-1) 残り 7＝印・残り 8＝なし", guaranteeBadgeOf(one("2026-09-25"))?.daysLeft === 7 && guaranteeBadgeOf(one("2026-09-26")) === null);
check("gu(4-2) 残り 0＝印（当日）・残り 1＝印", guaranteeBadgeOf(one(T))?.daysLeft === 0 && guaranteeBadgeOf(one("2026-09-19"))?.daysLeft === 1);
check("gu(4-3) 期限なし・保証なし＝null", guaranteeBadgeOf(one(null)) === null && guaranteeBadgeOf(guaranteeStateOf([], T)) === null);
// (4b) ★便 L-3-1（仮決め・閾値 7 日）: 「保証時給は M/D まで（以後 基本時給 ¥N）」＝7 日以内 or 当期内（periodEnd）・期限なし／終了済み／8 日以上かつ期外は null・plan base なしは金額を省く
check("gu(4b-1) 残り 7（9/25）→「保証時給は 9/25 まで（以後 基本時給 ¥3,000）」・残り 8（9/26・periodEnd なし）→ null", guaranteeEndNoteOf(one("2026-09-25"), 3000) === "保証時給は 9/25 まで（以後 基本時給 ¥3,000）" && guaranteeEndNoteOf(one("2026-09-26"), 3000) === null);
check("gu(4b-2) 残り 8 でも当期内（periodEnd 2026-09-30）なら出る・当期外（to 10/05・periodEnd 9/30）は null", guaranteeEndNoteOf(one("2026-09-26"), 3000, { periodEnd: "2026-09-30" }) === "保証時給は 9/26 まで（以後 基本時給 ¥3,000）" && guaranteeEndNoteOf(one("2026-10-05"), 3000, { periodEnd: "2026-09-30" }) === null);
check("gu(4b-3) 期限なし／終了済み（history）／保証なし → null・plan base なし／0 → 金額を省く", guaranteeEndNoteOf(one(null), 3000) === null && guaranteeEndNoteOf(guaranteeStateOf([{ valid_from: "2026-08-01", valid_to: "2026-08-31", overrides_json: { base: 4000, guarantee: true } }], T), 3000, { periodEnd: "2026-09-30" }) === null && guaranteeEndNoteOf(guaranteeStateOf([], T), 3000) === null && guaranteeEndNoteOf(one(T), null) === `保証時給は ${mdOf(T)} まで` && guaranteeEndNoteOf(one(T), 0) === `保証時給は ${mdOf(T)} まで`);
const coreSrcG = fs.readFileSync("lib/nox/payroll/core.ts", "utf8"), castsSrcG = fs.readFileSync("app/(manage)/casts/casts-board.tsx", "utf8"), uiCalcSrc = fs.readFileSync("lib/nox/payroll/ui-calc.ts", "utf8");
check("gu(4b-4) 結線: core は c.guarantees から warning kind 'guarantee_ending'（detail＝注記・periodEnd＝win.periodEnd）・ui-calc に和名・/casts は保証時給の節に注記行（plansById の base）", coreSrcG.includes('kind: "guarantee_ending", detail: note') && coreSrcG.includes("guaranteeEndNoteOf(gst, c.plan?.base ?? null, { periodEnd: win.periodEnd })") && uiCalcSrc.includes('guarantee_ending: "保証時給の終了"') && castsSrcG.includes("guaranteeEndNoteOf(st, castPlanOf[selCast.id] ? plansById[castPlanOf[selCast.id].planId]?.base ?? null : null)"));
check("gu(4-4) withinDays を 3 にすると残り 4 は null・残り 3 は印", guaranteeBadgeOf(one("2026-09-22"), 3) === null && guaranteeBadgeOf(one("2026-09-21"), 3)?.daysLeft === 3);
// (5)
const g = (to: string | null): PlanRowLike[] => [{ valid_from: "2026-09-01", valid_to: to, overrides_json: { base: 4000, guarantee: true } }];
const ns = guaranteeNoticesOf([
  { name: "りん", rows: g("2026-09-21") }, { name: "あい", rows: g("2026-09-21") }, { name: "さくら", rows: g("2026-09-19") },
  { name: "みお", rows: g("2026-09-26") }, { name: "ゆき", rows: [] }, { name: "なな", rows: g(null) },
], T);
check("gu(5-1) 7 日以内の 3 名だけ（8 日後・保証なし・期限なしは除外）", ns.length === 3, JSON.stringify(ns));
check("gu(5-2) 残り日数→名前の順・終了日つき", ns.map((n) => n.name).join(",") === "さくら,あい,りん" && ns[0].daysLeft === 1 && ns[0].to === "2026-09-19");
// (6)
check("gu(6-1) 既定の終了日＝開始＋29 日（9/18→10/17）", addDays(T, 29) === "2026-10-17");
check("gu(6-2) 月末・年末・うるう年をまたぐ", addDays("2026-12-31", 1) === "2027-01-01" && addDays("2028-02-28", 1) === "2028-02-29" && addDays("2026-10-01", -1) === "2026-09-30");
check("gu(6-3) mdOf 'YYYY-MM-DD'→'M/D'（先頭 0 なし）", mdOf("2026-09-05") === "9/5" && mdOf("2026-12-31") === "12/31");
// (7)
check("gu(7-1) isRpcMissingError: PostgREST の不在文言（schema cache／PGRST202）＝true・pg の 'does not exist' 単独は対象外（X2-1）", isRpcMissingError("Could not find the function public.set_cast_guarantee(p_amount, p_cast_id, p_end, p_start) in the schema cache") && isRpcMissingError("PGRST202: x") && !isRpcMissingError("function public.set_cast_guarantee(uuid, integer, date, date) does not exist"));
check("gu(7-2) isRpcMissingError: 通常の raise は false", !isRpcMissingError("bad amount") && !isRpcMissingError("forbidden") && !isRpcMissingError(null) && !isRpcMissingError("guarantee exists"));
check("gu(7-3) rpcErrJa: guarantee exists／no plan／bad valid_from／bad valid_to が日本語", /既に保証時給/.test(rpcErrJa("guarantee exists")) && /先に報酬プランを設定してください/.test(rpcErrJa("no plan")) && /開始日/.test(rpcErrJa("bad valid_from")) && /終了日/.test(rpcErrJa("bad valid_to")));
// (8)
const cb = fs.readFileSync("app/(manage)/casts/casts-board.tsx", "utf8");
check("gu(8-1) casts-board: cast_plan を valid_from／valid_to つきで読み、今日を含む行を現在行にする", /select\("cast_id, plan_id, overrides_json, valid_from, valid_to"\)/.test(cb) && /isCurrent = vf <= today && \(vt === null \|\| today <= vt\)/.test(cb));
check("gu(8-2) casts-board: set_cast_guarantee を 4 引数で呼ぶ（p_cast_id／p_amount／p_start／p_end）", /rpc\("set_cast_guarantee", \{ p_cast_id: c\.id, p_amount: amount, p_start: start, p_end: end \}\)/.test(cb));
check("gu(8-3) casts-board: 開いた時の探りは無い（食い違い 415）・RPC 不在は保存時だけで節ごと非表示・成否は Message・失敗は rpcErrJa", !/rpc\("set_cast_guarantee", \{ p_cast_id: null/.test(cb) && /useState<"unknown" \| "ok" \| "missing">\("ok"\)/.test(cb) && /if \(isRpcMissingError\(error\.message\)\) setGuaRpc\("missing"\)/.test(cb) && /\{guaRpc !== "missing" && \(\(\) => \{/.test(cb) && /\{guaMsg && <Message kind=\{guaMsg\.kind\}/.test(cb) && /text: rpcErrJa\(error\.message\)/.test(cb));
check("gu(8-4) casts-board: 延長＝現在の終了日の翌日から同じ金額・新規＝今日〜＋29 日・カードの印は nox-stpill warn", /mode: "extend", amount: String\(cur\.base\), start: addDays\(cur\.to \?\? today, 1\)/.test(cb) && /mode: "new", amount: "", start: today, end: addDays\(today, 29\)/.test(cb) && /<span className="nox-stpill warn">保証 あと\{guaBadgeOf\(c\.id\)!\.daysLeft\}日<\/span>/.test(cb));
const db = fs.readFileSync("app/(manage)/dashboard/dashboard-board.tsx", "utf8");
const dp = fs.readFileSync("app/(manage)/dashboard/page.tsx", "utf8");
check("gu(8-5) dashboard: owner/manager のときだけ cast_plan 1 select→guaranteeNoticesOf→warn Message・page が isManagerUp を渡す", /isManagerUp\s*\? await supabase\.from\("cast_plan"\)\.select\("cast_id, valid_from, valid_to, overrides_json"\)/.test(db) && /setGuaNotices\(guaranteeNoticesOf\(/.test(db) && /\{guaNotices\.length > 0 && \(\s*<Message kind="warn"/.test(db) && /isManagerUp=\{isManagerUp\}/.test(dp));
check("gu(8-6) dashboard: cast_plan の select は 1 箇所（追加取得 ≤1）", (db.match(/from\("cast_plan"\)/g) ?? []).length === 1);

// (12) ★0154 D2／D6: 待遇画面の報酬型・契約区分の純関数（lib/nox/cast/pay-rule.ts）
check("gu(12-1) payRuleOptionsOf: 雇用＝実働時間払い／シフト時間保証／固定給・委託＝時間報酬／1 稼働固定・null は委託と同じ", JSON.stringify(payRuleOptionsOf("雇用").map((o) => o.label)) === JSON.stringify(["実働時間払い", "シフト時間保証", "固定給"]) && JSON.stringify(payRuleOptionsOf("委託").map((o) => o.label)) === JSON.stringify(["時間報酬", "1 稼働固定"]) && payRuleOptionsOf(null).length === 2);
check("gu(12-2) overridesWithRule: 白名単 8 キーだけ残し guarantee は落とす・actual は 3 キーとも外す・per_shift は額必須（負／小数は err）", JSON.stringify(overridesWithRule({ honBack: 4500, guarantee: true, base: 3000, pay_rule: "fixed", fixed_amount: 1 }, "actual", null)) === JSON.stringify({ ok: true, overrides: { base: 3000, honBack: 4500 } }) && JSON.stringify(overridesWithRule({ honBack: 4500 }, "per_shift", 12000)) === JSON.stringify({ ok: true, overrides: { honBack: 4500, pay_rule: "per_shift", per_shift_amount: 12000 } }) && !overridesWithRule({}, "per_shift", null).ok && !overridesWithRule({}, "fixed", -1).ok && !overridesWithRule({}, "fixed", 1.5).ok && overridesWithRule({}, "shift_guarantee", null).ok);
check("gu(12-3) ruleOfOverrides／amountKeyOf／payRuleLabelOf: 欠損＝actual・fixed の額を読む・雇用に per_shift は「（委託向け）」注記", ruleOfOverrides(null).rule === "actual" && ruleOfOverrides({ pay_rule: "fixed", fixed_amount: 250000 }).amount === 250000 && amountKeyOf("shift_guarantee") === null && amountKeyOf("fixed") === "fixed_amount" && payRuleLabelOf("per_shift", "雇用").startsWith("（委託向け）"));
check("gu(12-4) nextPeriodStartOf／laborNoteNeeded: 翌月 1 日（12 月→翌年 1 月）・委託で per_shift か精算調整あり＝注記", nextPeriodStartOf("2026-09-24") === "2026-10-01" && nextPeriodStartOf("2026-12-05") === "2027-01-01" && laborNoteNeeded("委託", "per_shift", false) && laborNoteNeeded(null, "actual", true) && !laborNoteNeeded("雇用", "fixed", true) && !laborNoteNeeded("委託", "actual", false));
const cb0154 = fs.readFileSync("app/(manage)/casts/casts-board.tsx", "utf8");
check("gu(12-5) 配線: casts-board＝報酬型を変更（set_cast_plan・p_valid_from null）・契約区分を変更（set_cast_employment・owner）・注記 NOTE_EMPLOYMENT・保証中は変更不可の warn", /supabase\.rpc\("set_cast_plan", \{ p_cast_id: c\.id, p_plan_id: a\.planId, p_overrides: ov\.overrides, p_valid_from: (null|re \? re\.from : null) \}\)/.test(cb0154) /* ★0316（門 10・食い違い 9）: 旗のときは月の 1 日＝verify:nox-g10 (8-7) */ && /supabase\.rpc\("set_cast_employment"/.test(cb0154) && /\{NOTE_EMPLOYMENT\}/.test(cb0154) && /保証時給の期間中は報酬型を変更できません/.test(cb0154) && /isOwner && !empForm/.test(cb0154));

// (9) DB 段（mig0151 ★3 set_cast_guarantee＝AG d3 の移植・裁定287-3／289-3〜6）: pg tx で JWT emulate → ROLLBACK＝残留 0
async function dbChecks() {
  const env = loadEnvOrExit(["SUPABASE_DB_URL"]);
  const db = new Client({ connectionString: env.SUPABASE_DB_URL, ssl: { rejectUnauthorized: false } });
  await db.connect();
  const q = async <T = Record<string, unknown>>(sql: string, params: unknown[] = []) => (await db.query(sql, params)).rows as T[];
  type R = { ok: true; rows: Record<string, unknown>[] } | { ok: false; err: string };
  const call = async (sql: string, params: unknown[] = []): Promise<R> => {
    await db.query("savepoint sp");
    try { const rows = (await db.query(sql, params)).rows; await db.query("release savepoint sp"); return { ok: true, rows }; }
    catch (e) { await db.query("rollback to savepoint sp"); return { ok: false, err: (e as Error).message }; }
  };
  const errOf = (r: R) => (r.ok ? "(no error)" : r.err);
  const asUid = async (uid: string) => { await db.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: uid, role: "authenticated" })]); await db.query(`set local role authenticated`); };
  const asAnon = async () => { await db.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ role: "anon" })]); await db.query(`set local role anon`); };
  const asPg = async () => { await db.query("reset role"); };
  try {
    const st = (await q<{ id: string; org_id: string }>(`select id, org_id from public.stores where name = $1`, [STORE_A1]))[0];
    const uidOf = async (key: keyof typeof FIXTURE_USERS) => (await q<{ id: string; auth_user_id: string }>(`select id, auth_user_id from public.users where email = $1 and is_active`, [FIXTURE_USERS[key].email]))[0];
    const castU = await uidOf("castA1a"), ownerA = await uidOf("ownerA"), mgrA = await uidOf("managerA1"), staffU = await uidOf("staffA1");
    const castId = (await q<{ id: string }>(`select c.id from public.casts c where c.store_id = $1 and c.user_id = $2`, [st?.id, castU?.id]))[0]?.id;
    check("gu(9-0) fixture: A1／cast-a1a／owner-a／manager-a1／staff-a1", !!st && !!castU && !!castId && !!ownerA && !!mgrA && !!staffU);
    const snap = async () => JSON.stringify((await q(`select (select count(*)::int from public.cast_plan where cast_id = $1) cp, (select count(*)::int from public.comp_plans where store_id = $2) pl, (select count(*)::int from public.audit_logs where org_id = $3) au`, [castId, st.id, st.org_id]))[0]);
    const before = await snap();
    const today = (await q<{ d: string }>(`select public.biz_date_of($1, now())::text d`, [st.id]))[0].d; // ★0205 版 2（相談役 11/24 4:10）: 保証の「今日」は営業日（set_cast_guarantee と同じ）＝JST の 6:00〜9:00 も UTC の日付で赤にならない
    const d = (n: number) => addDays(today, n);
    const rowsOf = async () => q<{ f: string; t: string; o: Record<string, unknown> }>(`select valid_from::text f, coalesce(valid_to::text, '∞') t, overrides_json o from public.cast_plan where cast_id = $1 order by valid_from`, [castId]);
    const tbl = (rows: { f: string; t: string; o: Record<string, unknown> }[]) => rows.map((r) => `${r.f}〜${r.t} ${JSON.stringify(r.o)}`).join(" | ");
    await db.query("begin");
    try {
      // 器: 現在行 C が無ければ tx 内で comp_plan＋cast_plan を作る（ROLLBACK で消える）
      const cur0 = (await q<{ id: string }>(`select id from public.cast_plan where cast_id = $1 and valid_to is null`, [castId]))[0];
      if (!cur0) {
        let plan = (await q<{ id: string }>(`select id from public.comp_plans where store_id = $1 and is_active order by created_at limit 1`, [st.id]))[0]?.id;
        if (!plan) plan = (await q<{ id: string }>(`insert into public.comp_plans (org_id, store_id, name, base) values ($1, $2, 'NOX-VERIFY-gu', 3000) returning id`, [st.org_id, st.id]))[0].id;
        await db.query(`delete from public.cast_plan where cast_id = $1`, [castId]);
        await db.query(`insert into public.cast_plan (cast_id, org_id, store_id, plan_id, overrides_json, valid_from) values ($1, $2, $3, $4, '{"honBack": 4500}'::jsonb, $5)`, [castId, st.org_id, st.id, plan, d(-30)]);
      }
      const base0 = await rowsOf();
      await asUid(ownerA.auth_user_id);
      const g1 = await call(`select public.set_cast_guarantee($1, 5000, $2, $3)`, [castId, d(1), d(14)]);
      await asPg();
      const r1 = await rowsOf();
      check("gu(9-1) ★(a) 明日から 14 日→行 +2（C に valid_to・保証行 base 5000 guarantee true・戻し行）・valid_to null は 1 本", g1.ok && r1.length === base0.length + 2 && r1.filter((r) => r.t === "∞").length === 1 && r1.some((r) => r.f === d(1) && r.t === d(14) && r.o.base === 5000 && r.o.guarantee === true) && r1.some((r) => r.f === d(15) && r.t === "∞" && !("guarantee" in r.o)), g1.ok ? tbl(r1) : g1.err);
      await asUid(ownerA.auth_user_id);
      const gx = await call(`select public.set_cast_guarantee($1, 6000, $2, $3)`, [castId, d(3), d(10)]);
      check("gu(9-2) ★期間中に別の保証（重なり）→'guarantee exists'（289-6 ①）", !gx.ok && gx.err === "guarantee exists", errOf(gx));
      const g2 = await call(`select public.set_cast_guarantee($1, 5500, $2, $3)`, [castId, d(15), d(30)]);
      await asPg();
      const r2 = await rowsOf();
      const back2 = r2.find((r) => r.t === "∞");
      check("gu(9-3) ★延長＝保証行の終了翌日から呼ぶ→戻し行が保証行（5500・〜+30）に書き換わり・新しい戻し行は base なし（元の非保証に戻る）", g2.ok && r2.some((r) => r.f === d(15) && r.t === d(30) && r.o.base === 5500 && r.o.guarantee === true) && !!back2 && back2.f === d(31) && !("guarantee" in back2.o) && back2.o.base === base0[base0.length - 1].o.base, g2.ok ? tbl(r2) : g2.err);
      // (b) C.valid_from と同日: 保証を消して C を今日始まりに戻す（tx 内の器の付け替え）
      await db.query(`delete from public.cast_plan where cast_id = $1 and valid_from >= $2`, [castId, d(1)]);
      await db.query(`update public.cast_plan set valid_to = null, valid_from = $3::date where cast_id = $1 and valid_to = $2`, [castId, d(0), today]);
      await asUid(ownerA.auth_user_id);
      const g3 = await call(`select public.set_cast_guarantee($1, 4800, $3::date, $2)`, [castId, d(7), today]);
      await asPg();
      const r3 = await rowsOf();
      check("gu(9-4) ★(b) C.valid_from と同日開始→C が保証行に書き換わり（valid_to=+7・base 4800）・戻し行 1 本（+8〜∞）", g3.ok && r3.some((r) => r.f === today && r.t === d(7) && r.o.base === 4800 && r.o.guarantee === true) && r3.filter((r) => r.t === "∞").length === 1 && r3.find((r) => r.t === "∞")?.f === d(8), g3.ok ? tbl(r3) : g3.err);
      await asUid(ownerA.auth_user_id);
      const e1 = await call(`select public.set_cast_guarantee($1, 0, $2, $3)`, [castId, d(20), d(25)]);
      const e2 = await call(`select public.set_cast_guarantee($1, 5000, $2, $3)`, [castId, d(-1), d(25)]);
      const e3 = await call(`select public.set_cast_guarantee($1, 5000, $2, $3)`, [castId, d(25), d(20)]);
      check("gu(9-5) 'bad amount'／'bad valid_from'（過去日）／'bad valid_to'", !e1.ok && e1.err === "bad amount" && !e2.ok && e2.err === "bad valid_from" && !e3.ok && e3.err === "bad valid_to", `${errOf(e1)} / ${errOf(e2)} / ${errOf(e3)}`);
      await asPg(); await asUid(mgrA.auth_user_id);
      const m1 = await call(`select public.set_cast_guarantee($1, 5000, $2, $3)`, [castId, d(40), d(45)]);
      await asPg(); await asUid(staffU.auth_user_id);
      const m2 = await call(`select public.set_cast_guarantee($1, 5000, $2, $3)`, [castId, d(40), d(45)]);
      await asPg(); await asUid(castU.auth_user_id);
      const m3 = await call(`select public.set_cast_guarantee($1, 5000, $2, $3)`, [castId, d(40), d(45)]);
      await asPg(); await asAnon();
      const m4 = await call(`select public.set_cast_guarantee($1, 5000, $2, $3)`, [castId, d(40), d(45)]);
      await asPg();
      check("gu(9-6) ★manager（自店）は可・staff／cast は forbidden・anon は permission denied", m1.ok && !m2.ok && m2.err === "forbidden" && !m3.ok && m3.err === "forbidden" && !m4.ok && /permission denied/.test(m4.err), `${errOf(m1)} / ${errOf(m2)} / ${errOf(m3)} / ${errOf(m4)}`);
      const before7 = tbl(await rowsOf());
      await asUid(ownerA.auth_user_id);
      const g7 = await call(`select public.set_cast_guarantee($1, 5200, $2, $3)`, [castId, d(13), d(22)]);
      await asPg();
      const after7 = tbl(await rowsOf());
      check("gu(9-7) ★既存の予定保証（+40〜+45）より前の +13〜+22 を設定→'guarantee exists'（289-6 ②）・行不変", !g7.ok && g7.err === "guarantee exists" && before7 === after7, `${errOf(g7)} / 行不変=${before7 === after7}`);
      await asPg();
      await db.query(`delete from public.cast_plan where cast_id = $1`, [castId]);
      await asUid(ownerA.auth_user_id);
      const np = await call(`select public.set_cast_guarantee($1, 5000, $2, $3)`, [castId, d(1), d(5)]);
      check("gu(9-8) ★現在行 C が無いキャストは 'no plan'（289-3）", !np.ok && np.err === "no plan", errOf(np));
      await asPg();
      const au = (await q<{ n: number }>(`select count(*)::int n from public.audit_logs where org_id = $1 and action = 'set_cast_guarantee'`, [st.org_id]))[0].n;
      check("gu(9-9) audit: set_cast_guarantee が成功回数分（(a)・延長・(b)・manager＝4 行）", au === 4, `got ${au}`);
    } finally {
      await db.query("rollback");
    }
    const after = await snap();
    check("gu(9-10) ROLLBACK 後の残留＝実行前と同値（cast_plan／comp_plans／org A audit）", after === before, `${before} → ${after}`);
  } finally {
    await db.end().catch(() => undefined);
  }
}

// (10)／(11) ★mig0154（裁定294-5／294-9／295-6）: set_cast_plan の pay_rule × employment・set_cast_employment＝AG d5／d9 の移植（pg tx → ROLLBACK）
//   逆テスト 1 本（手動・1 回）: gu(10-1) の期待 'bad pay_rule for employment' を 'forbidden' に書き換える→赤・戻して緑。
async function dbChecks0154() {
  const env = loadEnvOrExit(["SUPABASE_DB_URL"]);
  const db = new Client({ connectionString: env.SUPABASE_DB_URL, ssl: { rejectUnauthorized: false } });
  await db.connect();
  const t = pgTx(db);
  try {
    const st = await t.storeA1();
    const owner = await t.uidOf("ownerA"), mgr = await t.uidOf("managerA1"), castA = await t.uidOf("castA1a"), castB = await t.uidOf("castA1b");
    const castAId = await t.castOf(st.id, castA.id), castBId = await t.castOf(st.id, castB.id);
    const before = JSON.stringify(await t.one(`select (select count(*)::int from public.cast_plan where store_id=$1) cp, (select string_agg(employment || coalesce(employment_valid_from::text,'-'), ',' order by name) from public.casts where store_id=$1) emp, (select count(*)::int from public.payroll_runs where store_id=$1) pr, (select count(*)::int from public.audit_logs where org_id=$2) au`, [st.id, st.org_id]));
    await db.query("begin");
    try {
      let plan = (await t.one<{ id: string }>(`select id from public.comp_plans where store_id = $1 and is_active order by created_at limit 1`, [st.id]))?.id;
      if (!plan) plan = (await t.one<{ id: string }>(`insert into public.comp_plans (org_id, store_id, name, base) values ($1, $2, 'NOX-VERIFY-gu', 3000) returning id`, [st.org_id, st.id])).id;
      await db.query(`update public.casts set employment='委託' where id=$1`, [castAId]);
      await db.query(`update public.casts set employment='雇用' where id=$1`, [castBId]);
      const scp = (who: Parameters<typeof t.as>[0], cid: string, ov: Record<string, unknown>) => t.as(who, `select public.set_cast_plan($1,$2,$3::jsonb,null)`, [cid, plan, JSON.stringify(ov)]);
      const p = [
        await scp(owner, castAId, { pay_rule: "per_shift", per_shift_amount: 10000 }),
        await scp(owner, castAId, { pay_rule: "shift_guarantee" }),
        await scp(owner, castAId, { pay_rule: "fixed", fixed_amount: 250000 }),
        await scp(owner, castBId, { pay_rule: "shift_guarantee" }),
        await scp(owner, castBId, { pay_rule: "fixed", fixed_amount: 250000 }),
        await scp(owner, castBId, { pay_rule: "per_shift", per_shift_amount: 10000 }),
      ];
      check("gu(10-1) ★委託: per_shift 可・shift_guarantee／fixed は 'bad pay_rule for employment'／雇用: shift_guarantee・fixed 可・per_shift は違反（6 通り・294-5）", p[0].ok && t.errOf(p[1]) === "bad pay_rule for employment" && t.errOf(p[2]) === "bad pay_rule for employment" && p[3].ok && p[4].ok && t.errOf(p[5]) === "bad pay_rule for employment", p.map(t.errOf).join(" / "));
      const p2 = [
        await scp(owner, castAId, { pay_rule: "actual" }), await scp(owner, castAId, { honBack: 4500 }),
        await scp(owner, castAId, { pay_rule: "bogus" }), await scp(owner, castAId, { per_shift_amount: -1 }), await scp(owner, castAId, { fixed_amount: 1.5 }), await scp(owner, castAId, { honBackRate: 50 }), await scp(owner, castBId, { pay_rule: 1 }),
      ];
      const cur = await t.one<{ o: Record<string, unknown> }>(`select overrides_json o from public.cast_plan where cast_id=$1 and valid_to is null`, [castAId]);
      check("gu(10-2) ★'actual'／欠損は従来どおり可・'bogus'／負／小数／数値 pay_rule は 'bad overrides'・既存の原子性（honBackRate 単独）も不変", p2[0].ok && p2[1].ok && p2.slice(2).every((r) => t.errOf(r) === "bad overrides") && JSON.stringify(cur.o) === JSON.stringify({ honBack: 4500 }), p2.map(t.errOf).join(" / "));
      const p3 = await scp(mgr, castBId, { pay_rule: "fixed", fixed_amount: 1 }), p4 = await scp(castA, castAId, { pay_rule: "actual" });
      check("gu(10-3) manager（自店）は可・cast は forbidden（ロール判定は不変）", p3.ok && t.errOf(p4) === "forbidden", `${t.errOf(p3)} / ${t.errOf(p4)}`);
      // (11) set_cast_employment: 確定済み 2098-09 を tx 内に作る → 2098-09-01 は 'period finalized'・2098-10-01 は可
      await db.query(`insert into public.payroll_runs (org_id, store_id, period, status, period_start, period_end, created_by) values ($1,$2,'2098-09','finalized','2098-09-01','2098-09-30',$3)`, [st.org_id, st.id, owner.id]);
      const se = (who: Parameters<typeof t.as>[0], cid: string, e: string, d: string) => t.as(who, `select public.set_cast_employment($1,$2,$3::date)`, [cid, e, d]);
      const g = [await se(owner, castAId, "雇用", "2098-09-01"), await se(owner, castAId, "雇用", "2098-10-15"), await se(owner, castAId, "パート", "2098-10-01"), await se(mgr, castAId, "雇用", "2098-10-01"), await se(castA, castAId, "雇用", "2098-10-01"), await se(owner, castAId, "雇用", "2098-10-01")];
      const ce = await t.one<{ employment: string; f: string }>(`select employment, employment_valid_from::text f from public.casts where id=$1`, [castAId]);
      const auE = await t.one<{ b: string; a: string; f: string }>(`select before_json->>'employment' b, after_json->>'employment' a, after_json->>'employment_valid_from' f from public.audit_logs where org_id=$1 and action='set_cast_employment' and target=$2`, [st.org_id, "casts:" + castAId]);
      check("gu(11-1) ★set_cast_employment: 確定済み期に遡る→'period finalized'・月中 'bad valid_from'・'bad employment'・manager／cast 'forbidden'・owner 期初 可（casts 更新・audit before/after・294-9）", t.errOf(g[0]) === "period finalized" && t.errOf(g[1]) === "bad valid_from" && t.errOf(g[2]) === "bad employment" && t.errOf(g[3]) === "forbidden" && t.errOf(g[4]) === "forbidden" && g[5].ok && ce.employment === "雇用" && ce.f === "2098-10-01" && auE?.b === "委託" && auE?.a === "雇用" && auE?.f === "2098-10-01", g.map(t.errOf).join(" / "));
      check("gu(11-2) 不在 cast は 'forbidden'", t.errOf(await se(owner, "00000000-0000-0000-0000-000000000000", "雇用", "2098-10-01")) === "forbidden");
    } finally {
      await db.query("rollback");
    }
    const after = JSON.stringify(await t.one(`select (select count(*)::int from public.cast_plan where store_id=$1) cp, (select string_agg(employment || coalesce(employment_valid_from::text,'-'), ',' order by name) from public.casts where store_id=$1) emp, (select count(*)::int from public.payroll_runs where store_id=$1) pr, (select count(*)::int from public.audit_logs where org_id=$2) au`, [st.id, st.org_id]));
    check("gu(11-3) ROLLBACK 後の残留＝実行前と同値（cast_plan／casts.employment／runs／audit）", after === before, `${before} → ${after}`);
  } finally {
    await db.end().catch(() => undefined);
  }
}

// ★裁定306-13／306-14（2026-09-25）: 待遇プランの切替（純関数）と casts 詳細の配線
{
  check("cg(306-1) planSwitchValidate: プラン必須・日付形・過去日不可・確定済み（finalized／paid）不可・OK は null", planSwitchValidate({ planId: null, from: "2026-10-01", today: "2026-09-25", runStatus: null }) !== null && planSwitchValidate({ planId: "p", from: "2026-9-1", today: "2026-09-25", runStatus: null }) !== null && planSwitchValidate({ planId: "p", from: "2026-09-24", today: "2026-09-25", runStatus: null })?.includes("過去") === true && planSwitchValidate({ planId: "p", from: "2026-10-01", today: "2026-09-25", runStatus: "finalized" })?.includes("確定済み") === true && planSwitchValidate({ planId: "p", from: "2026-10-01", today: "2026-09-25", runStatus: "paid" })?.includes("確定済み") === true && planSwitchValidate({ planId: "p", from: "2026-10-01", today: "2026-09-25", runStatus: "draft" }) === null);
  check("cg(306-2) planSwitchErrJa: 'bad valid_from'／'plan inactive'／'forbidden' の和文・不明はコード付き／既定の適用開始日＝次の給与期の初日（2026-09-25→2026-10-01・12 月→翌年 1 月）", planSwitchErrJa("bad valid_from").includes("現在の割当の開始日より後") /* ★0205 版 2（旗 true）: 下限は今日でなく最後に確定した期の翌日＝「今日以降」を外した（period finalized は別の和文） */ && planSwitchErrJa("period finalized").includes("確定済み") && planSwitchErrJa("plan inactive").includes("無効") && planSwitchErrJa("forbidden").includes("権限") && planSwitchErrJa("xyz") === "処理できませんでした（xyz）" /* ★裁定467（M-126）: 不明は辞書の errUnknownOf */ && nextPeriodStartOf306("2026-09-25") === "2026-10-01" && nextPeriodStartOf306("2026-12-05") === "2027-01-01");
  const cb2 = fs306.readFileSync("app/(manage)/casts/casts-board.tsx", "utf8");
  check("cg(306-3) 配線: 待遇プラン行に「変更」→Picker の候補＝activePlans のうち、その人の店の物（is_active≠false のみ・同じ取得に同乗）・適用開始日の既定＝nextPeriodStartOf(today)・保存＝既存 RPC set_cast_plan に現在の上書き（castPlanOf[c.id]?.ov）を渡す・確定済み期は payroll_runs を読んで planSwitchValidate・注記 NOTE_PLAN_SWITCH", cb2.includes("setActivePlans(") && cb2.includes("r.is_active !== false") && cb2.includes("jonai_back_rate, is_active") && cb2.includes("items={ofStoreRows(activePlans, selCast.store_id).map((p) => ({ id: p.id, label: p.name }))}") /* ★プランの読み直しの便: その人の店のプランだけ */ && cb2.includes("from: nextPeriodStartOf(today)") && cb2.includes('supabase.rpc("set_cast_plan", { p_cast_id: c.id, p_plan_id: planForm.planId, p_overrides: planSwitchOverridesOf(planRowsOf[c.id]), p_valid_from: planForm.from })' /* ★M-153（2026-11-10）: 開いた行の上書きを白名単で */) && cb2.includes('from("payroll_runs").select("status")') && cb2.includes("planSwitchValidate({") && cb2.includes("NOTE_PLAN_SWITCH") && NOTE_PLAN_SWITCH.includes("上書きは維持"));
  check("cg(306-4) 306-14: 「契約区分: 未設定」は「未設定（委託として計算）」", cb2.includes('{emp ?? "未設定（委託として計算）"}') && !cb2.includes('{emp ?? "未設定"}'));
}

dbChecks().then(() => dbChecks0154()).then(() => {
  if (fails.length) {
    console.error(`FAIL ${fails.length} 件 / pass ${pass}`);
    for (const f of fails) console.error(" - " + f);
    process.exit(1);
  }
  console.log(`verify:nox-cast-guarantee OK (${pass} checks)`);
}).catch((e) => { console.error("✗ 異常終了", e); process.exit(1); });
