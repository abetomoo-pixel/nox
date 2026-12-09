"use client";
import StepBtn from "@/components/ui/step-button"; // ★便 2 M-17 追補: C2-8 の −／＋を共通部品に

// 在庫（棚卸し＋履歴）＝④d-2（裁定N・案X）。旧「在庫の入出庫」フォーム（自由 delta＋自由理由）は撤去し、
// 入荷は商品一覧の行「入荷」モーダルに一本化済み（④c 裁定L）。このページは
//   1) 棚卸し … 実数を入力すると UI が「実数 − 現在庫」の差分を計算し product_stock_add(delta, '棚卸し')。
//      差分 0 は RPC を呼ばない（RPC は null/0 を 'bad delta' で拒否）。負 delta 可＝
//      合計が負になるのも構造上あり（棚卸しで 0 に落とす→商品一覧の赤バッジは仕様）。
//   2) 履歴 … stock_logs を at 降順で一覧（日時／商品／増減／理由／記録者）。
// ★ソースは stock_logs（by_user_id に actor 実データ）。audit_logs は使わない
//   （owner 限定 RLS で manager が読めず、トリガ経由の sale 系が載らない）。
// ★記録者名の解決は /audit（audit-board.tsx）と同型＝users.name ?? id.slice(0, 8)（fail-closed）。
//   manager の users RLS は自店メンバー＋本人のみ＝見えない actor は id 断片表示に落ちるだけ。
// ★ページングも /audit と同型＝PAGE=50・range で1件余分に取り次ページ有無を判定。
// ★商品絞り込みは eq(product_id)＋order(at desc)＝stock_logs_product_at_idx (product_id, at) が効く形。
// ★現在庫は fetchStockTotals（④d-1 で product_stock_totals RPC 化済み）＝独自集計を書かない。
// ★裁定323（2026-09-29・便 X-11-7）: 棚卸しは一覧型。「検索して 1 件選択」（ProductCombo）を撤去し、在庫管理ありの有効商品をカテゴリ順に全行
//   （商品名・現在庫・実数入力・差分）。検索欄は絞り込み。実数を入れた行だけ「n 件を記録」で一括＝既存 product_stock_add(delta, '棚卸し') を行ごとに順に・
//   失敗した行で停止（記録済みは残す）。記録後は実数欄を空に戻す＝差分 0。無効商品は「無効も表示」。
//   在庫管理の判定＝products に管理フラグの列は無い → 「product_stock_totals の戻りに行がある商品（stock_logs に 1 行以上）」を管理ありとする（在庫数 null＝管理なし）。
//   役割の分担: 入荷・返品（増減）＝商品ページの行「入荷」／実数で置き換え＝この在庫ページ。
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import * as t from "@/lib/nox/ui/theme";
import Toast from "@/components/ui/toast";
import MasterPageHead from "../master-page-head";
import { fetchProductCategories, fetchProducts, fetchStockTotals, type MasterCategory, type MasterProduct as Product } from "@/lib/nox/master/queries";
import { stocktakeRowsOf, stocktakePlanOf, stocktakeGroupsOf, actualValueOf, deltaOf, stepActualOf, lowStockOf, lowStockSummaryOf } from "@/lib/nox/stock/stocktake"; // ★便 SH-UI-c2 C2-8 ★2026-11-18 夜（相談役 ⑥ C-2）: 発注基準の帯・印・絞り込み
import { STOCK_REASON_STOCKTAKE, stockReasonLabel } from "@/lib/nox/stock/reasons";
import { stockUnitOf } from "@/lib/nox/inventory/unit";

import { rpcErrJa as rpcErrJaCommon } from "@/lib/nox/ui/rpc-err"; // ★N2-2（2026-09-18）: 生の RPC 語の日本語化（写像に無い語は「処理できませんでした（コード: …）」）
const card: React.CSSProperties = t.card;
const input: React.CSSProperties = { ...t.input, width: "auto", padding: "8px 10px", fontSize: 13 };
const btnDark: React.CSSProperties = { ...t.btnGold, ...t.btnSm };
// ★便 R（2026-09-18）: 棚卸し行の 4 コントロール（商品 picker・×・実数入力・実行ボタン）は同じ高さ＝theme.ts E3 の入力高さ 34px
//   （モック `.field input` height:34px・btnSm のモック `.btn.small` height:30px より入力側に揃える）。padding ではなく height で固定し
//   （行内だけの例外＝inline 上書きの衝突は無い）、box-sizing border-box・縦中央。数値入力は裁定104 の流儀（.nox-numfield＝スピナー非表示・
//   onWheel blur・右寄せ・inputMode numeric）＝ネイティブのスピナーで高さ・地色が変わらない。
const CTL_H = 34;
const ctlInput: React.CSSProperties = { ...input, height: CTL_H, boxSizing: "border-box", padding: "0 10px" };
const ctlBtn: React.CSSProperties = { height: CTL_H, boxSizing: "border-box", display: "inline-flex", alignItems: "center", justifyContent: "center" };
const numWheelBlur = (e: React.WheelEvent<HTMLInputElement>) => { (e.currentTarget as HTMLInputElement).blur(); };

const PAGE = 50;

// ★便 SH-UI-c2 C2-8 の −／＋（押すと 1・長押しで連続）＝★便 2 M-17 追補（2026-10-29）で components/ui/step-button に共通化（手数料の率の ± と同じ部品）

type StockLog = {
  id: string; product_id: string; delta: number; reason: string | null; by_user_id: string | null; at: string;
};

// ★束の候補（12/01 写し 121 の監査の一覧と同じ形）: DB の時刻の字（UTC）をそのまま切っていた＝JST に直してから切る（lib/nox/audit/alerts.ts:49 と同じ形）
const fmtAt = (iso: string) => new Date(new Date(iso).getTime() + 9 * 3600_000).toISOString().replace("T", " ").slice(0, 19);

export type StockInitial = { products: Product[]; stock: Record<string, number> };

export default function StockBoard({ isManagerUp, initial, users, storeId = null }: {
  isManagerUp: boolean; initial: StockInitial; users: { id: string; name: string }[];
  /** ★0203（12:00 の ■2-a）: オーナーの今見ている店（旗 false＝null＝今のまま） */ storeId?: string | null;
}) {
  const supabase = createClient();
  const [products, setProducts] = useState<Product[]>(initial.products);
  const [stock, setStock] = useState<Record<string, number>>(initial.stock);
  // ★裁定330（便 MC1）: 発注推奨＝在庫が発注基準（reorder_point）以下の商品数（旧マスタトップの KPI・警告と同じ式）
  const managedProducts = useMemo(() => products.filter((p) => p.track_stock !== false), [products]); // ★X-13-8（0166）: 在庫を管理しない商品は在庫画面の対象外
  // ★2026-11-18 夜（相談役 ⑥ C-2）: 件数だけでなく商品名と「現在庫／基準」を帯に（判定は lowStockOf＝今までと同じ式・在庫 ≤ reorder_point）
  const lowItems = useMemo(() => lowStockOf(managedProducts.filter((p) => p.is_active), stock), [managedProducts, stock]); // ★#311: 帯は有効な商品だけ数える（無効にした商品は発注しない）
  const lowStock = lowItems.length;
  const lowSummary = lowStockSummaryOf(lowItems, 3);
  const [msg, setMsg] = useState<string | null>(null);

  // ★裁定323: 棚卸し＝一覧型（商品 id → 実数の入力文字列）。delta は UI 計算
  const [actuals, setActuals] = useState<Record<string, string>>({});
  const [tq, setTq] = useState("");
  const [showInactive, setShowInactive] = useState(false);
  const [lowOnly, setLowOnly] = useState(false); // ★2026-11-18 夜（相談役 ⑥ C-2）: 「基準を下回っている商品だけ」
  const [categories, setCategories] = useState<MasterCategory[]>([]);
  const [busy, setBusy] = useState(false);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { void fetchProductCategories(supabase, storeId).then(setCategories); }, []);

  // 履歴（/audit 同型ページング＋商品絞り込み）
  const [logs, setLogs] = useState<StockLog[]>([]);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [prodFilter, setProdFilter] = useState("");
  // E7a: 履歴は初期折りたたみ（開くまで取得もしない＝表示と同時に1回だけ読む）。展開後の体裁は現行のまま。
  const [histOpen, setHistOpen] = useState(false);

  const load = useCallback(async (p: number, productId: string) => {
    let q = supabase.from("stock_logs")
      .select("id, product_id, delta, reason, by_user_id, at")
      .order("at", { ascending: false })
      .range(p * PAGE, p * PAGE + PAGE); // 1件余分に取って次ページ有無を判定（/audit 同型）
    if (productId) q = q.eq("product_id", productId);
    if (storeId) q = q.eq("store_id", storeId); // ★0203（12:00 の ■2-a）: 履歴も今見ている店だけ（旗 false は storeId＝null）
    const { data } = await q;
    const rows = (data ?? []) as StockLog[];
    setHasMore(rows.length > PAGE);
    setLogs(rows.slice(0, PAGE));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { if (histOpen) void load(page, prodFilter); }, [histOpen, page, prodFilter, load]);

  const productName = (id: string) => products.find((p) => p.id === id)?.name ?? id.slice(0, 8);
  const productUnit = (id: string) => stockUnitOf(products.find((p) => p.id === id)?.type);
  const userName = (id: string | null) => (id && users.find((u) => u.id === id)?.name) ?? (id ? id.slice(0, 8) : "—");

  async function reloadStock() {
    const [ps, st] = await Promise.all([fetchProducts(supabase, storeId), fetchStockTotals(supabase, storeId)]);
    setProducts(ps);
    setStock(st);
  }

  // ★裁定323: 行（在庫管理ありだけ・カテゴリ順）と、記録する行（実数が整数で差分 ≠ 0）
  // ★下書き 12/8（食い違い 151 案 A）: 在庫を管理する商品（track_stock≠false）は入荷の記録が無くても 0 本で表に出す（上の帯 lowStockOf と同じ数え方）。
  //   純関数 stocktake.ts は変えない＝表に渡す現在庫だけ、記録の無い管理ありの商品を 0 で埋める（記録すると差分＝実数 − 0 を product_stock_add で入れる）。
  const stockT = useMemo(() => { const m: Record<string, number> = { ...stock }; for (const p of managedProducts) if (m[p.id] === undefined) m[p.id] = 0; return m; }, [managedProducts, stock]);
  const tRows = useMemo(() => stocktakeRowsOf(managedProducts, stockT, categories, { q: tq, showInactive, lowOnly }), [managedProducts, stockT, categories, tq, showInactive, lowOnly]);
  const lowRowCount = useMemo(() => stocktakeRowsOf(managedProducts, stockT, categories, { showInactive, lowOnly: true }).length, [managedProducts, stockT, categories, showInactive]); // ★C-2: 絞り込みの「（n 件）」＝表に出る行のうち発注点を下回る行
  const tPlan = useMemo(() => stocktakePlanOf(managedProducts, stockT, actuals), [managedProducts, stockT, actuals]);
  const inactiveCount = useMemo(() => managedProducts.filter((p) => !p.is_active).length, [managedProducts]); // ★便 SH-UI-c2 C2-8 ④: 「無効の商品も表示（n 件）」 ★下書き 12/8（食い違い 151）: 記録の無い商品も数える（表と同じ）
  const unmanaged = products.filter((p) => p.is_active && p.track_stock === false).length; // ★X-13-8: track_stock=false も「管理なし」に数える ★下書き 12/8（食い違い 151）: 記録の無い商品は表に出すので数えない

  async function recordStocktakeAll() {
    if (busy || tPlan.length === 0) return;
    setBusy(true);
    setMsg(null);
    let done = 0; let failed: string | null = null;
    const cleared: string[] = [];
    for (const r of tPlan) {
      const { error } = await supabase.rpc("product_stock_add", { p_product_id: r.id, p_delta: r.delta, p_reason: STOCK_REASON_STOCKTAKE });
      if (error) { failed = `${r.name}: ${rpcErrJaCommon(error.message)}`; break; }   // 失敗した行で停止（記録済みは残す）
      done += 1; cleared.push(r.id);
    }
    setActuals((a) => { const n = { ...a }; for (const id of cleared) delete n[id]; return n; });   // 記録した行は実数欄を空へ＝差分 0
    setBusy(false);
    setMsg(failed ? `${done} 件を記録しました。次の行の記録に失敗したため中止しました（${failed}）` : `棚卸しを ${done} 件記録しました`);
    if (done > 0) {
      await reloadStock();
      setPage(0); // page が既に 0 のときは effect が発火しないため明示リロード
      if (histOpen) await load(0, prodFilter);
    }
  }

  return (
    <div className="nox-mv1">
      <Toast msg={msg} />

      <MasterPageHead
        eyebrow="INVENTORY LEDGER"
        title="在庫（棚卸し・履歴）"
        desc="棚卸しは実数を入力すると差分を自動計算して記録します。入荷は商品ページの行から、売上による減算は注文した時点で自動で入ります。"
      />
      {/* ★裁定330（便 MC1）: 発注推奨の警告はマスタトップから在庫画面へ（判定＝reorder_point・0 件なら出さない・文言は旧トップと同じ） */}
      {/* ★2026-11-18 夜（相談役 ⑥ C-2）: 件数に加えて、足りない順に先頭 3 件の「商品名 現在庫／基準」・残りは「ほか n 件」 */}
      {lowStock > 0 && (
        <div className="nox-alert danger" data-low-stock={lowStock}>
          <div>在庫が発注点を下回っている商品が <span className="num">{lowStock}</span> 件あります。商品マスターから発注点を確認してください。</div>{/* ★下書き 12/8（食い違い 151）: 呼び名を商品マスタの欄の名「発注点」に（前「発注基準」「補充基準」） */}
          <div className="num" style={{ marginTop: 4, fontWeight: 700, overflowWrap: "anywhere" }} data-low-stock-list="1">
            {lowSummary.shown.join("・")}{lowSummary.rest > 0 && <span style={{ fontWeight: 400 }}>　ほか {lowSummary.rest} 件</span>}
          </div>
        </div>
      )}

      {isManagerUp && (
        <section className="nox-cardtop nox-stocktake" style={{ ...card, marginBottom: 14 }} data-stocktake="1">
          {/* ★便 SH-UI-c2 C2-8（2026-10-23）: 棚卸しの 390px＝①分類はグループ見出し（商品行に挟まない・広い幅も同じ）②カードは 2 行（商品名…現在庫／[−][n][＋] 本 差分）
              ③画面下に固定バー「記録する（差分あり N 件）」④「無効の商品も表示（n 件）」⑤説明は 1 行＋「？」⑥在庫を持たない商品の注記は見出し下の 1 行。実数の既定値＝現在庫（差分 0・灰） */}
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", margin: "0 0 4px" }}>
            <h3 style={{ margin: 0, fontSize: 14 }}>棚卸し</h3>
            <span style={{ fontSize: 11.5, color: "var(--sub)" }}>棚の実数を入れると差分を記録します</span>
            <details className="nox-help" style={{ fontSize: 11.5, color: "var(--sub)" }} data-stocktake-help="1">
              <summary style={{ cursor: "pointer", display: "inline-block", width: 20, height: 20, lineHeight: "20px", textAlign: "center", borderRadius: 999, border: "1px solid var(--line2)", fontWeight: 800 }} aria-label="棚卸しの説明">？</summary>
              <p style={{ margin: "6px 0 0", lineHeight: 1.7 }}>実数の既定値は現在庫（差分 0）。−／＋で 1 ずつ・長押しで連続・直接入力も可。差分のある行だけ記録します（差分 0 の行は送りません）。入荷・返品（数を足す／引く）は<Link href="/master/products" className="nox-link">商品ページ</Link>の行「入荷」から。売上による減算は注文した時点で自動で入ります。</p>
            </details>
          </div>
          {unmanaged > 0 && <p style={{ fontSize: 11.5, color: "var(--sub)", margin: "0 0 8px" }} data-stocktake-unmanaged={unmanaged}>在庫を管理しない商品 <span className="num">{unmanaged}</span> 件は表示していません。</p>}{/* ★下書き 12/8（食い違い 151）: 記録の無い商品は 0 本で表に出す＝注記は管理しない商品だけ */}
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginBottom: 8 }}>
            <input value={tq} onChange={(e) => setTq(e.target.value)} placeholder="商品名で絞り込み" aria-label="棚卸しの商品を絞り込み"
              style={{ ...ctlInput, width: "100%", maxWidth: 240 }} />
            <label style={{ fontSize: 12, display: "inline-flex", alignItems: "center", gap: 6, cursor: "pointer" }}>
              <input type="checkbox" checked={showInactive} onChange={(e) => setShowInactive(e.target.checked)} data-stocktake-inactive="1" /> 無効の商品も表示（{inactiveCount} 件）
            </label>
            {(lowRowCount > 0 || lowOnly) && (/* ★2026-11-18 夜（相談役 ⑥ C-2）: 基準を下回っている商品だけ（基準を下回る行が無く、オフのときは出さない） */
              <label style={{ fontSize: 12, display: "inline-flex", alignItems: "center", gap: 6, cursor: "pointer", color: "var(--bad)" }}>
                <input type="checkbox" checked={lowOnly} onChange={(e) => setLowOnly(e.target.checked)} data-stocktake-low-only="1" /> 発注点を下回っている商品だけ（{lowRowCount} 件）{/* ★下書き 12/8（食い違い 151）: 前「基準を…」 */}
              </label>
            )}
            <span style={{ fontSize: 11.5, color: "var(--sub)" }}><span className="num">{tRows.length}</span> 件</span>
          </div>
          {tRows.length === 0 ? (
            <p style={{ fontSize: 13, color: "var(--sub)", margin: 0 }}>{tq.trim() || lowOnly ? "該当する商品がありません。" : "在庫を管理する商品がありません（在庫を管理しない設定の商品は出ません）。"}{/* ★下書き 12/8（食い違い 151）: 記録の無い管理ありの商品も出るので「入荷で登録すると出る」の字を外した */}</p>
          ) : (
            <div className="nox-ptwrap">
              <table className="nox-ptable nox-sttable">
                <thead>
                  <tr>
                    <th>商品</th>
                    <th className="col-cur" style={{ width: 90, textAlign: "right" }}>現在庫</th>
                    <th style={{ width: 170, textAlign: "right" }}>実数</th>
                    <th style={{ width: 90, textAlign: "right" }}>差分</th>
                  </tr>
                </thead>
                {stocktakeGroupsOf(tRows).map((g) => (
                  <tbody key={g.categoryName} data-stocktake-group={g.categoryName}>
                    <tr className="nox-st-group"><th colSpan={4} data-stocktake-group-head="1">{g.categoryName}<span className="num" style={{ marginLeft: 6, fontWeight: 400, color: "var(--sub)" }}>{g.rows.length}</span></th></tr>
                    {g.rows.map((r) => {
                      const raw = actuals[r.id];
                      const n = actualValueOf(raw, r.current);
                      const bad = n === null;
                      const d = deltaOf(raw, r.current);
                      const step = (k: number) => setActuals((a) => ({ ...a, [r.id]: stepActualOf(a[r.id], r.current, k) }));
                      return (
                        <tr key={r.id} style={r.isActive ? undefined : { opacity: 0.75 } /* ★M-139 */} data-stocktake-row={r.id} data-stocktake-delta={d ?? ""}>
                          <td data-label="商品" className="col-name">
                            <span className="nox-st-name">{r.name}{!r.isActive && <span style={{ ...t.tag, fontSize: 10, marginLeft: 6, color: "var(--sub)", borderColor: "var(--line2)" }}>無効</span>}
                              {r.low && <span style={{ ...t.tag, fontSize: 10, marginLeft: 6, color: "var(--bad)", borderColor: "var(--bad)" }} data-stocktake-low={r.id}>● 発注点 {r.reorderPoint}{r.unit}</span>/* ★2026-11-18 夜（相談役 ⑥ C-2）: 基準を下回る行に赤い印と基準の本数 ★下書き 12/8（食い違い 151）: 呼び名「基準」→「発注点」 */}</span>
                            <span className="nox-st-cur num" style={{ color: r.low ? "var(--bad)" : "var(--sub)" }}>現在庫 {r.current}{r.unit}</span>
                          </td>
                          <td data-label="現在庫" className="col-cur" style={{ textAlign: "right" }}><span style={{ ...t.num, ...(r.low ? { color: "var(--bad)", fontWeight: 700 } : {}) }}>{r.current}{r.unit}</span></td>
                          <td data-label="実数" className="col-actual" style={{ textAlign: "right" }}>
                            <span className="nox-st-step">
                              <StepBtn label="−" onStep={() => step(-1)} disabled={busy} testId={`${r.id}:-`} />
                              <input type="number" step={1} value={raw ?? String(r.current)} disabled={busy} aria-label={`${r.name} の実数`}
                                onChange={(e) => setActuals((a) => ({ ...a, [r.id]: e.target.value }))}
                                className="nox-numfield" inputMode="numeric" onWheel={numWheelBlur} data-stocktake-actual={r.id}
                                style={{ ...ctlInput, ...t.num, textAlign: "right", width: 64, padding: "0 6px", ...(bad ? { borderColor: "var(--bad)" } : {}) }} />
                              <StepBtn label="＋" onStep={() => step(1)} disabled={busy} testId={`${r.id}:+`} />
                              <span data-unit style={{ fontSize: 12.5, color: "var(--sub)", marginLeft: 2 }}>{r.unit}</span>
                            </span>
                          </td>
                          <td data-label="差分" className="col-delta" style={{ textAlign: "right" }}>
                            <span className="num" style={{ fontWeight: 700, color: d == null || d === 0 ? "var(--sub)" : d > 0 ? "var(--ok)" : "var(--bad)" }} data-stocktake-diff={r.id}>
                              差分 {d == null ? "—" : d > 0 ? `+${d}` : d}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                ))}
              </table>
            </div>
          )}
          <div className="nox-st-bar" data-stocktake-bar="1">
            {Object.values(actuals).some((v) => v.trim() !== "") && (
              <button type="button" style={{ ...t.btnGhost, ...t.btnSm, ...ctlBtn, padding: "0 12px" }} disabled={busy} onClick={() => setActuals({})}>入力を消す</button>
            )}
            <button type="button" style={{ ...btnDark, ...ctlBtn, padding: "0 14px", opacity: tPlan.length === 0 || busy ? 0.5 : 1 }} disabled={tPlan.length === 0 || busy} onClick={() => void recordStocktakeAll()} data-stocktake-record="1">
              {busy ? "記録中…" : `記録する（差分あり ${tPlan.length} 件）`}
            </button>
          </div>
        </section>
      )}

      <section className="nox-cardtop" style={card}>
        {/* E7a: 見出し行は常時・中身は「履歴を表示」で展開（初期は畳む）。展開後の体裁は現行のまま。 */}
        <div style={{ display: "flex", alignItems: "center", gap: 8, margin: histOpen ? "0 0 10px" : 0 }}>
          <h3 style={{ margin: 0, fontSize: 14 }}>履歴</h3>
          <button
            style={{ ...t.btnGhost, ...t.btnSm, marginLeft: histOpen ? 0 : "auto" }}
            aria-expanded={histOpen}
            onClick={() => setHistOpen((v) => !v)}
          >{histOpen ? "履歴を隠す" : "履歴を表示"}</button>
          {histOpen && (
            <select value={prodFilter} onChange={(e) => { setPage(0); setProdFilter(e.target.value); }}
              aria-label="商品で絞り込み" style={{ ...input, padding: "6px 9px", fontSize: 12, marginLeft: "auto" }}>
              <option value="">商品で絞り込み</option>
              {products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          )}
        </div>

        {histOpen && (
        <>
        {logs.length === 0 && <p style={{ fontSize: 13, color: "var(--sub)", margin: 0 }}>履歴はありません。</p>}
        {logs.length > 0 && (
          <div className="nox-ptwrap">
            <table className="nox-ptable">
              <thead>
                <tr>
                  <th style={{ width: 150 }}>日時</th>
                  <th>商品</th>
                  <th style={{ width: 70, textAlign: "right" }}>増減</th>
                  <th style={{ width: 130 }}>理由</th>
                  <th style={{ width: 110 }}>記録者</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((l) => (
                  <tr key={l.id}>
                    <td data-label="日時"><span style={t.num}>{fmtAt(l.at)}</span></td>
                    <td data-label="商品">{productName(l.product_id)}</td>
                    <td data-label="増減" style={{ textAlign: "right" }}>
                      <span style={{ ...t.num, fontWeight: 700, color: l.delta > 0 ? "var(--ok)" : "var(--bad)" }}>
                        {l.delta > 0 ? `+${l.delta}` : l.delta}{productUnit(l.product_id)}
                      </span>
                    </td>
                    <td data-label="理由">{stockReasonLabel(l.reason)}</td>
                    <td data-label="記録者">{userName(l.by_user_id)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
          <button style={{ ...t.btnGhost, ...t.btnSm }} disabled={page === 0}
            onClick={() => setPage((p) => Math.max(0, p - 1))}>← 新しい方</button>
          <span style={{ fontSize: 12, color: "var(--sub)", alignSelf: "center" }}>ページ {page + 1}</span>
          <button style={{ ...t.btnGhost, ...t.btnSm }} disabled={!hasMore}
            onClick={() => setPage((p) => p + 1)}>古い方 →</button>
        </div>
        </>
        )}
      </section>
    </div>
  );
}
