"use client";

// U-2（裁定101 段2-①）→ ★裁定106（2026-09-01・canonical v3）: 待遇オールインワンを 6タブの殻へ再構成。
//   固定ヘッダ（編集中プラン select・プラン名・状態バッジ読取専用・適用中・新規/複製/無効化）＋
//   6タブ（基本・保証｜歩合・バック｜スライド・ポイント｜ノルマ・ボーナス｜シミュレーション｜キャスト割当）＋
//   右パネル（プラン概要／保存状態＝タブごと未保存件数）。
// ★draft/snapshot は PlanEditor が保持し、タブは display 切替（PlanEditor は常時マウント）＝
//   タブ移動で未保存が消えない（B1 の要件を常時マウントで満たす・set_comp_plan 16引数・c1〜c3 不変）。
import { useEffect, useRef, useState } from "react";
import { planCreateSectionOf } from "@/lib/nox/plan-create-section"; // ★起票65（段ア）
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import * as t from "@/lib/nox/ui/theme";
import Toast from "@/components/ui/toast";
import SimulatorPanel from "@/components/simulator-panel";
import type { StoreSimData } from "@/lib/nox/payroll/sim-data";
import { adoptedMethodsOf, compSummaryOf } from "@/lib/nox/comp-methods";
import { AssignTab, useCompData, secTitle, productBackArgsOf, type Plan } from "../comp-sections";
import PlanEditor from "./plan-editor";
import { slideBasisOf, slideBasisPillOf } from "@/lib/nox/payroll/slide"; // ★N3b・★裁定343（0170）: 判定基準・対象ランクの印
import { rpcErrJa as rpcErrJaCommon } from "@/lib/nox/ui/rpc-err"; // ★N2-2（2026-09-18）: 生の RPC 語の日本語化（写像に無い語は「処理できませんでした（コード: …）」）
import { isSectionOn, slidesTabOnWithPayRate, type StoreSettings } from "@/lib/nox/store-systems";
import { salesRpcOfSettings } from "@/lib/nox/payroll/sales-basis"; // ★287（Agoora 11/29・案 B）: 割当の進捗の列＝給与の判定と同じ売上
import { mig0201qOn, rules0175On } from "@/lib/nox/rules-0175/flag"; // ★2026-11-18: 報酬率のプランがある店はスライドのタブを出す // ★裁定269: 使う制度の出し分け

const card: React.CSSProperties = t.card;

// ★裁定106 B1: 6タブ（v3 data-tab: basic/backs/slides/quota/sim/assign と1:1）
const TABS = [
  ["base", "基本・保証"],
  ["backs", "歩合・バック"],
  ["slides", "スライド・ポイント"],
  ["quota", "ノルマ目標・ボーナス（プラン）"], // ★GV-63（便 P173）: 店のノルマ設定（上段「ノルマ設定（店）」）と区別
  ["sim", "シミュレーション"],
  ["assign", "キャスト割当"],
] as const;
type TabKey = (typeof TABS)[number][0];
/** ★便 X13-G live（W-12 ①）: 900px 未満の 2 列で 1 行に収まらない長いタブ名の短い形 */
const TAB_SHORT: Partial<Record<TabKey, string>> = { quota: "ノルマ・ボーナス" };

export default function PlanBoard({ storeId, isManagerUp, isOwner, sim, settings }: {
  storeId: string; isManagerUp: boolean; isOwner: boolean; sim: StoreSimData | null;
  settings?: StoreSettings; // ★裁定269: stores.settings_json（sys_*）
  normFlags?: { salesEnabled: boolean; shimeiEnabled: boolean; shimeiScope: "hon" | "hon_jonai" }; // ★GV-63: 店のノルマ設定は norma の実ページへ移った＝ここでは使わない（呼び出し互換で受けるだけ）
}) {
  const supabase = createClient();
  const [msg, setMsg] = useState<string | null>(null);
  const data = useCompData(storeId, setMsg); // ★裁定339: 一覧読取の error は赤帯（直前値は保持）
  // ★GV-63（便 P173）: 下段タブの選択を ?tab= で URL に保持（再読み込み・共有で同じタブ）。不正値・無指定は base
  const sp = useSearchParams(); const router = useRouter(); const pathname = usePathname();
  const stickyRef = useRef<HTMLDivElement>(null), bodyRef = useRef<HTMLDivElement>(null); // ★便 X13-G W-12 ②
  const tabOfQuery = (v: string | null): TabKey => (TABS.some(([k]) => k === v) ? (v as TabKey) : "base");
  const [tab, setTabState] = useState<TabKey>(() => tabOfQuery(sp?.get("tab") ?? null));
  const setTab = (k: TabKey) => {
    setTabState(k);
    const q = new URLSearchParams(sp?.toString() ?? ""); q.set("tab", k);
    router.replace(`${pathname}?${q.toString()}`, { scroll: false });
  };
  const [selId, setSelId] = useState<string | null>(null);
  const [selComps, setSelComps] = useState<{ kind: string; is_active: boolean; amount: number | null }[]>([]);
  // ★裁定106 B1: 右パネル「保存状態」＝PlanEditor からの節別未保存件数
  const [dirtyCounts, setDirtyCounts] = useState({ base: 0, backs: 0, slides: 0, norms: 0 });
  const sel = data.plans.find((p) => p.id === selId) ?? null;
  const headOf = (planId: string) => data.castPlans.filter((cp) => cp.plan_id === planId).length;
  // ★U-2 是正1: 初回ロード時のみ自動選択（「＋報酬プランを追加」で外した選択を上書きしない）。
  //   ★2026-11-16（Agoora 確定 ■7）: 開いたときは店の既定のプラン（settings_json.default_plan_id）を選んだ状態。既定が無い・見つからない店は先頭の有効プラン（従来）
  const defaultPlanId = typeof (settings as Record<string, unknown> | undefined)?.default_plan_id === "string" ? ((settings as Record<string, unknown>).default_plan_id as string) : null;
  const didInitSel = useRef(false);
  useEffect(() => {
    if (didInitSel.current || data.plans.length === 0) return;
    didInitSel.current = true;
    const first = (defaultPlanId ? data.plans.find((p) => p.id === defaultPlanId) : undefined) ?? data.plans.find((p) => p.is_active);
    if (first && !selId) setSelId(first.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data.plans]);

  useEffect(() => {
    if (!selId) { setSelComps([]); return; }
    void (async () => {
      const { data: rows } = await supabase.from("comp_plan_components")
        .select("kind, is_active, amount").eq("plan_id", selId);
      setSelComps((rows ?? []) as { kind: string; is_active: boolean; amount: number | null }[]);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selId, data.plans]);

  // 複製/無効化: set_comp_plan 16引数明示（教訓43 型＝省略で default に戻さない）。owner のみ。
  async function saveFrom(p: Plan, over: { id: string | null; name?: string; active?: boolean }) {
    const clean = (s: { at: number; wage: number }[] | null | undefined) =>
      (s ?? []).filter((r) => r.at > 0).map((r) => ({ at: r.at, wage: r.wage }));
    const { error } = await supabase.rpc("set_comp_plan", {
      p_id: over.id, p_store_id: storeId, p_name: over.name ?? p.name, p_base: p.base,
      p_hon_back: p.hon_back, p_jonai_back: p.jonai_back, p_dohan_back: p.dohan_back,
      p_sales_slide: clean(p.sales_slide), p_point_slide: clean(p.point_slide),
      p_is_active: over.active ?? p.is_active,
      p_hon_back_mode: p.hon_back_mode ?? "per_count",
      p_hon_back_rate: (p.hon_back_mode ?? "per_count") === "rate" ? p.hon_back_rate ?? 0 : null,
      p_jonai_back_mode: p.jonai_back_mode ?? "per_count",
      p_jonai_back_rate: (p.jonai_back_mode ?? "per_count") === "rate" ? p.jonai_back_rate ?? 0 : null,
      p_dohan_back_mode: "per_count", p_dohan_back_rate: null, // R-2b まで封印（裁定86-②）
      // ★mig0134（裁定113）: 複製/無効化も product_back 3項を写す（19引数全明示・省略＝default 'product_rule' で戻る事故の封じ）
      ...productBackArgsOf(p.product_back_mode, p.product_back_rate, p.product_back_fixed,
        { hon: p.product_back_fixed_hon ?? null, jonai: p.product_back_fixed_jonai ?? null, free: p.product_back_fixed_free ?? null }), // ★便 P174: 区分別 3 欄も写す（省略＝null に戻る）
      // ★便 P174 T-4: 23〜30 引数目も行の現在値を写す（RPC 既定＝slide_period 'daily'・basis 'sales'・ランク空・目標 null・slide_apply null に戻る事故の封じ＝無効化／複製）
      p_slide_period: p.slide_period ?? "daily", p_slide_basis: p.slide_basis ?? "sales", p_slide_rank_ids: p.slide_rank_ids ?? [],
      p_norm_days_target: p.norm_days_target ?? null, p_norm_dohan_target: p.norm_dohan_target ?? null, p_norm_sales_target: p.norm_sales_target ?? null, p_norm_shimei_target: p.norm_shimei_target ?? null,
      p_slide_apply: p.slide_apply === "next" || p.slide_apply === "current" ? p.slide_apply : null,
    });
    return error;
  }
  async function duplicate() {
    if (!sel) return;
    // ★0274（裁定573-3・66）: 複製は関数 1 本（comp_plan_duplicate）＝列ごと・時間帯の時給・明細の部品・ノルマの段・イベントの賞与も写す。前借りの同意は写さない（新しいプランは「同意未」）
    const { error } = await supabase.rpc("comp_plan_duplicate", { p_plan_id: sel.id, p_name: `${sel.name}のコピー` });
    setMsg(error ? rpcErrJaCommon(error.message) : `「${sel.name}」を複製しました（時間帯の時給・明細の部品・ノルマの段も写しました。前借り（貸付）の同意は写していません＝新しいプランで同意を取り直してください）`);
    if (!error) await data.reload();
  }
  async function toggleActive() {
    if (!sel) return;
    const error = await saveFrom(sel, { id: sel.id, active: !sel.is_active });
    setMsg(error ? rpcErrJaCommon(error.message) : sel.is_active ? `「${sel.name}」を無効化しました` : `「${sel.name}」を有効化しました`);
    if (!error) await data.reload();
  }

  const isEditorTab = tab === "base" || tab === "backs" || tab === "slides" || tab === "quota";
  // ★裁定269-4: タブの出し分け＝isSectionOn 1 条件（4 タブ）。sim／assign は制度に依らない。OFF のタブは描画しない。
  const tabOn = (k: TabKey) => k === "base" ? isSectionOn(settings, "planTabBase")
    : k === "backs" ? isSectionOn(settings, "planTabBacks")
    : k === "slides" ? slidesTabOnWithPayRate(settings, data.plans as { reward_axis?: string | null }[], rules0175On()) /* ★便 GV-C C-5（R-5）: 売上／pt の節ごとの単独判定（両方 OFF でタブ非表示）★2026-11-18: 報酬率のプランがあれば出す */
    : k === "quota" ? isSectionOn(settings, "planTabQuota") : true;
  useEffect(() => { if (data.plans.length === 0 && tab === "slides") return; /* ★2026-11-18: プランを読む前に ?tab=slides を落とさない ★起票65（段ア）: ほかのタブはプランが 0 件でも描かれないタブから移す（「時給・最低保証」OFF の店で「基本・保証」のまま何も出なかった） */ if (!tabOn(tab)) setTab(TABS.map(([k]) => k).find(tabOn) ?? "assign"); }, [tab, settings, data.plans]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div>
      <Toast msg={msg} />

      {/* ── ★裁定106 B1: 固定ヘッダ（sticky）＝プラン select・プラン名・状態バッジ・適用中・操作＋6タブ ── */}
      <div ref={stickyRef} style={{ position: "sticky", top: 0, zIndex: 20, background: "var(--bg)", paddingBottom: 8, marginBottom: 12, borderBottom: "1px solid var(--line)" }}>
        <section className="nox-cardtop" style={{ ...card, marginBottom: 8 }}>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
            {/* ★2026-11-16（Agoora 確定 ■7）: プランはボタンの並びで選ぶ（select をやめた）・新しく作る入口は右の「＋報酬プランを追加」だけ・375 でも編集中のプラン名を 1 行で出す */}
            <div style={{ flexBasis: "100%", minWidth: 0 }}>
              <div style={{ fontSize: 14, color: "var(--sub)", marginBottom: 6 }} data-plan-editing="1">編集中：<b style={{ fontSize: 16, color: "var(--champ)", fontWeight: 900, overflowWrap: "anywhere" }}>{sel ? sel.name : "新しいプラン"}</b>{sel && sel.id === defaultPlanId && <span style={{ marginLeft: 6 }}>（店の既定）</span>}</div>
              <div role="radiogroup" aria-label="編集するプラン" style={{ display: "flex", flexWrap: "wrap", gap: 6 }} data-plan-chips="1">
                {data.plans.map((p) => (
                  <button key={p.id} type="button" role="radio" aria-checked={p.id === selId} onClick={() => setSelId(p.id)} data-plan-chip={p.id}
                    style={{ ...t.btnGhost, ...t.btnSm, minHeight: 36, ...(p.id === selId ? { borderColor: "var(--champ)", color: "var(--champ)", background: "rgba(201, 162, 74, .12)", fontWeight: 900 } : {}), ...(p.is_active ? {} : { opacity: 0.6 }) }}>
                    {p.name}{p.id === defaultPlanId ? "（既定）" : ""}{!p.is_active ? "（無効）" : ""}
                  </button>
                ))}
              </div>
            </div>
            {sel ? (
              <>
                {/* 状態バッジ＝読み取り専用（切替は右の 無効化/有効化 ボタン）。★裁定253 R3: プラン名の見出しテキストは削除（select が見出し） */}
                <span className="nox-stpill" style={sel.is_active
                  ? { borderColor: "rgba(119, 186, 131, .45)", color: "var(--ok)" }
                  : { borderColor: "var(--line2)", color: "var(--sub)" }}>
                  {sel.is_active ? "有効" : "無効"}
                </span>
                <span style={{ fontSize: 14, color: "var(--sub)" }}>適用中 <b className="num" style={{ color: "var(--v2-text)" }}>{headOf(sel.id)}</b>人</span>
                {/* ★裁定343（0170・便 W5-2b）: 判定基準（件数）と対象ランクの印＝sales・全員なら出さない（従来どおり） */}
                {slideBasisPillOf(slideBasisOf(sel.slide_basis), sel.slide_rank_ids ?? []) && (
                  <span className="nox-stpill" style={{ borderColor: "rgba(201, 162, 74, .45)", color: "var(--champ)" }}>{slideBasisPillOf(slideBasisOf(sel.slide_basis), sel.slide_rank_ids ?? [])}</span>
                )}
              </>
            ) : (
              <span style={{ fontSize: 14, fontWeight: 800, color: "var(--champ)" }}>{`新しいプラン（${({ "基本給・保証": "基本・保証", "各種バック": "歩合・バック", "スライド": "スライド・ポイント" } as const)[planCreateSectionOf({ base: tabOn("base"), backs: tabOn("backs"), slides: tabOn("slides") }) ?? "基本給・保証"]}の保存で作成）`/* ★起票65（段ア） */}</span>
            )}
            {isOwner && (
              <span style={{ display: "inline-flex", gap: 8, marginLeft: "auto" }}>
                <button type="button" onClick={() => { setSelId(null); setTab("base"); }} style={{ ...t.btnGhost, ...t.btnSm }}>＋ 報酬プランを追加</button>
                <button type="button" onClick={() => void duplicate()} disabled={!sel} style={{ ...t.btnGhost, ...t.btnSm, opacity: sel ? 1 : 0.5 }}>複製</button>
                <button type="button" onClick={() => void toggleActive()} disabled={!sel} style={{ ...t.btnGhost, ...t.btnSm, opacity: sel ? 1 : 0.5 }}>
                  {sel?.is_active === false ? "有効化" : "無効化"}
                </button>
              </span>
            )}
          </div>
        </section>
        {/* 6タブ ★N2（規約 §8）: 折返し可＋上下の行の間に罫線（各ボタンの上罫線を -1px で重ね、1行目は容器の overflow で隠れる）
            ・選択中は青地（.on＝primary-soft）＋青の下線（inset shadow）。 */}
        <div className="nox-seg nox-segtabs nox-segtabs--grid2" style={{ width: "100%" }} data-segtabs="1">{/* ★便 X13-G W-12 ①: 900px 未満は 2 列×3 段（文字は 1 行で全部見せる・44px 以上） */}{/* ★裁定382（GV-B W-1・372②）: 6 タブ＝48px・金塗り・収まらなければ横スクロール 1 段 */}
          {TABS.filter(([k]) => tabOn(k)).map(([k, label]) => (
            <button key={k} className={tab === k ? "on" : ""}
              style={{ flex: "1 1 120px", fontWeight: 800, fontSize: 14, padding: "8px 6px", borderTop: "1px solid var(--line)", marginTop: -1,
                boxShadow: tab === k ? "inset 0 -2px 0 var(--primary)" : undefined }}
              data-tab={k} onClick={() => { setTab(k); window.setTimeout(() => { const body = bodyRef.current, head = stickyRef.current; if (!body || !head) return; const y = body.getBoundingClientRect().top + window.scrollY - head.getBoundingClientRect().height; if (window.scrollY > y) window.scrollTo({ top: Math.max(0, y), behavior: "auto" }); }, 0); /* ★便 X13-G W-12 ②: 本文の先頭をタブの直下へ */ }}><span className="lg">{label}</span><span className="sm">{TAB_SHORT[k] ?? label}</span></button>
          ))}
        </div>
      </div>

      {/* ── 本文（左）＋右パネル（プラン概要／保存状態）── */}
      <div style={{ display: "flex", gap: 12, alignItems: "flex-start", flexWrap: "wrap" }}>
      <div ref={bodyRef} style={{ flex: "3 1 560px", minWidth: 0 }}>

      {/* 編集4節＝PlanEditor 常時マウント（display 切替＝draft がタブ移動で消えない） */}
      <PlanEditor storeId={storeId} isOwner={isOwner} isManagerUp={isManagerUp} /* ★下書き 12/8（食い違い 68）: 自由バック（BackTab）へ店長も */ plans={data.plans} backs={data.backs}
        selId={selId} setSelId={setSelId} setMsg={setMsg} reload={data.reload}
        show={{ base: tab === "base", backs: tab === "backs", slides: tab === "slides", achieve: tab === "quota" }}
        settings={settings}
        onDirtyCounts={setDirtyCounts} />

      {/* ★GV-63（便 P173）: 下段「ノルマ目標・ボーナス（プラン）」＝プランごとの目標と達成ボーナス（上の PlanEditor）だけ。
          店共通のノルマ設定（採用軸・キャスト別目標・未達の減額）は上段「ノルマ設定（店）」の実ページ（旧＝ここに NormaBoard を搭載）→ リンクで案内 */}
      {isSectionOn(settings, "planTabQuota") && (<div style={{ display: tab === "quota" ? undefined : "none" }} data-quota-link="1">{/* ★裁定269-4: planTabQuota */}
        <div className="nox-cardtop" style={{ ...card, marginBottom: 10 }}>
          <p style={{ fontSize: 14, color: "var(--sub)", margin: 0 }}>
            採用する軸・キャスト別の目標・未達成時の扱いは店の設定です →{" "}
            <Link href="/master/cast-comp/norma" className="nox-link">ノルマ設定（店）</Link>
          </p>
        </div>
      </div>)}

      {/* シミュレーション タブ（★裁定106 B2: v3 の主入力＋残りは「詳細」で畳む＝compact） */}
      {sim && (
        <div id="sim" style={{ display: tab === "sim" ? undefined : "none" }}>
          <SimulatorPanel mode="store" plans={sim.plans} masters={sim.masters} openAdv={0} openOkuri={0} defaultTaxMode="委託" compact slideApply="current" slideApplyByPlanName={Object.fromEntries(data.plans.map((p) => [p.name, p.slide_apply === "next" ? "next" : "current"] as const))} targets={sim.targets} systems={(settings ?? null) as Record<string, unknown> | null} />{/* ★N3b（裁定288-7） */}
        </div>
      )}

      {/* キャスト割当 タブ（裁定104 の行内編集＋★裁定106: 進捗列） */}
      <section id="assign" className="nox-cardtop" style={{ ...card, marginBottom: 14, display: tab === "assign" ? undefined : "none" }}>
        <h2 style={secTitle}>キャスト割当（プラン・上書き）</h2>
        <AssignTab plans={data.plans} casts={data.casts} castPlans={data.castPlans}
          isManagerUp={isManagerUp} setMsg={setMsg} reload={data.reload}
          storeId={storeId} norms={data.norms} salesRpc={salesRpcOfSettings((settings ?? null) as Record<string, unknown> | null, mig0201qOn())} />{/* ★287 */}
      </section>

      </div>

      {/* ── 右パネル: プラン概要／保存状態（タブごと未保存件数） ── */}
      <aside style={{ flex: "1 1 240px", minWidth: 240, position: "sticky", top: 96 }}>
        <section className="nox-cardtop" style={{ ...card, marginBottom: 10 }}>
          <h2 style={{ ...secTitle, margin: "0 0 6px" }}>プラン概要</h2>
          {!sel ? (
            <p style={{ fontSize: 14, color: "var(--sub)", margin: 0 }}>プランを選択すると構成を表示</p>
          ) : (
            <>
              <p style={{ fontSize: 14, fontWeight: 800, color: "var(--champ)", margin: "0 0 6px" }}>
                {sel.name}{!sel.is_active && "（無効）"}
              </p>
              {compSummaryOf(sel, selComps, headOf(sel.id), (settings ?? null) as Record<string, unknown> | null).map((r) => (
                <div key={r.label} style={{ display: "flex", justifyContent: "space-between", gap: 12, fontSize: 14, padding: "2px 0" }}>
                  <span style={{ color: "var(--sub)" }}>{r.label}</span>
                  <span className="num">{r.value}</span>
                </div>
              ))}
              <div style={{ display: "flex", gap: 4, flexWrap: "wrap", marginTop: 8 }}>
                {adoptedMethodsOf(sel, selComps).filter((m) => m.on).map((m) => (
                  <span key={m.key} className="nox-stpill" style={{ borderColor: "var(--gold)", color: "var(--champ)" }}>{m.label}</span>
                ))}
              </div>
            </>
          )}
        </section>
        <section className="nox-cardtop" style={{ ...card, marginBottom: 0 }}>
          <h2 style={{ ...secTitle, margin: "0 0 6px" }}>保存状態</h2>
          {/* ★N2（規約 §11・v3.1 逐語＝6タブ分）: 保存済み=Green／未保存=Red／保存対象外=Neutral。
              キャスト割当は行単位で即保存＝未保存は発生しない（保存済み扱い）。★効かない設定の便: ノルマの 4 つはプランの保存で入る＝未保存を数える（ボーナスは行単位で即保存）。 */}
          {([["基本・保証", dirtyCounts.base], ["歩合・バック", dirtyCounts.backs], ["スライド・ポイント", dirtyCounts.slides], ["ノルマ・ボーナス", dirtyCounts.norms]] as const).map(([label, n]) => (
            <div key={label} style={{ display: "flex", justifyContent: "space-between", gap: 12, fontSize: 14, padding: "2px 0" }}>
              <span style={{ color: "var(--sub)" }}>{label}</span>
              <span style={{ fontWeight: 800, color: n > 0 ? "var(--danger-ink)" : "var(--ok)" }}>{n > 0 ? `未保存 ${n}件` : "保存済み"}</span>
            </div>
          ))}
          {([["シミュレーション", "保存対象外", "var(--sub)"], ["キャスト割当", "保存済み", "var(--ok)"]] as const).map(([label, v, c]) => (
            <div key={label} style={{ display: "flex", justifyContent: "space-between", gap: 12, fontSize: 14, padding: "2px 0" }}>
              <span style={{ color: "var(--sub)" }}>{label}</span>
              <span style={{ fontWeight: 800, color: c }}>{v}</span>
            </div>
          ))}
          <p style={{ fontSize: 14, color: "var(--v2-muted)", margin: "6px 0 0" }}>
            ※ボーナス・自由バック・割当は行単位で即保存（未保存は発生しません）。
          </p>
        </section>
      </aside>
      </div>
      {isEditorTab && null}
    </div>
  );
}
