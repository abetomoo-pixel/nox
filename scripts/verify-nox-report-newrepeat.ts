/*
 * verify:nox-report-newrepeat — 門 18a（相談役 12/14 夜 13-2 の 3・13-3＝食い違い 487）：日報の新規・リピートを「人」で数える純関数 reportNewRepeatOf。
 *  DB に触れない。前の来店の集合は画面が closed の伝票だけから作る（配線を字で見る）。
 *  (1) 前の伝票が void だけの客 → 新規　(2) 前の伝票が open（未会計）だけの客 → 新規　(3) 前の伝票が closed の客 → リピート
 *  (4) 前の伝票の 2 人目（check_customers の position 1）だった客 → リピート　(5) 当日の伝票の 2 人目だけで来た新しい客 → 新規に 1 人
 *  (6) 同じ客が当日 2 回 → 1 人　(7) お客様の居ない組は人に入れず別に数える　(8) 配線　(9) 累計利用額の札（0330 の旗）
 *  使い方: npm run verify:nox-report-newrepeat
 */
import fs from "node:fs";
import { checkMembersOf, reportNewRepeatOf, type DayCheck } from "../lib/nox/report/new-repeat";
import { analyticsNomWindowOf, noCustNomCountOf, noCustNomNoteOf, type NomRow } from "../lib/nox/analytics/no-cust-nom";
import { closedOnlyOf, gapsOf, newRepeatSumOf, nomSumOf, repeatRateOf, rosterNomOf, unclosedNoteOf, yearBaseOf } from "../lib/nox/report/closed-days"; // ★便 6
import { MIG_0362_APPLIED, __set0362ForTest, mig0362On, MIG_0330_APPLIED, __set0330ForTest, mig0330On, totalSpendLabelOf } from "../lib/nox/rules-0175/flag";

let pass = 0; const fails: string[] = [];
const check = (label: string, ok: boolean, detail?: unknown) => { if (ok) pass++; else fails.push(`${label}${detail !== undefined ? `: ${JSON.stringify(detail)}` : ""}`); };
const J = JSON.stringify;
const src = (p: string) => fs.readFileSync(p, "utf8");

// 前の来店の集合を、伝票の行から画面と同じ規則で作る（closed の伝票だけ・1 人目と check_customers の全員）
type PrevCheck = { status: "closed" | "void" | "open"; customerId: string | null; members: string[] };
const prevSetOf = (rows: PrevCheck[]) => new Set(rows.filter((r) => r.status === "closed").flatMap((r) => checkMembersOf(r.customerId, r.members)));

const prev: PrevCheck[] = [
  { status: "void", customerId: "v", members: ["v"] },            // (1)
  { status: "open", customerId: "o", members: ["o"] },            // (2)
  { status: "closed", customerId: "c", members: [] },             // (3)（0153 より前の形＝check_customers なし）
  { status: "closed", customerId: "a", members: ["a", "s"] },     // (4) s は 2 人目
];
const P = prevSetOf(prev);
const day = (customerId: string | null, members: string[]): DayCheck => ({ customerId, members });
const one = (d: DayCheck[]) => reportNewRepeatOf(d, P);

check("nr(1) 前の伝票が void だけの客 → 新規", J(one([day("v", ["v"])])) === J({ newCust: 1, repeatCust: 0, noCustGroups: 0 }));
check("nr(2) 前の伝票が open（未会計）だけの客 → 新規", J(one([day("o", ["o"])])) === J({ newCust: 1, repeatCust: 0, noCustGroups: 0 }));
check("nr(3) 前の伝票が closed の客 → リピート（1 人目だけの古い伝票でも）", J(one([day("c", ["c"])])) === J({ newCust: 0, repeatCust: 1, noCustGroups: 0 }));
check("nr(4) 前の伝票の 2 人目だった客 → リピート", J(one([day("s", ["s"])])) === J({ newCust: 0, repeatCust: 1, noCustGroups: 0 }));
check("nr(5) 当日の伝票の 2 人目だけで来た新しい客 → 新規に 1 人（1 人目はリピート）", J(one([day("c", ["c", "n"])])) === J({ newCust: 1, repeatCust: 1, noCustGroups: 0 }));
check("nr(6) 同じ客が当日 2 回 → 1 人", J(one([day("n", ["n"]), day("n", ["n"])])) === J({ newCust: 1, repeatCust: 0, noCustGroups: 0 }));
check("nr(7) お客様の居ない組は人に入れず別に数える・1 人目と check_customers の重なりは 1 人", J(one([day(null, []), day(null, []), day("a", ["a"])])) === J({ newCust: 0, repeatCust: 1, noCustGroups: 2 })
  && J(checkMembersOf("a", ["a", "b", null, "b"])) === J(["a", "b"]) && J(checkMembersOf(null, [])) === J([]));
check("nr(7b) 当日 0 件 → 0／0／0", J(reportNewRepeatOf([], new Set())) === J({ newCust: 0, repeatCust: 0, noCustGroups: 0 }));

const rb = src("app/(manage)/report/report-board.tsx");
check("nr(8) 配線＝日報は reportNewRepeatOf で数える・前の伝票は checks と check_customers の両方を closed で絞る（487）・当日は check_customers も読む・字は「人」",
  rb.includes("const nr = reportNewRepeatOf(dayChecks, repeatSet);") /* ★便 8: 断られた時の null のため nr に受ける */
  && rb.includes('.in("customer_id", custIds).eq("status", "closed").lt("started_at", startIso)')
  && rb.includes('.select("customer_id, checks!inner(status, started_at)")') && rb.includes('.eq("checks.status", "closed").lt("checks.started_at", startIso)')
  && rb.includes('from("check_customers").select("check_id, customer_id").in("check_id", ids)')
  && rb.includes('["新規客", preview.newCust === null ? "—" : `${preview.newCust}人`]') && rb.includes('["リピート客", preview.repeatCust === null ? "—" : `${preview.repeatCust}人`]') /* ★便 8: 断られた時は「—」 */
  && !rb.includes("const newCust = closed.length - repeatCust"));

// ★便 8（相談役 12/16 の 6・12/17 08:32 の 3）: 前の来店は関数 daily_report_repeat_ids 1 本・直読みに戻るのは関数が無い時（PGRST202／42883）だけ・ほかのエラーは戻らず「—」
{ const i = rb.indexOf('supabase.rpc("daily_report_repeat_ids", { p_store_id: storeId, p_before: startIso, p_customer_ids: custIds })');
  const j = rb.indexOf('else if (repErr.code === "PGRST202" || repErr.code === "42883") {', i);
  const k = rb.indexOf('} else { repeatFailed = true; console.error("daily_report_repeat_ids"', j);
  const seg = j > 0 && k > j ? rb.slice(j, k) : "";
  check("nr(8b) 前の来店は daily_report_repeat_ids 1 本・直読み（limit 1000 の 2 本）は関数が無い時の道の中だけ・ほかのエラーは repeatFailed で新規・リピートを null（「—」）",
    i > 0 && j > i && k > j && seg.split(".limit(1000)").length === 3 && rb.split(".limit(1000)").length === seg.split(".limit(1000)").length + (rb.slice(0, j).split(".limit(1000)").length - 1) + (rb.slice(k).split(".limit(1000)").length - 1)
    && !rb.slice(0, i).includes('.in("customer_id", custIds).eq("status", "closed")') && !rb.slice(k).includes('.in("customer_id", custIds).eq("status", "closed")')
    && rb.includes("const newCust = repeatFailed ? null : nr.newCust, repeatCust = repeatFailed ? null : nr.repeatCust;"));
}
// ★便 6（日報・月報・分析の数え方をそろえる・決め 1〜4）
{ const R = (check_id: string, cast_id: string, nom_kind: string | null, is_dohan = false) => ({ check_id, cast_id, nom_kind, is_dohan });
  check("nr(10) 指名＝名簿の 1 人＝1 本：同じ伝票に同じ人が 2 行でも 1 本・本指名が 2 人なら 2 本・同伴は別に数える", J(rosterNomOf([R("k1", "a", "hon"), R("k1", "a", "hon", true), R("k1", "b", "hon"), R("k2", "a", "jonai"), R("k2", "c", null)])) === J({ hon: 2, jonai: 1, dohan: 1 }) && J(rosterNomOf([])) === J({ hon: 0, jonai: 0, dohan: 0 }));
  const S = (biz_date: string, hon: number) => ({ biz_date, hon, jonai: 1, dohan: 0 });
  check("nr(11) 月報・分析＝締めた日の行だけの合計", J(nomSumOf(closedOnlyOf([S("2026-12-01", 2), S("2026-12-02", 5), S("2026-12-03", 1)], new Set(["2026-12-01", "2026-12-03"])))) === J({ hon: 3, jonai: 2, dohan: 0 }));
  check("nr(12) リピート率＝リピート ÷（新規＋リピート）・登録 0 人は null（「—」）", repeatRateOf(3, 1) === 25 && repeatRateOf(0, 0) === null && repeatRateOf(2, 1) === 33.3);
  const Y = [{ biz_date: "2025-12-03", sales: 30 }, { biz_date: "2025-12-01", sales: 10 }, { biz_date: "2025-12-02", sales: 20 }];
  check("nr(13) 前年同月比の相手＝途中の月は最初の n 営業日・終わった月は月全体・前年なしは null", J(yearBaseOf(Y, 2, false)) === J({ sales: 30, days: 2 }) && J(yearBaseOf(Y, 2, true)) === J({ sales: 60, days: 3 }) && yearBaseOf([], 5, true) === null);
  check("nr(14) 締めた日を除いた範囲（続く日は 1 つに）・注の字", J(gapsOf("2026-12-01", "2026-12-06", new Set(["2026-12-03"]))) === J([["2026-12-01", "2026-12-02"], ["2026-12-04", "2026-12-06"]]) && unclosedNoteOf([]) === null && unclosedNoteOf(null) === null && (unclosedNoteOf(["2026-12-03", "2026-12-09"]) ?? "").startsWith("締めていない日が 2日あります（12/3・12/9）"));
  const nrRows = [{ biz_date: "2026-12-15", new_people: 2, repeat_people: 1, unregistered_guests: 3 }, { biz_date: "2026-12-16", new_people: 1, repeat_people: 4, unregistered_guests: 0 }];
  check("nr(15) 0362 の行の前期・後期＝15 日で分ける", J(newRepeatSumOf(nrRows, "h1")) === J({ newN: 2, repeatN: 1, unreg: 3 }) && J(newRepeatSumOf(nrRows, "h2")) === J({ newN: 1, repeatN: 4, unreg: 0 }) && J(newRepeatSumOf(nrRows, "all")) === J({ newN: 3, repeatN: 5, unreg: 3 }));
  const mr = src("app/(manage)/report/month-report.tsx"), ab = src("app/(manage)/analytics/analytics-board.tsx");
  __set0362ForTest(null);
  check("nr(16) 0362 の旗＝true（便 6・12/23 に当てた後）・月報は旗の後ろだけで関数を呼ぶ", mig0362On() === MIG_0362_APPLIED && MIG_0362_APPLIED === true && mr.indexOf('rpc("month_report_new_repeat"') > mr.indexOf("if (mig0362On()) {") && mr.split('rpc("month_report_new_repeat"').length === 2);
  check("nr(17) 配線＝日報は名簿で数え、月報と分析は締めた日だけ・CSV は前と同じ全部の日", rb.includes("rosterNomOf((nomR.data ?? []) as RosterRow[])") && mr.includes("closedOnlyOf((csAll ?? [])") && ab.includes("closedOnlyOf(sales, new Set(daily.map((r) => r.biz_date)))") && ab.includes("...salesRankingAll.map((r, i) => [") && !mr.includes("get_store_nom_counts") && !ab.includes('rpc("get_store_nom_counts"'));
  check("nr(18) 締めの前に確かめの窓を 1 回：窓を通らずに締め・再締めの関数へ行かない", rb.indexOf("if (!opts?.confirmed) {") < rb.indexOf("setForce(!!opts?.forced);") && rb.indexOf("if (!confirmed) {") > 0 && rb.indexOf("if (!confirmed) {") < rb.indexOf('rpc("daily_report_reclose"'));
}
{ const css = fs.readFileSync("app/globals.css", "utf8"), rule = (css.match(/\.nox-rp \.rp-rank strong \{[^}]*\}/g) ?? []).join("");
  check("nr(19) 月報の TOP5 の名前は切らずに折り返す（「…」にしない・途中で隠さない）", rule.includes("overflow-wrap: anywhere") && !/ellipsis|nowrap|overflow: hidden/.test(rule)); }
// ★便 6 の直し（相談役 12/23 昼の 1）
{ const ab = src("app/(manage)/analytics/analytics-board.tsx"), ap = src("app/(manage)/analytics/page.tsx"), css = fs.readFileSync("app/globals.css", "utf8");
  const nav = css.slice(css.indexOf(".nox-rp .rp-daynav {"), css.indexOf("/* 分析の頭の箱 3 つ */"));
  check("nr(20) 分析の日送り＝‹ と › は同じ段の左右（p d n）・入らない幅は数だけ 2 行目（v v v）・広い箱は 1 段（p d v n）・flex の折り返しに戻らない", nav.includes('grid-template-areas: "p d n" "v v v"') && nav.includes('grid-template-areas: "p d v n"') && nav.includes("container-type: inline-size") && ab.split('className="rp-daynav"').length === 2 && !ab.includes('aria-label="次の日" style='));
  // ★便 6 の直し（相談役 12/23 午後の 4）
  const bar = css.slice(css.indexOf("/* 棒のグラフ */"), css.indexOf(".nox-rp .rp-daynav {"));
  check("nr(23) 棒の上の数＝押した日は隣の棒より上に下地つき・多い月の両端は箱の中・7〜11 日の月は狭い箱で押した日だけ・全部の棒に出すのは 6 日まで／11 日までで 1,000 万円未満", bar.includes('button[aria-pressed="true"] { z-index: 1; }') && /button\[aria-pressed="true"\] em \{[^}]*background: #16181c/.test(bar) && ["many", "mid"].every((k) => bar.includes(`.rp-chart.${k} button:first-child em { left: 0; transform: none; }`) && bar.includes(`.rp-chart.${k} button:last-of-type em { left: auto; right: 0; transform: none; }`)) && bar.includes('@container (max-width: 400px) { .nox-rp .rp-chart.mid button[aria-pressed="false"] em { display: none; }') && ab.includes("const allNums = bars.length <= 6 || (bars.length <= 11 && barTop < 10_000_000);") && ab.includes("{(allNums || on) && <em"));
  check("nr(21) 分析の上の切り替え＝日報・月報・売掛・分析（日報の画面と同じ並び）・売掛を出す条件は同じ関数（arTabShownOf）・見る店は今見ている店", ab.includes('tabs={["day", "month", ...(arTabOn ? (["ar"] as const) : []), "ana"]}') && ap.includes("arTabShownOf(true, ((arStore?.settings_json ?? {}) as Record<string, unknown>).ar_enabled !== true, arOpen ?? 0)") && ap.includes("find((s) => s.id === defaultStoreId) ?? (stores ?? [])[0]") && ap.includes('.eq("store_id", arStore.id).eq("status", "open")'));
  check("nr(22) 分析の「売掛」から来た時、未回収を読み終わるまで日報へ戻さない", rb.includes("if (isManagerUp && !recvsRead) return; if (!arTabOn && tab === \"ar\") setTab(\"day\");") && rb.split("setRecvsRead(true)").length === 2); }
// ★便 6 の直し（相談役 12/23 午後の決め 2〜4）: コメントを外した字で見る
{ const bare = (p: string) => fs.readFileSync(p, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
  const r = bare("app/(manage)/report/report-board.tsx"), g = bare("lib/nox/report/close-guard.ts"), m = bare("lib/nox/report/cash-payout.ts"), a = bare("app/(manage)/analytics/analytics-board.tsx");
  check("nr(24) 日報の画面の字に「実査」「現金支払」が残っていない（数えた現金・現金の差・現金支出）", !/実査|現金支払/.test(r + g) && ["数えた現金に入れる（", "現金の差を承認します", "現金の差 = 数えた現金 −（", "その他の現金支出"].every((x) => r.includes(x)));
  check("nr(25) 日報のメモに残す字は前のまま「その他の現金支払」（替えると前に締めた日の額が欄に戻らない）＝書く・外す・読み戻すの 3 つ", m.split("【その他の現金支払 ").length === 4 && !m.includes("現金支出"));
  check("nr(26) 伝票明細と時間帯別の注の頭＝締めた日の分です・0 件の字も締めた日", a.includes("締めた日の分です。会計済み伝票の明細の合計です") && a.includes("締めた日の分です。開卓時刻ごとの卓合計です") && a.includes("この月の締めた日に、会計済みの伝票がありません。")); }
check("nr(9) 0330 の旗＝true（便 3・12/15 に当てた後）・札は旗で切り替わる・顧客の詳細と一覧の窓は同じ関数",
  MIG_0330_APPLIED === true && mig0330On() && totalSpendLabelOf() === "累計利用額（人数で等分）"
  && (__set0330ForTest(false), totalSpendLabelOf() === "累計利用額（伝票の最初のお客様に全額）") && (__set0330ForTest(null), mig0330On())
  && src("app/(manage)/customers/[id]/customer-detail.tsx").includes("{totalSpendLabelOf()}") && src("app/(manage)/customers/customers-board.tsx").includes("custStatLabelsOf(period, totalSpendLabelOf())")); // ★便 11 紙 B（aec21de8）: 一覧の窓は期間の札の部品に札を渡す形

// ★門 18a の足し（相談役 12/14 夜便 2 D）: 分析 › キャスト の「客なし指名 N 件」＝お客様の居ない伝票の指名を直に数える
{
  // 例：K1＝お客様 2 人（customer_id X・check_customers に Y）の伝票に本指名 1 件／K2＝お客様の居ない伝票に場内 1 件／K3＝check_customers だけにお客様（customer_id なし）の同伴 1 件／K4＝お客様なし・フリー（nom_type free）
  const rows: NomRow[] = [
    { check_id: "K1", checks: { customer_id: "X", nom_type: "hon" } },
    { check_id: "K2", checks: { customer_id: null, nom_type: "jonai" } },
    { check_id: "K3", checks: { customer_id: null, nom_type: "dohan" } },
    { check_id: "K4", checks: { customer_id: null, nom_type: "free" } },
  ];
  const members = new Set(["K1", "K3"]);
  const noCust = noCustNomCountOf(rows, members);
  // 0330 の後の主要客：K1 は X と Y に 1 回ずつ（2）・K3 は Z に 1（1）＝和 3。指名件数（本・場内・同伴）＝3。前の引き算 3−3＝0 で「全指名が客に紐付いています」と誤る
  const oldDrop = 3 - (2 + 1);
  check("d(1) お客様 2 人の伝票と客なしの伝票が混ざる月：直に数えると客なし 1 件（前の引き算は 0＝誤り）", noCust === 1 && oldDrop === 0, { noCust, oldDrop });
  check("d(2) check_customers だけにお客様が居る伝票は客なしに入れない・本指名／場内／同伴のほかは数えない", noCustNomCountOf([rows[2], rows[3]], members) === 0);
  check("d(3) 注の字：客なしあり／全部紐付き／指名なし／読めない時は出さない", noCustNomNoteOf(1, 3) === "※客なし指名 1 件は対象外（お客様を登録していない伝票）。" && noCustNomNoteOf(0, 3) === "※全指名が客に紐付いています。" && noCustNomNoteOf(0, 0) === "※この月の指名はありません。" && noCustNomNoteOf(null, 3) === null);
  check("d(4) 窓＝[月初 締めの時刻, 翌月初 締めの時刻)（12 月は翌年 1 月）", JSON.stringify(analyticsNomWindowOf("2026-12", "06:00")) === JSON.stringify({ from: "2026-12-01T06:00:00+09:00", to: "2027-01-01T06:00:00+09:00" }) && analyticsNomWindowOf("2026-03", "05:30").to === "2026-04-01T05:30:00+09:00");
  const board = fs.readFileSync("app/(manage)/analytics/analytics-board.tsx", "utf8");
  check("d(5) 画面は引き算をやめた（selTotalNom − custSum が無い）・直の読みと注の関数を使う", !/selTotalNom - custSum/.test(board) && board.includes("noCustNomCountOf(") && board.includes("noCustNomNoteOf(noCust, selTotalNom)") && board.includes('.eq("checks.status", "closed")'));
}

if (fails.length) { console.error("FAIL " + fails.length + " 件 / pass " + pass); for (const f of fails) console.error(" - " + f); process.exit(1); }
console.log("verify:nox-report-newrepeat ALL PASS (" + pass + " assertions)");
