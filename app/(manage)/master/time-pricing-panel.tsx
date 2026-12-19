"use client";

// 時間料金設定（B4・裁定8 N1-b・裁定9）。書込は set_store_time_pricing（mig0052）のみ＝原則7 で6値を
// 常に明示送信（null を送らない）。現在値は stores 時間制列（page が select して渡す＝E1 と同型）。
// owner/manager のみ（RPC 側も owner∨manager 自店を強制＝二重）。PricingPanel とは別パネル
// （原則7＝1 RPC=1 パネル・PricingPanel は7値送信のまま無改修）。
// 注記2本: (a) 非遡及＝次に開く伝票から（PricingPanel と同文体）／(b) 裁定(e) 自動行は pay_group='A' 固定。
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { errJa as errJaDict } from "@/lib/nox/errors";
import * as t from "@/lib/nox/ui/theme";
import Toast, { useToast } from "@/components/ui/toast";
import { FieldStack, SegmentTabs } from "@/components/ui/responsive-kit"; // ★裁定382（GV-B W-1）

export type TimePricing = {
  set_min: number; set_fee: number; ext_min: number; ext_fee: number;
  time_mode: string; time_per: string;
};

const card: React.CSSProperties = t.card;
const yen = (n: number) => "¥" + n.toLocaleString();

const stepBtn: React.CSSProperties = {
  ...t.btnGhost, width: 30, height: 30, padding: 0, fontSize: 16, fontWeight: 700,
  display: "inline-flex", alignItems: "center", justifyContent: "center",
};
const _segBtn = (on: boolean): React.CSSProperties => ({ // ★裁定382: SegmentTabs へ置換（互換で残す・未使用）
  fontFamily: "inherit", fontWeight: 800, fontSize: 14, padding: "8px 18px", borderRadius: 9, cursor: "pointer",
  border: on ? "1px solid var(--primary)" : "1px solid var(--line2)",
  background: on ? "var(--primary-soft)" : "transparent", // ★夜間レーン裁定③: 選択=青soft（旧: 金グラデ）
  color: on ? "var(--primary-hover)" : "var(--sub)",
});

function errJa(msg: string | undefined): string {
  if (!msg) return "不明なエラー";
  if (msg.includes("bad time pricing")) return "入力値が範囲外です（分は1〜1440・金額は0以上）";
  if (msg.includes("forbidden")) return "権限がありません";
  return errJaDict(msg); // ★2026-11-26（食い違い 55）: billing locked など英字のまま出さない
}

void _segBtn;
export default function TimePricingPanel({ storeId, initial }: { storeId: string; initial: TimePricing }) {
  const supabase = createClient();
  const { msg, setMsg } = useToast();
  const [setMin, setSetMin] = useState(initial.set_min);
  const [setFee, setSetFee] = useState(initial.set_fee);
  const [extMin, setExtMin] = useState(initial.ext_min);
  const [extFee, setExtFee] = useState(initial.ext_fee);
  const [mode, setMode] = useState(initial.time_mode === "auto" ? "auto" : "manual");
  const [per, setPer] = useState(initial.time_per === "person" ? "person" : "table");
  const [busy, setBusy] = useState(false);

  async function save() {
    setMsg(null);
    setBusy(true);
    // 原則7: 全値を明示送信（null を送らない＝coalesce リセットの余地を作らない）
    const { error } = await supabase.rpc("set_store_time_pricing", {
      p_store_id: storeId, p_set_min: setMin, p_set_fee: setFee,
      p_ext_min: extMin, p_ext_fee: extFee, p_time_mode: mode, p_time_per: per,
    });
    setBusy(false);
    setMsg(error ? `保存に失敗: ${errJa(error.message)}` : "時間料金設定を保存しました");
  }

  // 分ステッパ（±15・UI 下限15/上限1440）＋金額ステッパ（±500・下限0）
  const minStepper = (value: number, set: (n: number) => void) => (
    <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
      <button type="button" style={stepBtn} onClick={() => set(Math.max(15, value - 15))}>−</button>
      <span style={{ ...t.num, minWidth: 58, textAlign: "center", fontSize: 14 }}>{value}分</span>
      <button type="button" style={stepBtn} onClick={() => set(Math.min(1440, value + 15))}>＋</button>
    </div>
  );
  const feeStepper = (value: number, set: (n: number) => void) => (
    <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
      <button type="button" style={stepBtn} onClick={() => set(Math.max(0, value - 500))}>−</button>
      <span style={{ ...t.num, minWidth: 72, textAlign: "center", fontSize: 14 }}>{yen(value)}</span>
      <button type="button" style={stepBtn} onClick={() => set(value + 500)}>＋</button>
    </div>
  );
  // ★裁定382（GV-B W-1）: ラベル上・入力下＝ステッパー（分）と金額は 1 行
  const row = (label: string, minEl: React.ReactNode, feeEl: React.ReactNode) => (
    <FieldStack label={label}>{minEl}{feeEl}</FieldStack>
  );

  return (
    <section className="nox-cardtop" style={card}>
      <h2 style={t.cardTitle}>時間料金設定（セット＋延長）</h2>
      <Toast msg={msg} />
      <p style={{ fontSize: 14, color: "var(--sub)", margin: "0 0 12px", lineHeight: 1.7 }}>
        次に開く伝票から適用されます（開いている伝票・確定済み日報には遡及しません）。
        自動モードの時間料金は会計 A に付きます（会計を分けた伝票は手動で調整してください）。{/* ★便 A（相談役 12/19 14:41 の 2）: 字だけ「伝票グループ」→「会計」 */}
      </p>
      <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        <FieldStack label="時間制課金" note="自動＝セットも延長も経過から算出・手動＝セットは開卓で自動で入ります。延長は明細から手で足します">{/* ★53（12/8 小さい物）: 手動でもセットの行は開卓で入る（check_open＝0279 の「両モード共通・額>0 のみ」）＝字を動きに合わせる */}{/* ★裁定382: セグメント 48px 幅 100% 金塗り */}
          <SegmentTabs value={mode} onChange={(v) => setMode(v)} options={[["manual", "手動"], ["auto", "自動"]] as const} ariaLabel="時間制課金" />
        </FieldStack>
        {row("セット料金", minStepper(setMin, setSetMin), feeStepper(setFee, setSetFee))}
        {row("延長料金", minStepper(extMin, setExtMin), feeStepper(extFee, setExtFee))}
        <FieldStack label="単位">
          <SegmentTabs value={per} onChange={(v) => setPer(v)} options={[["table", "卓単位"], ["person", "人数単位"]] as const} ariaLabel="単位" />
        </FieldStack>
        {/* E8-1b F1: 単位の説明を明文化（実機目視所感＝卓/名の意味が伝わらない） */}
        {/* ★束 E-3 の足し（食い違い 54・0283 の後の動き）: 卓の −＋ は付いた行を動かさない（check_set_people）・合わせるのは行の「人数を直す」（check_line_set_qty）と「＋」の窓の「セットを足す」（check_people_join） */}
        <p style={{ fontSize: 14, color: "var(--sub)", margin: 0, lineHeight: 1.7 }} data-time-per-note="1">
          卓単位＝1伝票につきセット・延長を各1つ計上します（人数に関係なく同額）。<br />
          人数単位＝人数 × 料金で計上します。セットは開卓の時の人数、延長は付いた時の人数で付き、あとで卓の人数を変えても、付いた行は動きません。<br />
          人数を合わせるときは、明細の行の「人数を直す」か、卓の「＋」で増やした時に出る「セットを足しますか」で「セットを足す」を選びます。
        </p>
      </div>
      <div className="nox-actions" style={{ marginTop: 16 }}>{/* ★裁定244: フォーム直下の保存＝中央 */}
        <button style={{ ...t.btnGold, ...t.btnSm }} disabled={busy} onClick={save}>保存</button>
      </div>
    </section>
  );
}
