/*
 * verify:nox-home-1224 — ホームの便（相談役 12/24 17:35）: 店長・経営者のホームの数の式と、書込が起きない事・役の出し分け・画面の決まり（DB 不触・env 不要）。
 *   npm run verify:nox-home-1224。
 */
import fs from "node:fs";
import { arOf, barsOf, diffTextOf, fixablePinsOf, goalOf, homeSalesBasisOf, lineLeftOf, lineTimesTextOf, openStateOf, payoutOf, payRateOf, peakBarOf, perOf, presenceOf, prevSameOf, rateRowsOf, receiptSetOf, setupPendingOf, staffingOf, sumDailyOf, sumPayoutsOf, sumTargetsOf, todaySalesOf, type HomeDaily } from "../lib/nox/home/summary";
import { laborCostOf, laborRatePct } from "../lib/nox/payroll/labor-cost";
import { previewSyncOf } from "../lib/nox/payroll/preview-sync";
import { salesRpcOf } from "../lib/nox/payroll/sales-basis";
let pass = 0; const fails: string[] = [];
const check = (l: string, ok: boolean, d?: unknown) => { if (ok) pass++; else fails.push(l + (d === undefined ? "" : `: ${JSON.stringify(d)}`)); };
const eq = (l: string, a: unknown, b: unknown) => check(l, JSON.stringify(a) === JSON.stringify(b), a);
const src = (p: string) => fs.readFileSync(p, "utf8").replace(/\r\n/g, "\n");
const R = (d: string, v: number, x: Partial<HomeDaily> = {}): HomeDaily => ({ biz_date: d, cash: v, card_gross: 0, uri: 0, other: 0, slips: 2, ...x });

// 1. 売上と目標
eq("ho(1-1) 売上＝日報の 4 つの足し算", sumDailyOf([{ biz_date: "a", cash: 1, card_gross: 20, uri: 300, other: 4000 }, R("b", 5)]), 4326);
eq("ho(1-2) 見本の数＝38.8%・あと 5,669,000", [goalOf(3599000, 9268000).pct, goalOf(3599000, 9268000).rest], [38.8, 5669000]);
eq("ho(1-3) 目標なし・0 は率も残りも出さない", [goalOf(100, null), goalOf(100, 0)], [{ pct: null, bar: 0, rest: null }, { pct: null, bar: 0, rest: null }]);
eq("ho(1-4) 目標を超えても棒は 100 まで", [goalOf(150, 100).bar, goalOf(150, 100).rest], [100, -50]);
eq("ho(1-5) 全店の目標＝全部の店にある時だけ", [sumTargetsOf([100, 200]), sumTargetsOf([100, null]), sumTargetsOf([])], [300, null, null]);
eq("ho(1-6) 前月同期＝前月の頭から同じ日数・日付の順", prevSameOf([R("2026-11-03", 4), R("2026-11-01", 1), R("2026-11-02", 2)], 2), 3);
eq("ho(1-7) 比べる字", [diffTextOf(100, 100), diffTextOf(110, 100), diffTextOf(90, 100), diffTextOf(1, 0)], ["±0%", "+10%", "-10%", "—"]);
eq("ho(1-8) 平均・組単価は 0 で割らない", [perOf(3599000, 194), perOf(100, 0)], [18552, null]);
const bars = barsOf([R("2026-12-02", 5), R("2026-12-01", 3), R("2026-12-01", 4)]);
eq("ho(1-9) 日別＝同じ日を足して日付の順・最高の日", [bars, peakBarOf(bars)?.day, peakBarOf([])], [[{ day: "2026-12-01", sales: 7 }, { day: "2026-12-02", sales: 5 }], "2026-12-01", null]);

// 2. 本日の売上＝締めの前と後
const pays = [{ amount: 48000 }, { amount: 61500 }];
eq("ho(2-1) 締める前＝会計済みの支払いの合計", todaySalesOf(null, pays), { sales: 109500, closed: false });
eq("ho(2-2) 締めた後＝日報の行・同じ数", todaySalesOf(R("x", 48000, { card_gross: 61500 }), pays), { sales: 109500, closed: true });
eq("ho(2-3) 締めの解除中は伝票から・締め直したら日報", [todaySalesOf(R("x", 1, { reopened_at: "t" }), pays).closed, todaySalesOf(R("x", 1, { reopened_at: "t", reclosed_at: "u" }), pays).closed], [false, true]);

// 3. 回収・支払い・人件費率
eq("ho(3-1) 売掛＝残高・人数・名前なしは件数で", arOf([{ customer_id: "a", amount: 100, deducted_amount: 10, collected_amount: 20 }, { customer_id: "a", amount: 50, deducted_amount: null, collected_amount: null }, { customer_id: null, amount: 30, deducted_amount: null, collected_amount: 0 }, { customer_id: "b", amount: 40, deducted_amount: 0, collected_amount: 40 }]), { open: 150, people: 1, noName: 1 });
eq("ho(3-2) 確定前（なし・下書き）は未確定", [payoutOf([], [], []), payoutOf([{ id: "1", status: "draft" }], [{ net: 9 }], [])], [null, null]);
eq("ho(3-3) 確定＝差引支給額の合計と、支払いの記録を引いた未払い", payoutOf([{ id: "1", status: "finalized" }], [{ net: 100 }, { net: 50 }], [{ paid_amount: 60 }]), { net: 150, unpaid: 90 });
eq("ho(3-4) 支払済みの月の未払いは 0（給与の画面と同じ）", payoutOf([{ id: "1", status: "paid" }], [{ net: 100 }], []), { net: 100, unpaid: 0 });
eq("ho(3-5) 全店＝1 店でも確定前なら未確定", [sumPayoutsOf([{ net: 1, unpaid: 1 }, null]), sumPayoutsOf([{ net: 1, unpaid: 0 }, { net: 2, unpaid: 2 }]), sumPayoutsOf([])], [null, { net: 3, unpaid: 2 }, null]);
const slip = [{ cast_id: "a", breakdown_json: { pay: { gross: 30 } } }];
eq("ho(3-6) 人件費率は確定した月だけ", [laborRatePct(laborCostOf([{ id: "1", status: "draft" }], slip).state, 30, 100), laborRatePct(laborCostOf([{ id: "1", status: "finalized" }], slip).state, 30, 100)], [null, 30]);

// 4. 報酬率（見込み）
eq("ho(4-1) 率＝報酬 ÷ 按分売上・0 は「—」（0 で割らない）", [payRateOf(198000, 586500), payRateOf(12000, 0), payRateOf(0, 0)], [33.8, null, null]);
const rows = rateRowsOf([{ castId: "a", castName: "あ", gross: 50 }, { castId: "b", castName: "い", gross: 10 }], [{ castId: "a", name: "あ", sales: 100 }, { castId: "c", name: "う", sales: 200 }]);
eq("ho(4-2) 1 人 1 行・売上の多い順・試算に居ない人は「—」", rows.map((r) => [r.castId, r.sales, r.gross, r.rate]), [["c", 200, null, null], ["a", 100, 50, 50], ["b", 0, 10, null]]);
eq("ho(4-3b) 小計の店＝報酬率だけ小計・売上は請求額／小計でない店はどちらも請求額", [homeSalesBasisOf("fee", true), homeSalesBasisOf("sales", true), homeSalesBasisOf("fee", false), homeSalesBasisOf("sales", false)], ["subtotal", "due", "due", "due"]);
eq("ho(4-3) 小計の店は小計の按分売上", [salesRpcOf("subtotal"), salesRpcOf("due")], ["get_cast_sales_subtotal", "get_cast_sales"]);
const hd = src("app/(manage)/dashboard/home-data.ts"), hb = src("app/(manage)/dashboard/home-board.tsx"), dp = src("app/(manage)/dashboard/page.tsx"), css = src("app/globals.css");
const body = /body: JSON\.stringify\((\{ storeId, period, sync: false \})\)/.exec(hd);
check("ho(4-4) 試算の体に sync: false・試算を呼ぶのは 1 か所だけ", !!body && (hd.match(/\/api\/payroll\//g) ?? []).length === 1 && !hb.includes("/api/payroll/") && previewSyncOf({ storeId: "s", period: "2026-12", sync: false }) === false && previewSyncOf({ storeId: "s", period: "2026-12" }) === true);
check("ho(4-5) 試算を読むのは押した時だけ（読み直しの load の中に無い）", (hb.match(/fetchPayPreview\(/g) ?? []).length === 1 && !/const load = useCallback[\s\S]*?useLiveReload\(load\)/.exec(hb)![0].includes("fetchPayPreview") && hb.includes('if (a === "fee" && (fee.state === "off" || fee.state === "error")) void loadFee();'));
check("ho(4-6) 待つ間と読めない時の字・もう一度読む", hb.includes("{HOME_FEE_WAIT.split(") && hb.includes("HOME_FEE_ERR}") && hb.includes("もう一度読む"));

// 5. 書込が起きない
const rpcs = [...hb.matchAll(/\.rpc\(("[a-z_]+"|salesRpcOf)/g)].map((m) => m[1]).sort();
eq("ho(5-1) 呼ぶ関数は読むだけの 4 つ（按分売上は、小計の店の報酬率で 2 か所目）", rpcs, ['"get_cast_ranking"', '"line_push_month_summary"', '"staff_pin_status"', "salesRpcOf", "salesRpcOf"]);
check("ho(5-2) 表への書込の口が無い", [hb, hd].every((s) => !/\.(insert|update|upsert|delete)\(/.test(s)) && !/\.rpc\(/.test(hd));

// 6. 役の出し分け
check("ho(6-1) スタッフは今までのホーム・店長以上だけ新しいホーム", dp.includes("if (isManagerUp) return (") && dp.indexOf("<HomeBoard") < dp.indexOf("<DashboardBoard") && (dp.match(/<HomeBoard/g) ?? []).length === 1 && dp.includes('const isManagerUp = role === "owner" || role === "manager";'));
check("ho(6-2) 経営者だけの 3 つ（月の細かい数・日別・回収と支払い）は店長の並びに無い", hb.includes("{isOwner ? <>{monthlyCard}{graphCard}{quickCard}{newsCard}{rankCard}{financeCard}{shiftCard}</> : <>{salesCard}{shiftCard}{quickCard}{newsCard}{rankCard}</>}"));
check("ho(6-3) 経営者だけの数は店長では読みもしない", hd.includes("isOwner ? loadOwner(sb, store.id, month, errors) : Promise.resolve(null)") && ["receivables", "payroll_runs", "payslips", "payment_records"].every((t) => hd.indexOf(`from("${t}")`) > hd.indexOf("async function loadOwner")));
check("ho(6-4) 今ある物を下に残す（要承認・ドリンク申告・段の知らせ・保証時給・店の選択と全店・自分のシフト・PIN）", ['<PendingCard storeId={curStoreId} role="manager"', "<DrinkClaimQueue storeId={curStoreId} />", "{mig0292On() && !all && curStoreId && <ShiftTierNotice", 'data-home-guarantee="1"', "全店（合計）</option>"].every((x) => hb.indexOf(x) > hb.indexOf('className="nox-hm-keep"')) && dp.includes('<div className="nox-hm-keep mine">{myCard}{pinCard}</div>'));

// 7. 初期設定・LINE・営業の字・人数
eq("ho(7-1) レシート＝住所と電話の両方", [receiptSetOf({ receipt_address: "a", receipt_tel: "b" }), receiptSetOf({ receipt_address: "a", receipt_tel: " " }), receiptSetOf(null)], [true, false, false]);
eq("ho(7-2b) PIN は行き先で登録できる人だけ数える（店長＝スタッフとキャスト・経営者＝全員・読めない時は null）", [fixablePinsOf([{ role: "owner" }, { role: "manager" }, { role: "staff" }, { role: "cast" }], false)?.length, fixablePinsOf([{ role: "owner" }, { role: "manager" }], true)?.length, fixablePinsOf(null, false)], [2, 2, null]);
check("ho(7-2c) ホームは登録できる人だけを渡す", hb.includes("setupPendingOf(cur.receiptSet, fixablePinsOf(extra.pins, isOwner))") && hb.includes("role: roleOf.get(x.membership_id) ?? null"));
eq("ho(7-2) 未完了の数え", [setupPendingOf(false, [{ has_pin: false }]).map((x) => x.href), setupPendingOf(true, [{ has_pin: true }]).length, setupPendingOf(true, null).length, setupPendingOf(true, []).length], [["/master/store-profile?tab=info", "/master/system#pins"], 0, 0, 0]);
check("ho(7-3) 0 件は帯を出さない・行き先のタブが設定の画面にある", hb.includes("{setup.length > 0 && <Link href={setup[0].href}") && src("app/(manage)/master/store-profile/page.tsx").includes('{tab === "info" && <StoreContactPanel stores={stores} />}') && src("app/(manage)/master/store-contact-panel.tsx").includes("set_store_receipt_profile") && src("app/(manage)/master/system/page.tsx").includes('key: "pins"'));
eq("ho(7-4) LINE の残り 44／20 以下は赤／0 は上限に到達", [lineLeftOf(156, 200).label, lineLeftOf(156, 200).low, lineLeftOf(180, 200).low, lineLeftOf(230, 200).label], ["残り 44通", false, true, "上限に到達"]);
eq("ho(7-5) LINE の回数の字", [lineTimesTextOf(44, 8), lineTimesTextOf(4, 8), lineTimesTextOf(4, 0)], ["配信先が8人なら、1回で8通使います。同じ8人にあと 5回送れます。", "配信先が8人なら、1回で8通使います。現在の残りでは8人全員に送れません。", ""]);
const H = [{ dow: 4, is_closed: false, open_hm: "20:00", close_hm: "26:00" }], at = (s: string) => openStateOf(new Date(s), H, null, "06:00");
eq("ho(7-6) 営業前・営業中（夜中も前の営業日）・営業終了・設定なし", [at("2026-12-24T18:00:00+09:00"), at("2026-12-25T01:00:00+09:00"), at("2026-12-25T03:00:00+09:00"), openStateOf(new Date("2026-12-24T18:00:00+09:00"), [], null, "06:00")], ["営業前", "営業中", "営業終了", null]);
eq("ho(7-7) 臨時休業・臨時営業・定休日", [openStateOf(new Date("2026-12-24T21:00:00+09:00"), H, { kind: "closed", open_hm: null, close_hm: null }, "06:00"), openStateOf(new Date("2026-12-24T19:00:00+09:00"), H, { kind: "open", open_hm: "18:00", close_hm: "24:00" }, "06:00"), openStateOf(new Date("2026-12-24T21:00:00+09:00"), [{ dow: 4, is_closed: true, open_hm: null, close_hm: null }], null, "06:00")], ["臨時休業", "営業中", "定休日"]);
const sh = [{ cast_id: "a", start_hm: "20:00", end_hm: "25:00", status: "confirmed" }];
eq("ho(7-8) 人数＝時間帯ごとの不足の一番大きい所", [staffingOf(sh, [{ dow: 4, required: 1, from_min: 1200, to_min: 1320 }, { dow: 4, required: 3, from_min: 1320, to_min: 1500 }], 4).short, staffingOf(sh, [{ dow: 5, required: 3, from_min: 0, to_min: 1440 }], 4).required], [2, 0]);
eq("ho(7-9) 人ごとの印", ["shukkin", "dohan", "late", "absent", "off", undefined].map((x) => presenceOf(x).text), ["出勤済み", "出勤済み", "遅刻", "欠勤", "休み", "出勤前"]);

// 8. 字と見た目
check("ho(8-1) 決めの字", ["報酬率（見込み）", 'HOME_OPEN_DAYS_NOTE = "未締めの日を含みます"', 'HOME_LINE_NOTE = "NOX から送った数です"', "経営者ホーム", "店長ホーム"].every((x) => hb.includes(x)) && !hb.includes("LINE公式アカウント全体"));
const mine = css.slice(css.indexOf("★ホームの便（相談役 12/24 17:35"));
const sizes = [...mine.matchAll(/font-size: (\d+)px/g)].map((m) => Number(m[1]));
check("ho(8-2) 字は 14／16／18 と、数の 22／26／28 だけ", sizes.length > 10 && sizes.every((n) => [14, 16, 18, 22, 26, 28].includes(n)), sizes.filter((n) => ![14, 16, 18, 22, 26, 28].includes(n)));
check("ho(8-3) 青い塗りは選んだ切り替えだけ", (mine.match(/background: #2068ce/g) ?? []).length === 1 && mine.includes(".nox-hm-tabs button.on { background: #2068ce"));
check("ho(8-4) 押せる物の高さ 44 以上", [...mine.matchAll(/min-height: (\d+)px/g)].every((m) => Number(m[1]) >= 41) && [".nox-hm .nox-hm-link {", ".nox-hm-actions a, .nox-hm-btn {", ".nox-hm-tabs button {", ".nox-hm-setup, .nox-hm-quota {"].every((k) => { const i = mine.indexOf(k); return i >= 0 && /min-height: 4[4-9]px/.test(mine.slice(i, mine.indexOf("}", i))); }));
check("ho(8-5) 下書きの人数を添える（0 の時と、必要が未設定の時は出さない）", hb.includes('!all && staffing.required > 0 && proposed + planned > 0 && <span data-home-draft={proposed + planned}>・下書き {proposed + planned}人</span>'));
check("ho(8-5b) 数と「人」が離れない（確定と下書きで 1 つ・必要で 1 つ・折るのはその間）", hb.includes("<b data-home-confirmed={confirmed}><span>確定 {confirmed}人") && mine.includes("[data-home-confirmed] > * { white-space: nowrap; }"));
check("ho(8-5c) 本指名のタブは上位5名の合計だけ（店の合計は分析に在り、数え方が違うので足さない）・LINE の注意は帯の下に今までの字で（19:35・19:40）", !hb.includes("店の合計") && hb.includes("上位5名の本指名の合計") && hb.includes("{line?.on && lineWarn && <p className=\"nox-hm-linewarn\""));
check("ho(8-6) 報酬率の表は 1 行に収める（見出しは短く・長い名前は「…」）", hb.includes("<span>率（見込み）</span>") && mine.includes(".nox-hm-line.pay > * { white-space: nowrap; }") && mine.includes("text-overflow: ellipsis"));
check("ho(6-5) 同伴の数は店長にも経営者にも出す", (hb.match(/data-home-dohan=\{dohan\}/g) ?? []).length === 2 && hb.indexOf("data-home-dohan", hb.indexOf("const graphCard")) > 0);
check("ho(8-7) 顔の写真は見本のとおり出さない（1 か所で替わる）", hb.includes("export const HOME_FACES: boolean = false;"));

if (fails.length) { console.error(`✗ verify:nox-home-1224 失敗 ${fails.length}（成功 ${pass}）`); for (const f of fails) console.error(" - " + f); process.exit(1); }
console.log(`verify:nox-home-1224 OK (${pass} checks)`);
