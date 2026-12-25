/**
 * verify:nox-binb-ui — ★便 B の画面の便（相談役 12/21 夕・受けた 16:26:27）:
 *  (1) 会計を分ける窓の純関数（lib/nox/register/line-split.ts）：［−］［＋］・残り・均等・渡す形・額が変わる時の読み・断りの字 5 つと合算の字
 *  (2) 画面の配線：窓（人の行だけ・合わせて N 名・残り 0 の時だけ［決める］・均等・前と後を赤で先に）・柵の字を各窓の写しの頭に・合算・シフト作成の字と帯と 0 件の字
 *  (3) 端末の作り直し（lib/nox/kiosk/device-flow.ts）：ログインの側（auth の管理の呼び出し）を 1 回だけ失敗させる・3 つの道（無効化・再発行・再発行して有効化）
 *  (4) 役から外した 3 つの場面（0357 の役 版 4 で外した (13)(15)(18)）を DB で確かめる＝塊ごとに BEGIN … ROLLBACK（書込 0・NOX-VERIFY-A1）
 *  使い方: npm run verify:nox-binb-ui（env: SUPABASE_DB_URL・無ければ FAIL）
 */
import fs from "node:fs";
import pg from "pg";
import {
  SPLIT_ERR_JA, MERGE_SPLIT_JA, SPLIT_DECIDE_LABEL, SPLIT_EVEN_LABEL, SPLIT_TOTAL_NOTE, splitCountsOf, splitEvenOf, splitFamilyOf, splitGuardJaOf, splitErrJaOf,
  splitPartsOf, splitRestOf, splitShownOf, splitStepOf, splitTotalChangeOf, mergeHasSplitOf, type SplitLine,
} from "../lib/nox/register/line-split";
import { rpcErrJa } from "../lib/nox/ui/rpc-err";
import { e2ErrJa } from "../lib/nox/register/e2-time";
import { PLAN_ALL_NONE, WISH_DUP_JA } from "../lib/nox/shift/plan-v6";
import * as v6 from "../lib/nox/shift/plan-v6";
import * as plan from "../lib/nox/shift/plan";
import { buttonTextOf, evalSrc, memoTextOf } from "./fixtures-fn-src"; // ★上の段の便: 画面の式を取り出して動かす部品
import { deactivateFlow, reactivateFlow, reissueFlow, BAN_LONG, type FlowDeps } from "../lib/nox/kiosk/device-flow";
import { kioskErrJa, KIOSK_READ_FAIL_TEXT, KIOSK_REACTIVATE_KEPT_OFF } from "../lib/nox/kiosk/device-errors";
try { process.loadEnvFile(".env.local"); } catch { /* 無ければ env 直指定 */ }

const src = (p: string) => fs.readFileSync(p, "utf8").replace(/\r/g, "");
let pass = 0; const fails: string[] = [];
const check = (label: string, ok: boolean, detail?: unknown) => { if (ok) pass++; else fails.push(`${label}${detail === undefined ? "" : `: ${typeof detail === "string" ? detail : JSON.stringify(detail)}`}`); };

// ── (1) 純関数 ──
const L = (id: string, g: string, qty: number, src_?: string): SplitLine => ({ id, pay_group: g, qty, split_src_line_id: src_ ?? null });
const fam = [L("r", "A", 2), L("b", "B", 1, "r"), L("x", "A", 3)];
check("bb(1-1) 家族＝元の行と分けた行（ほかの行は入らない）・子から引いても同じ", splitFamilyOf("b", fam).members.map((m) => m.id).join() === "r,b" && splitFamilyOf("r", fam).root?.id === "r");
check("bb(1-2) 会計ごとの人数・残り（合わせて 3 名）", JSON.stringify(splitCountsOf(splitFamilyOf("r", fam).members)) === '{"A":2,"B":1}' && splitRestOf(3, { A: 2, B: 1 }) === 0 && splitRestOf(3, { A: 1, B: 1 }) === 1);
check("bb(1-3) ［−］：元の会計は 1 名より下げない・ほかの会計は 0 まで・［＋］は上へ", splitStepOf({ A: 1, B: 1 }, "A", -1, "A").A === 1 && splitStepOf({ A: 1, B: 1 }, "B", -1, "A").B === 0 && splitStepOf({ A: 1, B: 0 }, "B", -1, "A").B === 0 && splitStepOf({ A: 1 }, "C", 1, "A").C === 1);
check("bb(1-4) 均等：割り切れない分は元の会計から（5 名を 3 会計＝A 2・B 2・C 1）", JSON.stringify(splitEvenOf(5, ["B", "C"], "A")) === '{"A":2,"B":2,"C":1}' && JSON.stringify(splitEvenOf(2, ["B"], "A")) === '{"A":1,"B":1}');
check("bb(1-5) 渡す形：A〜F だけ・0 の会計も渡す（その会計の分けた行を消す）", JSON.stringify(splitPartsOf({ A: 2, B: 0, Z: 1 })) === '{"A":2,"B":0}');
check("bb(1-6) 額が変わる時の読み 'total changes:前:後'", JSON.stringify(splitTotalChangeOf("total changes:11000:12000")) === '{"before":11000,"after":12000}' && splitTotalChangeOf("bad split") === null);
check("bb(1-7) 入口は人の行で 2 名以上だけ・途中で帰った方へ写した行は出さない", splitShownOf(L("r", "A", 2), true, [L("r", "A", 2)]) && !splitShownOf(L("r", "A", 1), true, [L("r", "A", 1)]) && !splitShownOf(L("r", "A", 2), false, [L("r", "A", 2)]) && !splitShownOf({ ...L("r", "A", 2), leave_src_line_id: "z" }, true, [L("r", "A", 2)]));
check("bb(1-8) 断りの字 5 つ（相談役 12/21 夕の字のまま）",
  SPLIT_ERR_JA["split line"] === "分けた行は［会計を分ける］の窓で直してください"
  && SPLIT_ERR_JA["split copied"] === "会計を分けた行があるので、この操作はできません。先に戻してください"
  && SPLIT_ERR_JA["split exceeds people"] === "分けた人数より少なくはできません。先に分けた行を戻してください"
  && SPLIT_ERR_JA["split keep one"] === "元の会計に 1 名以上残してください"
  && SPLIT_ERR_JA["group paid"] === "入金のあった会計へは分けられません（入金のあった会計からも動かせません）");
check("bb(1-9) 合算の断りの字・分けた行があるかの判定", MERGE_SPLIT_JA === "会計を分けた行があります。［会計を分ける］の窓で元に戻してから合算してください" && mergeHasSplitOf([L("b", "B", 1, "r")]) && !mergeHasSplitOf([L("r", "A", 2)]));
check("bb(1-10) 生の誤り文から引く（P0001 の頭つきでも）・柵の 4 語だけの写し（group paid は画面ごと）",
  splitErrJaOf("ERROR: split exceeds people") === SPLIT_ERR_JA["split exceeds people"] && splitGuardJaOf("split copied") === SPLIT_ERR_JA["split copied"] && splitGuardJaOf("group paid") === null && splitErrJaOf("bad line")?.includes("人数の行だけ") === true);
check("bb(1-11) 共通の写し（rpcErrJa）と時間の写し（e2ErrJa）も柵の字を返す", rpcErrJa("split line") === SPLIT_ERR_JA["split line"] && rpcErrJa("split exceeds people") === SPLIT_ERR_JA["split exceeds people"] && e2ErrJa("split copied") === SPLIT_ERR_JA["split copied"]);
check("bb(1-12) 窓の字：［決める］・［人数で均等に分ける］・額が変わる時の字", SPLIT_DECIDE_LABEL === "決める" && SPLIT_EVEN_LABEL === "人数で均等に分ける" && SPLIT_TOTAL_NOTE.includes("［決める］"));

// ── (2) 画面の配線 ──
const rb = src("app/(manage)/register/register-board.tsx");
check("bb(2-1) 窓：合わせて N 名・会計ごとの［−］［＋］・会計を足す・残り・均等・額が変わる時の赤の前と後・［決める］", ['data-split-modal="1"', "data-split-want={splitWin.want}", "data-split-row={g}", "data-split-n={g}", 'data-split-rest={rest}', 'data-split-change="1"', "data-split-before={splitWin.change.before}", 'data-split-decide="1"'].every((x) => rb.includes(x)));
check("bb(2-2) ［決める］は残り 0 の時だけ押せる・額が変わる時は p_accept_change を true（赤を見せた後）", /data-split-decide="1"[^>]*disabled=\{splitWin\.busy \|\| rest !== 0/.test(rb) && rb.includes('supabase.rpc("check_line_split"') && rb.includes("const accept = !!splitWin.change;") && rb.includes("p_accept_change: accept") && rb.includes("if (ch && !accept) { setSplitWin({ ...splitWin, busy: false, msg: null, change: ch }); return; }") && rb.includes("const set = (counts: Record<string, number>) => setSplitWin({ ...splitWin, counts, change: null, msg: null });") /* 数を変えたら赤の前と後は消す＝見ていない額で決めない */);
check("bb(2-3) 入口は人の行だけ（splitShownOf）・分けた子の行は会計の札を動かせない", rb.includes("data-line-split={l.id}") && rb.includes("splitShownOf(") && rb.includes("!!l.split_src_line_id"));
check("bb(2-4) 柵の字を各窓の写しの頭に（延長・席・時間・会計の付け替え・人数）", (rb.match(/splitGuardJaOf\(/g) ?? []).length >= 5);
check("bb(2-5) 合算：pay_group で断られ、分けた行がある時は合算の字", rb.includes('error.message.includes("merge_conflict:pay_group") && mergeHasSplitOf(lines)') && rb.includes("setMergeErr(MERGE_SPLIT_JA)"));
const pb = src("app/(manage)/shift/plan-board.tsx");
check("bb(2-6) シフト作成：相談の行の字（★日の窓の便の張り替え: マスのどこを押しても同じ窓＝「マスを押して」・字は plan-ops の 1 か所）", src("app/(manage)/shift/plan-ops.ts").includes("相談のままの行があります。相談の行は、マスを押して［出勤にする］か、外してください") && !pb.includes("マスの時刻を押して"));
check("bb(2-7) 下の確定の帯：箱の幅いっぱいに地を敷く（両端に送った行が見えない）・地は透けない", pb.includes('className="nox-p6-bar" style={{ position: "sticky", ...(navH !== null ? { bottom: navH } : {}), zIndex: 30, background: "var(--card)", borderTop: "1px solid var(--line2)", padding: "10px 27px", margin: "12px -15px 0"'));
// ★上の段の便の張り替え（相談役 12/23 夜）: 前は式の字を 1 本で見ていた。今はボタンの式と confirmIds の式を取り出し、3 つの形で動かす
{ const TODAY = "2026-12-23", per = { from: "2026-12-16", to: "2026-12-31" }, dr = (date: string) => ({ castId: "a", date, state: "draft", shiftId: "s" + date, mark: null });
  const btn = buttonTextOf(pb, { "data-plan-confirm": "1", "data-plan-confirm-scope": "all" }), memo = memoTextOf(pb, "confirmIds");
  const at = (periodCells: unknown[]) => { const base = { ...v6, ...plan, periodCells, bizToday: TODAY }, confirmIds = evalSrc<string[]>(memo, base), s = { ...base, confirmIds, isCal: true, altViews: { month: "2026-12" }, period: per, busy: false, waiting: false }; return { n: confirmIds.length, label: evalSrc<string>(btn.label, s), off: evalSrc<boolean>(btn.disabled, s) }; };
  const none = at([]), past = at([dr("2026-12-20"), dr("2026-12-22")]), ahead = at([dr("2026-12-22"), dr(TODAY), dr("2026-12-29")]);
  check("bb(2-8) 下書き 0 件＝「この期間に下書きはありません」（押せない）", PLAN_ALL_NONE === "この期間に下書きはありません" && none.n === 0 && none.label === PLAN_ALL_NONE && none.off === true, none);
  check("bb(2-8b) 過ぎた日の下書きだけ＝「今日から先の下書きはありません」（押せない）", past.n === 0 && past.label === "今日から先の下書きはありません" && past.off === true, past);
  check("bb(2-8c) 今日から先に下書きあり＝数は今日から先だけ（過ぎた日は入れない）・押せる", ahead.n === 2 && ahead.label === "✓ この期間の下書き 2 枠を確定" && ahead.off === false, ahead); }

const sb = src("app/(manage)/shift/shift-board.tsx");
check("bb(2-9) 相談役 12/21 夕の a：希望の採用の 'duplicate' は日本語の字（行の採用・一括採用・調整の 3 つは同じ写し）・知らない語も英字のまま出さない（共通の写しへ）",
  WISH_DUP_JA.startsWith("この日はもうシフトがあります") && sb.includes('if (msg === "duplicate" || msg.includes(": duplicate") || /^duplicate$/m.test(msg)) return WISH_DUP_JA;') && sb.includes("  return rpcErrJaCommon(msg); // ★便 B の画面の便（12/21 夕の a）") && !/\n  return msg;\n\}\n\n\/\/ ★B4-c/.test(sb));

const css = src("app/globals.css"); const navAt = css.indexOf("═══ 下のナビの形（相談役 12/21 夕"); const navBlk = navAt < 0 ? "" : css.slice(navAt, css.indexOf("\n}\n", navAt) + 2); /* ★12/22 夕の 10: 節の終わり（@media の閉じ）まで。前はファイルの終わりまで＝後ろに足した別の画面の決まりに当たった */
check("bb(2-10) 下のナビの形（相談役 12/21 夕）：≤899 だけ・高さ＝--nox-bnav-h 64＋安全域・5 つ等分・押せる高さ 56 以上・選んだタブは塗りをやめて上の縁の青の短い帯（幅の半分・高さ 4・角丸）と青の字（--primary-hover）・ほかは --ink・印 24・字 14・地は透けない・上の縁に線・金を使わない",
  navBlk.length > 0 && navBlk.includes("@media screen and (max-width: 899px)") && navBlk.includes("--nox-bnav-h: 64px; --nox-bnav-on: var(--primary-hover);")
  && navBlk.includes("height: calc(var(--nox-bnav-h) + env(safe-area-inset-bottom, 0px)); padding: 0 0 env(safe-area-inset-bottom, 0px);") && navBlk.includes("background: rgb(13, 13, 18); border-top: 1px solid var(--line2);")
  && navBlk.includes("flex: 1 1 0; min-width: 0; min-height: 56px;") && navBlk.includes("background: none; box-shadow: none; color: var(--ink); font-size: 14px; font-weight: 700;")
  && navBlk.includes(".nox-nav-bottom .nox-tab.on { color: var(--nox-bnav-on); font-weight: 800; }") && navBlk.includes("left: 25%; width: 50%; height: 4px; border-radius: 0 0 4px 4px; background: var(--nox-bnav-on);")
  && navBlk.includes(".nox-nav-bottom .nox-tab svg { width: 24px; height: 24px;") && !/gold|champ/.test(navBlk.replace(/金は使わない|金を使わない/g, "")));

// ── (3) 端末の作り直し：auth の管理の呼び出しを 1 回だけ失敗させる ──
type Call = { kind: "auth" | "rpc"; name: string; attrs?: Record<string, unknown> };
function fake(dev: { auth_user_id: string; is_active: boolean; store_id: string } | null, o: { failAuthOnce?: boolean; readErr?: boolean; rpcErr?: string; managerStoreId?: string | null } = {}) {
  const calls: Call[] = []; const logs: string[] = []; let authFails = o.failAuthOnce ? 1 : 0;
  const deps: FlowDeps = {
    readDevice: async () => (o.readErr ? { data: null, error: { message: "boom read" } } : { data: dev, error: null }),
    rpc: async (name) => { calls.push({ kind: "rpc", name }); return o.rpcErr && name !== "kiosk_reissue_revoke" ? { data: null, error: { message: o.rpcErr } } : { data: { ok: true }, error: null }; },
    authUpdate: async (_uid, attrs) => { calls.push({ kind: "auth", name: "updateUserById", attrs }); if (authFails > 0) { authFails--; return { data: null, error: { message: "auth down" } }; } return { data: { user: { email: "x@kiosk" } }, error: null }; },
    genPassword: () => "PW-TEST", managerStoreId: o.managerStoreId ?? null, log: (l) => logs.push(l),
  };
  return { deps, calls, logs };
}
const DEV_ON = { auth_user_id: "u1", is_active: true, store_id: "s1" }, DEV_OFF = { auth_user_id: "u1", is_active: false, store_id: "s1" };
(async () => {
  {
    // 無効化：頭の読みの失敗＝無効化しない（RPC も auth も呼ばない）・赤の字
    const f = fake(DEV_ON, { readErr: true }); const r = await deactivateFlow(f.deps, "d1");
    check("bb(3-1) 無効化：頭の読みが失敗＝500・成功にしない・RPC も auth も呼ばない・ログに残す・画面は赤の字", r.status === 500 && !("deactivated" in r.body) && f.calls.length === 0 && f.logs.length === 1 && kioskErrJa(500, String(r.body.error), "打刻") === KIOSK_READ_FAIL_TEXT, r);
    const f2 = fake(DEV_ON, { failAuthOnce: true }); const r2 = await deactivateFlow(f2.deps, "d1");
    check("bb(3-2) 無効化：auth（ban）が 1 回失敗＝無効化は済み・auth_banned false（画面は赤とやり直しのボタン）・ログに残す", r2.status === 200 && r2.body.deactivated === true && r2.body.auth_banned === false && f2.calls.map((c) => c.kind).join() === "rpc,auth" && f2.logs.length === 1, r2);
    const f3 = fake(DEV_ON); const r3 = await deactivateFlow(f3.deps, "d1");
    check("bb(3-3) 無効化：通る時は RPC の後に ban（876000h）", r3.status === 200 && r3.body.auth_banned === true && f3.calls[1]?.attrs?.ban_duration === BAN_LONG);
  }
  {
    const f = fake(DEV_ON, { failAuthOnce: true }); const r = await reissueFlow(f.deps, "d1");
    check("bb(3-4) 再発行：auth が 1 回失敗＝500・操作担当の解除（RPC）は呼ばない・パスワードは返さない・ログに残す", r.status === 500 && !("initial_password" in r.body) && f.calls.every((c) => c.kind === "auth") && f.logs.length === 1, r);
    const f2 = fake(DEV_ON); const r2 = await reissueFlow(f2.deps, "d1");
    check("bb(3-5) 再発行：有効な端末はパスワードと一緒に止め（ban）も解く→ 済んでから kiosk_reissue_revoke", r2.status === 200 && f2.calls[0]?.attrs?.ban_duration === "none" && f2.calls[0]?.attrs?.password === "PW-TEST" && f2.calls[1]?.name === "kiosk_reissue_revoke");
    const f3 = fake(DEV_OFF); const r3 = await reissueFlow(f3.deps, "d1");
    check("bb(3-6) 再発行：無効の端末は断る（止めを解かない＝auth を呼ばない）", r3.status === 409 && f3.calls.length === 0);
  }
  {
    const f = fake(DEV_OFF, { failAuthOnce: true }); const r = await reactivateFlow(f.deps, "d1");
    check("bb(3-7) 有効化：auth が 1 回失敗＝有効にしない（kiosk_reactivate を呼ばない）・reactivated false・画面は「無効のまま」の赤", r.status === 500 && r.body.reactivated === false && !f.calls.some((c) => c.kind === "rpc") && f.logs.length === 1 && KIOSK_REACTIVATE_KEPT_OFF.includes("無効のまま"), r);
    const f2 = fake(DEV_OFF); const r2 = await reactivateFlow(f2.deps, "d1");
    check("bb(3-8) 有効化：通る時は auth（止めを解く＋新しいパスワード）→ 済んでから kiosk_reactivate", r2.status === 200 && r2.body.reactivated === true && f2.calls.map((c) => c.kind + ":" + c.name).join() === "auth:updateUserById,rpc:kiosk_reactivate" && f2.calls[0]?.attrs?.ban_duration === "none");
    const f3 = fake(DEV_OFF, { rpcErr: "device limit" }); const r3 = await reactivateFlow(f3.deps, "d1");
    check("bb(3-9) 有効化：RPC が断った（上限）＝解いた止めを戻す（ban 876000h）・409", r3.status === 409 && f3.calls.length === 3 && f3.calls[2]?.attrs?.ban_duration === BAN_LONG && r3.body.reactivated === false);
    const f4 = fake(DEV_OFF, { managerStoreId: "s2" }); const r4 = await reactivateFlow(f4.deps, "d1");
    check("bb(3-10) 有効化：店長はほかの店の端末に触れない（auth を先に触るので RPC の前に見る）", r4.status === 403 && f4.calls.length === 0);
    const f5 = fake(DEV_ON); const r5 = await reactivateFlow(f5.deps, "d1");
    check("bb(3-11) 有効化：有効な端末は断る（auth を触らない）", r5.status === 409 && f5.calls.length === 0);
  }
  const route = src("app/api/kiosk/provision/route.ts");
  check("bb(3-12) route は 3 つの道を device-flow に任せる（auth は admin・RPC は押した人のログイン）", route.includes("await deactivateFlow(deps, deviceId)") && route.includes("await reissueFlow(deps, deviceId)") && route.includes("await reactivateFlow(deps, deviceId)") && route.includes("await admin.auth.admin.updateUserById(uid, attrs)") && route.includes("const r = await g.supabase.rpc(name, args)"));

  // ── (4) 役から外した 3 つの場面（塊ごとに BEGIN … ROLLBACK）──
  const url = process.env.SUPABASE_DB_URL;
  if (!url) { check("bb(4-0) SUPABASE_DB_URL がある", false); return; }
  const ST = "0f748408-659a-4a94-8efd-8b093efb9dbd", SEAT = "2009fb32-3514-467b-bd5d-2cdfa0efa048";
  const CK = `(select c.id from public.checks c where c.store_id = '${ST}' and c.seat_id = '${SEAT}' and c.created_at = now())`;
  const SETL = `(select l.id from public.check_lines l where l.check_id = ${CK} and l.time_auto and l.fee_kind = 'set')`;
  const headOf = (ago: number) => [
    `insert into public.checks (org_id, store_id, seat_id, status, service_rate, round_unit, round_mode, set_min, set_fee, ext_min, ext_fee, time_per, people, started_at, created_by)
     select s.org_id, s.id, '${SEAT}', 'open', 0, 1, 'round', 60, 4550, 30, 3000, 'person', 3, now() - interval '${ago} minutes', m.user_id
       from public.stores s join public.memberships m on m.store_id = s.id and m.role = 'manager' and m.is_active where s.id = '${ST}' order by m.created_at limit 1`,
    `insert into public.check_lines (org_id, store_id, check_id, kind, pay_group, name_snapshot, unit_price_snapshot, qty, line_total, sort_order, time_auto, fee_kind, block_no)
     select c.org_id, c.store_id, c.id, 'time', 'A', 'セット料金(60分)', 4550, 3, 4550 * 3, 1, true, 'set', 0 from public.checks c where c.id = ${CK}`,
  ];
  const asMgr = [
    `select set_config('request.jwt.claims', json_build_object('sub', u.auth_user_id, 'role', 'authenticated')::text, true), set_config('request.jwt.claim.sub', u.auth_user_id::text, true)
       from public.memberships m join public.users u on u.id = m.user_id where m.store_id = '${ST}' and m.role = 'manager' and m.is_active order by m.created_at limit 1`,
    `set local role authenticated`,
  ];
  const linesQ = `select l.pay_group, l.fee_kind, l.block_no, l.qty, (l.split_src_line_id is not null) split from public.check_lines l where l.check_id = ${CK} and l.kind = 'time' order by l.fee_kind, l.block_no nulls last, l.pay_group`;
  const head = headOf(95);
  const db = new pg.Client({ connectionString: url }); await db.connect();
  const scene = async (steps: string[]): Promise<{ err: string | null; rows: Record<string, unknown>[] }> => {
    await db.query("begin");
    try { let rows: Record<string, unknown>[] = []; for (const s of steps) rows = (await db.query(s)).rows; return { err: null, rows }; }
    catch (e) { return { err: (e as Error).message, rows: [] }; }
    finally { await db.query("rollback"); }
  };
  try {
    const before = (await db.query(`select (select count(*) from public.checks where store_id = '${ST}')::int ck, (select count(*) from public.check_lines where store_id = '${ST}')::int ln`)).rows[0];
    const open = (await db.query(`select count(*)::int n from public.checks where seat_id = '${SEAT}' and status = 'open'`)).rows[0].n;
    check("bb(4-0) 前の確かめ：NOX-VERIFY-A1 の卓に開いた伝票 0", open === 0, { open });
    // 役 版 5 と同じ形：update を使わない（始まりは 95 分前で入れる・NOX-VERIFY-A1 は元から手動＝分ける時に時間を先に反映しない＝check_line_split の 36 行目）
    const tm0 = (await db.query(`select time_mode from public.stores where id = '${ST}'`)).rows[0].time_mode;
    check("bb(4-0b) 前の確かめ：NOX-VERIFY-A1 は手動の店（分ける時に時間を先に反映しない＝外した場面を update なしで書ける前提）", tm0 === "manual", tm0);
    // (13) 3 名で B に 1 名分けてから反映（95 分）＝延長も分けた割合で分かれる・二重にならない
    const s13 = await scene([...head, ...asMgr, `select public.check_line_split(${SETL}, '{"A":2,"B":1}'::jsonb)`, `select public.check_time_charge_apply(${CK})`, linesQ]);
    const r13 = s13.rows.map((r) => `${r.fee_kind}#${r.block_no ?? "-"}:${r.pay_group}${r.qty}${r.split ? "s" : ""}`).sort().join(" ");
    check("bb(4-13) 分けた後の延長は分けた割合に従う（セット A2・B1／延長 #1 A2・#2 A2・分けた延長 B1 が 2 行・二重にならない）", !s13.err && r13 === "extension#-:B1s extension#-:B1s extension#1:A2 extension#2:A2 set#-:B1s set#0:A2", s13.err ?? r13);
    // (15) 同じ形で始まりの時刻を直す＝split copied
    const s15 = await scene([...head, ...asMgr, `select public.check_line_split(${SETL}, '{"A":2,"B":1}'::jsonb)`, `select public.check_time_charge_apply(${CK})`, `select public.check_set_started_at(${CK}, now() - interval '100 minutes', gen_random_uuid())`]);
    check("bb(4-15) 分けて延長も分かれた伝票の始まりの時刻を直す＝ERROR split copied（画面の字は「先に戻してください」）", (s15.err ?? "").includes("split copied") && splitGuardJaOf(s15.err) === SPLIT_ERR_JA["split copied"], s15.err);
    // (18) 手動の店で 3 名を B に 1 名分けてから 2 名が途中で帰る＝split exceeds people（店は元から手動＝update は要らない）
    const s18 = await scene([...headOf(10), ...asMgr, `select public.check_line_split(${SETL}, '{"A":2,"B":1}'::jsonb)`, `select public.check_leave_share(${CK}, 'C', 2, now(), gen_random_uuid())`]);
    check("bb(4-18) 手動の店で分けた後に 2 名が途中で帰る＝ERROR split exceeds people（画面の字は「分けた人数より少なくはできません」）", (s18.err ?? "").includes("split exceeds people") && splitGuardJaOf(s18.err) === SPLIT_ERR_JA["split exceeds people"], s18.err);
    const after = (await db.query(`select (select count(*) from public.checks where store_id = '${ST}')::int ck, (select count(*) from public.check_lines where store_id = '${ST}')::int ln, (select time_mode from public.stores where id = '${ST}') tm`)).rows[0];
    check("bb(4-19) ROLLBACK＝書込 0（伝票・行の数が前と同じ・店の時間の決めは元のまま）", after.ck === before.ck && after.ln === before.ln && after.tm === tm0, { before, after });
  } finally { await db.end(); }
})().then(() => {
  if (fails.length) { console.log(`verify:nox-binb-ui FAIL ${fails.length}（pass ${pass}）`); for (const f of fails) console.log(` - ${f}`); process.exit(1); }
  console.log(`verify:nox-binb-ui ALL PASS (${pass} checks)`);
}).catch((e) => { console.log(`verify:nox-binb-ui FAIL（例外） ${(e as Error).message}`); process.exit(1); });
