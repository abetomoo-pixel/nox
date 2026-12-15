/**
 * verify-nox-e2-time（束 E-2＝始まりの時刻の直し・人数の決め・先の時刻の帰る・終わりの予定・居続けた分・頼み 2-b〜2-d・相談役 12/8 17:45 の件・DB を使わない）:
 *   (1) 純関数（lib/nox/register/e2-time.ts）：時刻の読み・延長の回数（反映と同じ式）・帰る時刻（先の時刻・入店が先の卓は入店の時刻＝案 A）・先払いの延長の目安・帯・人数の窓・削除の止め・断りの字
 *   (2) 画面の配線（register-board.tsx）：旗 3 つ（false の間は今のまま）・入口と窓（S1〜S6）・食い違い 159 の直し・削除のボタンを先に止める
 *   (3) mig の形（0283〜0285＝supabase/migrations）：単一トランザクション・新しい 6 本の二重防御・監査・'leave copied'・'overstay unanswered'
 */
import fs from "node:fs";
import { overstayWhoOf, extLineOfV2, CLOSE_BLOCK_OVERSTAY_JA } from "../lib/nox/register/e2-time"; // ★束 E-2 版 2
import { prepayBadgeOf, stayEndAtOf, STAY_UNPAID_NOTE, STAY_UNPAID_SAVE } from "../lib/nox/register/e2-time"; // ★P（12/9・先払いの札・案 甲）
import { stayUntilInitOf, STAY_UNPAID_NOTE_MANUAL, STAY_UNPAID_DROP, STAY_UNPAID_DROP_MANUAL, STAY_UNPAID_NEED_TIME } from "../lib/nox/register/e2-time"; // ★P 版 2・版 3（12/9・相談役の答え 2・3・問い 2・3 の答え）
import { startedAtFixOf, extBlocksOf, leaveTimeOf, leaveClampNoteOf, leaveFutureExtOf, overstayDueOf, joinAskOf, lineQtyFixableOf, removeBlockedByCopyOf, e2ErrJa, timeNearOf, LEAVE_COPIED_JA } from "../lib/nox/register/e2-time";
import { MIG_0283_APPLIED, MIG_0284_APPLIED, MIG_0285_APPLIED, mig0285On, __set0285ForTest } from "../lib/nox/rules-0175/flag";
const src = (p: string) => fs.readFileSync(p, "utf8").replace(/\r/g, "");
let pass = 0; const fails: string[] = [];
const check = (label: string, ok: boolean, detail?: string) => { if (ok) pass++; else fails.push(`${label}${detail ? `: ${detail}` : ""}`); };
const hm = (ms: number) => { const d = new Date(ms); return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };

// (1) 純関数（時刻は手元の時計の 20:00 開卓の例）
const base = new Date(2026, 11, 8, 20, 0, 0, 0).getTime(); const at = (min: number) => base + min * 60_000;
check("e2(1-1) 延長の回数＝反映の式：60 分 0・61 分 1・90 分 1・95 分 2・75 分（20:20 開卓の 21:35）1", extBlocksOf(base, at(60), 60, 30) === 0 && extBlocksOf(base, at(61), 60, 30) === 1 && extBlocksOf(base, at(90), 60, 30) === 1 && extBlocksOf(base, at(95), 60, 30) === 2 && extBlocksOf(at(20), at(95), 60, 30) === 1);
{ const r = startedAtFixOf("20:20", base, at(95)); check("e2(1-2) 着席の直し 20:20（今 21:35）＝通る", r.ms === at(20) && r.err === null, JSON.stringify(r)); }
{ const r = startedAtFixOf("21:50", base, at(95)); check("e2(1-3) 着席の直し 今より先（21:50）は前の日に読まれ営業日の外＝断る", r.ms === null && r.err !== null, JSON.stringify(r)); }
{ const r = leaveTimeOf("21:30", base, at(40), { allowFuture: true, clampFutureStart: true }); check("e2(1-4) 帰る時刻 21:30（今 20:40）＝先の時刻（0285 の後）", r.ms === at(90) && !r.clamped && r.err === null, JSON.stringify(r)); }
{ const r = leaveTimeOf("21:30", base, at(40), { allowFuture: false, clampFutureStart: true }); check("e2(1-5) 先の時刻は 0285 の前は不可", r.ms === null && r.err === "future"); }
{ const s19 = new Date(2026, 11, 8, 19, 0).getTime(), now = new Date(2026, 11, 8, 17, 45).getTime();
  const r = leaveTimeOf("17:45", s19, now, { allowFuture: false, clampFutureStart: true });
  check("e2(1-6) 入店が先（19:00・今 17:45）の卓で 17:45＝入店の時刻で記録（案 A）・字", r.ms === s19 && r.clamped && leaveClampNoteOf(hm(s19)) === "セットの開始（19:00）より前です。開始の時刻で記録します", JSON.stringify(r));
  const r2 = leaveTimeOf("17:45", s19, now, { allowFuture: false, clampFutureStart: false });
  check("e2(1-7) 入店が先の卓で案 A を使わない時は入店より前＝断る（前の時刻の卓と同じ）", r2.ms === null && r2.err === "before_start"); }
{ const r = leaveTimeOf("20:30", base, at(75), { allowFuture: false, clampFutureStart: true }); check("e2(1-8) 入店が前の卓（20:00・今 21:15）で 20:30＝今までどおり通る", r.ms === at(30) && !r.clamped); }
check("e2(1-9) 0 時をまたぐ：23:30 開卓の 00:10 は翌日", timeNearOf("00:10", new Date(2026, 11, 8, 23, 30).getTime()) === new Date(2026, 11, 9, 0, 10).getTime());
{ const f = leaveFutureExtOf({ startMs: base, leftMs: at(90), nowMs: at(40), setMin: 60, extMin: 30, extFee: 3000, n: 1, auto: true, haveAutoBlocks: 0, haveManualLines: 0, personUnit: true, extend: true });
  check("e2(1-10) 先払いの延長の目安（例 1：21:30 まで・自動の店）＝#1 の 1 回 3,000", f.blocks === 1 && f.subtotal === 3000, JSON.stringify(f));
  const g = leaveFutureExtOf({ startMs: base, leftMs: at(150), nowMs: at(40), setMin: 60, extMin: 30, extFee: 3000, n: 1, auto: false, haveAutoBlocks: 0, haveManualLines: 1, personUnit: true, extend: true });
  check("e2(1-11) 手動の店（E2-Q3 A）：22:30 まで＝要る 3 回 − A の延長の行 1＝2 回 6,000", g.blocks === 2 && g.subtotal === 6000, JSON.stringify(g)); }
{ const lv = [{ id: "l1", mode: "share", n: 1, left_at: new Date(at(90)).toISOString(), pay_group: "B", paid_until: new Date(at(90)).toISOString(), prepaid: true, settled_at: null }, { id: "l2", mode: "share", n: 1, left_at: new Date(at(30)).toISOString(), pay_group: "C", paid_until: new Date(at(30)).toISOString(), prepaid: false, settled_at: null }];
  const a = overstayDueOf(lv, null, null, at(80)), b = overstayDueOf(lv, new Date(at(90)).toISOString(), null, at(95));
  check("e2(1-12) 帯：時刻の前は出ない・先払いでない記録は出ない・時刻を過ぎたら記録と卓の全員", a.leaves.length === 0 && !a.table && b.leaves.length === 1 && b.leaves[0].id === "l1" && b.table); }
check("e2(1-13) 「＋」の窓：人数単位でセットの額がある伝票だけ", joinAskOf({ set_unit: "person", time_per: "person", set_fee: 5000 }) && !joinAskOf({ set_unit: "table", time_per: "person", set_fee: 5000 }) && !joinAskOf({ set_unit: null, time_per: "person", set_fee: 0 }));
check("e2(1-14) 人数を直す：人数単位のセットと延長の行だけ", lineQtyFixableOf({ fee_kind: "set" }, { time_per: "person" }) && lineQtyFixableOf({ fee_kind: "extension" }, { ext_unit: "person", time_per: "table" }) && !lineQtyFixableOf({ fee_kind: "extension" }, { ext_unit: "table", time_per: "person" }) && !lineQtyFixableOf({ fee_kind: "vip_charge" }, { time_per: "person" }));
{ const cps = [{ leave_src_line_id: "x", pay_group: "B" }, { leave_src_line_id: "y", pay_group: "C" }];
  check("e2(1-15) 削除の止め（頼み 2-c）：写した行の会計に入金＝'group paid'・入金なしの時間の行（block_no）＝'time line'・入金なしの手の行＝押せる・写した行の無い行＝押せる",
    removeBlockedByCopyOf({ id: "x" }, cps, new Set(["B"])) === "group paid" && removeBlockedByCopyOf({ id: "y", block_no: 1 }, cps, new Set(["B"])) === "time line" && removeBlockedByCopyOf({ id: "y", block_no: null }, cps, new Set(["B"])) === null && removeBlockedByCopyOf({ id: "z" }, cps, new Set(["B"])) === null); }
check("e2(1-16) 断りの字：leave copied・overstay unanswered・has leave share・bad started_at・no join set・bad qty（英字を出さない）",
  e2ErrJa("leave copied") === LEAVE_COPIED_JA && /答えがありません/.test(e2ErrJa("overstay unanswered") ?? "") && /直せません/.test(e2ErrJa("has leave share") ?? "") && /着席の時刻/.test(e2ErrJa("bad started_at") ?? "") && /セットを足せません/.test(e2ErrJa("no join set") ?? "") && /1〜50/.test(e2ErrJa("bad qty") ?? "") && e2ErrJa("something else") === null);

check("e2(1-17) ★0286 VIP の行の「人数を直す」：旗の時だけ・入店の VIP チャージ＝vip_charge_unit・VIP 料金（延長）＝vip_ext_snap の unit（サーバの対象と同じ）",
  !lineQtyFixableOf({ fee_kind: "vip_charge", time_auto: true }, { time_per: "person", vip_charge_unit: "person" }) && lineQtyFixableOf({ fee_kind: "vip_charge", time_auto: true }, { time_per: "person", vip_charge_unit: "person" }, true)
  && !lineQtyFixableOf({ fee_kind: "vip_charge", time_auto: true }, { time_per: "person", vip_charge_unit: "table" }, true) && lineQtyFixableOf({ fee_kind: "vip_charge", time_auto: false }, { time_per: "person", vip_ext_snap: { unit: "person" } }, true)
  && !lineQtyFixableOf({ fee_kind: "vip_charge", time_auto: false }, { time_per: "person", vip_ext_snap: null }, true));
{ const s0 = new Date(2026, 11, 8, 21, 33, 40).getTime(), n0 = new Date(2026, 11, 8, 21, 33, 50).getTime();
  const a1 = leaveTimeOf("21:33", s0, n0, { allowFuture: true, clampFutureStart: true, sameMinute: true }), a2 = leaveTimeOf("21:33", s0, n0, { allowFuture: true, clampFutureStart: true }), a3 = leaveTimeOf("21:32", s0, n0, { allowFuture: true, clampFutureStart: true, sameMinute: true });
  check("e2(1-18) ★版 2 の a：入店（21:33:40）と同じ分の 21:33＝入店の時刻で通す（字は出さない）・旗の外は今のまま断る・前の分は断る", a1.ms === s0 && a1.sameMinute === true && !a1.clamped && a2.ms === null && a2.err === "before_start" && a3.ms === null, JSON.stringify({ a1, a2, a3 })); }
check("e2(1-19) ★版 2 の d：帯のどの方（会計・人数・帰る時刻／卓の全員）", overstayWhoOf({ group: "B", n: 1, hm: "21:30", table: false }) === "会計 B・1名・21:30に帰る方" && overstayWhoOf({ group: "A", n: 3, hm: "22:00", table: true }) === "卓の全員（3名・22:00まで先払い）"); /* ★12/9（Agoora「先払いでいい」）: 前の字「卓の全員（3名・22:00で終わり）」 */
check("e2(1-20) ★版 2 の f：新しい版の回に結ばれる行（延長指名料・手の延長・手の VIP 料金（延長））＝自動の行とセットは対象外", extLineOfV2({ fee_kind: "ext_hon_shimei" }) && extLineOfV2({ fee_kind: "extension", time_auto: false }) && extLineOfV2({ fee_kind: "vip_charge", time_auto: false, kind: "charge" }) && !extLineOfV2({ fee_kind: "extension", time_auto: true }) && !extLineOfV2({ fee_kind: "set", time_auto: false }));
// (2) 画面の配線
const rb = src("app/(manage)/register/register-board.tsx");
check("e2(2-1) 旗 3 つは true（★2026-12-08 18:52 0283〜0285 を当てた後・相談役 12/8 夜の 4 の 1 対 1）・0285 は 0284 も要る", MIG_0283_APPLIED === true && MIG_0284_APPLIED === true && MIG_0285_APPLIED === true && mig0285On() === true);
__set0285ForTest(true); check("e2(2-2) 旗の上書きは試験だけ", mig0285On() === true); __set0285ForTest(null);
check("e2(2-3) S1 着席の時刻を直す：店長以上・端末の腕は出さない・入金が 1 件も無い時・check_set_started_at に冪等キー", rb.includes("mig0283On() && isManagerUp && !kioskNoms && payments.length === 0") && rb.includes(`supabase.rpc("check_set_started_at", { p_check_id: check.id, p_started_at: new Date(r.ms).toISOString(), p_idem_key: crypto.randomUUID() })`));
check("e2(2-4) 人数の「＋」：0283 の後は窓（足す＝check_people_join・人数だけ＝check_set_people）・前の確かめは旗 false の時だけ", rb.includes("setJoinAsk(next - check.people); return;") && rb.includes(`supabase.rpc("check_people_join", { p_check_id: check.id, p_n: joinAsk, p_idem_key: crypto.randomUUID() })`) && rb.includes("if (!mig0283On() && next != null && check.people != null && next > check.people"));
check("e2(2-5) 人数を直す：check_line_set_qty・入金のあった会計の行には出さない", rb.includes(`supabase.rpc("check_line_set_qty", { p_line_id: qtyFix.id, p_qty: q })`) && rb.includes("!lineGate(l.pay_group) && lineQtyFixableOf(l,"));
check("e2(2-6) 削除のボタンを先に止める（頼み 2-c）：写した行の読み・押せない印と字", rb.includes(`.not("leave_src_line_id", "is", null)`) && rb.includes("disabled={lineGate(l.pay_group) || (mig0283On() && removeBlockedByCopyOf(l, copies, paidGroupSet) != null)") /* ★版 2 の f：後ろに新しい版の回の行の止めが続く */);
check("e2(2-7) 途中で帰る：0284 は入店が先の卓を入店の時刻で（案 A）・初めの値は max(今, 入店)・0285 は先の時刻", rb.includes("leaveTimeOf(leaveTime, startMs, nowMs0, { allowFuture: mig0285On(), clampFutureStart: true") /* ★版 2 の a：後ろに sameMinute が続く */ && rb.includes("Math.max(Date.now(), new Date(check.started_at).getTime())") && rb.includes("data-leave-time-clamp"));
check("e2(2-8) S3〜S6：終わりの予定（入金の前だけ）・帯（帰りました／まだいらっしゃる）・確定の断り・入金の窓の先払いの 1 行", rb.includes(`supabase.rpc("check_set_end_at"`) && rb.includes(`supabase.rpc("check_overstay_settle"`) && rb.includes(`supabase.rpc("check_overstay_add"`) && rb.includes("mig0285On() ? e2ErrJa(error.message) : null") && rb.includes("（先払い "));
check("e2(2-9) 食い違い 159：人数・席・相席・合算・指名・付け替えは offDutyJa()・領収書は「操作できます」の型・相席の 'not found' と 'billing locked'",
  !/includes\("off duty"\) \? "出勤してからレジを開けます"/.test(rb) && !rb.includes(`if (msg.includes("off duty")) return "出勤してからレジを開けます"; // ★0190（裁定436 ①a）: check_add_seat`) && rb.includes(`m.includes("off duty") ? offDutyActionTextOf(OFF_DUTY_STORE) // ★束 E-2（食い違い 159）`) && rb.includes(`return "その席は見つかりません（画面を開き直してください）"`));
check("e2(2-10) 'leave copied' の字は席の移動と時間の 2 か所", (rb.match(/includes\("leave copied"\)\) return LEAVE_COPIED_JA/g) ?? []).length === 2);

// (3) mig の形
const M = ["0283_started_at_people_583.sql", "0284_leave_future_583.sql", "0285_overstay_583.sql"].map((f) => src("supabase/migrations/" + f));
check("e2(3-1) 3 本とも単一トランザクション（begin; が 1 つ・最後が commit;）・冒頭に名前と検証クエリの置き場", M.every((m) => (m.match(/^begin;$/gm) ?? []).length === 1 && /commit;\s*$/.test(m) && /^-- 028[345]_/.test(m) && m.includes("ver.sql")));
for (const [f, sig] of [["check_people_join", "uuid, integer, uuid"], ["check_line_set_qty", "uuid, integer"], ["check_set_started_at", "uuid, timestamptz, uuid"], ["check_set_end_at", "uuid, timestamptz, uuid"], ["check_overstay_add", "uuid, uuid, timestamptz, integer, uuid"], ["check_overstay_settle", "uuid, uuid"]] as const) {
  const all = M.join("\n");
  check(`e2(3-2) ${f}：revoke public, anon・grant authenticated・security definer・監査`, all.includes(`revoke execute on function public.${f}(${sig}) from public, anon;`) && all.includes(`grant execute on function public.${f}(${sig}) to authenticated;`) && new RegExp(`public\\.${f}\\([^)]*\\)\\s*returns jsonb language plpgsql security definer set search_path = public`).test(all) && all.includes(`audit_log_write('${f}'`));
}
check("e2(3-3) 0283：'leave copied'（反映 2 か所・席の移動 2 か所）・check_set_started_at の柵（has payments・has leave share・has ext cancel・bad started_at）", (M[0].match(/raise exception 'leave copied'/g) ?? []).length >= 4 && ["'has payments'", "'has leave share'", "'has ext cancel'", "'bad started_at'"].every((k) => M[0].includes(k)));
check("e2(3-4) 0283：check_set_people は行を動かさない（合流セットの insert・セットの qty の update・VIP の update が無い）", (() => { const a = M[0].indexOf("CREATE OR REPLACE FUNCTION public.check_set_people"); const b = M[0].indexOf("create or replace function public.check_people_join"); const f = M[0].slice(a, b); return a > 0 && !/insert into public\.check_lines/.test(f) && !/update public\.check_lines/.test(f) && f.includes("set_frozen = case when p_people is distinct from v_chk.people then true else set_frozen end"); })());
check("e2(3-5) 0284：列 6・帰る時刻の柵（入店が先の卓は入店の時刻）・先払いの印", ["add column end_at", "add column end_settled_at", "add column paid_until", "add column prepaid", "add column settled_at", "add column settled_by"].every((k) => M[1].includes(k)) && (M[1].match(/v_clamped := true/g) ?? []).length === 2);
check("e2(3-6) 0285：check_close の 'overstay unanswered'", M[2].includes("raise exception 'overstay unanswered'"));

{ const rb2 = src("app/(manage)/register/register-board.tsx"), pc = src("components/nox/pending-card.tsx");
  check("e2(2-11) ★版 2 の a：窓は旗 0287 で同じ分を通す", rb2.includes("sameMinute: mig0287On()"));
  check("e2(2-12) ★版 2 の c：registerErrJa の部品 1 つ（手の行・カード手数料・ドリンクの行・入金・伝票の取消）・ホームのカードは店の punch_mode", rb2.includes('const registerErrJa = (m: string): string => (m.includes("off duty") ? offDutyJa() : rpcErrJaCommon(m));') && rb2.split("registerErrJa(error.message)").length - 1 >= 5 && pc.includes("offDutyActionTextOf(storeDecidesPunchOf("));
  check("e2(2-13) ★版 2 の d・e・f：帯のどの方（2 本以上）・「会計を完了」を先に止める（字）・新しい版の回の行の削除", rb2.includes("rows.length >= 2 && <span data-overstay-who") && rb2.includes("disabled={!allCovered || closeOverstayBlock}") && rb2.includes(CLOSE_BLOCK_OVERSTAY_JA.slice(0, 0) + "CLOSE_BLOCK_OVERSTAY_JA}") && rb2.includes("data-remove-ext-v2")); }
{ const m7 = src("supabase/migrations/0287_leave_same_minute_ext_sum.sql");
  check("e2(3-7) ★0287：単一トランザクション・同じ分の柵 2 つ・返りの延長の額は全部の会計", (m7.match(/^begin;$/gm) ?? []).length === 1 && m7.trimEnd().endsWith("commit;") && m7.split("date_trunc('minute', v_left) = date_trunc('minute', v_chk.started_at)").length - 1 === 2 && m7.includes("where l.check_id = p_check_id and l.fee_kind = 'extension';")); }
// ★P（12/9・Agoora「あるべき形でいい」・相談役の答え 1〜8）: 先払いの札と案 甲
{ const E = new Date(at(90)).toISOString(); const P = (now: number, paidA: boolean, settled: string | null = null) => prepayBadgeOf({ endAt: E, endSettledAt: settled, paidA, nowMs: now });
  check("e2(1-21) ★P 先払いの札：end_at が無い＝null（今の札のまま）", prepayBadgeOf({ endAt: null, endSettledAt: null, paidA: true, nowMs: at(80) }) === null && prepayBadgeOf({ endAt: undefined, endSettledAt: null, paidA: false, nowMs: at(80) }) === null);
  const a = P(at(89), true), a2 = P(at(89) + 30_000, true), b = P(at(90), true), c = P(at(91), true), c2 = P(at(91) - 1, true);
  check("e2(1-22) ★P 入金あり（答え 1）：1 分前＝「先払い済み・21:30まで あと1分」・30 秒前も 1 分・ちょうど＝「居続け 0分」（赤）・1 分後＝「居続け 1分」・1 分後の 1ms 前＝0 分",
    a?.kind === "paid" && a.label === "先払い済み・21:30まで あと1分" && a.tone === "ok" && a2?.label === "先払い済み・21:30まで あと1分" && b?.kind === "over" && b.label === "居続け 0分" && b.tone === "bad" && c?.label === "居続け 1分" && c.min === 1 && c2?.label === "居続け 0分", JSON.stringify({ a, b, c, c2 }));
  const u = P(at(89), false), u0 = P(at(90), false), u1 = P(at(91), false);
  check("e2(1-23) ★P 入金 0 件（答え 2）：時刻の前＝「21:30まで（未入金）」（あとは出さない）・ちょうど＝「居続け 0分（未入金）」・1 分後＝「居続け 1分（未入金）」（赤）",
    u?.kind === "unpaid" && u.label === "21:30まで（未入金）" && u.tone === "ok" && u0?.label === "居続け 0分（未入金）" && u0.tone === "bad" && u1?.label === "居続け 1分（未入金）", JSON.stringify({ u, u0, u1 }));
  const s1 = P(at(120), true, new Date(at(100)).toISOString()), s0 = P(at(120), false, new Date(at(100)).toISOString());
  check("e2(1-24) ★P 答えた後（end_settled_at）は数えない：「先払い済み・21:30まで」／「21:30まで（未入金）」", s1?.kind === "settled" && s1.label === "先払い済み・21:30まで" && s1.tone === "ok" && s0?.label === "21:30まで（未入金）", JSON.stringify({ s1, s0 }));
  const n1 = prepayBadgeOf({ endAt: new Date(at(120)).toISOString(), endSettledAt: null, paidA: true, nowMs: at(100) });
  check("e2(1-25) ★P 答えの後に end_at が進んだ（まだいらっしゃる＝22:00 まで）＝新しい時刻から数え直す（答え 4）", n1?.label === "先払い済み・22:00まで あと20分", JSON.stringify(n1));
  check("e2(1-26) ★P 手動の店も同じ字（答え 8）＝札の関数は店の形を受け取らない（引数 1 つ・endAt／endSettledAt／paidA／nowMs だけ）", prepayBadgeOf.length === 1);
  check("e2(1-27) ★P 案 甲（答え 3）：何時までが今より先＝その時刻・今と同じ／前＝null（先払いの時刻を外す）・字", stayEndAtOf(at(100), at(95)) === new Date(at(100)).toISOString() && stayEndAtOf(at(95), at(95)) === null && stayEndAtOf(at(94), at(95)) === null && STAY_UNPAID_SAVE === "時刻を保存" && STAY_UNPAID_NOTE.includes("先払いの時刻を外して今まで数えます")); }
  { const ui = (o: { paidA?: boolean; table?: boolean; endMin?: number | null; endSec?: number; extMin?: number | null; nowMin: number; nowSec?: number }) => stayUntilInitOf({ table: o.table ?? true, paidA: o.paidA ?? false, endAt: o.endMin == null ? null : new Date(at(o.endMin) + (o.endSec ?? 0) * 1000).toISOString(), extMin: o.extMin === undefined ? 30 : o.extMin, startedAt: new Date(at(0)).toISOString(), nowMs: at(o.nowMin) + (o.nowSec ?? 0) * 1000 });
  check("e2(1-28) ★P 版 3（問い 2 の答え）：初めの値＝先払いの時刻＋延長 n 回分のうち今より後の最初の時刻（先払い 21:00・延長 30 分）",
    ui({ endMin: 60, nowMin: 65 }) === at(90)        // 1 回分の内
    && ui({ endMin: 60, nowMin: 89 }) === at(90)     // 区切り（21:30）の 1 分前＝21:30
    && ui({ endMin: 60, nowMin: 90 }) === at(120)    // ちょうど区切りの分（21:30:00）＝次の 22:00（今と同じは「今より後」でない）
    && ui({ endMin: 60, nowMin: 90, nowSec: 30 }) === at(120) // 区切りの分の中（21:30:30）＝22:00
    && ui({ endMin: 60, nowMin: 91 }) === at(120)    // 区切りの 1 分後＝22:00
    && ui({ endMin: 60, nowMin: 100 }) === at(120)   // 居続けが延長 1 回分より長い（40 分）＝22:00
    && ui({ endMin: 60, nowMin: 151 }) === at(180)   // 3 回分を過ぎた＝23:00
    && ui({ endMin: 60, endSec: 45, nowMin: 90, nowSec: 30 }) === at(120)); // 先払いの時刻に秒がある：21:30:45 は分に切ると 21:30＝今以前＝次の 22:00
  check("e2(1-28b) ★P 版 3（問い 3 の答え）：延長の分が 0 か空＝空（null）・入店から 24 時間を超える＝空・入金あり／途中で帰る方／先払いなし＝今のまま「今」",
    ui({ endMin: 60, extMin: 0, nowMin: 65 }) === null && ui({ endMin: 60, extMin: null, nowMin: 65 }) === null
    && ui({ endMin: 60, nowMin: 1430 }) === at(1440) // ちょうど 24 時間（サーバは started_at＋24 時間まで通す）
    && ui({ endMin: 60, nowMin: 1440 }) === null     // 次の区切りが 24 時間を超える
    && ui({ paidA: true, endMin: 60, nowMin: 65 }) === at(65) && ui({ table: false, endMin: 60, nowMin: 65 }) === at(65) && ui({ endMin: null, nowMin: 65 }) === at(65)
    && STAY_UNPAID_NEED_TIME === "何時までかを入れてください。"); }
  check("e2(1-29) ★P 版 2（答え 2・3）：外す時の 1 行・手動の店の窓の字", STAY_UNPAID_DROP === "先払いの時刻を外します。今までの分を数え直します。" && STAY_UNPAID_DROP_MANUAL === "先払いの時刻を外します。"
    && STAY_UNPAID_NOTE_MANUAL === "まだ入金がありません。今より先の時刻ならその時刻までにします。今の時刻か前なら先払いの時刻を外します。延長は延長のボタンで足してください。");
{ const rb3 = src("app/(manage)/register/register-board.tsx");
  check("e2(2-14) ★P 卓一覧の読み：checks に end_at・end_settled_at（旗 0285 の後ろ）・end_at のある卓だけ payments を 1 クエリ・会計 A で判定・読めない時は札を出さない",
    rb3.includes(`+ (mig0285On() ? ", end_at, end_settled_at" : "")`) && rb3.includes(`supabase.from("payments").select(("check_id, pay_group" + (migLeaveYOn() ? ", leave_id" : "")) as "check_id, pay_group").in("check_id", endIds)`) /* ★12/15（便 4・相談役の合図）: 案 Y（8928d565・12/11）で leave_id を読む形に変わった＝今の形に合わせた */ && rb3.includes(`(!mig0281On() || (p.pay_group || "A") === "A") && !(migLeaveYOn() && p.leave_id)`) && rb3.includes("if (!payErr) {") && rb3.includes("setOpenPrepay(pp);"));
  const fl = rb3.indexOf("const pb = mig0285On() && openPrepay[s.id] ? prepayBadgeOf({ ...openPrepay[s.id], nowMs }) : null;");
  check("e2(2-15) ★P 卓一覧の札：初回の札の後・延長の回数（timeStatusOf）の前・印 data-prepay-badge・色の部品",
    fl > rb3.indexOf("if (fvb) return <div className=\"stay num\" data-first-visit-badge") && fl < rb3.indexOf("const ts = timeStatusOf(new Date(openStarted[s.id]).getTime()") && rb3.includes("data-prepay-badge={pb.kind} style={prepayToneStyle(pb.tone)}") && rb3.includes(`tone === "bad" ? { color: "var(--bad)", fontWeight: 800, background: "var(--danger-soft)"`));
  const hd = rb3.indexOf("prepayBadgeOf({ endAt: check.end_at, endSettledAt: check.end_settled_at, paidA: aGate, nowMs })");
  check("e2(2-16) ★P 卓の画面の中：同じ札（入金の判定は aGate）・初回の札の後・「延長 N 回目」の前・フロアへ戻ると読み直す",
    hd > 0 && hd < rb3.indexOf("const ts = timeStatusOf(new Date(check.started_at).getTime(), nowMs, check.set_min, check.ext_min);") && rb3.includes("if (mig0285On()) void loadOpenMap(); // ★P"));
  check("e2(2-17) ★P 案 甲：卓の全員で入金なし＝check_set_end_at（stayEndAtOf）・入金ありと途中で帰る方は今のまま check_overstay_add（data-stay-add は残す）",
    rb3.includes("const viaEnd = stay.leaveId == null && !aGate;") && rb3.includes(`supabase.rpc("check_set_end_at", { p_check_id: check.id, p_end_at: stayEndAtOf(lt.ms, Date.now()), p_idem_key: crypto.randomUUID() })`) && rb3.includes("data-stay-end-save=\"1\"") && rb3.includes("data-stay-add=\"1\"") && rb3.includes("if (viaEnd) { await saveEnd(); return; }")); }
{ const rb3 = src("app/(manage)/register/register-board.tsx");
  check("e2(2-18) ★P 版 2：初めの値（stayUntilInitOf）・外す時の 1 行（data-stay-drop）・手動の店は 1 本の字（前の手動の注の行は窓に無い）",
    rb3.includes("until: ((u) => (u == null ? \"\" : hhmmOf(u)))(stayUntilInitOf({ table: r.leaveId == null, paidA: aGate, endAt: check.end_at, extMin: check.ext_min, startedAt: check.started_at, nowMs: Date.now() }))")
    && rb3.includes("{viaEnd && lt.ms == null && <p data-stay-need-time=\"1\"") && rb3.includes("data-stay-end-save=\"1\" style={{ ...t.btnGold, minHeight: 44, padding: \"0 18px\" }} disabled={stay.busy || lt.ms == null}")
    && rb3.includes("{viaEnd && lt.ms != null && stayEndAtOf(lt.ms, nowMs0) == null && <p data-stay-drop=\"1\"") && rb3.includes("{timeMode === \"auto\" ? STAY_UNPAID_DROP : STAY_UNPAID_DROP_MANUAL}")
    && rb3.includes('{STAY_UNPAID_STATE}<HelpQ spot="ext.stay" />') /* ★字の便 2: 居続けの説明は［？］NX-0449 へ */ && !rb3.includes("{viaEnd && timeMode !== \"auto\" && <p")); }
if (fails.length) { console.error(`FAIL ${fails.length} 件 / pass ${pass}`); for (const f of fails) console.error(" - " + f); process.exit(1); }
console.log(`verify:nox-e2-time OK ${pass} checks（束 E-2＝0283〜0285・人数の決め・17:45 の件）`);
