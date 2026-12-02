"use client";

// 控除・送りの設定（D2-3・モック deduction.html 準拠の実ページ化）。
//   ① 控除ルール一覧（deductions・manager 以上）＝旧 CompMaster「控除」タブ
//   ② 送り・前借り・送り実費（okuri_mode/okuri_base・adv_*・transport_*）＝既存 DeductionPanel 移設
//   ③ 注意事項＝モックの静的文言のみ移植（★「変更履歴」セクションは実装しない＝裁定6。
//     履歴の実体は audit_logs（owner 限定）にあり、専用 UI は作らない）
import { useState } from "react";
import type { OkuriMode, OkuriFlatTier } from "@/lib/nox/shift/okuri-mode"; // ★裁定414（S-4）・追補（0180）
import * as t from "@/lib/nox/ui/theme";
import Toast from "@/components/ui/toast";
import Link from "next/link"; // ★便 NR-1: 罰金ひな形への案内
import DeductionPanel from "../../deduction-panel";
import { DeductionTab, PenaltyTab, useCompData, secTitle } from "../comp-sections"; // ★便 NR-1: 遅刻・当欠の検知（閾値）をノルマ設定から移設
import { isSectionOn, type StoreSettings } from "@/lib/nox/store-systems"; // ★裁定269: 使う制度の出し分け
import { advanceHiddenForStoreOf } from "@/lib/nox/payroll/advance-okuri"; // ★税の束 0270（#135【重大】）: 1 人の窓と同じ判定（settlement_cycle＝'daily'）

const card: React.CSSProperties = t.card;

export default function DeductionBoard({ storeId, isManagerUp, isOwner, casts, okuriMode, okuriBase, okuriTiers, settings }: {
  storeId: string; isManagerUp: boolean; isOwner: boolean;
  casts: { id: string; name: string }[];
  okuriMode: OkuriMode; okuriBase: number; // ★裁定414（S-4）: 4 方式
  okuriTiers?: OkuriFlatTier[]; // ★裁定414 追補（0180）: 距離区分
  settings?: StoreSettings; // ★裁定269
}) {
  const [msg, setMsg] = useState<string | null>(null);
  const data = useCompData(storeId, setMsg); // ★裁定339: 一覧読取の error は赤帯（直前値は保持）

  return (
    <div>
      <Toast msg={msg} />

      {/* ① 固定控除の種別（deductions・per=day/month/rate） */}
      {isSectionOn(settings, "compDeductionTab") && (<section className="nox-cardtop" style={{ ...card, marginBottom: 14 }}>{/* ★裁定269-4: compDeductionTab */}
        <h2 style={secTitle}>控除ルール一覧</h2>
        <DeductionTab deductions={data.deductions} isManagerUp={isManagerUp} storeId={storeId} castCount={(data as { casts?: unknown[] }).casts?.length ?? 0}
          setMsg={setMsg} reload={data.reload} okuriMode={okuriMode} />{/* ★裁定431 ③: 送りの控除との二重を防ぐ */}
      </section>)}

      {/* ★便 X13-G W-13（差し替え）①: 「精算調整・控除」が OFF の店はタブを空にせず案内＋利用機能へのボタン（出し分けは C-5 どおり） */}
      {!isSectionOn(settings, "compDeductionTab") && !isSectionOn(settings, "deductionPanel") && (
        <section className="nox-cardtop" style={{ ...card, marginBottom: 14 }} data-systems-off-note="1">
          <p style={{ fontSize: 13.5, margin: "0 0 10px", lineHeight: 1.8 }}>この店では精算調整・控除の制度を使っていません。利用機能で ON にできます。</p>
          <a href="/master/store-profile?tab=pay" className="nox-rowbtn" data-open-features="1">店舗設定（給与）を開く</a>{/* ★2026-11-16（■8）: 報酬制度は店舗設定 › 給与 */}
        </section>
      )}
      {/* ② 送り設定・前借り・送り実費（既存パネル移設＝RPC/引数 不変） */}
      {isSectionOn(settings, "deductionPanel") && (<DeductionPanel
        storeId={storeId}
        casts={casts}
        isOwner={isOwner}
        initialOkuriMode={okuriMode}
        initialOkuriBase={okuriBase}
        initialOkuriTiers={okuriTiers}
        bizCutoffHm={typeof (settings as Record<string, unknown> | undefined)?.biz_cutoff_hm === "string" ? ((settings as Record<string, unknown>).biz_cutoff_hm as string) : "06:00"} // ★302-1: 一括発行の「当日（営業日）」
        dailyStore={advanceHiddenForStoreOf(settings)} // ★税の束 0270（#135【重大】・裁定458 ⑤）: 日次の店は一括の窓でも前借り（貸付）を出さない
      />)}{/* ★裁定269-4: deductionPanel */}

      {/* ★便 NR-1（裁定428 候補・2026-10-26）: 遅刻・当欠の検知（閾値）＝ノルマ設定（店）から移設（保存先 penalty_config・owner のみ編集）。罰金の既定額は精算調整のひな形（利用機能タブ） */}
      {isSectionOn(settings, "compPenaltyTab") && (<section className="nox-cardtop" style={{ ...card, marginTop: 14 }} data-penalty-detect-panel="1">
        <h2 style={secTitle}>遅刻・当欠の検知（閾値）</h2>
        <div data-penalty-link="1" style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", margin: "0 0 10px" }}>
          <span style={{ fontSize: 12.5, color: "var(--sub)", flex: "1 1 240px" }}>遅刻・当欠の罰金（委託キャスト）の既定額は「報酬制度 → 精算調整のひな形（委託）」で設定します。ここは検知の閾値だけです。</span>
          <Link href="/master/cast-comp/systems#settlement-presets" style={{ ...t.btnSecondary48, display: "inline-flex", alignItems: "center", textDecoration: "none" }}>ひな形を開く</Link>
        </div>
        <PenaltyTab settings={settings} penalty={data.penalty} setPenalty={data.setPenalty} exists={data.penaltyExists}
          isOwner={isOwner} storeId={storeId} setMsg={setMsg} reload={data.reload} part="detect" />
      </section>)}

      {/* ③ 注意事項（モックの静的文言のみ・変更履歴セクションは作らない） */}
      <section className="nox-cardtop" style={{ ...card, marginTop: 14 }}>
        <h2 style={secTitle}>注意事項</h2>
        <p style={{ fontSize: 12, color: "var(--sub)", margin: 0, lineHeight: 1.8 }}>
          変更後は給与計算プレビューで内容を確認してください。控除・送りの変更は次回の給与計算から
          反映されます（確定済みの給与には遡及しません）。設定の変更操作は監査ログに記録されます。
        </p>
      </section>
    </div>
  );
}
