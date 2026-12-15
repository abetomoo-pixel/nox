"use client";

// 領収書 発行台帳（R2-c mig0099）。一覧＝receipt_issues 直読（RLS owner/manager 自店）・
//   void＝receipt_issue_void 結線（理由入力・既 void は無音＝RPC 側）。
//   発行は /register の会計完了モーダルから。★便 GV-C C-13（GV-59・裁定402）: 各行に「再発行」「公開ページ」「印刷」（共用の印字実体）。
//   再発行＝同じ伝票・同じ金額（固定）で新しい番号・宛名と但し書きと取引日は訂正可（裁定402）。
//   ★食い違い 39（相談役 2026-11-28 21:45）: receipt_issue を 1 回だけ呼ぶ＝元の行（p_reissue_of）と取引日（p_biz_date）つき。
//     元の行が有効なら関数が同じ取引の中で取消にする（void_note「再発行のため取消」）＝途中で断られたら元の行は有効のまま。新しい行に reissue_of（元の行）が残る。
//     取引日の欄の既定は元の行の取引日（変えていなくても欄の値を送る＝関数の既定は伝票の会計の営業日で、元の取引日ではない）。今日（JST の暦の日）より後は関数が 'bad biz_date' で断る。
//     再発行のボタンは店長以上だけ（isManagerUp・この画面に入れるのも店長以上＝page.tsx）。取消済みの行も元にできる（今ある行は書き換えない）。
//   ★token は一覧に出すが公開 URL の形でのみ（コピー用）。audit には token が載らない（mig0099）。
import { useCallback, useEffect, useState } from "react";
import HelpQ from "@/components/nox/help/help-q"; // ★字の便 3（相談役 12/15）
import PageHead from "@/components/ui/page-head";
import { createClient } from "@/lib/supabase/client";
import * as t from "@/lib/nox/ui/theme";
import Toast, { Message } from "@/components/ui/toast";
import Modal from "@/components/ui/modal";
import { BILLING_LOCKED_MSG, isBillingLocked } from "@/lib/billing/messages";
import ReceiptPrintSheet, { type ReceiptPrintItem } from "@/components/nox/receipt-print"; // ★便 GV-C C-13
import { receiptIssuedOnOf, receiptReissueErrJa } from "@/lib/nox/register/receipt-ledger"; // ★起票182: 印刷の発行日＝発行の時刻の JST の暦の日
import { rules0175On } from "@/lib/nox/rules-0175/flag"; // ★追補 2 同乗 R-6
import { PAYMENT_METHOD_LABEL, stampNoticeOf, printedRegNoAtOf, checkBizDateOf } from "@/lib/nox/rules-0175/invoice-receipt"; // ★追補 2 同乗 R-6（裁定422 候補） ★119（決めの問い 119-1）: 印刷の登録番号＋登録日の 1 条件
import { errJa } from "@/lib/nox/errors"; // ★裁定467（M-126）: 利用者向けの文言は辞書 1 本
import DatePicker from "@/components/ui/date-picker"; // ★食い違い 39: 取引日の欄（教訓133＝日付は共通のピッカー）
import { jstToday } from "@/lib/nox/jst-today"; // ★食い違い 39: 取引日の上限＝JST の今日（関数の 'bad biz_date' と同じ日）

type Store = { id: string; name: string; invoice_status?: string | null; invoice_reg_no?: string | null; invoice_registered_on?: string | null; cutoff_hm?: string | null }; // ★裁定536（118）: 登録番号は料金・会計の列 ★119: 登録日と切替時刻
type Issue = {
  id: string; store_id: string; check_id: string; serial: number; amount: number;
  recipient: string | null; proviso: string | null; store_name_snap: string; biz_date: string;
  issued_at: string; issued_by: string | null; token: string; expires_on: string;
  voided: boolean; void_note: string | null;
  payment_method?: string | null; tax_breakdown?: unknown; issued_hash?: string | null; // ★追補 2 同乗 R-6: 0175 後に現れる列（select * なので列の有無に依らない）
};

const yen = (n: number) => "¥" + n.toLocaleString();
const PAGE = 50;
const serialNo = (n: number) => `R-${String(n).padStart(6, "0")}`;

export default function ReceiptsBoard({ stores, isManagerUp }: { stores: Store[]; isManagerUp: boolean }) {
  const supabase = createClient();
  const [storeId, setStoreId] = useState(stores[0]?.id ?? "");
  const [rows, setRows] = useState<Issue[]>([]);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [userNames, setUserNames] = useState<Map<string, string>>(new Map());
  const [msg, setMsg] = useState<string | null>(null);
  // void モーダル
  const [voidTarget, setVoidTarget] = useState<Issue | null>(null);
  const [voidNote, setVoidNote] = useState("");
  const [busy, setBusy] = useState(false);
  // ★便 GV-C C-13: 再発行モーダル・印刷対象（1 行）
  const [reTarget, setReTarget] = useState<Issue | null>(null);
  const [reForm, setReForm] = useState({ name: "", note: "", bizDate: "" }); // ★食い違い 39: bizDate＝取引日の欄（既定＝元の行の取引日）
  const [reErr, setReErr] = useState<string | null>(null); // ★食い違い 39: 断られた訳は窓の中に出す（裁定281-3）
  const [printItem, setPrintItem] = useState<ReceiptPrintItem | null>(null);
  const [printRegNo, setPrintRegNo] = useState(""); // ★119: 印刷する 1 枚の登録番号（その領収書の伝票の会計の営業日で決める）
  const curStore = stores.find((st) => st.id === storeId);
  useEffect(() => {
    if (!printItem) return;
    const id = window.setTimeout(() => { window.print(); setPrintItem(null); }, 50); // 印字実体の描画後に印刷
    return () => window.clearTimeout(id);
  }, [printItem]);

  const load = useCallback(async (p: number) => {
    if (!storeId) return;
    const { data } = await supabase.from("receipt_issues")
      .select("*").eq("store_id", storeId)
      .order("serial", { ascending: false })
      .range(p * PAGE, p * PAGE + PAGE); // 1件余分＝次ページ有無（/audit 同型）
    const rs = (data ?? []) as Issue[];
    setHasMore(rs.length > PAGE);
    setRows(rs.slice(0, PAGE));
    const uids = [...new Set(rs.map((r) => r.issued_by).filter(Boolean) as string[])];
    if (uids.length) {
      const { data: us } = await supabase.from("users").select("id, name").in("id", uids);
      setUserNames(new Map(((us ?? []) as { id: string; name: string }[]).map((u) => [u.id, u.name])));
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storeId]);
  useEffect(() => { void load(page); }, [page, load]);

  async function doVoid() {
    if (!voidTarget || busy) return;
    setBusy(true);
    setMsg(null);
    const { error } = await supabase.rpc("receipt_issue_void", {
      p_issue_id: voidTarget.id, p_note: voidNote.trim() === "" ? null : voidNote.trim(),
    });
    setBusy(false);
    if (error) {
      setMsg(isBillingLocked(error.message) ? BILLING_LOCKED_MSG /* ★r3 393（12/9）: 判定は生の語で（前は errJa を先に通したので契約の判定が偽になり、英字の billing locked が出た＝同じ画面の再発行は前から生の語） */
        : error.message.includes("forbidden") ? "権限がありません" : errJa(error.message)); // ★r3 393: 残りも辞書を通す（前は英字のまま）
      return;
    }
    setMsg(`${serialNo(voidTarget.serial)} を取り消しました（公開ページも無効になります）`);
    setVoidTarget(null);
    setVoidNote("");
    await load(page);
  }

  async function doReissue() {
    if (!reTarget || busy) return;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(reForm.bizDate)) { setReErr("取引日を選んでください"); return; }
    setBusy(true); setMsg(null); setReErr(null);
    // ★食い違い 39: 1 回だけ呼ぶ。元の行の取消・新しい行の発行・reissue_of は関数が同じ取引の中で行う（receipt_issue_void は呼ばない）
    const { data, error } = await supabase.rpc("receipt_issue", {
      p_check_id: reTarget.check_id, p_amount: reTarget.amount,
      p_recipient: reForm.name.trim() === "" ? null : reForm.name.trim(),
      p_proviso: reForm.note.trim() === "" ? null : reForm.note.trim(),
      p_biz_date: reForm.bizDate, p_reissue_of: reTarget.id,
    });
    setBusy(false);
    if (error) {
      // 関数が断った（error.code あり）＝取引ごと戻る＝元の行は有効のまま。通信で結果が分からないとき（code なし）は一覧で確かめてもらう
      setReErr((isBillingLocked(error.message) ? BILLING_LOCKED_MSG : receiptReissueErrJa(error.message))
        + (reTarget.voided ? "" : error.code ? `（${serialNo(reTarget.serial)} は有効のままです）` : `（${serialNo(reTarget.serial)} の状態は一覧で確かめてください）`));
      await load(page); return;
    }
    const x = data as { serial: number; biz_date: string };
    setMsg(`${serialNo(x.serial)} を再発行しました（${serialNo(reTarget.serial)}${reTarget.voided ? "" : " は取消済み"}・取引日 ${x.biz_date}）`);
    setReTarget(null);
    setPage(0);
    await load(0);
  }

  // ★119（決めの問い 119-1＝はい・119-2a）: 登録番号＝裁定536 の列と「登録済み」＋登録日の 1 条件。比べるのはその領収書の伝票の会計の営業日（取引日を直した領収書でも動かない＝receipt_issue と同じ判定）
  const printRow = async (r: Issue) => {
    const { data: chk } = await supabase.from("checks").select("closed_at, started_at").eq("id", r.check_id).maybeSingle();
    setPrintRegNo(printedRegNoAtOf(curStore, checkBizDateOf(chk, curStore?.cutoff_hm ?? null))); // ★裁定536（118）: 「登録済み」の店だけ列の番号・それ以外は ""（行を出さない＝裁定90）
    setPrintItem({
      id: r.id, serial: r.serial, amount: r.amount, name: r.recipient ?? "", note: r.proviso ?? "",
      biz_date: r.biz_date, token: r.token, store_name: r.store_name_snap, issued_on: receiptIssuedOnOf(r.issued_at), // ★起票182: 頭 10 字（UTC の日）ではなく JST の暦の日（公開ページと同じ日）
    });
  };

  const publicUrl = (token: string) =>
    (typeof window !== "undefined" ? window.location.origin : "") + `/r/${token}`;

  return (
    <div className="nox-mv1 nox-mv1-m nox-printpage">
      <PageHead helpBtn eyebrow="RECEIPT LEDGER" title="領収書"
        />
      {printItem && <ReceiptPrintSheet items={[printItem]} storeName={curStore?.name ?? ""} invoiceRegNo={printRegNo} />}
      <Toast msg={msg} />

      {stores.length > 1 && (
        <div className="nox-ctoolbar">
          <select value={storeId} onChange={(e) => { setPage(0); setStoreId(e.target.value); }}
            aria-label="店舗" className="nox-input" style={{ width: "auto" }}>
            {stores.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </div>
      )}

      <section className="nox-panel">
        {rows.length === 0 && <p style={{ fontSize: 13, color: "var(--sub)", margin: 0 }}>発行済みの領収書はありません。</p>}
        {rows.length > 0 && (
          <div className="nox-ptwrap">
            <table className="nox-ptable">
              <thead>
                <tr>
                  <th style={{ width: 96 }}>番号</th>
                  <th style={{ width: 96, textAlign: "right" }}>金額</th>
                  <th>宛名</th>
                  <th style={{ width: 110 }}>取引日</th>
                  {rules0175On() && <th style={{ width: 90 }}>支払</th>}{/* ★追補 2 同乗 R-6 */}
                  <th style={{ width: 110 }}>発行者</th>
                  <th style={{ width: 84 }}>状態</th>
                  <th style={{ width: 300 }}>操作</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} style={r.voided ? { opacity: 0.75 } : undefined}>{/* ★M-139 */}
                    <td data-label="番号"><span style={{ ...t.num, fontWeight: 700 }}>{serialNo(r.serial)}</span></td>
                    <td data-label="金額" style={{ textAlign: "right" }}><span style={t.num}>{yen(r.amount)}</span></td>
                    <td data-label="宛名">
                      {r.recipient ?? <span style={{ color: "var(--v2-muted)" }}>上様</span>}
                      {r.proviso && <small style={{ display: "block", color: "var(--sub)" }}>但し {r.proviso}</small>}
                      {r.voided && r.void_note && <small style={{ display: "block", color: "var(--bad)" }}>取消理由: {r.void_note}</small>}
                    </td>
                    <td data-label="取引日"><span style={t.num}>{r.biz_date}</span></td>
                    {rules0175On() && <td data-label="支払">{r.payment_method ? (PAYMENT_METHOD_LABEL[r.payment_method as "cash" | "card" | "other" | "mixed"] ?? r.payment_method) : "—"}{stampNoticeOf(r.payment_method, r.amount) ? <small style={{ display: "block", color: "var(--champ)" }}>印紙</small> : null}</td>}
                    <td data-label="発行者">{(r.issued_by && userNames.get(r.issued_by)) ?? "—"}</td>
                    <td data-label="状態">
                      <span className={`nox-stpill ${r.voided ? "ng" : "ok"}`}>{r.voided ? "取消済み" : "有効"}</span>
                    </td>
                    <td data-label="操作">
                      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }} data-receipt-ops="1">
                        {isManagerUp && (/* ★食い違い 39: 再発行（元の行の取消と取引日の訂正を含む）は店長以上だけ＝今と同じ人 */
                          <button style={{ ...t.btnGhost, ...t.btnSm }} data-receipt-reissue="1"
                            onClick={() => { setReForm({ name: r.recipient ?? "", note: r.proviso ?? "", bizDate: r.biz_date }); setReErr(null); setReTarget(r); }}>
                            再発行
                          </button>
                        )}
                        {!r.voided && (
                          <>
                            <a style={{ ...t.btnGhost, ...t.btnSm, textDecoration: "none" }} data-receipt-public="1" href={`/r/${r.token}`} target="_blank" rel="noopener noreferrer">
                              公開ページ
                            </a>
                            <button style={{ ...t.btnGhost, ...t.btnSm }} data-receipt-print-row="1" onClick={() => void printRow(r)}>
                              印刷
                            </button>
                            <button style={{ ...t.btnGhost, ...t.btnSm }}
                              onClick={() => { void navigator.clipboard?.writeText(publicUrl(r.token)); setMsg("公開ページの URL をコピーしました"); }}>
                              URL コピー
                            </button>
                            <button style={{ ...t.btnGhost, ...t.btnSm, color: "var(--bad)" }}
                              onClick={() => { setVoidNote(""); setVoidTarget(r); }}>
                              取消
                            </button>
                          </>
                        )}
                      </div>
                    </td>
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
        <p style={{ fontSize: 11, color: "var(--v2-muted)", margin: "10px 0 0", lineHeight: 1.7 }}>
          発行番号は店舗ごとの通し番号（欠番なし・取消も台帳に残ります）。公開ページの掲載期限は発行から90日。
          宛名・但し書き・取引日は「再発行」で直せます（元の番号は取消になり、発行日は再発行した日になります）。
          <span data-receipts-amount-q="1"><HelpQ spot="receipts.amount" /></span>{/* ★字の便 3（相談役 12/15）: 金額を直す時の 1 文は消して［？］（NX-0173） */}
        </p>
      </section>

      {reTarget && (
        <Modal onClose={() => { if (!busy) setReTarget(null); }}>
          <h3 style={{ ...t.cardTitle, margin: "0 0 8px" }}>{serialNo(reTarget.serial)} を再発行</h3>
          <p style={{ fontSize: 12.5, color: "var(--sub)", margin: "0 0 12px", lineHeight: 1.7 }}>
            同じ会計・同じ金額で新しい番号の領収書を発行します。{reTarget.voided ? "" : `${serialNo(reTarget.serial)} は取り消されます（公開ページも無効）。`}宛名・但し書き・取引日は直せます。
          </p>
          <div style={{ display: "grid", gap: 10, marginBottom: 14 }}>
            <div style={{ ...t.fieldLabel }} data-reissue-amount="1">金額（固定） <b className="num" style={{ fontSize: 16, color: "var(--ink)" }}>{yen(reTarget.amount)}</b></div>
            {/* ★食い違い 39（裁定402）: 取引日＝既定は元の行の取引日・今日（JST）より後は選べない。発行日は直せない（再発行した日） */}
            <div style={{ ...t.fieldLabel }} data-reissue-bizdate="1">取引日（元の取引日 <span className="num">{reTarget.biz_date}</span>）
              <div style={{ marginTop: 5 }}>
                <DatePicker value={reForm.bizDate} max={jstToday()} todayYmd={jstToday()} disabled={busy} width="100%" ariaLabel="取引日" testId="reissue-bizdate"
                  onChange={(v) => setReForm((f) => ({ ...f, bizDate: v }))} />
              </div>
              <small style={{ display: "block", marginTop: 4, color: "var(--v2-muted)", lineHeight: 1.6 }}>今日より後の日付は選べません。発行日は再発行した日になります。</small>
            </div>
            <label style={{ ...t.fieldLabel, display: "block" }}>宛名（空欄＝上様）
              <input value={reForm.name} maxLength={100} onChange={(e) => setReForm((f) => ({ ...f, name: e.target.value }))} style={{ ...t.input, width: "100%", display: "block", marginTop: 5 }} />
            </label>
            <label style={{ ...t.fieldLabel, display: "block" }}>但し書き
              <input value={reForm.note} maxLength={100} onChange={(e) => setReForm((f) => ({ ...f, note: e.target.value }))} style={{ ...t.input, width: "100%", display: "block", marginTop: 5 }} />
            </label>
          </div>
          {reErr && <Message kind="error" style={{ margin: "0 0 12px" }}>{reErr}</Message>}
          <div className="nox-actions" style={{ display: "flex", gap: 8 }}>
            <button style={{ ...t.btnGhost, ...t.btnSm }} disabled={busy} onClick={() => setReTarget(null)}>やめる</button>
            <button style={{ ...t.btnGold, fontWeight: 800 }} disabled={busy} onClick={() => void doReissue()}>再発行する</button>
          </div>
        </Modal>
      )}

      {voidTarget && (
        <Modal onClose={() => { if (!busy) setVoidTarget(null); }}>
          <h3 style={{ ...t.cardTitle, margin: "0 0 8px" }}>{serialNo(voidTarget.serial)} を取り消す</h3>
          <p style={{ fontSize: 12, color: "var(--sub)", margin: "0 0 12px", lineHeight: 1.7 }}>
            {yen(voidTarget.amount)}（{voidTarget.recipient ?? "上様"}）を取り消します。
            公開ページは即時無効になります。この操作は元に戻せません（必要なら再発行してください）。
          </p>
          <label style={{ ...t.fieldLabel, display: "block", marginBottom: 14 }}>
            取消理由（任意）
            <input value={voidNote} onChange={(e) => setVoidNote(e.target.value)} maxLength={100}
              placeholder="例: 金額誤り・再発行のため" style={{ ...t.input, width: "100%", display: "block", marginTop: 5 }} />
          </label>
          <div className="nox-actions" style={{ display: "flex", gap: 8 }}>
            <button style={{ ...t.btnGhost, ...t.btnSm }} disabled={busy} onClick={() => setVoidTarget(null)}>やめる</button>
            <button style={{ ...t.btnGold, fontWeight: 800 }} disabled={busy} onClick={() => void doVoid()}>取り消す</button>
          </div>
        </Modal>
      )}
    </div>
  );
}
