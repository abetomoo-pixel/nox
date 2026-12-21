/*
 * verify:nox-past-checks — 過去の伝票を見る（相談役 12/3 13:44・束 N1 の次）。DB 不触（純関数＋逐語 grep）。
 *  1 期間（この日だけ／7日／31日）の区間＝bizDateRange と同じ規則（伝票は started_at で営業日に帰属）
 *  2 絞り（卓・キャスト・お客様）・選び肢は読んだ伝票に出てくる物だけ・名前の読めないお客様は選び肢に出さない
 *  3 取消済み（void）は店長以上だけ（案 A）・伝票の取消のボタンは今日の営業日の会計済みの伝票だけ（期間を広げても）
 *  4 中身の窓が読むのは checks・check_lines・payments・check_nominations・check_customers・customers・receipt_issues（店長以上）だけ・書込（rpc）は無い
 *  5 キャストのレジには一覧ごと出さない（castLevel === null の柵は今のまま）
 *  ・お金の式（lib/nox/pay.ts・check_close）と権限（auth_*・RLS・route の柵）には触れない＝mig は無い
 */
import fs from "node:fs";
import { bizDateRange } from "../lib/nox/biz-date";
import { pastCastNameOf, pastCutOf, pastMissingCastIdsOf, pastOverTextOf } from "../lib/nox/register/past-checks";
import { PAST_LIMIT, PAST_RANGE_DAYS, filterPastRows, pastFilterOptionsOf, pastLinesByGroupOf, pastListNoteOf, pastRangeOf, pastRowOf, pastVoidVisibleOf, pastVoidableOf, payMethodJa, nomKindJa } from "../lib/nox/register/past-checks";

let pass = 0; const fails: string[] = [];
const check = (label: string, ok: boolean, detail?: unknown) => { if (ok) pass++; else fails.push(`${label}${detail !== undefined ? `: ${JSON.stringify(detail)}` : ""}`); };
const src = (p: string) => fs.readFileSync(p, "utf8");

// 1 期間
check("past(1-1) 期間の候補は 1・7・31", JSON.stringify(PAST_RANGE_DAYS) === "[1,7,31]");
const r7 = pastRangeOf("2026-12-03", 7, "06:00");
check("past(1-2) 7日分＝11/27 06:00〜12/4 06:00（JST）", r7.fromDay === "2026-11-27" && r7.startIso === bizDateRange("2026-11-27", "06:00").startIso && r7.endIso === bizDateRange("2026-12-03", "06:00").endIso, r7);
const r1 = pastRangeOf("2026-12-03", 1, "05:00");
check("past(1-3) この日だけ＝bizDateRange と同じ", r1.startIso === bizDateRange("2026-12-03", "05:00").startIso && r1.endIso === bizDateRange("2026-12-03", "05:00").endIso);
check("past(1-4) 31日分は月をまたぐ（11/3〜12/3）", pastRangeOf("2026-12-03", 31, "06:00").fromDay === "2026-11-03");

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
check("past(2-8) 一覧の注（上限を超えた時は「切れています」）", pastListNoteOf({ days: 7, fromDay: "2026-11-27", day: "2026-12-03", shown: 3, read: 300, over: true, filtered: true, hiddenCustomers: false, voidVisible: false }).includes(`${PAST_LIMIT} 件で切れています`));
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
check("past(2-18) ボタンは 2 行目に 1 行（nowrap の枠）・3 つとも字を折らない", pnl2.includes('<div style={{ display: "flex", gap: 6, justifyContent: "flex-end", flexWrap: "nowrap" }} data-past-btns="1">') && (pnl2.match(/\.\.\.t\.btnSm, whiteSpace: "nowrap"/g) ?? []).length === 3);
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
check("past(4-1) 明細を会計ごとに（A・B）・計は line_total の足し算だけ", g.map((x) => `${x.group}:${x.sum}`).join() === "A:11600,B:1000", g);
check("past(4-2) 入金方法と指名の字", payMethodJa("card", "VISA") === "カード（VISA）" && payMethodJa("ar") === "売掛" && nomKindJa("hon", true) === "本指名・同伴" && nomKindJa(null, false) === "フリー");
const det = src("app/(manage)/register/past-check-detail.tsx");
const froms = Array.from(det.matchAll(/\.from\("([a-z_]+)"\)/g), (m) => m[1]).sort().join();
check("past(4-3) 中身の窓が読む表＝check_lines・check_nominations・payments・receipt_issues だけ", froms === "check_lines,check_nominations,payments,receipt_issues", froms);
check("past(4-4) 中身の窓に書込（rpc）は無い", !det.includes(".rpc("));
check("past(4-5) receipt_issues は店長以上の時だけ読む（RLS＝オーナー・自店の店長）", det.includes('isManagerUp ? supabase.from("receipt_issues")'));
const pnl = src("app/(manage)/register/closed-checks-panel.tsx");
check("past(4-6) 一覧の読み＝checks に指名とお客様を埋め込む 1 本・status は closed（店長以上が入れた時だけ void も）", pnl.includes('check_nominations(cast_id), check_customers(customer_id, position, customers(name))').valueOf() && pnl.includes('const statuses = voidVisible && showVoid ? ["closed", "void"] : ["closed"];'));
check("past(4-7) 一覧の rpc は今の 3 つだけ（receipt_issue_void・check_void・flag_enabled）", Array.from(pnl.matchAll(/\.rpc\("([a-z_]+)"/g), (m) => m[1]).sort().join() === "check_void,flag_enabled,receipt_issue_void");

// 5 キャストのレジ
const rb = src("app/(manage)/register/register-board.tsx");
check("past(5-1) 一覧はキャストのレジに出さない（castLevel === null の柵のまま）", /\{castLevel === null && \(\s*<ClosedChecksPanel storeId=\{storeId\} seats=\{seats\} casts=\{casts\}/.test(rb));

// z お金の式・mig
check("past(z-1) お金の式に触れない＝pay.ts を読まない・check_close を呼ばない", !det.includes("lib/nox/pay") && !pnl.includes("lib/nox/pay") && !det.includes("check_close") && !pnl.includes("check_close"));

// ★決め 5: f0 の chain の終わりに 1 段
// ★便 E（相談役 12/22 1 時台の 4）: 会計済みの伝票の取消にも取消の窓と同じ理由の札 4 つ（理由は必須のまま＝札か書いた字のどちらかが無いと押せない）
check("past(e-1) 会計済みの取消の窓に理由の札 4 つ（字と形は取消の窓と同じ・押すと「札：書き足し」で送る・理由は必須のまま）", pnl2.includes('import { VOID_REASON_CHIPS, type VoidReasonChip, voidReasonTextOf } from "@/lib/nox/register/void-reason";')
  && pnl2.includes('data-void-chips="closed"') && pnl2.includes("{VOID_REASON_CHIPS.map((c) => (") && pnl2.includes("const why0 = voidReasonTextOf(chip, reason);")
  && pnl2.includes("disabled={busy || !why0} onClick={() => void doVoid()}>取り消す</button>") && pnl2.includes("const checkId = target.id, why = why0;")
  && pnl2.includes("{ ...t.btnGold, minHeight: 44, fontSize: 16, padding: \"0 14px\" }") && !pnl2.includes("!reason.trim()"));
const f0 = (JSON.parse(src("package.json")) as { scripts: Record<string, string> }).scripts["verify:f0"];
// ★裁定589・590 Q8・589-g（12/8 R2-V の張り替え）: 締切の延長（deadline-extend）と束 H（publish-remind）は外した機能だけを見る検査＝chain から抜いた。終わりは作り替えの新しい検査 shift-flow-589
check("past(f0-1) verify:f0 の並びに verify:nox-past-checks（★12/6 束 DL・G：後ろに g-1206 が続く→★裁定589: shift-flow-589・deadline-extend と publish-remind は無い→★束 E（12/8 版 3）: 終わりは ext-nom-pay と leave-share→★売掛の束（12/8）: その後ろに ar-deduct）", f0.trimEnd().endsWith("npm run verify:nox-past-checks && npm run verify:nox-g-1206 && npm run verify:nox-shift-flow-589 && npm run verify:nox-ext-nom-pay && npm run verify:nox-leave-share && npm run verify:nox-ar-deduct && npm run verify:nox-r417 && npm run verify:nox-g10 && npm run verify:nox-fence && npm run verify:nox-help-win && npm run verify:nox-g17 && npm run verify:nox-attend-days && npm run verify:nox-attend-same && npm run verify:nox-pay-lock && npm run verify:nox-report-newrepeat && npm run verify:nox-g18a-customers && npm run verify:nox-role-words && npm run verify:nox-repeat-ids && npm run verify:nox-seat-remaining && npm run verify:nox-font-floor && npm run verify:nox-shift-mark && npm run verify:nox-shift-plan && npm run verify:nox-legal-notice && npm run verify:nox-binb-ui") /* ★便 B の画面の便（12/21 夕）: 終わりに binb-ui */ /* ★次の便（相談役 12/18 16:07 の W）: 終わりに legal-notice */ /* ★見やすさ 1（12/18）: repeat-ids の後に seat-remaining */ /* ★まとめて入れて外す（相談役 12/17 18:11 の 2）: 終わりに shift-plan */ /* ★シフトの組み方の便（12/17）: repeat-ids の後に shift-mark */ /* ★便 8: role-words の後に repeat-ids */ /* ★便 5（相談役 12/16 の 2）: 終わりに role-words（柵：役割の字） */ /* ★門 14: 終わりに fence（書く前の柵の検査）を足した */ /* ★門 10（12/13）: その後ろに r417 と g10 */ && !f0.includes("verify:nox-deadline-extend") && !f0.includes("verify:nox-publish-remind"));
if (fails.length) { console.error(`verify:nox-past-checks NG ${fails.length}件\n- ${fails.join("\n- ")}`); process.exit(1); }
console.log(`verify:nox-past-checks OK ${pass} checks（過去の伝票を見る）`);
