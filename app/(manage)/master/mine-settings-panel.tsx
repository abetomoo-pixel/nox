"use client";

// ★裁定326-1／326-8（0160・便 M1-2・2026-09-30）: 店舗設定「キャスト画面の設定」＝mine_settings 7 キー（contract_ack は料金マスタ側＝M4・ここでは触らない）。
//   owner／manager 自店（RPC set_store_mine_settings と同じ判定・表示ゲートは二重防御の外側）。読みは stores.settings_json の直読（RLS 越し）→ mineSettingsOf。
//   保存＝差分キーだけを patch（mineSettingsPatchOf）→ set_store_mine_settings(p_store_id, p_settings) → 再読取。エラーは mineSettingsErrJa。
//   選択肢はセグメント（教訓27＝7 以下はボタン群）。ranking OFF のとき「他キャスト表示」は不活性（326-1: ranking 'on' のときのみ有効）。
import { useCallback, useEffect, useState } from "react";
import HelpQ from "@/components/nox/help/help-q"; // ★字の便 1（判定 21）: ⓘ を箇所の［？］へ（問の番号が無い箇所は今の ⓘ のまま）
import OnOffSeg from "@/components/ui/on-off"; // ★便 GV-C C-9（GV-52）
import { createClient } from "@/lib/supabase/client";
import * as t from "@/lib/nox/ui/theme";
import Toast from "@/components/ui/toast";
import SegSelect from "@/components/ui/seg-select";
import { MINE_SETTINGS_DEFAULT, MINE_SETTING_LABEL, PAYSLIP_VISIBILITY_LABEL, SHIFT_REQUEST_MODE_LABEL, mineSettingsErrJa, mineSettingsOf, mineSettingsPatchOf, type MineSettings, type PayslipVisibility, type ShiftRequestMode } from "@/lib/nox/store/mine-settings";
// ★裁定589-e／590-Q1（0277・R2b・2026-12-07）: 休みの希望の締切（出勤日の N 日前 HH:MM）＝同じ set_store_mine_settings に差分の鍵だけ足す
import { WISH_OFF_DEADLINE_DAYS_MAX, WISH_OFF_DEADLINE_DEFAULT, WISH_OFF_DEADLINE_HM_OPTIONS, isWishOffDeadlineDays, wishOffDeadlineOf, wishOffDeadlinePatchOf, type WishOffDeadline } from "@/lib/nox/store/mine-settings";
import { UnitBox } from "@/components/ui/unit-input"; // スタッフの締切の部品（staff-shift-panel）と同じ見た目
import AtMark from "@/components/nox/at-mark"; // ★設定の入口の便: 場所の印（見えない目印）

type Store = { id: string; name: string };
type OnOffKey = "drink_claim" | "punch_correction_request" | "ranking" | "ranking_show_others" | "reservation_request";
const ON_OFF: ReadonlyArray<readonly [string, string]> = [["off", "OFF"], ["on", "ON"]];
const DESC: Record<OnOffKey, string> = {
  drink_claim: "ON にすると、キャストのマイページに自己申告ドリンクのカードが出ます（承認後に給与へ合算）",
  punch_correction_request: "ON にすると、キャスト本人が出退勤の修正を申請できます（店の承認後に反映）",
  ranking: "ON にすると、マイページのナビにランキングが出ます（OFF の店は直 URL もマイページへ戻します）",
  ranking_show_others: "ON にすると、ランキングに上位の名前も出します。OFF は自分の順位のみ。他の人の金額はどちらでも出しません（本人の売上は出ます・ランキング ON のときだけ有効）",
  reservation_request: "ON にすると、キャストが担当客の指名予約・同伴予約を申請できます（店の承認で予約になります）",
};
const secTitle: React.CSSProperties = t.cardTitle;
const input: React.CSSProperties = { ...t.input, width: "100%", padding: "8px 10px", fontSize: 14 };
const rowLabel: React.CSSProperties = { fontSize: 14, fontWeight: 800 };
const rowDesc: React.CSSProperties = { fontSize: 14, color: "var(--sub)", margin: "2px 0 0", lineHeight: 1.6 };

export default function MineSettingsPanel({ stores, isOwner = false }: { stores: Store[]; isOwner?: boolean }) {
  const [storeSel, setStoreSel] = useState(stores[0]?.id ?? "");
  const [cur, setCur] = useState<MineSettings>(MINE_SETTINGS_DEFAULT);
  const [form, setForm] = useState<MineSettings>(MINE_SETTINGS_DEFAULT);
  const [curDl, setCurDl] = useState<WishOffDeadline>(WISH_OFF_DEADLINE_DEFAULT); // ★0277
  const [dl, setDl] = useState<WishOffDeadline>(WISH_OFF_DEADLINE_DEFAULT);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!storeSel) return;
    const supabase = createClient();
    const { data, error } = await supabase.from("stores").select("settings_json").eq("id", storeSel).single();
    if (error) { setMsg(`読み込みに失敗: ${mineSettingsErrJa(error.message)}`); return; }
    const ms = mineSettingsOf(data?.settings_json);
    const d = wishOffDeadlineOf(data?.settings_json); // ★0277: 無い時は 3 日前 21:00
    setCur(ms); setForm(ms); setCurDl(d); setDl(d); setLoaded(true);
  }, [storeSel]);
  useEffect(() => { void load(); }, [load]);

  const dlBad = !isWishOffDeadlineDays(dl.days); // ★0277: 0〜60 の整数でなければ保存しない（DB も 'bad wish_off_deadline_days'）
  const patch = { ...mineSettingsPatchOf(cur, form), ...(dlBad ? {} : wishOffDeadlinePatchOf(curDl, dl)) };
  const dirty = Object.keys(patch).length > 0;

  async function save() {
    if (dlBad) { setMsg("締切の日数は 0〜60 日で入れてください。"); return; }
    if (!dirty) { setMsg("変更がありません"); return; }
    setBusy(true); setMsg(null);
    const supabase = createClient();
    const { error } = await supabase.rpc("set_store_mine_settings", { p_store_id: storeSel, p_settings: patch });
    setBusy(false);
    if (error) { setMsg(`保存に失敗: ${mineSettingsErrJa(error.message)}`); return; }
    setMsg("キャスト画面の設定を保存しました");
    await load();
  }


  const onOffRow = (k: OnOffKey, disabled = false) => (
    <div key={k} data-onoff-row="1" data-off={form[k] ? "0" : "1"} style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 16, flexWrap: "wrap", borderTop: "1px solid var(--line2)", padding: "8px 0" }}>
      <div style={{ minWidth: 0, flex: "1 1 240px" }}>
        <div className="nox-onoff-head" style={rowLabel}>{MINE_SETTING_LABEL[k]}<HelpQ spot={`mine.${k}`}>{DESC[k]}</HelpQ></div>
      </div>
      <OnOffSeg value={!!form[k]} onChange={(v) => setForm((f) => ({ ...f, [k]: v === true }))} disabled={busy || !loaded || disabled} ariaLabel={MINE_SETTING_LABEL[k]} />{/* ★便 GV-C C-9（GV-52） */}
    </div>
  );

  return (
    <section className="nox-cardtop" style={t.card} aria-label="キャスト画面の設定">
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 16, flexWrap: "wrap", marginBottom: 6 }}>
        <div>
          <h2 style={{ ...secTitle, margin: 0 }}>キャスト画面の設定</h2>
          <p style={{ ...t.sub, fontSize: 14, margin: "4px 0 0" }}>キャストのマイページに何を出すか（給与明細・ドリンク申告・修正申請・ランキング・予約申請・シフト希望）の店設定です。変更した項目だけを保存します（管理者／店長）。</p>
        </div>
        {stores.length > 1 && (
          <select value={storeSel} onChange={(e) => setStoreSel(e.target.value)} style={{ ...input, width: "auto" }} aria-label="店舗（キャスト画面の設定）">
            {stores.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        )}
      </div>
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 16, flexWrap: "wrap", padding: "8px 0" }}>
        <div style={{ minWidth: 0, flex: "1 1 240px" }}>
          <div style={rowLabel}>{MINE_SETTING_LABEL.payslip_visibility}<HelpQ spot="mine.payslip_visibility">キャスト本人に確定給与明細をどこまで出すか。「手取りと期のみ」は金額の内訳を出しません</HelpQ></div>
        </div>
        <SegSelect value={form.payslip_visibility} onChange={(v) => setForm((f) => ({ ...f, payslip_visibility: v as PayslipVisibility }))}
          options={(["off", "net_only", "detail"] as const).map((v) => [v, PAYSLIP_VISIBILITY_LABEL[v]] as const)} disabled={busy || !loaded} ariaLabel={MINE_SETTING_LABEL.payslip_visibility} />
      </div>
      {onOffRow("drink_claim")}
      {onOffRow("punch_correction_request")}
      {onOffRow("ranking")}
      {onOffRow("ranking_show_others", !form.ranking)}
      {onOffRow("reservation_request")}
      {/* ★裁定473（M-131・2026-11-10）: キャストのレジ設定は「キャスト会計の許可」の 1 画面へ移した＝ここはリンク 1 行だけ（二重の編集口を作らない） */}
      <div style={{ borderTop: "1px solid var(--line2)", padding: "8px 0" }} data-cast-register-link="473">
        <div style={rowLabel}>キャストのレジ使用・操作端末</div>
        <p style={rowDesc}><a href="/master/cast-comp/register" className="nox-link">キャスト会計の許可で設定 →</a>（段階・操作端末・会計できる卓・キャスト別の許可）</p>
      </div>
      <AtMark id="wish" />
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 16, flexWrap: "wrap", borderTop: "1px solid var(--line2)", padding: "8px 0" }}>
        <div style={{ minWidth: 0, flex: "1 1 240px" }}>
          <div style={rowLabel}>{MINE_SETTING_LABEL.shift_request_mode}<HelpQ spot="mine.shift_request_mode">「シフト希望」は出たい日と時間を提出。「休み希望のみ」は休みたい日だけ提出し、提出のない日は出勤できる日として扱います。「店が決める」は希望を集めず、店が配置して確定すると本人に通知します</HelpQ></div>
        </div>
        <SegSelect value={form.shift_request_mode} onChange={(v) => setForm((f) => ({ ...f, shift_request_mode: v as ShiftRequestMode }))}
          options={(["shift", "off_only", "store"] as const).map((v) => [v, SHIFT_REQUEST_MODE_LABEL[v]] as const)} disabled={busy || !loaded} ariaLabel={MINE_SETTING_LABEL.shift_request_mode} />{/* ★便 D M-96: 'store'＝店が決めて本人に通知（0191 ★4 で受理済み）・/mine は希望の提出なし */}
      </div>
      {/* ★裁定589-e／590-Q1（0277・R2b）: 休みの希望の締切＝出勤日の N 日前 HH:MM（日数 0〜60・時刻は 30 分刻みの選び・初めの値 3 日前 21:00）。
          方式が「休み希望のみ」でない店でも出す（キャスト個別に「休み希望のみ」にした人に効く＝0167）。その時は注を 1 行 */}
      <div data-wish-off-deadline-row="1" style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 16, flexWrap: "wrap", borderTop: "1px solid var(--line2)", padding: "8px 0" }}>
        <div style={{ minWidth: 0, flex: "1 1 240px" }}>
          <div style={rowLabel}>休みの希望の締切<HelpQ spot="mine.off_deadline">キャストが休みの希望を出せるのは、出勤日の N 日前の この時刻まで（日本の時刻・日は営業日で数えます）。締切を過ぎた日は本人の画面で押せません（休む時は店に連絡）。出勤の希望には締切はありません</HelpQ></div>
          {form.shift_request_mode !== "off_only" && <p style={rowDesc}>この店の方式では休みの希望を集めません。キャスト個別に「休み希望のみ」にした人にだけ効きます</p>}
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <span style={t.fieldLabel}>出勤日の</span>
          <UnitBox post="日前" invalid={dlBad}><input type="number" min={0} max={WISH_OFF_DEADLINE_DAYS_MAX} step={1} value={Number.isFinite(dl.days) ? dl.days : ""} disabled={busy || !loaded} aria-label="休みの希望の締切（日数）"
            onChange={(e) => setDl((d) => ({ ...d, days: e.target.value === "" ? Number.NaN : Number(e.target.value) }))} style={{ ...input, width: 56 }} /></UnitBox>
          <select value={dl.hm} disabled={busy || !loaded} onChange={(e) => setDl((d) => ({ ...d, hm: e.target.value }))} style={{ ...input, width: "auto" }} aria-label="休みの希望の締切（時刻）">
            {WISH_OFF_DEADLINE_HM_OPTIONS.map((hm) => <option key={hm} value={hm}>{hm}</option>)}
          </select>
        </div>
        {dlBad && <p style={{ ...rowDesc, color: "var(--bad)", flexBasis: "100%" }}>締切の日数は 0〜60 日で入れてください。</p>}
      </div>
      {msg && <Toast msg={msg} style={{ margin: "10px 0 0" }} />}
      <div className="nox-actions nox-settings-save" data-settings-save="1" style={{ marginTop: 12 }}>
        <button type="button" style={{ ...t.btnGhost, ...t.btnSm }} disabled={busy || (!dirty && !dlBad)} onClick={() => { setForm(cur); setDl(curDl); setMsg(null); }}>元に戻す</button>
        <button type="button" style={{ ...t.btnGold, ...t.btnSm }} disabled={busy || !dirty || !loaded || dlBad} onClick={() => void save()}>キャスト画面の設定を保存</button>
      </div>
    </section>
  );
}
