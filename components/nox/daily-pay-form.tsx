"use client";

// ★0156（裁定309-6／309 追補2 (c)・便 V-4）: 日払いの発行カード（owner／manager・キャスト固定）。
//   金額・営業日・idem＝crypto.randomUUID（押下ごと）→ daily_pay_issue。発行前に源泉と手取りを月次と同じ式（pay.ts withholdingOf・日数 1）でプレビュー。
//   雇用キャストは「源泉 0（税理士確認中＝T10）」の注記（RPC も 0＋warn 'T10 pending'）。発行済み一覧＝当月（biz_date の暦月）・cast 別（daily_pays 直 SELECT＝RLS owner／manager 自店）。
//   メッセージは裁定281 の型（Toast）。RPC 追加 0。
import { useCallback, useEffect, useState } from "react";
import Loading from "@/components/ui/loading"; // ★M-135: 読み込み中の表示の共通部品
import MoneyInput from "@/components/ui/money-input"; // ★便 X-11-6: 金額欄の共通部品（数字のみ・3 桁区切り・右に「円」）
import SegSelect from "@/components/ui/seg-select";
import { DAILY_PAY_KIND_LABEL, dailyPayKindDeductsNow, type DailyPayKind } from "@/lib/nox/payroll/settlement-cycle"; // ★0172（裁定349・便 P172）: 日払いの種別
import { createClient } from "@/lib/supabase/client";
import * as t from "@/lib/nox/ui/theme";
import Toast from "@/components/ui/toast";
import ReasonModal from "@/components/nox/reason-modal"; // ★裁定443 18-⑦: 取消の理由は Modal（金額と相手を見せる・window.prompt は使わない）
import { withholdingOf } from "@/lib/nox/pay";
import { rpcErrJa } from "@/lib/nox/ui/rpc-err";
import { carriedNoteOf, dailyPayPeriodNoteOf, dailyPayOverNoteOf } from "@/lib/nox/payroll/advance-okuri";
import { Message } from "@/components/ui/toast";
import { monthRangeOf } from "@/lib/nox/month"; // ★便 X13-H H-9: 暦月の日付は 1 か所で（「-31」固定・翌月 0 日を撤去）
import { mig0188On, mig0291On, rules0175On } from "@/lib/nox/rules-0175/flag"; // ★便 P175-prep P-2 ★0188
import { advanceEstimateOf, advanceSettlePeriodOf, type AdvanceEstimateRow, type PayrollRunStatusRow } from "@/lib/nox/payroll/advance-estimate"; // ★束 F2
import { ADVANCE_WITHHOLDING_NOTE, autoWithholdingOf, defaultWithholdingKindOf, withholdingKindOf, WITHHOLDING_KIND_SHORT, type WithholdingKind } from "@/lib/nox/payroll/withholding-kind"; // ★0291（裁定575-1）: 前払の源泉の見込み（SQL advance_withholding_step と同じ式） // ★0188（裁定434）: 区分で源泉
import { settlementCycleOf, type SettlementCycle } from "@/lib/nox/payroll/settlement-cycle"; // ★0188（裁定434 ④）: settlement は daily の店だけ
import { ADVANCE_PREPAY_TAX_PENDING_NOTE, MID_PAY_NONE_BLOCKED_NOTE, MID_PAY_NONE_RPC_NOTE, MID_PAY_NONE_SETTLEMENT_ONLY_NOTE, midPayNoneSavedOf } from "@/lib/nox/payroll/settlement-cycle"; // ★0250（決め 6・#130）: 「途中払い：なし」の店は前払を出さない
import { DAILY_PAY_KIND_LABEL as DAILY_PAY_KIND_LABEL_0175, activeRowsOf, cancelledLabelOf, isCancelledOf } from "@/lib/nox/rules-0175/cancelled"; // ★便 P175-prep P-2（裁定413 I-3）

type Paid = { id: string; biz_date: string; gross: number; withholding: number; net: number; withholding_category: string; kind: string | null; cancelled_at?: string | null; cancel_reason?: string | null; purpose?: string | null }; // ★0291: +purpose（旗 true で読む） // ★0172: +kind ★便 P175-prep P-2: +cancelled_at（0175 v2・フラグ true で読む）
const yen = (n: number) => "¥" + n.toLocaleString();

export default function DailyPayForm({ castId, castName, dateDefault, storeId, onIssued }: {
  castId: string; castName: string;
  /** ★便 L-3-2: 当期プレビュー（/api/payroll/preview）で見込み手取りを読むための店（無ければ過徴収 warn を出さない） */
  storeId?: string;
  /** 営業日の既定（YYYY-MM-DD・呼び出し側が決める） */
  dateDefault: string;
  /** ★便 X13-G W-24 ②: 発行の後（日報の内訳の読み直し） */
  onIssued?: () => void | Promise<void>;
}) {
  const supabase = createClient();
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(dateDefault);
  const [kind, setKind] = useState<DailyPayKind>("advance"); // ★0172（裁定349・便 P172）: 既定 advance（前払＝控除なし・期の精算で控除）／settlement（日次精算＝1 日分控除・期間精算から除外）
  const [taxMode, setTaxMode] = useState<"委託" | "雇用" | null>(null); // cast_tax_profiles.mode（行なし＝委託＝RPC と同じ既定）
  const [whKindStored, setWhKindStored] = useState<string | null>(null); // ★0188（裁定434）: cast_tax_profiles.withholding_kind（null＝既定）
  const [cycle, setCycle] = useState<SettlementCycle>("monthly"); // ★0188（裁定434 ④）: 店の精算方式（daily 以外は前払だけ）
  const [paySplit, setPaySplit] = useState<"once" | "twice">("once"); // ★0291（束 F Q2）: 月 2 回の店は半月ごとに前払の累計を区切る（旗 true で読む）
  const [joinedOn, setJoinedOn] = useState<string | null>(null); // ★0291: 入店日（累計の日数の始まり＝max(期の初め, 入店日)）
  const [leftOn, setLeftOn] = useState<string | null>(null); // ★束 F2 (c): 退店日（関数は渡す日と退店日の早い方までの日数）
  const [advSettle, setAdvSettle] = useState<string | null>(null); // ★束 F2 (b): 控除する期（payroll_carry_period_of と同じ・営業日の月が確定済みなら次の確定していない月）
  const [advRows, setAdvRows] = useState<AdvanceEstimateRow[]>([]); // ★束 F2 (a): 控除する期の前払（settle_period で拾う＝関数と同じ・画面の一覧 paid とは別）
  const [midNone, setMidNone] = useState(false); // ★0250（決め 6・#130）: 店の設定「途中払い」が「なし」（保存済み）＝前払を出さない。読めるまでは false（関数 daily_pay_issue も同じ条件で断る）
  const [paid, setPaid] = useState<Paid[] | null>(null);
  const [runStatus, setRunStatus] = useState<string | null>(null);
  const [expectedNet, setExpectedNet] = useState<number | null>(null); // ★便 L-3-2（仮決め）: 当期の差引支給見込み（日払い前＝preview の net＋dailyPaidGross） // ★起票93（裁定312・便 X-12-2）: 営業日の期の run 状態（paid＝翌月へ繰り下げ・finalized＝凍結明細に載らない）
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    const month = date.slice(0, 7);
    const nextMonth = monthRangeOf(month).next; // ★便 X13-G live: 「-31」は 30 日の月で不正な日付（エラー→0 件）＝翌月 1 日の未満で
    const [{ data: tp }, { data: cs }, { data: dp }] = await Promise.all([ // ★便 X13-G live ㉓: 受け順を Promise の順（税区分→期の状態→日払い）に（逆で「発行済み」が常に空だった）
      (mig0188On() ? supabase.from("cast_tax_profiles").select("mode, withholding_kind") : supabase.from("cast_tax_profiles").select("mode")).eq("cast_id", castId).maybeSingle().then((r) => ({ data: (r.data ?? null) as { mode?: string | null; withholding_kind?: string | null } | null })), // ★0188: 区分も読む（select 文字列が条件式のため型を外す）
      supabase.from("casts").select(mig0291On() ? "store_id, joined_on, left_on" : "store_id").eq("id", castId).maybeSingle().then(async (c0) => {
        const c = c0 as unknown as { data: { store_id?: string | null; joined_on?: string | null; left_on?: string | null } | null };
        if (!c.data?.store_id) return { data: null };
        if (mig0291On()) setJoinedOn(c.data.joined_on ?? null); // ★0291
        if (mig0291On()) { // ★束 F2 (a)(b)(c): 見込みを関数 daily_pay_issue（0291:1311-1331）と同じ拾い方に＝控除する期・その期の前払・退店日
          setLeftOn(c.data.left_on ?? null);
          const { data: rs } = await supabase.from("payroll_runs").select("period, status").eq("store_id", c.data.store_id as string).gte("period", month);
          const settle = advanceSettlePeriodOf(month, (rs ?? []) as PayrollRunStatusRow[]);
          const { data: ar } = await supabase.from("daily_pays").select("biz_date, gross, withholding, kind, purpose, settle_period, cancelled_at").eq("cast_id", castId).eq("kind", "advance")
            .or(`settle_period.eq.${settle},and(settle_period.is.null,biz_date.gte.${settle}-01,biz_date.lt.${monthRangeOf(settle).next})`);
          setAdvSettle(settle); setAdvRows((ar ?? []) as AdvanceEstimateRow[]);
        }
        if (mig0188On()) { const { data: st } = await supabase.from("stores").select("settings_json").eq("id", c.data.store_id as string).maybeSingle(); const sj = (st?.settings_json ?? null) as Record<string, unknown> | null; setCycle(settlementCycleOf(sj)); setMidNone(midPayNoneSavedOf(sj)); /* ★0250 */ if (mig0291On()) setPaySplit(sj?.pay_split === "twice" ? "twice" : "once"); /* ★0291 */ } // ★0188（裁定434 ④）
        return supabase.from("payroll_runs").select("status").eq("store_id", c.data.store_id as string).eq("period", month).maybeSingle();
      }),
      supabase.from("daily_pays").select(rules0175On() ? (mig0291On() ? "id, biz_date, gross, withholding, net, withholding_category, kind, cancelled_at, cancel_reason, purpose" : "id, biz_date, gross, withholding, net, withholding_category, kind, cancelled_at, cancel_reason") : "id, biz_date, gross, withholding, net, withholding_category, kind") // ★0291: +purpose.eq("cast_id", castId) // ★便 P175-prep P-2: 取消列はフラグ true で
        .gte("biz_date", `${month}-01`).lt("biz_date", nextMonth).order("biz_date", { ascending: false }),
    ]);
    setTaxMode((tp?.mode as "委託" | "雇用" | undefined) ?? "委託");
    setWhKindStored(((tp as { withholding_kind?: string | null } | null)?.withholding_kind as string | null | undefined) ?? null); // ★0188
    setPaid((dp ?? []) as unknown as Paid[]); // ★便 P175-prep P-2: select 文字列が条件式のため型推論を外す
    setRunStatus((cs as { status?: string } | null)?.status ?? null);
  }, [supabase, castId, date]);
  useEffect(() => { void load(); }, [load]);
  // ★便 L-3-2: 当期プレビュー（参考値）を月ごとに 1 回読む。失敗・行なしは warn を出さない（発行は止めない）
  useEffect(() => {
    if (!storeId) { setExpectedNet(null); return; }
    let alive = true;
    const month = date.slice(0, 7);
    void (async () => {
      try {
        const res = await fetch("/api/payroll/preview", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ storeId, period: month, sync: false }) }); // ★門 17（414）: 日払いの窓は同期しない
        const j = (await res.json()) as { rows?: { castId: string; net: number; dailyPaidGross?: number }[] };
        const r = res.ok ? j.rows?.find((x) => x.castId === castId) : undefined;
        if (alive) setExpectedNet(r ? r.net + (r.dailyPaidGross ?? 0) : null);
      } catch { if (alive) setExpectedNet(null); }
    })();
    return () => { alive = false; };
  }, [storeId, castId, date.slice(0, 7)]); // eslint-disable-line react-hooks/exhaustive-deps

  const gross = /^\d+$/.test(amount) ? Number(amount) : null;
  const mode = taxMode ?? "委託";
  // ★月次 run と同じ式を日数 1 で（lib/nox/pay.ts withholdingOf＝委託 floor(max(0, gross−5000)×0.1021)・雇用 0）＝RPC daily_pay_issue と同値（double precision）
  // ★0188（裁定434）: 区分（withholding_kind・null＝既定＝委託 hostess／雇用 manual）で 1 日分＝RPC daily_pay_issue の withholding_calc と同値（hostess は従来と 1 円も違わない）
  const whKind: WithholdingKind = withholdingKindOf(whKindStored, defaultWithholdingKindOf({ subject: "cast", taxMode: mode }));
  const settlementAllowed = !mig0188On() || cycle === "daily"; // ★0188（裁定434 ④）: 日次精算は daily の店だけ
  const advanceAllowed = !midNone; // ★0250（決め 6・#130）: 「途中払い：なし」の店は前払（仮払）を出さない
  const kindEff: DailyPayKind = !settlementAllowed ? "advance" : !advanceAllowed ? "settlement" : kind; // ★0250: 日次の店で「なし」＝日次精算だけ
  const blocked = !settlementAllowed && !advanceAllowed; // ★0250: 出せる種別が無い（日次でない店で「途中払い：なし」）＝金額の欄と発行のボタンを押せない形にして訳を出す
  // ★0291（裁定575-1＝前払の源泉 案 A 累計・旗 true の時だけ）: 前払の源泉の見込み＝その月（月 2 回の店は半月）に渡した前払の累計に月の式を当て、もう引いた分との差（SQL advance_withholding_step と同じ式）。
  //   ★束 F2: 繰り下げ（日数 1）・退店日・控除する期での前払の拾い方も関数と同じ（advanceEstimateOf）。発行の後の値は関数の返り（r.withholding）。旗 false＝今のまま（前払は 0）
  const advEst = (g: number): number => advanceEstimateOf({ kind: whKind, gross: g, date, settle: advSettle ?? date.slice(0, 7), paySplit, joinedOn, leftOn, rows: advRows }); // ★束 F2: 関数と同じ拾い方（lib/nox/payroll/advance-estimate.ts）
  const wh = gross != null ? (dailyPayKindDeductsNow(kindEff) ? (mig0188On() ? autoWithholdingOf(whKind, gross, 1, date) : withholdingOf(gross, 1, mode)) : kindEff === "advance" && mig0291On() ? advEst(gross) : 0) : null; // ★0172: advance は控除なし（RPC daily_pay_issue と同値）・★0291: 旗 true は前払も累計の式

  async function issue() {
    if (gross == null || gross <= 0 || busy || blocked) return; // ★0250: blocked
    setBusy(true); setMsg(null);
    const { data, error } = await supabase.rpc("daily_pay_issue", { p_cast_id: castId, p_biz_date: date, p_gross: gross, p_idem_key: crypto.randomUUID(), p_kind: kindEff }); // ★0172: p_kind ★0188: daily 以外の店は advance だけ
    setBusy(false);
    if (error) { setMsg(`日払いの発行に失敗: ${/settlement not allowed/.test(error.message) ? "この店の精算方式では日次精算（日払い）は発行できません（前払だけ）" : /advance not allowed/.test(error.message) ? MID_PAY_NONE_RPC_NOTE /* ★0250（決め 6・#130） */ : rpcErrJa(error.message)}`); return; } // ★0188（裁定434 ④）
    const r = data as { net: number; withholding: number; warn: string | null; replay: boolean; carried_to?: string | null };
    const carried = carriedNoteOf(r.carried_to); // ★裁定312（便 AB-8）: 支払済みの期の営業日＝翌月の給与から控除
    setMsg(`${castName} に${DAILY_PAY_KIND_LABEL[kindEff]} ${yen(gross)} を発行しました（源泉 ${yen(r.withholding)}・手取り ${yen(r.net)}）${carried ? `・${carried}` : ""}${r.warn === "manual" ? "※区分が給与のため源泉 0（控除は月ごとに手入力）" : r.warn ? "※雇用のため源泉 0（税理士確認中）" : ""}`); // ★0188: warn 'manual'
    setAmount("");
    await load();
    await onIssued?.();
  }

  const periodNote = dailyPayPeriodNoteOf(runStatus, date.slice(0, 7));
  const live = activeRowsOf(paid ?? []); // ★便 P175-prep P-2: 合計は取消済みを除く（フラグ false＝cancelled_at 無し＝全件）
  const overNote = dailyPayOverNoteOf(live.reduce((s, p) => s + p.gross, 0), gross ?? 0, expectedNet); // ★便 L-3-2: 過徴収 warn（止めない） // ★起票93: 支払済みの期でも発行できる（裁定312＝翌月へ繰り下げ）＝発行欄は常に出す ★131（12/8 の下書き）: 累計は取消済みを除く（旧＝取消も数えた・見込み手取りに足し戻す日払いの額＝collect は取消を数えない）
  const cancelledN = (paid ?? []).length - live.length; // ★131: 一覧の件数は取消を除く（合計と同じ）・取消があれば「取消 N 件を除く」を添える
  const sumG = live.reduce((s, p) => s + p.gross, 0), sumW = live.reduce((s, p) => s + p.withholding, 0);
  // ★便 P175-prep P-2（裁定413 I-3・0175 v2 ★4 daily_pay_cancel）: 取消＝行を消さず印（理由必須・paid の期は RPC が 'paid period'）。フラグ false ではボタンを出さない
  // ★裁定443 18-⑦（2026-11-04）: 理由は ReasonModal（対象＝キャスト・営業日・金額を見せる）。空は Modal が送らせない
  const [cancelTarget, setCancelTarget] = useState<Paid | null>(null);
  async function cancelPaid(p: Paid, reason: string) {
    if (busy) return;
    if (!reason.trim()) { setMsg("取消の理由を入れてください"); return; }
    setBusy(true); setMsg(null);
    const { error } = await supabase.rpc("daily_pay_cancel", { p_id: p.id, p_reason: reason.trim().slice(0, 200) });
    setBusy(false);
    if (error) { setMsg(`取消に失敗: ${rpcErrJa(error.message)}`); return; }
    setCancelTarget(null);
    setMsg(`${p.biz_date} の日払いを取り消しました`); await load(); await onIssued?.();
  }
  return (
    <div style={{ display: "grid", gap: 8 }}>
      {cancelTarget && (/* ★裁定443 18-⑦ */
        <ReasonModal title="日払いを取り消す" testId="daily-pay-cancel" danger submitLabel="取り消す" busy={busy}
          lines={[["キャスト", castName], ["営業日", cancelTarget.biz_date], ["金額", yen(cancelTarget.gross)]]}
          note="行は消さず「取消」の印を付けます（確定済み・支払済みの月の分は取り消せません。確定済みの月は、給与の確定を解除してから取り消してください）。" /* ★0274（裁定573-1・133） */
          onCancel={() => setCancelTarget(null)} onSubmit={(reason) => cancelPaid(cancelTarget, reason)} />
      )}
      {/* ★0172（裁定349・便 P172）: 種別＝前払（既定・控除なし・期の精算で控除）／日払い（日次精算＝1 日分の源泉を引いて渡す・期間精算から除外） */}
      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }} data-daily-pay-kind={kindEff} data-daily-pay-cycle={mig0188On() ? cycle : undefined}>
        <span style={t.fieldLabel}>種別</span>
        {blocked ? (/* ★0250（決め 6・#130）: 日次でない店で「途中払い：なし」＝出せる種別が無い */
          <span style={{ fontSize: 12.5 }} data-daily-pay-blocked="1"><b>発行できません</b></span>
        ) : settlementAllowed && !advanceAllowed ? (/* ★0250: 日次の店で「途中払い：なし」＝日次精算だけ（前払は選べない） */
          <span style={{ fontSize: 12.5 }} data-daily-pay-settlement-only="1"><b>{DAILY_PAY_KIND_LABEL.settlement}</b><span style={{ ...t.sub, marginLeft: 6 }}>{MID_PAY_NONE_SETTLEMENT_ONLY_NOTE}</span></span>
        ) : settlementAllowed ? (
          <SegSelect value={kindEff} onChange={(v) => setKind(v as DailyPayKind)} disabled={busy} ariaLabel="日払いの種別"
            options={[["advance", DAILY_PAY_KIND_LABEL.advance], ["settlement", DAILY_PAY_KIND_LABEL.settlement]] as const} />
        ) : (/* ★0188（裁定434 ④）: daily 以外の店は前払だけ（日次精算は選べない） */
          <span style={{ fontSize: 12.5 }} data-daily-pay-advance-only="1"><b>{DAILY_PAY_KIND_LABEL.advance}</b><span style={{ ...t.sub, marginLeft: 6 }}>この店の精算方式（{cycle === "monthly" ? "月次" : cycle === "half" ? "半月" : "週次"}）では日次精算は選べません{mig0291On() ? "（前払は渡す時に源泉を引き、月末の給与で精算します）" : "＝源泉は期の精算で差し引きます"}</span>{/* ★F の字の直し（相談役 12/10 17:40 の (1)）: 0291 の後は前払も渡す時に源泉を引く＝下の ADVANCE_WITHHOLDING_NOTE と同じ向き */}</span>
        )}
      </div>
      {blocked && <Message kind="info">{MID_PAY_NONE_BLOCKED_NOTE}</Message>}{/* ★0250（決め 6・#130） */}
      <div className="nox-dailypay-row" data-dailypay-row="1">{/* ★便 X13-G W-8: ≤899＝1 行目 金額｜営業日（2 列）・2 行目 発行（全幅）／≥900＝横 1 行 */}
        <label style={t.fieldLabel} className="f">金額<br />
          <MoneyInput value={amount} onChange={setAmount} placeholder="例: 10,000" width="100%" style={{ marginTop: 3 }} disabled={busy || blocked} ariaLabel="日払いの金額" />
        </label>
        <label style={t.fieldLabel} className="f">営業日<br />
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} style={{ ...t.input, marginTop: 3 }} disabled={busy} aria-label="日払いの営業日" />
        </label>
        <button type="button" onClick={() => void issue()} disabled={busy || blocked || gross == null || gross <= 0} className="go" style={{ ...t.btnGold, minHeight: 44, opacity: gross && !blocked ? 1 : 0.6 }}>
          {busy ? "発行中…" : kindEff === "advance" ? "前払を発行" : "日払いを発行"}{/* ★0250: kind → kindEff（日次の店で「途中払い：なし」のとき「日払いを発行」） */}
        </button>
      </div>
      {/* プレビュー＝月次と同式（日数 1）。雇用は源泉 0＝T10 の注記 */}
      <p style={{ fontSize: 12, color: "var(--sub)", margin: 0, lineHeight: 1.7 }}>
        {gross != null && gross > 0 ? (
          <>源泉 <span className="num">{yen(wh ?? 0)}</span>・手取り <span className="num" style={{ color: "var(--v2-text)", fontWeight: 700 }}>{yen(gross - (wh ?? 0))}</span>（{kindEff === "advance" ? (mig0291On() ? "前払＝この月の前払の累計の式・月末で精算" : mig0188On() ? "前払＝源泉 0（期の精算で差し引き）" : "前払＝控除なし・期の精算で控除") : mig0188On() ? `${WITHHOLDING_KIND_SHORT[whKind]}・計算期間 1 日＝税率表の式・期間精算から除外` : `${mode}・計算期間 1 日＝月次と同じ式・期間精算から除外`}）</>
        ) : kindEff === "advance" && mig0291On() ? "金額を入れると源泉と手取りの見込みを出します（この月の前払の累計に月の式を当てます。日数は月の初め（月 2 回の店の 16 日〜は 16 日）か入店日から、渡す日まで）。" : "金額を入れると源泉と手取りをプレビューします（月次と同じ式・日数 1）。"}{/* ★F の字の直し（(2)）: 前払の見込みは advEst（:103-113）＝daily_pay_issue（0291:1317-1331）と同じ窓と日数。日数 1 は日次精算だけ */}
        {mig0188On() ? (whKind === "manual" && <> ※区分が給与のため源泉 0 で渡します（控除は月ごとに手入力）。</>) : (mode === "雇用" && <> ※雇用キャストの日払いは源泉 0 で渡します（税理士に確認中）。</>)}
      </p>
      {kindEff === "advance" && !blocked && <p style={{ fontSize: 12, color: "var(--sub)", margin: 0, lineHeight: 1.7 }} data-advance-tax-pending="1" data-advance-wh-note={mig0291On() ? "1" : undefined}>{mig0291On() ? ADVANCE_WITHHOLDING_NOTE : ADVANCE_PREPAY_TAX_PENDING_NOTE}</p>}{/* ★0291（裁定575-1・束 F Q10）: 旗 true は「前払も渡す時に源泉を引く」の 1 行（赤ではない） */}{/* ★税の束（#135・2-A＝Agoora の承認待ち）: 答えを待つ間の 1 行＝字だけ（赤ではない・式は作らない） */}
      {overNote && <Message kind="warn">{overNote}</Message>}
      {periodNote && <Message kind={periodNote.kind}>{periodNote.text}</Message>}
      {msg && <Toast msg={msg} />}
      <div>
        <p style={{ fontSize: 11.5, fontWeight: 800, color: "var(--champ)", margin: "4px 0 2px" }}>発行済み（{date.slice(0, 7)}）</p>
        {paid === null ? (
          <Loading />
        ) : paid.length === 0 ? (
          <p style={{ fontSize: 12, color: "var(--sub)", margin: 0 }}>この月の日払いはありません。</p>
        ) : (
          <div style={{ display: "grid", gap: 2 }}>
            {paid.map((p) => (
              <div key={p.id} style={{ display: "flex", gap: 10, fontSize: 12.5, alignItems: "baseline" }}>
                <span className="num" style={{ color: "var(--sub)" }}>{p.biz_date}</span>
                <span className="num">{yen(p.gross)}</span>
                {rules0175On() && cancelledLabelOf(p, DAILY_PAY_KIND_LABEL_0175) && <span data-dp-cancelled="1" style={{ fontSize: 11, fontWeight: 800, color: "var(--bad)" }}>{cancelledLabelOf(p, DAILY_PAY_KIND_LABEL_0175)}</span>}{/* ★便 P175-prep P-2 */}
                {rules0175On() && !isCancelledOf(p) && <button type="button" style={{ ...t.btnGhost, ...t.btnSm, border: "1px solid var(--bad)", color: "var(--bad)" }} disabled={busy} onClick={() => setCancelTarget(p)} data-daily-pay-cancel={p.id}>取消</button>}
                <span style={{ fontSize: 11.5, color: "var(--sub)" }}>源泉 <span className="num">{yen(p.withholding)}</span>・手取り <span className="num">{yen(p.net)}</span>・{p.withholding_category}・{p.kind === "advance" ? "前払" : "日次精算"}</span>
              </div>
            ))}
            <p style={{ fontSize: 11.5, color: "var(--sub)", margin: "4px 0 0" }}>合計 <span className="num">{yen(sumG)}</span>（源泉既徴収 <span className="num">{yen(sumW)}</span>・<span className="num">{live.length}</span> 件{cancelledN > 0 && <>・取消 <span className="num">{cancelledN}</span> 件を除く</>}）＝月次の給与では「日払い済み」として差し引かれます</p>
          </div>
        )}
      </div>
    </div>
  );
}
