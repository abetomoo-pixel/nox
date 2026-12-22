/*
 * verify:nox-ranking — 裁定346（便 N1013b・2026-10-13）: ランキングの売上軸（給与の collect と同じ按分後の合算＝純関数）とキャスト側の 3 値（off／self／top）の係留（DB 不触・env 不要）。
 *   npm run verify:nox-ranking。f0 106 段目。
 *  rk(1) sumCastSales: 行順に依存しない合算・空は空 Map・collect の salesByCast と同値
 *  rk(2) castSalesRankingOf: 売上降順・同額は名前昇順→id・rank 1 起点
 *  rk(3) castRankingModeOf: ranking off→off・on＋show_others off→self（既定）・on＋on→top
 *  rk(5) ★279（裁定559-6・2026-11-29）: キャストの画面の「N 人中」の人数の出どころ（get_cast_ranking がキャストに店の設定どおりの行だけを返す形に合わせる＝行数をそのまま人数にしない）
 *  rk(4) 配線: collect（sumCastSales）・norm-progress（sumCastSales）・analytics（castSalesRankingOf・軸切替 SegSelect・売上列）・/mine/ranking（self＝自分の行だけ）・/mine（off 以外はカード）・mine-settings-panel の説明
 */
import fs from "node:fs";
import { CAST_RANKING_MODE_LABEL, RANK_AXIS_LABEL, castRankingModeOf, castSalesRankingOf, sumCastSales, type CastSalesRow } from "../lib/nox/payroll/cast-sales";
import { mineSettingsOf } from "../lib/nox/store/mine-settings";
import { rankTotalOf, rankTotalSuffixOf } from "../lib/nox/mine/rank-total"; // ★279

let pass = 0;
const fails: string[] = [];
function check(label: string, ok: boolean, detail?: string) { if (ok) pass++; else fails.push(`${label}${detail ? `: ${detail}` : ""}`); }
const src = (p: string) => fs.readFileSync(p, "utf8");

const rows: CastSalesRow[] = [
  { cast_id: "b", biz_date: "2026-10-01", sales: 30000, hon: 1, jonai: 0, dohan: 0 },
  { cast_id: "a", biz_date: "2026-10-01", sales: 50000, hon: 2, jonai: 1, dohan: 0 },
  { cast_id: "b", biz_date: "2026-10-02", sales: 40000, hon: 0, jonai: 2, dohan: 1 },
  { cast_id: "c", biz_date: "2026-10-02", sales: 70000, hon: 0, jonai: 0, dohan: 0 },
];

// rk(1)
{
  const m = sumCastSales(rows);
  check("rk(1-1) 合算: b＝70,000・hon 1・jonai 2・dohan 1／a＝50,000／c＝70,000", JSON.stringify(m.get("b")) === JSON.stringify({ sales: 70000, hon: 1, jonai: 2, dohan: 1 }) && m.get("a")?.sales === 50000 && m.get("c")?.sales === 70000);
  const m2 = sumCastSales([...rows].reverse());
  check("rk(1-2) 行順に依存しない・空は空 Map", JSON.stringify([...m2.entries()].sort()) === JSON.stringify([...m.entries()].sort()) && sumCastSales([]).size === 0);
  // collect と同値（collect の旧ループと同じ式）
  const old = new Map<string, { sales: number; hon: number; jonai: number; dohan: number }>();
  for (const r of rows) { const cur = old.get(r.cast_id) ?? { sales: 0, hon: 0, jonai: 0, dohan: 0 }; cur.sales += r.sales; cur.hon += r.hon; cur.jonai += r.jonai; cur.dohan += r.dohan; old.set(r.cast_id, cur); }
  check("rk(1-3) collect の旧ループと同値", JSON.stringify([...old.entries()].sort()) === JSON.stringify([...m.entries()].sort()));
}

// rk(2)
{
  const rk = castSalesRankingOf(rows, (id) => ({ a: "あや", b: "ひなの", c: "ひなの" } as Record<string, string>)[id] ?? id);
  check("rk(2-1) 売上降順・同額（b／c 70,000）は名前昇順→id・rank 1 起点", rk.map((r) => `${r.rank}:${r.castId}`).join(",") === "1:b,2:c,3:a");
  check("rk(2-2) 軸ラベル＝指名数／売上", RANK_AXIS_LABEL.nom === "指名数" && RANK_AXIS_LABEL.sales === "売上");
}

// rk(3)
{
  check("rk(3-1) off／self／top の写像（既存キー ranking・ranking_show_others）", castRankingModeOf({ ranking: false, ranking_show_others: true }) === "off" && castRankingModeOf({ ranking: true, ranking_show_others: false }) === "self" && castRankingModeOf({ ranking: true, ranking_show_others: true }) === "top");
  check("rk(3-2) 既定＝self（326 の既定 ranking off→off・デモ 'on'/'off'→self）", castRankingModeOf(mineSettingsOf({})) === "off" && castRankingModeOf(mineSettingsOf({ ranking: "on" })) === "self" && castRankingModeOf(mineSettingsOf({ ranking: "on", ranking_show_others: "on" })) === "top");
  check("rk(3-3) ラベル", CAST_RANKING_MODE_LABEL.self === "自分の順位のみ" && CAST_RANKING_MODE_LABEL.top === "上位の名前も出す" && CAST_RANKING_MODE_LABEL.off === "表示しない");
}

// rk(4)
{
  const col = src("lib/nox/payroll/collect.ts");
  check("rk(4-1) collect: salesByCast＝sumCastSales（旧ループなし）", col.includes("for (const [cid, tot] of sumCastSales(salesRows)) salesByCast.set(cid, { ...tot, daily: new Map() });") && !col.includes("cur.sales += r.sales; cur.hon += r.hon; cur.jonai += r.jonai; cur.dohan += r.dohan;\n    cur.daily.set"));
  const np = src("app/api/mine/norm-progress/route.ts");
  check("rk(4-2) norm-progress: actual＝sumCastSales（本人行）", np.includes("const actual = sumCastSales(((salesRows ?? []) as CastSalesRow[]).filter((r) => r.cast_id === castId)).get(castId) ?? { hon: 0, jonai: 0, dohan: 0, sales: 0 };"));
  const ab = src("app/(manage)/analytics/analytics-board.tsx");
  check("rk(4-3) analytics: salesRanking＝castSalesRankingOf（★便 6: 画面は締めた日の行・CSV は全部の日）・表は 1 つで並べ替え 4 つ・見出し「按分額」", ab.includes("const salesRanking = useMemo(() => castSalesRankingOf(closedSales, castName), [closedSales, castName]);") && ab.includes("const salesRankingAll = useMemo(() => castSalesRankingOf(sales, castName), [sales, castName]);") && ab.includes('[["sales", "売上順"], ["hon", "本指名順"], ["jonai", "場内指名順"], ["dohan", "同伴順"]] as const') && ab.includes("キャスト別売上<small>按分額・{castRows.length}名</small>"));
  const rp = src("app/mine/ranking/page.tsx");
  check("rk(4-4) /mine/ranking: castRankingModeOf・self は自分の行だけ・off は /mine へ・金額列なし", rp.includes("const rankMode = castRankingModeOf(ms);") && rp.includes('if (rankMode === "off") redirect("/mine");') && rp.includes('const rows = rankMode === "self" ? allRows.filter((r) => r.is_self) : allRows;') && rp.includes('supabase.rpc("get_cast_sales_rank", { p_store_id: store.id, p_period: period })') && rp.includes("mySales.sales.toLocaleString()") && (rp.match(/toLocaleString\(\)/g) ?? []).length === 1); // ★裁定346 追補1（0171）: 売上の順位＝自分の 1 行（get_cast_sales_rank）・金額は自分の分だけ（toLocaleString は 1 箇所）
  const mp = src("app/mine/page.tsx");
  check("rk(4-5) /mine: off 以外は自分の順位カード", mp.includes('{castRankingModeOf(ms) !== "off" && (mySales || myRank) && (' /* ★便 X13-G W-22 ④: 売上が既定 */));
  const panel = src("app/(manage)/master/mine-settings-panel.tsx");
  check("rk(4-6) 店舗設定の説明＝top／self・他の人の金額はどちらでも出さない（本人の売上は出る）", panel.includes("ランキングに上位の名前も出します。OFF は自分の順位のみ。他の人の金額はどちらでも出しません（本人の売上は出ます") /* ★便 X13-G W-9: 画面の文言から top／self を外した ★2026-11-26（食い違い 309）: マイページは本人の売上の額を出す＝文を合わせた */);
}

// rk(5) ★279（裁定559-6）
{
  check("rk(5-1) rankTotalOf: 上位も出す店＝返った行数（数えた値は使わない）・自分の順位のみの店＝数えた値（行数の 1 は使わない）・数えられない（null／undefined／0／小数）は null・出さない店は null",
    rankTotalOf("top", 12, null) === 12 && rankTotalOf("top", 12, 30) === 12 && rankTotalOf("self", 1, 12) === 12 && rankTotalOf("self", 12, 12) === 12 && rankTotalOf("self", 1, null) === null && rankTotalOf("self", 1, undefined) === null && rankTotalOf("self", 1, 0) === null && rankTotalOf("self", 1, 1.5) === null && rankTotalOf("off", 0, 12) === null);
  check("rk(5-2) rankTotalSuffixOf: 「 / 12人中」・人数なしは空・下限（自分の順位）より小さくは出さない", rankTotalSuffixOf(12) === " / 12人中" && rankTotalSuffixOf(null) === "" && rankTotalSuffixOf(null, 3) === "" && rankTotalSuffixOf(2, 3) === " / 3人中" && rankTotalSuffixOf(12, 3) === " / 12人中");
  const rp = src("app/mine/ranking/page.tsx"), mp = src("app/mine/page.tsx");
  const COUNT = '.from("casts").select("id", { count: "exact", head: true })';
  check("rk(5-3) /mine/ranking: 人数は castTotal（返った行数をそのまま「N 人中」にしない）・数えるのは「自分の順位のみ」の店だけ・行は読まない（head: true）・自店の在籍だけ",
    rp.includes("const castTotal = rankTotalOf(rankMode, allRows.length, castCount);") && rp.includes('const { count: castCount } = rankMode === "self" && store') && rp.includes(`await createAdminClient()${COUNT}.eq("store_id", store.id).eq("is_active", true)`)
    && rp.includes('{axis !== "sales" && rankMode === "self" && <p style={t.pheadP}>{`自分の順位のみ${castTotal === null ? "" : `・${castTotal}人中`}`}</p>}') /* ★字の便 3（相談役 12/15） */ && rp.includes('売上の順位: <b className="num">{mySales.rank}位</b>{rankTotalSuffixOf(castTotal)}{salesBasisOf(')
    && !rp.includes("allRows.length}人中") && rp.split("createAdminClient()").length - 1 === 1);
  check("rk(5-4) /mine: 順位カードの人数も castTotal（下限＝自分の順位）・数えるのは「自分の順位のみ」の店だけ",
    mp.includes(`const pCastCount = sId && castRankingModeOf(ms) === "self" ? go(createAdminClient()${COUNT}.eq("store_id", sId).eq("is_active", true)) : null;`)
    && mp.includes("const castTotal = rankTotalOf(castRankingModeOf(ms), rankRows.length, pCastCount ? (await pCastCount).count : null);") && mp.includes('<div className="t num">{mySales.rank}位{rankTotalSuffixOf(castTotal, mySales.rank)}</div>') && !mp.includes("rankRows.length, mySales.rank"));
  check("rk(5-5) 画面は自分の行を is_self で取る（関数が全員を返しても 1 行でも同じ）・出さない店は関数を呼ぶ前に /mine へ", rp.includes('const rows = rankMode === "self" ? allRows.filter((r) => r.is_self) : allRows;') && rp.includes("allRows.find((r) => r.is_self)?.cast_name") && mp.includes("const myRank = rankRows.find((r) => r.is_self) ?? null;")
    && rp.indexOf('if (rankMode === "off") redirect("/mine");') > 0 && rp.indexOf('if (rankMode === "off") redirect("/mine");') < rp.indexOf('supabase.rpc("get_cast_ranking"'));
}

if (fails.length) { console.error(`✗ verify:nox-ranking 失敗 ${fails.length}（成功 ${pass}）`); for (const f of fails) console.error(" - " + f); process.exit(1); }
console.log(`ランキング（裁定346）: 売上軸の純関数（collect と同値）・off／self／top・配線 ✓ ${pass}`);
