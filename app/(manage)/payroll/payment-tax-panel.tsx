"use client";

// 納付管理（裁定28・mig0075）。源泉徴収税額の月次集計と納付記録。owner のみ描画。
//   データ源＝withholding_monthly_summary（owner 限定 RPC・**paid run のみ**・org 合算）。
//   税区分は payslips.breakdown_json->'pay'->>'taxMode' の**凍結値のみ**（現在値フォールバックなし）。
//   凍結が無い過去 run は '(未凍結)' として返るため、その行は記録不可＋再確定を促す。
//   ★源泉の計算・payOf・payslips には一切書き込まない（読取と納付記録のみ）。
import { useCallback, useEffect, useState } from "react";
import { fmtMD, fmtPeriodYM } from "@/lib/nox/payroll/view"; // ★N3 AV-1（2026-09-24）: 日付は M/D・期は YYYY/M
import { createClient } from "@/lib/supabase/client";
import * as t from "@/lib/nox/ui/theme";
import { mig0186On } from "@/lib/nox/rules-0175/flag"; // ★便 W-10 #22（0186）

import Toast from "@/components/ui/toast"; // ★裁定281（便 U）: メッセージ表示の共通部品
import ReasonModal from "@/components/nox/reason-modal"; // ★裁定443 18-⑦: 取消の理由は Modal（対象月・区分・税額を見せる・window.prompt は使わない）
import { errJa } from "@/lib/nox/errors"; // ★裁定467（M-126）: 利用者向けの文言は辞書 1 本
type Row = {
  target_month: string;
  tax_category: string;
  headcount: number;
  gross_total: number;
  withholding_total: number;
  deadline: string;
  paid_on: string | null;
};

const UNFROZEN = "(未凍結)";
// ★食い違い 261（束 F）: 確定済みで「支払済み」にしていない給与の月を、会社の全店・全部の月で数える（今開いている店と月だけを見ない）。
//   読みは payroll_runs の SELECT だけ（RLS＝owner は会社の全店・このパネルは owner のときだけ描く）。字の組み立ては lib の 1 か所（unpaidFinalizedNoteOf）
import { unpaidFinalizedNoteOf, type UnpaidFinalizedRun } from "@/lib/nox/payroll/unpaid-finalized";
// ★門 17（249【重大】）: 納付を記録した後に源泉が増えた月に「記録の後 +N 円」（記録の時の額＝withholding_recorded_amounts・0317・読めない間は出さない）
import { recordedIncreaseOf, recordedIncreaseTextOf, recordedKeyOf, recordedMapOf, type RecordedAmountRow } from "@/lib/nox/payroll/withholding-recorded";

// RPC の raise 文字列 → 固定の日本語（生メッセージは出さない＝invoice-panel 同流儀）。
const MSG: Record<string, string> = {
  "already recorded": "この月・区分はすでに記録済みです。",
  "bad month": "対象月の形式が不正です（YYYY-MM）。",
  "bad category": "税区分が不正です（委託／雇用）。",
  forbidden: "納付を記録する権限がありません（owner のみ）。",
};

// 委託＝報酬・料金／雇用＝給与。納付書の様式が別なので区分名も帳票語で出す。
const CAT_LABEL: Record<string, string> = { 委託: "報酬・料金（委託）", 雇用: "給与（雇用）" };

export default function PaymentTaxPanel({ hasUnpaidFinalized }: { hasUnpaidFinalized: boolean }) {
  const supabase = createClient();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [paidOn, setPaidOn] = useState<Record<string, string>>({});
  const [recorded, setRecorded] = useState<Map<string, number | null>>(new Map()); // ★門 17（249）
  const [unpaid, setUnpaid] = useState<UnpaidFinalizedRun[] | null>(null); // ★261: 会社の全店の確定済み・未払いの月（読めない間は null＝親の印だけで出す）

  const load = useCallback(async () => {
    setBusy(true); setMsg("");
    const { data, error } = await supabase.rpc("withholding_monthly_summary");
    if (error) setMsg(`読込に失敗: ${errJa(error.message)}`);
    else setRows((data ?? []) as Row[]);
    const { data: rec, error: eRec } = await supabase.rpc("withholding_recorded_amounts"); // ★門 17（249）: 0317 の前は関数が無い＝出さない（字も出さない）
    setRecorded(eRec ? new Map() : recordedMapOf((rec ?? []) as RecordedAmountRow[]));
    const { data: ur, error: ue } = await supabase.from("payroll_runs").select("period, store_id, stores(name)").eq("status", "finalized").order("period", { ascending: true }); // ★261
    setUnpaid(ue ? null : ((ur ?? []) as unknown as { period: string; store_id: string; stores: { name: string | null } | null }[]).map((r) => ({ period: r.period, storeName: r.stores?.name ?? "（店名なし）" })));
    setBusy(false);
  }, [supabase]);

  useEffect(() => { void load(); }, [load]);

  const keyOf = (r: Row) => `${r.target_month}|${r.tax_category}`;
  // 既定は当日（JST）。日付は行ごとに変更できる（実際の納付日を入れる運用）。
  const todayJst = new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);

  async function record(r: Row) {
    const on = paidOn[keyOf(r)] || todayJst;
    if (!confirm(`${r.target_month} の「${CAT_LABEL[r.tax_category] ?? r.tax_category}」を ${on} に納付済みとして記録します。よろしいですか？`)) return;
    setBusy(true); setMsg("");
    const { error } = await supabase.rpc("withholding_payment_record", {
      p_target_month: r.target_month, p_tax_category: r.tax_category, p_paid_on: on,
    });
    const hit = Object.keys(MSG).find((k) => (error?.message ?? "").includes(k));
    setMsg(error ? (hit ? MSG[hit] : `記録に失敗: ${errJa(error.message)}`) : "納付を記録しました");
    setBusy(false);
    if (!error) await load();
  }

  const overdue = (r: Row) => !r.paid_on && r.deadline < todayJst;
  // ★便 W-10 #22（0186＝フラグ配下）: 納付記録の取消（owner・理由必須・audit に元の行）
  // ★裁定443 18-⑦（2026-11-04）: 理由は ReasonModal（対象＝対象月・区分・源泉税額・納付日を見せる）
  const [cancelTarget, setCancelTarget] = useState<Row | null>(null);
  async function cancelRecord(r: Row, reason: string) {
    if (!reason.trim()) { setMsg("取消の理由を入れてください"); return; }
    setBusy(true); setMsg("");
    const { error } = await supabase.rpc("withholding_payment_cancel", { p_target_month: r.target_month, p_tax_category: r.tax_category, p_reason: reason.trim() });
    setMsg(error ? (/forbidden/.test(errJa(error.message)) ? "取消は管理者のみです" : `取消に失敗: ${errJa(error.message)}`) : "納付記録を取り消しました");
    setBusy(false);
    if (!error) { setCancelTarget(null); await load(); }
  }

  return (
    <section className="nox-cardtop" style={{ ...t.card, marginTop: 18 }}>
      {cancelTarget && (/* ★裁定443 18-⑦ */
        <ReasonModal title="納付記録を取り消す" testId="wh-pay-cancel" danger submitLabel="取り消す" busy={busy}
          lines={[["対象月", fmtPeriodYM(cancelTarget.target_month)], ["区分", CAT_LABEL[cancelTarget.tax_category] ?? cancelTarget.tax_category], ["源泉税額", `¥${cancelTarget.withholding_total.toLocaleString("en-US")}`], ["納付日", cancelTarget.paid_on ? fmtMD(cancelTarget.paid_on) : "—"]]}
          note="納付の記録だけを取り消します（元の行は操作履歴に残ります）。"
          onCancel={() => setCancelTarget(null)} onSubmit={(reason) => cancelRecord(cancelTarget, reason)} />
      )}
      <div className="nox-taxhead" style={{ display: "flex", alignItems: "center", gap: 10 }}>{/* ★便 PR-1 R-5 ①: 390px＝「再読込」を中央・幅 100% */}
        {/* E5b: t.cardTitle の再発明（800/champ）を本定数へ。パネル最上位見出しの 15px と margin はローカル上書き＝算出値は不変 */}
        <h2 style={{ ...t.cardTitle, fontSize: 15, margin: 0 }}>源泉所得税の納付管理</h2>
        <button onClick={() => void load()} disabled={busy} style={{ ...t.btnGhost, ...t.btnSm, marginLeft: "auto" }}>再読込</button>
      </div>
      <p style={{ ...t.sub, margin: "4px 0 0" }}>
        支払済みの給与（キャスト・スタッフ）・日払い・紹介料から源泉徴収税額を月次で合算します（会社全体・店舗を合算・給与の「源泉所得税」の手入力も含む）。納付期限は「支払済みにする」を押した月（日払いは渡した日の月）の翌月10日です。{/* ★2026-11-16 夜（N2 で発見）: 英語（paid・month）が混ざっていた */}{/* ★税の束 0269（#249・決め 1-A 12/2）: 日払いの源泉は渡した日（発行の時刻＝daily_pays.created_at の JST）の月で数える＝mig の後に出す字 */}
        報酬・料金（委託）と給与（雇用）は納付書の様式が別のため、区分ごとに記録します。
      </p>
      {msg && <Toast msg={msg} style={{ margin: "6px 0 0" }} />}

      {(hasUnpaidFinalized || (unpaid?.length ?? 0) > 0) && (
        <p style={{ ...t.alert, marginTop: 10 }} data-unpaid-finalized={unpaid ? String(unpaid.length) : "?"}><span style={{ minWidth: 0 }}>{/* ★261: t.alert は flex＝字と太字と店の並びを 1 つの span に包む（包まないと幅 375 で字が縦の列に割れる＝前から） */}
          確定済みでまだ「支払済み」にしていない給与があります{unpaid && unpaid.length > 0 ? <>（<span data-unpaid-finalized-list="1">{unpaidFinalizedNoteOf(unpaid)}</span>）</> : null}。納付管理は<b>支払済みの給与のみ</b>を集計するため、
          支払が済んだら給与 月次一覧の「支払済みにする」を実行してください（未実行のあいだ、その月はこの表に出ません）。{/* ★261: 会社の全店・全部の月を並べる（今の店と月だけを見ない） */}
        </span></p>
      )}

      {rows && rows.length === 0 && (
        <p style={{ fontSize: 12, color: "var(--sub)", margin: "10px 0 0" }}>
          支払済みの給与がまだありません（確定しただけの月は集計対象外です）。
        </p>
      )}

      {rows && rows.length > 0 && (
        <div className="nox-tablewrap plain xshadow" data-xshadow="1" style={{ marginTop: 10 }}>{/* ★字の便 3（相談役 12/16 夜 N3・読み_絵で見た事_1216.md 4 節）: 390 で横に動く事を見せる＝まだ右（左）に続きが在る時だけ、その端に影（字は足さない・.xshadow） */}{/* ★M1 第 2 レーン追補（M20・2026-09-18）: inline overflowX:auto → 共通容器（max-width 100%・iOS 慣性スクロール込み） */}
          <table style={{ borderCollapse: "collapse", width: "100%", fontSize: 12.5 }}>
            <thead>
              <tr>
                <th style={t.th}>支払月</th>
                <th style={t.th}>税区分</th>
                <th style={{ ...t.th, textAlign: "right" }}>人数</th>
                <th style={{ ...t.th, textAlign: "right" }}>支払額計</th>
                <th style={{ ...t.th, textAlign: "right" }}>源泉税額計</th>
                <th style={t.th}>納付期限</th>
                <th style={t.th}>納付状態</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const unfrozen = r.tax_category === UNFROZEN;
                return (
                  <tr key={keyOf(r)}>
                    <td style={{ ...t.td, ...t.num, whiteSpace: "nowrap" }} title={r.target_month}>{fmtPeriodYM(r.target_month)}</td>{/* ★N3 AV-1: 期は YYYY/M・折り返さない */}
                    <td style={t.td}>
                      {unfrozen
                        ? <span style={{ color: "var(--bad)" }}>{UNFROZEN}</span>
                        : (CAT_LABEL[r.tax_category] ?? r.tax_category)}
                    </td>
                    <td style={{ ...t.td, ...t.num, textAlign: "right" }}>{r.headcount}</td>
                    <td style={{ ...t.td, ...t.num, textAlign: "right" }}>¥{Number(r.gross_total).toLocaleString()}</td>
                    <td style={{ ...t.td, ...t.num, textAlign: "right" }}>¥{Number(r.withholding_total).toLocaleString()}</td>
                    <td style={{ ...t.td, ...t.num, whiteSpace: "nowrap", color: overdue(r) ? "var(--bad)" : undefined }} title={r.deadline}>{fmtMD(r.deadline)}</td>{/* ★N3 AV-1: 日付は M/D（年は title） */}
                    <td style={{ ...t.td, whiteSpace: "nowrap" }}>{/* ★N3 AV-1: 「納付を記録」の列は折り返さない */}
                      {unfrozen ? (
                        <span style={{ fontSize: 11.5, color: "var(--bad)" }}>
                          税区分が未凍結です。給与を解除して再確定すると区分が記録され、納付を記録できます。
                        </span>
                      ) : r.paid_on ? (
                        <span style={{ display: "inline-flex", gap: 6, alignItems: "center" }}><span style={{ color: "var(--ok)" }} title={r.paid_on}>納付済み（{fmtMD(r.paid_on)}）</span>
                          {(() => { const inc = recordedIncreaseOf(r.withholding_total, recorded.get(recordedKeyOf(r.target_month, r.tax_category))); return inc ? <b style={{ color: "var(--bad)" }} data-wh-recorded-inc={keyOf(r)}>{recordedIncreaseTextOf(inc)}</b> : null; })()}{/* ★門 17（249）: 状態の字だけ（訳は［？］） */}
                          {mig0186On() && <button type="button" onClick={() => setCancelTarget(r)} disabled={busy} style={{ ...t.btnGhost, ...t.btnSm }} data-wh-pay-cancel={keyOf(r)}>取消</button>}</span>
                      ) : (
                        <span style={{ display: "flex", gap: 6, alignItems: "center" }}>
                          <input type="date" value={paidOn[keyOf(r)] ?? todayJst}
                            onChange={(e) => setPaidOn({ ...paidOn, [keyOf(r)]: e.target.value })}
                            disabled={busy} style={{ ...t.input, width: "auto", padding: "4px 8px", fontSize: 12 }} />
                          <button onClick={() => void record(r)} disabled={busy} style={{ ...t.btnGold, ...t.btnSm }}>納付を記録</button>
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <p style={{ fontSize: 11, color: "var(--sub)", margin: "8px 0 0" }}>
        ※ 納期の特例（半年分をまとめて納付）はホステス等の報酬には適用されません（翌月10日納付）。
        期限が土日祝のときの順延は表示していません。{mig0186On() ? "記録の取消は行の「取消」から（理由を残します）。" : ""}
      </p>
    </section>
  );
}
