"use client";
import GroupedNumberInput from "@/components/ui/grouped-number-input"; // ★便 X13-G W-12 ④: 3 桁区切りの入力欄

// 料金設定（E1・裁定8 N1-b）。書込は set_store_pricing（mig0051）のみ＝原則7 で7値を常に明示送信。
// 現在値は stores 列（page が select して渡す）。owner/manager のみ（RPC 側も強制＝二重）。
// 指名料3種は「charge 明細の既定単価マスタ」＝会計への自動加算はしない（現行の手動明細構造を維持・
// 自動加算は golden 域＝別裁定）。cardTAX は現状 日報集計のみ適用（#25 値裁定前は会計加算しない）。
import { useEffect, useState } from "react";
import SegSelect from "@/components/ui/seg-select";
import { createClient } from "@/lib/supabase/client";
import { errJa as errJaDict } from "@/lib/nox/errors";
import * as t from "@/lib/nox/ui/theme";
import Toast, { useToast } from "@/components/ui/toast";
import { VIP_SERVICE_RATE_ERR, VIP_SERVICE_RATE_HINT, VIP_SERVICE_RATE_LABEL, VIP_SERVICE_RATE_NOTE, VIP_SERVICE_RATE_OWNER_ONLY, serviceRateBySeatPatchOf, vipServiceRateErrOf, vipServiceRateTextOf } from "@/lib/nox/pricing/vip-service-rate"; // ★144

export type Pricing = {
  hon_fee: number; jonai_fee: number; dohan_fee: number;
  service_rate: number; card_tax_rate: number; round_unit: number; round_mode: string;
};

const card: React.CSSProperties = t.card;
const input: React.CSSProperties = { ...t.input, width: 90, padding: "8px 10px", fontSize: 13 };

function errJa(msg: string | undefined): string {
  if (!msg) return "不明なエラー";
  if (msg.includes("bad pricing")) return "入力値が範囲外です（率0〜100・丸め単位1〜10000）";
  if (msg.includes("bad service_rate_by_seat")) return VIP_SERVICE_RATE_ERR; // ★144: set_store_profile の止め
  if (msg.includes("forbidden")) return "権限がありません";
  return errJaDict(msg); // ★2026-11-26（食い違い 55）
}

/** ★116-UI 段②b（M1 分割）: fields で表示・編集する区画を絞って多重マウントできる。
 *   "shimei"=指名3値（料金マスタ）／"service"=サ料のみ（会計設定 A2）／
 *   "card_tax"=カードTAX率のみ（会計設定・カード手数料カード＝裁定131 で service から分離・v8.1 P52 移設）／
 *   "round"=丸め2値（会計設定 A4）／"all"=従来の7値一括（後方互換）。
 *   RPC は set_store_pricing 7値一括のまま（原則7）＝分割マウント時は**保存直前に stores を
 *   再読し、担当外フィールドをサーバ現在値で埋めて**全値明示送信する（他区画で保存済みの
 *   値を stale な initial で巻き戻さないための必須補正）。 */
export default function PricingPanel({ storeId, initial, fields = "all", hideSave = false, saveRef, vipRateOwner }: {
  storeId: string; initial: Pricing; fields?: "all" | "shimei" | "service" | "card_tax" | "round";
  /** ★便 SH-UI-c2 C2-15: 親カードの 1 ボタンでまとめて保存するとき＝自前の保存ボタンを出さない */
  hideSave?: boolean;
  /** ★便 SH-UI-c2 C2-15: 親から save() を呼ぶ口（成功＝true・失敗＝false） */
  saveRef?: React.MutableRefObject<(() => Promise<boolean>) | null>;
  /** ★144（Agoora 2026-11-29 の決め 7）: fields="service" のときの「VIP 席のサービス料率」の欄。true＝オーナー（入れられる）／false＝店長（見るだけ＝保存の set_store_profile がオーナー限定）／渡さない＝欄を出さない（今までと同じ） */
  vipRateOwner?: boolean;
}) {
  const supabase = createClient();
  const { msg, setMsg } = useToast();
  const [hon, setHon] = useState(initial.hon_fee);
  const [jonai, setJonai] = useState(initial.jonai_fee);
  const [dohan, setDohan] = useState(initial.dohan_fee);
  const [service, setService] = useState(initial.service_rate);
  const [cardTax, setCardTax] = useState(initial.card_tax_rate);
  const [unit, setUnit] = useState(initial.round_unit);
  const [mode, setMode] = useState(initial.round_mode);
  const [busy, setBusy] = useState(false);
  // ★144: VIP 席のサービス料率＝stores.service_rate_by_seat の "VIP"（空欄＝鍵を外す＝店の率と同じ）。欄を出すのは、有効な VIP 席がある店か、VIP の率がもう入っている店だけ
  const vipOn = fields === "service" && vipRateOwner !== undefined;
  const [vipShow, setVipShow] = useState(false);
  const [vipSaved, setVipSaved] = useState("");
  const [vipRate, setVipRate] = useState("");
  useEffect(() => {
    if (!vipOn) return;
    let alive = true;
    void (async () => {
      const [{ data: s }, { count }] = await Promise.all([
        supabase.from("stores").select("service_rate_by_seat").eq("id", storeId).maybeSingle(),
        supabase.from("seats").select("id", { count: "exact", head: true }).eq("store_id", storeId).eq("kind", "VIP").eq("is_active", true),
      ]);
      if (!alive) return;
      const cur = vipServiceRateTextOf((s as { service_rate_by_seat?: unknown } | null)?.service_rate_by_seat);
      setVipSaved(cur); setVipRate(cur); setVipShow(cur !== "" || (count ?? 0) > 0);
    })();
    return () => { alive = false; };
  }, [storeId, vipOn]); // eslint-disable-line react-hooks/exhaustive-deps

  async function save(): Promise<boolean> {
    setMsg(null);
    setBusy(true);
    // ★144: VIP 席の率（オーナーが欄の値を変えたときだけ）を先に保存＝断られたら店の率も送らない。今の列を読み直し、ほかの席種の鍵は残して VIP だけ置き換える
    if (vipOn && vipShow && vipRateOwner && vipRate.trim() !== vipSaved) {
      const vErr = vipServiceRateErrOf(vipRate);
      if (vErr) { setBusy(false); setMsg(`保存に失敗: ${vErr}`); return false; }
      const { data: cur } = await supabase.from("stores").select("service_rate_by_seat").eq("id", storeId).maybeSingle();
      const { error: vipError } = await supabase.rpc("set_store_profile", {
        p_store_id: storeId, p_patch: { service_rate_by_seat: serviceRateBySeatPatchOf((cur as { service_rate_by_seat?: unknown } | null)?.service_rate_by_seat, vipRate) },
      });
      if (vipError) { setBusy(false); setMsg(`${VIP_SERVICE_RATE_LABEL}の保存に失敗: ${errJa(vipError.message)}`); return false; }
      setVipSaved(vipRate.trim());
    }
    // 原則7: 全値を明示送信（null を送らない＝coalesce リセットの余地を作らない）
    let vals = {
      hon_fee: hon, jonai_fee: jonai, dohan_fee: dohan,
      service_rate: service, card_tax_rate: cardTax, round_unit: unit, round_mode: mode,
    };
    if (fields !== "all") {
      // ★分割マウントの stale 上書き防止: 担当外＝サーバ現在値・担当分＝ローカル state
      const { data: s } = await supabase.from("stores")
        .select("hon_fee, jonai_fee, dohan_fee, service_rate, card_tax_rate, round_unit, round_mode")
        .eq("id", storeId).single();
      if (s) {
        // ★裁定131（v8.1 P52）: card_tax_rate は "service" の担当から外し "card_tax" 専任へ
        //   （どちらの保存でも相手側の値はサーバ現在値で埋まる＝相互に巻き戻さない）
        const mine: (keyof typeof vals)[] = fields === "shimei"
          ? ["hon_fee", "jonai_fee", "dohan_fee"]
          : fields === "service" ? ["service_rate"]
          : fields === "card_tax" ? ["card_tax_rate"]
          : ["round_unit", "round_mode"];
        const merged = { ...(s as typeof vals) };
        for (const k of mine) (merged as Record<string, unknown>)[k] = vals[k];
        vals = merged;
      }
    }
    const { error } = await supabase.rpc("set_store_pricing", {
      p_store_id: storeId, p_hon_fee: vals.hon_fee, p_jonai_fee: vals.jonai_fee, p_dohan_fee: vals.dohan_fee,
      p_service_rate: vals.service_rate, p_card_tax_rate: vals.card_tax_rate,
      p_round_unit: vals.round_unit, p_round_mode: vals.round_mode,
    });
    setBusy(false);
    setMsg(error ? `保存に失敗: ${errJa(error.message)}` : "料金設定を保存しました");
    return !error;
  }
  if (saveRef) saveRef.current = save; // ★便 SH-UI-c2 C2-15: 親の「税・サービス料を保存」から呼ぶ

  const numField = (label: string, value: number, set: (n: number) => void, hint?: string) => (
    <label style={{ fontSize: 12, color: "var(--sub)" }}>
      {label}
      <GroupedNumberInput value={value} onChange={(v) => set(Number(v || 0))} style={{ ...input, display: "block", marginTop: 4 }} ariaLabel={label} />
      {hint && <span style={{ fontSize: 10.5, display: "block", marginTop: 2 }}>{hint}</span>}
    </label>
  );

  // ★116-UI 段②b: 分割マウント（shimei/service/round）は section の器を持たない＝
  //   親カードへ埋め込む区画として描く（見出し・注記は親側の責務）。
  const fieldsRow = (
    <div style={{ display: "flex", gap: 14, flexWrap: "wrap", alignItems: "flex-start" }}>
      {(fields === "all" || fields === "shimei") && (
        <>
          {numField("本指名料", hon, setHon, "円")}
          {numField("場内指名料", jonai, setJonai, "円")}
          {numField("同伴料", dohan, setDohan, "円")}
        </>
      )}
      {(fields === "all" || fields === "service") && (
        numField("サービス料率", service, setService, "%（会計に加算）")
      )}
      {vipOn && vipShow && (/* ★144: 店の率の欄の隣。空欄＝店の率と同じ（薄い字で店の率）・店長は見るだけ */
        <label style={{ fontSize: 12, color: "var(--sub)" }} data-vip-service-rate="1">
          {VIP_SERVICE_RATE_LABEL}
          <GroupedNumberInput value={vipRate} onChange={(v) => setVipRate(v === "" ? "" : String(Number(v.slice(0, 3))))} placeholder={String(service)} disabled={!vipRateOwner} style={{ ...input, display: "block", marginTop: 4 }} ariaLabel={VIP_SERVICE_RATE_LABEL} />
          <span style={{ fontSize: 10.5, display: "block", marginTop: 2 }}>{VIP_SERVICE_RATE_HINT}</span>
        </label>
      )}
      {(fields === "all" || fields === "card_tax") && (
        numField("カード手数料（日報集計用）", cardTax, setCardTax, "%（日報集計のみ・伝票請求額には含まれません）")
      )}
      {(fields === "all" || fields === "round") && (
        <>
          {numField("丸め単位", unit, setUnit, "円（1〜10000）")}
          <label style={{ fontSize: 12, color: "var(--sub)" }}>
            丸め方
            <SegSelect value={mode} onChange={(v) => setMode(v)}
              options={[["down", "切り捨て"], ["up", "切り上げ"], ["round", "四捨五入"]] as const} />
          </label>
        </>
      )}
    </div>
  );

  if (fields !== "all") {
    return (
      <div>
        <Toast msg={msg} />
        {fieldsRow}
        {vipOn && vipShow && <p style={{ fontSize: 10.5, color: "var(--sub)", margin: "8px 0 0", lineHeight: 1.7 }} data-vip-service-rate-note="1">{VIP_SERVICE_RATE_NOTE}{!vipRateOwner && VIP_SERVICE_RATE_OWNER_ONLY}</p>}{/* ★144 */}
        {!hideSave && <div className="nox-actions" style={{ marginTop: 12 }}>{/* ★裁定244: フォーム直下の保存＝中央 */}
          <button style={{ ...t.btnGold, ...t.btnSm }} disabled={busy} onClick={() => void save()}>
            {fields === "shimei" ? "指名・同伴料金を保存"
              : fields === "service" ? "サービス料を保存"
              : fields === "card_tax" ? "カード手数料を保存"
              : "丸め設定を保存"}
          </button>
        </div>}
      </div>
    );
  }

  return (
    <section className="nox-cardtop" style={card}>
      <h2 style={t.cardTitle}>料金設定</h2>
      <Toast msg={msg} />
      <p style={{ fontSize: 11.5, color: "var(--sub)", margin: "0 0 12px", lineHeight: 1.7 }}>
        次に開く伝票から反映されます（開いている伝票・確定済みの日報には反映されません）。
        指名料は明細登録の既定単価・カードTAXは日報集計に使用します。
      </p>
      {fieldsRow}
      <div className="nox-actions" style={{ marginTop: 14 }}>{/* ★裁定244: フォーム直下の保存＝中央 */}
        <button style={{ ...t.btnGold, ...t.btnSm }} disabled={busy} onClick={save}>保存</button>
      </div>
    </section>
  );
}
