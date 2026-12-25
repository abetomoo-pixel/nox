/*
 * verify:nox-past-checks — 過去の伝票を見る（相談役 12/3 13:44・束 N1 の次）。DB 不触（純関数＋逐語 grep）。
 *  1 期間（★便 5: 日の送りと 6 つの札）の区間＝bizDateRange と同じ規則（伝票は started_at で営業日に帰属）
 *  2 絞り（卓・キャスト・お客様）・選び肢は読んだ伝票に出てくる物だけ・名前の読めないお客様は選び肢に出さない
 *  3 取消済み（void）は店長以上だけ（案 A）・伝票の取消のボタンは今日の営業日の会計済みの伝票だけ（期間を広げても）
 *  4 中身の窓が読むのは checks・check_lines・payments・check_nominations・check_customers・customers・receipt_issues（店長以上）だけ・書込（rpc）は無い
 *  5 キャストのレジには一覧ごと出さない（castLevel === null の柵は今のまま）
 *  ・お金の式（lib/nox/pay.ts・check_close）と権限（auth_*・RLS・route の柵）には触れない＝mig は無い
 */
import fs from "node:fs";
import { bizDateRange } from "../lib/nox/biz-date";
import { HIST_READ_NG, REG_FLOOR_HINT, histBoundsOf, histBreakdownOf, histHeadTextOf, histMethodSharesOf, histPresetRangeOf, histRangeOf, histReadAllOf, histShiftOf, histSumsOf, histTimeOf, regTabsOf } from "../lib/nox/register/history";
import { dueBreakdownOf } from "../lib/nox/check-calc";
import { pastCastNameOf, pastCutOf, pastMissingCastIdsOf, pastOverTextOf } from "../lib/nox/register/past-checks";
import { PAST_LIMIT, filterPastRows, pastFilterOptionsOf, pastLinesByGroupOf, pastRowOf, pastVoidVisibleOf, pastVoidableOf, payMethodJa, nomKindJa } from "../lib/nox/register/past-checks";

let pass = 0; const fails: string[] = [];
const check = (label: string, ok: boolean, detail?: unknown) => { if (ok) pass++; else fails.push(`${label}${detail !== undefined ? `: ${JSON.stringify(detail)}` : ""}`); };
const src = (p: string) => fs.readFileSync(p, "utf8");

// 1 期間
// ★レジの便 5（相談役 12/22）: 期間は日の送りと 6 つの札（週は月曜から・今日より先へは送れない）
const R = (r: { from: string; to: string } | null) => (r ? `${r.from}..${r.to}` : "null");
check("past(1-1) 札 6 つの期間（12/3 木が今日）", (["today", "yesterday", "week", "lastweek", "month", "lastmonth"] as const).map((k) => R(histPresetRangeOf(k, "2026-12-03"))).join() === "2026-12-03..2026-12-03,2026-12-02..2026-12-02,2026-11-30..2026-12-03,2026-11-23..2026-11-29,2026-12-01..2026-12-03,2026-11-01..2026-11-30");
check("past(1-2) ‹ ›＝同じ長さの前と次・先へは送れない", R(histShiftOf(histRangeOf("day", "2026-12-01", "2026-12-03"), -1, "2026-12-03")) === "2026-11-30..2026-11-30" && histShiftOf(histRangeOf("day", "2026-12-03", "2026-12-03"), 1, "2026-12-03") === null && histShiftOf(histRangeOf("week", "2026-12-03", "2026-12-03"), 1, "2026-12-03") === null && R(histShiftOf(histRangeOf("month", "2026-01-15", "2026-12-03"), -1, "2026-12-03")) === "2025-12-01..2025-12-31");
const hb = histBoundsOf({ from: "2026-11-27", to: "2026-12-03" }, "06:00"), hb5 = histBoundsOf({ from: "2026-12-03", to: "2026-12-03" }, "05:00");
check("past(1-3) 読む区間＝bizDateRange と同じ（日報と同じ営業日の数え方）", hb.startIso === bizDateRange("2026-11-27", "06:00").startIso && hb.endIso === bizDateRange("2026-12-03", "06:00").endIso && hb5.startIso === bizDateRange("2026-12-03", "05:00").startIso && hb5.endIso === bizDateRange("2026-12-03", "05:00").endIso);
check("past(1-4) 時刻＝切り替えまでは 25:00 の形・それより後は「翌 11:34」・2 日より後は日付つき", histTimeOf("2026-12-04T01:00:00+09:00", "2026-12-03", "06:00") === "25:00" && histTimeOf("2026-12-04T05:59:00+09:00", "2026-12-03", "06:00") === "29:59" && histTimeOf("2026-12-04T11:34:00+09:00", "2026-12-03", "06:00") === "翌 11:34" && histTimeOf("2026-12-05T11:34:00+09:00", "2026-12-03", "06:00") === "12/5（土） 11:34" && histTimeOf(null, "2026-12-03", "06:00") === "—");

// 2 絞り
const raw = (id: string, seat: string, casts: string[], custs: [string, string | null][], status = "closed", started = "2026-12-03T22:00:00+09:00") => pastRowOf({
  id, seat_id: seat, started_at: started, closed_at: started, total: 10000, status, people: 2, voided_at: null, void_reason: null,
  check_nominations: casts.map((c) => ({ cast_id: c })),
  check_customers: custs.map(([c, n], i) => ({ customer_id: c, position: i, customers: n === null ? null : [{ name: n }] })),
});
const rows = [raw("a", "s1", ["k1"], [["c1", "山田"]]), raw("b", "s2", ["k1", "k2"], [["c2", null]]), raw("c", "s1", [], [])];
check("past(2-1) 卓で絞る", filterPastRows(rows, { seatId: "s1", castId: "", customerId: "" }).map((r) => r.id).join() === "a,c");
check("past(2-2) キャストで絞る（指名・着席の行があれば）", filterPastRows(rows, { seatId: "", castId: "k2", customerId: "" }).map((r) => r.id).join() === "b");
check("past(2-3) お客様で絞る", filterPastRows(rows, { seatId: "", castId: "", customerId: "c1" }).map((r) => r.id).join() === "a");
check("past(2-4) 絞りなし＝全部", filterPastRows(rows, { seatId: "", castId: "", customerId: "" }).length === 3);
const opts = pastFilterOptionsOf(rows, [{ id: "s1", name: "1番" }, { id: "s2", name: "2番" }, { id: "s3", name: "3番" }], [{ id: "k1", name: "玲奈" }, { id: "k2", name: "美咲" }, { id: "k3", name: "未出" }]);
check("past(2-5) 選び肢は読んだ伝票に出てくる物だけ（s3・k3 は出さない）", opts.seats.length === 2 && opts.casts.length === 2);
check("past(2-6) 名前の読めないお客様は選び肢に出さない・注を出す", opts.customers.length === 1 && opts.customers[0].name === "山田" && opts.hiddenCustomers === true);
check("past(2-7) 埋め込みが 1 件（配列でない）でも読める", pastRowOf({ id: "x", seat_id: null, started_at: "2026-12-03T22:00:00+09:00", closed_at: null, total: 0, status: "closed", check_nominations: { cast_id: "k9" }, check_customers: null }).castIds.join() === "k9");
check("past(2-8) 見出しの字＝営業日・件数・うち取消・絞り込み中は額・300 件で切れた時は「切れています」", histHeadTextOf({ range: { from: "2026-12-21", to: "2026-12-21" }, shown: [{ status: "closed", total: 100 }, { status: "closed", total: 200 }, { status: "void", total: 50 }], filtered: false, voidShown: true, over: false }) === "12/21（月）の営業日・3 件（うち取消 1 件）" && histHeadTextOf({ range: { from: "2026-12-14", to: "2026-12-20" }, shown: [{ status: "closed", total: 1200 }, { status: "void", total: 50 }], filtered: true, voidShown: true, over: true }) === `12/14（月）〜12/20（日）の営業日・2 件・¥1,200（うち取消 1 件）（${PAST_LIMIT} 件で切れています）`);
// ★決め 2（相談役 12/3 13:59）: 300 件を超えた時の帯の字＝どこまで出ているかを言う
const ov = pastOverTextOf({ started_at: "2026-12-01T21:10:00+09:00" }, "06:00");
check("past(2-9) 切れた時の帯＝件数・出ている一番古い伝票（12月1日の営業日 21:10）・期間を短く", ov.includes(`${PAST_LIMIT} 件で切れています`) && ov.includes("12月1日の営業日 21:10") && ov.includes("期間を短く"), ov);
check("past(2-10) 一覧は新しい順（入店の時刻）・上限＋1 件を読んで切れたかを知る・帯を出す", src("app/(manage)/register/closed-checks-panel.tsx").includes('.order("started_at", { ascending: false }).limit(PAST_LIMIT + 1)') && src("app/(manage)/register/closed-checks-panel.tsx").includes("pastCutOf(") && src("app/(manage)/register/closed-checks-panel.tsx").includes("setOver(cutOver)") && src("app/(manage)/register/closed-checks-panel.tsx").includes("pastOverTextOf(rows[rows.length - 1], cut)"));
// ★14:07 の 4: 300 件で切れる所は本番では作らない＝ここで確かめる（作り物の 301 件・300 件・299 件）
const many = (n: number) => Array.from({ length: n }, (_, i) => raw(`r${i}`, "s1", [], [], "closed", new Date(Date.parse("2026-12-03T23:59:00+09:00") - i * 60000).toISOString()));
const c301 = pastCutOf(many(301)), c300 = pastCutOf(many(300)), c299 = pastCutOf(many(299));
check("past(2-14) 301 件読めた＝300 件で切る・切れた", c301.list.length === PAST_LIMIT && c301.over === true && c301.list[PAST_LIMIT - 1].id === "r299");
check("past(2-15) ちょうど 300 件・299 件＝切れていない（帯を出さない）", c300.list.length === 300 && c300.over === false && c299.list.length === 299 && c299.over === false);
const ov301 = pastOverTextOf(c301.list[c301.list.length - 1], "06:00");
check("past(2-16) 切れた時の帯＝出ている一番古い伝票（300 件目＝12月3日の営業日 19:00）を言う", ov301.includes("12月3日の営業日 19:00") && ov301.includes(`${PAST_LIMIT} 件で切れています`), ov301);
// ★14:07 の 1・2: 知らせの赤（Message の error）・ボタンは名前の行の下の 1 行・字は折らない
const pnl2 = src("app/(manage)/register/closed-checks-panel.tsx"), det2 = src("app/(manage)/register/past-check-detail.tsx");
check("past(2-17) 切れた時の帯と取消済みの枠は赤（Message kind error）・warn ではない", pnl2.includes('<Message kind="error" style={{ margin: "0 0 6px" }}><span data-past-over="1">') && det2.includes('{isVoid && <Message kind="error"') && !det2.includes('isVoid && <Message kind="warn"'));
check("past(2-18) ★便 5: ボタンは［中身］［領収書］［取消］・字を折らない・高さ 44（.nox-hist .b）・取消済みに［領収書］は無い", pnl2.includes("data-past-open={r.id}") && pnl2.includes("data-hist-receipt={r.id}") && pnl2.includes("data-hist-void-open={r.id}") && pnl2.includes('{!isVoid && <button type="button" className="b" disabled={(issued[r.id] ?? 0) >= r.total} data-hist-receipt={r.id}') && /\.nox-hist \.b, \.nox-pcd-act \.b \{ min-height: 44px;[^}]*white-space: nowrap;/.test(src("app/globals.css")));
// ★決め 4: 辞めたキャストの名前
const act = [{ id: "k1", name: "玲奈" }], lft = [{ id: "k8", name: "あかり" }];
check("past(2-11) 辞めた人＝名前の後ろに「（退店）」・在籍中はそのまま・読めない人は（不明）", pastCastNameOf("k1", act, lft) === "玲奈" && pastCastNameOf("k8", act, lft) === "あかり（退店）" && pastCastNameOf("k9", act, lft) === "（不明）");
check("past(2-12) 名前を読み足すのは名簿に居ない人だけ（重なりなし）", pastMissingCastIdsOf([raw("m", "s1", ["k1", "k8"], []), raw("n", "s1", ["k8"], [])], act).join() === "k8");
check("past(2-13) 辞めた人の読みは casts の id・name・is_active だけ（is_active false を「（退店）」に）", src("app/(manage)/register/closed-checks-panel.tsx").includes('supabase.from("casts").select("id, name, is_active").in("id", missing)') && src("app/(manage)/register/closed-checks-panel.tsx").includes("left.filter((c) => !c.is_active)"));

// 3 取消済みと取消のボタン
check("past(3-1) 取消済みを出すのは店長以上だけ（案 A）", pastVoidVisibleOf(true) === true && pastVoidVisibleOf(false) === false);
const today = "2026-12-03";
const v = (status: string, started: string) => raw("v", "s1", [], [], status, started);
check("past(3-2) 取消のボタン＝店長以上・会計済み・今日の営業日", pastVoidableOf(v("closed", "2026-12-03T22:00:00+09:00"), true, today, "06:00") === true);
check("past(3-3) 前の営業日の行には出さない（期間を広げても）", pastVoidableOf(v("closed", "2026-12-02T22:00:00+09:00"), true, today, "06:00") === false);
check("past(3-4) 深夜 2 時の伝票は前の営業日（cutoff 06:00）", pastVoidableOf(v("closed", "2026-12-03T02:00:00+09:00"), true, today, "06:00") === false);
check("past(3-5) 取消済みの行・店長未満には出さない", pastVoidableOf(v("void", "2026-12-03T22:00:00+09:00"), true, today, "06:00") === false && pastVoidableOf(v("closed", "2026-12-03T22:00:00+09:00"), false, today, "06:00") === false);

// 4 中身の窓
const lines = [
  { id: "1", kind: "set", pay_group: "A", name_snapshot: "セット", unit_price_snapshot: 5000, qty: 2, line_total: 10000, cast_id: null },
  { id: "2", kind: "drink", pay_group: "B", name_snapshot: "ビール", unit_price_snapshot: 1000, qty: 1, line_total: 1000, cast_id: "k1" },
  { id: "3", kind: "drink", pay_group: "A", name_snapshot: "ウーロン", unit_price_snapshot: 800, qty: 2, line_total: 1600, cast_id: null },
];
const g = pastLinesByGroupOf(lines);
check("past(4-1) 明細を会計ごとに（A・B）・計は line_total の足し算・割引の行は引く（★便 5: 行は正の数で残る＝前は足していた）", g.map((x) => `${x.group}:${x.sum}`).join() === "A:11600,B:1000" && pastLinesByGroupOf([...lines, { ...lines[0], id: "4", kind: "discount", unit_price_snapshot: 600, qty: 1, line_total: 600 }])[0].sum === 11000, g);
check("past(4-2) 入金方法と指名の字", payMethodJa("card", "VISA") === "カード（VISA）" && payMethodJa("ar") === "売掛" && nomKindJa("hon", true) === "本指名・同伴" && nomKindJa(null, false) === "フリー");
const det = src("app/(manage)/register/past-check-detail.tsx");
const froms = Array.from(det.matchAll(/\.from\("([a-z_]+)"\)/g), (m) => m[1]).sort().join();
check("past(4-3) 中身の窓が読む表＝今の 4 つと、内訳のための checks（伝票に固めた決まり）・check_referrals（案内所の料金）", froms === "check_lines,check_nominations,check_referrals,checks,payments,receipt_issues", froms);
check("past(4-4) 中身の窓に書込（rpc）は無い", !det.includes(".rpc("));
check("past(4-5) receipt_issues は店長以上の時だけ読む（RLS＝オーナー・自店の店長）", det.includes('isManagerUp ? supabase.from("receipt_issues")'));
const pnl = src("app/(manage)/register/closed-checks-panel.tsx");
check("past(4-6) 一覧の読み＝checks に指名とお客様を埋め込む 1 本・status は closed（店長以上が入れた時だけ void も）", pnl.includes('check_nominations(cast_id, nom_kind), check_customers(customer_id, position, customers(name)), payments(method)') && pnl.includes('const statuses = voidVisible && showVoid ? ["closed", "void"] : ["closed"];'));
check("past(4-7) 一覧の rpc は今の 3 つだけ（receipt_issue_void・check_void・flag_enabled）", Array.from(pnl.matchAll(/\.rpc\("([a-z_]+)"/g), (m) => m[1]).sort().join() === "check_void,flag_enabled,receipt_issue_void");

// 5 キャストのレジ
const rb = src("app/(manage)/register/register-board.tsx");
check("past(5-1) 会計履歴はキャストのレジに出さない（切り替えにも中身にも castLevel === null の柵）", rb.includes("showHistory: castLevel === null") && /\{tab === "history" && castLevel === null \? \([\s\S]{0,200}?<ClosedChecksPanel storeId=\{storeId\} seats=\{seats\} casts=\{casts\}/.test(rb));

// 6 ★レジの便 5（相談役 12/22・Agoora が見本 v11 に OK）
async function bin5() {
  const row = (n: number, pays: [string, number][], disc: number[] = []) => ({ id: `h${n}`, payments: pays.map(([method, amount]) => ({ method, amount })), check_lines: disc.map((line_total) => ({ kind: "discount", line_total })) });
  const s = histSumsOf([row(1, [["cash", 1000], ["card", 2000]], [300]), row(2, [["ar", 500], ["paypay", 500]], [200, 100]), row(3, [["cash", 0]])]);
  check("past(6-1) 数の札＝日報と同じ数え方（売上＝入金の和・現金とカードと売掛のほかは「その他」・割引は額の和と行の数）", s.count === 3 && s.sales === 4000 && s.methods.cash === 1000 && s.methods.card === 2000 && s.methods.ar === 500 && s.methods.other === 500 && s.discount === 600 && s.discountCount === 3, s);
  const rep = src("app/(manage)/report/report-board.tsx");
  check("past(6-2) 日報の側の数え方が同じまま（started_at の区間・入金の和・割引の額の和）＝日報が変わったらここが赤になる", rep.includes('.eq("store_id", storeId).gte("started_at", startIso).lt("started_at", endIso)') && rep.includes('if (p.method === "cash") cash += p.amount;') && rep.includes('else if (l.kind === "discount") discount += Math.abs(l.line_total);')
    && pnl.includes('.eq("store_id", storeId).eq("status", "closed").eq("check_lines.kind", "discount")') && pnl.includes('.gte("started_at", r.startIso).lt("started_at", r.endIso).order("started_at").order("id").range(a, b)'));
  const sh = histMethodSharesOf({ methods: { cash: 1, card: 1, ar: 1, other: 0 } });
  check("past(6-3) 0 円の支払い方法は出さない・割合は足して 100", sh.length === 3 && sh.reduce((a, x) => a + x.pct, 0) === 100 && histMethodSharesOf({ methods: { cash: 0, card: 0, ar: 0, other: 0 } }).length === 0, sh);
  const all = Array.from({ length: 1203 }, (_, i) => i); let calls = 0;
  const got = await histReadAllOf(async (a, b) => { calls++; return all.slice(a, b + 1); });
  const ng = await histReadAllOf(async (a, b) => (a >= 500 ? null : all.slice(a, b + 1)));
  const just = await histReadAllOf(async (a, b) => all.slice(0, 500).slice(a, b + 1));
  check("past(6-4) 300 件を超える期間も最後まで読む（1,203 件・3 回）・途中で読めなければ途中の数を出さない（「読めませんでした」）", got?.length === 1203 && calls === 3 && ng === null && just?.length === 500 && HIST_READ_NG === "読めませんでした" && pnl.includes('setSums(all ? histSumsOf(all) : "ng")'));
  const J = (a: { showReserve: boolean; showHistory: boolean; showKeep: boolean }) => regTabsOf(a).join();
  check("past(6-5) 役ごとに出る物＝全部／キャスト（会計履歴なし）／注文までのキャスト（切り替えごと出さない）", J({ showReserve: true, showHistory: true, showKeep: true }) === "floor,reserve,history,keep" && J({ showReserve: false, showHistory: false, showKeep: true }) === "floor,keep" && J({ showReserve: false, showHistory: false, showKeep: false }) === "" && rb.includes("showKeep: !orderOnly") && rb.includes("{regTabs.length > 0 && ("));
  const gt = rb.slice(rb.indexOf("async function goTab("), rb.indexOf("async function closeDetail()"));
  check("past(6-6) 切り替えても開いた伝票が残る（伝票を閉じない）・押したばかりの注文を先に送り、送れなければ切り替えない", gt.includes('if (check && tab === "floor" && !(await tb.flush())) return;') && !gt.includes("setCheck(") && gt.indexOf("tb.flush()") < gt.indexOf("setTab(k)"));
  check("past(6-7) 領収書の窓は会計履歴から出る＝窓（closeInfo）は切り替えの外・取消の後の知らせは会計履歴の中", rb.indexOf("{closeInfo &&") >= 0 && rb.indexOf("{closeInfo &&") < rb.indexOf('{tab === "history" && castLevel === null ? (') && rb.includes("onReceipt={(id, total, day) => void reopenReceipt(id, total, day)}") && pnl.includes("setOkMsg(res.text); onVoided();"));
  // 合計の内訳＝会計の式をそのまま呼び、1 円も違わない時だけ出す
  const set = { service_rate: 20, round_unit: 100, round_mode: "down", business_tax_status: "taxable", price_display: "tax_excluded", tax_rounding: "floor" } as unknown as Parameters<typeof dueBreakdownOf>[1];
  const L = (g: string, kind: string, line_total: number) => ({ pay_group: g, kind, line_total, fee_kind: null, tax_category: "taxable_10", all_in: false }) as unknown as Parameters<typeof histBreakdownOf>[0][number];
  const ls = [L("A", "set", 14000), L("A", "drink", 22000), L("A", "discount", 3000), L("B", "set", 14000)];
  const total = ["A", "B"].reduce((a, k) => a + dueBreakdownOf(ls.filter((l) => l.pay_group === k), set).due, 0);
  const inc = { ...(set as object), price_display: "tax_included", service_rate: 10 } as typeof set; const totalInc = dueBreakdownOf([ls[0]], inc).due;
  const b1 = histBreakdownOf(ls, set, 0, total), b2 = histBreakdownOf([ls[0]], inc, 0, totalInc);
  check("past(6-8) 内訳が合う＝行の額を足すと合計（外税・会計 2 つ・割引つき／内税は「うち消費税」）", !!b1 && b1.rows.reduce((a, r) => a + r.amount, 0) === total && b1.taxIn === 0 && b1.rows.some((r) => r.key === "tax") && !!b2 && b2.rows.reduce((a, r) => a + r.amount, 0) === totalInc && b2.taxIn > 0 && !b2.rows.some((r) => r.key === "tax"), { b1, b2, total });
  check("past(6-9) 内訳が 1 円でも合わない・明細が無い＝出さない（今の注のまま）", histBreakdownOf(ls, set, 0, total + 1) === null && histBreakdownOf(ls, set, 0, total - 1) === null && histBreakdownOf([], set, 0, 0) === null && det.includes("PAST_TOTAL_NOTE"));
  check("past(6-10) フロアの点線の箱の字・伝票を開いている時は出さない所にある", REG_FLOOR_HINT === "卓の札を押すと、伝票が開きます" && rb.indexOf('data-reg-hint="1"') > rb.indexOf(") : check ? ("));
  // ボトルキープ（F）
  const k = await import("../lib/nox/rules-0175/keeps"), fl = await import("../lib/nox/rules-0175/flag");
  const LV = (a: Partial<Parameters<typeof k.keepEditLevelOf>[0]>) => k.keepEditLevelOf({ isManagerUp: false, canRegister: true, canCrm: true, on: true, ...a });
  check("past(6-11) 直せる範囲＝店長以上は全部・レジと顧客の両方の許可のスタッフは一部・片方だけ／0360 の前／ほかは見るだけ", LV({ isManagerUp: true, on: false }) === "all" && LV({}) === "staff" && LV({ canRegister: false }) === "none" && LV({ canCrm: false }) === "none" && LV({ on: false }) === "none");
  const kp = { id: "K", status: "active", remaining_pct: 60, shelf_no: "A-1", tag_label: null, expires_on: "2027-03-31", note: "箱あり", bottle_name: "響" };
  const f0k = k.keepFormOf(kp, "山田 響"), up = (f: Partial<typeof f0k>, lv: "all" | "staff") => k.keepUpdateArgsOf(kp, { ...f0k, ...f }, "山田 響", lv);
  const same = up({}, "all"), st = up({ status: "removed", shelf: "B-2", pct: 25, tag: "山田様 響" }, "staff"), em = k.keepUpdateArgsOf(kp, k.keepPickStatusOf(f0k, "empty"), "山田 響", "all");
  check("past(6-12) 何も変えずに保存しても、60% はそのまま・期限とメモとボトル名は消えない・タグ名は据え置き（null）", same.p_remaining_pct === 60 && same.p_expires_on === "2027-03-31" && same.p_note === "箱あり" && same.p_bottle_name === "響" && same.p_tag_label === null && same.p_status === "active", same);
  check("past(6-13) スタッフの窓＝残量・棚・タグ名だけが変わり、状態は送っても今のまま・状態のボタンは押せない形", st.p_status === "active" && st.p_shelf_no === "B-2" && st.p_remaining_pct === 25 && st.p_tag_label === "山田様 響" && st.p_note === "箱あり" && src("components/nox/keep-edit-modal.tsx").includes('const canStatus = can && level === "all";') && src("components/nox/keep-edit-modal.tsx").includes("data-keep-status={s} disabled={busy || !canStatus}"), st);
  check("past(6-14) 飲み切り＝残量は空（null）・戻した時は選び直す", em.p_status === "empty" && em.p_remaining_pct === null && k.keepPickStatusOf(k.keepPickStatusOf(f0k, "empty"), "active").pct === null && k.keepStatusLabelOf("empty") === "飲み切り" && k.keepStatusLabelOf("removed") === "処分");
  check("past(6-15) 断りの字＝英字を出さない（0360 の 3 つと今の語）", ["keep pending", "keep status manager only", "keep fields manager only", "anonymized", "bad remaining", "bad status"].every((m) => { const j = k.keepUpdateErrJa(m); return !!j && !/[a-z]{4,}/.test(j); }) && k.keepUpdateErrJa("something else") === null);
  check("past(6-16) 旗 MIG_0360_APPLIED は boolean・レジの一覧は店で絞る・開いている伝票のお客様の分だけの時は 1 行出す", typeof fl.MIG_0360_APPLIED === "boolean" && src("components/nox/keep-list.tsx").includes('.eq("store_id"') && src("app/(manage)/register/bottle-keep-panel.tsx").includes('data-keep-limited="1"') && k.KEEP_LIMITED_NOTE === "いま来店中のお客様のボトルだけが出ます");
  const km = src("components/nox/keep-edit-modal.tsx"), gc = src("app/globals.css");
  check("past(6-17) 窓のお客様の名前＝題の下の 1 行目・白の太字 18・横に状態の札（見えない人は「—」）・ボトルの名は白の太字 16", km.includes('<p className="who" data-keep-who="1">{row ? <><b>{row.customers?.name ?? "—"}</b><em') && km.includes('<b className="bt" data-keep-bottle="1">{bottle}</b>') && gc.includes(".nox-keepw .who b { font-size: 18px; font-weight: 800; line-height: 1.4; color: #fff;") && gc.includes(".nox-keepw .box .bt { font-size: 16px; font-weight: 800; color: #fff; }"));
  check("past(6-18) 残量の今の値（60% など）と「未設定」＝選んでいる札と同じ青の塗り", km.includes('<span className="now" style={on44} data-keep-pct-now="none">未設定</span>') && km.includes('<span className="now num" style={on44} data-keep-pct-now={form.pct}>'));
  check("past(6-19) 登録の日と保管期限＝「12/21（月）」・今年でない時は「2025/12/21（日）」", k.keepDateLabelOf("2026-12-21", "2026-12-22") === "12/21（月）" && k.keepDateLabelOf("2025-12-21", "2026-12-22") === "2025/12/21（日）" && k.keepDateLabelOf("2027-03-31", "2026-12-22") === "2027/3/31（水）" && km.split("keepDateLabelOf(").length === 3);
}

// z お金の式・mig
check("past(z-1) お金の式に触れない＝pay.ts を読まない・check_close を呼ばない", !det.includes("lib/nox/pay") && !pnl.includes("lib/nox/pay") && !det.includes("check_close") && !pnl.includes("check_close"));

// ★決め 5: f0 の chain の終わりに 1 段
// ★便 E（相談役 12/22 1 時台の 4）: 会計済みの伝票の取消にも取消の窓と同じ理由の札 4 つ（理由は必須のまま＝札か書いた字のどちらかが無いと押せない）
check("past(e-1) 会計済みの取消の窓に理由の札 4 つ（字と形は取消の窓と同じ・押すと「札：書き足し」で送る・理由は必須のまま）", pnl2.includes('import { VOID_REASON_CHIPS, type VoidReasonChip, voidReasonTextOf } from "@/lib/nox/register/void-reason";')
  && pnl2.includes('data-void-chips="closed"') && pnl2.includes("{VOID_REASON_CHIPS.map((c) => (") && pnl2.includes("const why0 = voidReasonTextOf(chip, reason);")
  && pnl2.includes("disabled={busy || !why0} onClick={() => void doVoid()}>取り消す</button>") && pnl2.includes("const checkId = target.id, why = why0;")
  && pnl2.includes("{ ...t.btnGold, minHeight: 44, fontSize: 16, padding: \"0 14px\" }") && !pnl2.includes("!reason.trim()"));
// ★12/22 夕の 10（相談役）: 月の最後の日を lib/nox/month の部品に替えた＝答えが前と同じ（前の式をここに残して 6 年分の全部の日で照らす）
{
  const oldEnd = (ymd: string) => { const [y, m] = ymd.split("-").map(Number); return `${ymd.slice(0, 7)}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, "0")}`; };
  const T = "2099-12-31", bad: string[] = []; let days = 0;
  for (let t = Date.UTC(2023, 11, 1); t <= Date.UTC(2029, 0, 31); t += 86400000) { const d = new Date(t).toISOString().slice(0, 10); days++; const g = histRangeOf("month", d, T); if (g.to !== oldEnd(d) || g.from !== `${d.slice(0, 7)}-01`) bad.push(d); }
  const M = (d: string) => R(histRangeOf("month", d, T));
  check("past(7-1) 今月の終わりの日＝前の式と同じ（6 年分の全部の日・30 日と 31 日の月・2 月・うるう年・年またぎ）", days === 1889 && bad.length === 0 && M("2026-11-30") === "2026-11-01..2026-11-30" && M("2026-12-31") === "2026-12-01..2026-12-31" && M("2026-02-10") === "2026-02-01..2026-02-28" && M("2028-02-29") === "2028-02-01..2028-02-29", `日数 ${days}・違う日 ${bad.slice(0, 5).join(" ")}`);
  check("past(7-2) 月の › は次の月・‹ は前の月（年またぎ・うるう年の 2 月）", R(histShiftOf(histRangeOf("month", "2026-12-05", T), 1, T)) === "2027-01-01..2027-01-31" && R(histShiftOf(histRangeOf("month", "2027-01-05", T), -1, T)) === "2026-12-01..2026-12-31" && R(histShiftOf(histRangeOf("month", "2028-01-31", T), 1, T)) === "2028-02-01..2028-02-29" && R(histShiftOf(histRangeOf("month", "2028-03-31", T), -1, T)) === "2028-02-01..2028-02-29" && R(histPresetRangeOf("lastmonth", "2027-01-10")) === "2026-12-01..2026-12-31");
}
const f0 = (JSON.parse(src("package.json")) as { scripts: Record<string, string> }).scripts["verify:f0"];
// ★裁定589・590 Q8・589-g（12/8 R2-V の張り替え）: 締切の延長（deadline-extend）と束 H（publish-remind）は外した機能だけを見る検査＝chain から抜いた。終わりは作り替えの新しい検査 shift-flow-589
check("past(f0-1) verify:f0 の並びに verify:nox-past-checks（★12/6 束 DL・G：後ろに g-1206 が続く→★裁定589: shift-flow-589・deadline-extend と publish-remind は無い→★束 E（12/8 版 3）: 終わりは ext-nom-pay と leave-share→★売掛の束（12/8）: その後ろに ar-deduct）", f0.trimEnd().endsWith("npm run verify:nox-past-checks && npm run verify:nox-g-1206 && npm run verify:nox-shift-flow-589 && npm run verify:nox-ext-nom-pay && npm run verify:nox-leave-share && npm run verify:nox-ar-deduct && npm run verify:nox-r417 && npm run verify:nox-g10 && npm run verify:nox-fence && npm run verify:nox-help-win && npm run verify:nox-g17 && npm run verify:nox-attend-days && npm run verify:nox-attend-same && npm run verify:nox-pay-lock && npm run verify:nox-report-newrepeat && npm run verify:nox-g18a-customers && npm run verify:nox-role-words && npm run verify:nox-repeat-ids && npm run verify:nox-seat-remaining && npm run verify:nox-font-floor && npm run verify:nox-shift-mark && npm run verify:nox-shift-plan && npm run verify:nox-day-win && npm run verify:nox-sakusei-1225 && npm run verify:nox-legal-notice && npm run verify:nox-binb-ui && npm run verify:nox-kotoba && npm run verify:nox-bundle-t") /* ★上の段の便（12/23 の決め）: 終わりに bundle-t */ /* ★便 B の画面の便（12/21 夕）: 終わりに binb-ui */ /* ★次の便（相談役 12/18 16:07 の W）: 終わりに legal-notice */ /* ★見やすさ 1（12/18）: repeat-ids の後に seat-remaining */ /* ★まとめて入れて外す（相談役 12/17 18:11 の 2）: 終わりに shift-plan */ /* ★シフトの組み方の便（12/17）: repeat-ids の後に shift-mark */ /* ★便 8: role-words の後に repeat-ids */ /* ★便 5（相談役 12/16 の 2）: 終わりに role-words（柵：役割の字） */ /* ★門 14: 終わりに fence（書く前の柵の検査）を足した */ /* ★門 10（12/13）: その後ろに r417 と g10 */ && !f0.includes("verify:nox-deadline-extend") && !f0.includes("verify:nox-publish-remind"));
bin5().catch((e) => fails.push(`bin5 が止まった: ${(e as Error).message}`)).finally(() => {
if (fails.length) { console.error(`verify:nox-past-checks NG ${fails.length}件\n- ${fails.join("\n- ")}`); process.exit(1); }
console.log(`verify:nox-past-checks OK ${pass} checks（過去の伝票を見る・レジの便 5）`);
});
