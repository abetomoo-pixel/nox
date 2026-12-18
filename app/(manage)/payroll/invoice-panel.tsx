"use client";

// F2d インボイス・支払調書セクション（モック忠実・owner/manager）。cast 別に 源泉(確定凍結値)・
// 区分(報酬/給与=mode)・インボイス(登録/免税=invoice)・登録番号(reg_no) を表示/編集。編集は
// set_cast_tax_profile（既存 RPC・manager+）。支払調書CSV は owner のみ（route が最狭防御）。
// マイナンバー未取得は route が真偽のみ返す（値は client に出さない）。★源泉計算には一切触れない。
import { useState } from "react";
import { TAX_REPORT_NOTE_BASIS } from "@/lib/nox/payroll/tax-report"; // ★裁定482
import SegSelect from "@/components/ui/seg-select";
import { createClient } from "@/lib/supabase/client";
import * as t from "@/lib/nox/ui/theme";

import Toast from "@/components/ui/toast"; // ★裁定281（便 U）: メッセージ表示の共通部品
import { errJa } from "@/lib/nox/errors"; // ★裁定467（M-126）: 利用者向けの文言は辞書 1 本
import LegalNotice from "@/components/nox/legal-notice"; // ★W（相談役 12/18 16:07）: 注意書きの 1 行（いつも出す）
type Row = {
  castId: string; castName: string;
  mode: string | null; invoice: string | null; regNo: string | null;
  // mig0073: 登録の効力期間・通知受領日（date 'YYYY-MM-DD'・null=未入力）
  regValidFrom: string | null; regValidTo: string | null; regNotifiedOn: string | null;
  withholding: number | null; gross: number | null; hasMynumber: boolean;
};

const REG_RE = /^T\d{13}$/;

export default function InvoicePanel({ storeId, period, isOwner }: { storeId: string; period: string; isOwner: boolean }) {
  const supabase = createClient();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [finalized, setFinalized] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [year, setYear] = useState(period.slice(0, 4));

  async function load() {
    setBusy(true); setMsg("");
    try {
      const res = await fetch("/api/payroll/tax-overview", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ storeId, period }),
      });
      const j = await res.json();
      if (!res.ok) { setMsg(`エラー(${res.status}): ${j.error ?? ""}`); return; }
      setRows(j.rows as Row[]);
      setFinalized(!!j.finalized);
    } catch (e) { setMsg(`通信エラー: ${(e as Error).message}`); }
    finally { setBusy(false); }
  }

  // 区分/インボイス/登録番号の保存（規約: 全フィールド明示送信。mode 未登録は既定 委託）。
  async function saveTax(r: Row, patch: {
    mode?: string; invoice?: string | null; regNo?: string | null;
    regValidFrom?: string | null; regValidTo?: string | null; regNotifiedOn?: string | null;
  }) {
    const mode = patch.mode ?? r.mode ?? "委託";
    const invoice = patch.invoice !== undefined ? patch.invoice : r.invoice;
    const regNo = patch.regNo !== undefined ? patch.regNo : r.regNo;
    // mig0073: 3日付も「未指定なら現在値を再送」＝全フィールド明示送信（RPC は upsert で excluded を代入するため）
    const regValidFrom = patch.regValidFrom !== undefined ? patch.regValidFrom : r.regValidFrom;
    const regValidTo = patch.regValidTo !== undefined ? patch.regValidTo : r.regValidTo;
    const regNotifiedOn = patch.regNotifiedOn !== undefined ? patch.regNotifiedOn : r.regNotifiedOn;
    if (regNo && !REG_RE.test(regNo)) { setMsg(`登録番号は「T」+13桁で入力してください（${r.castName}）`); return; }
    // RPC 側 'bad reg period' の手前で止める（メッセージを日本語で返すため）
    if (regValidFrom && regValidTo && regValidFrom > regValidTo) {
      setMsg(`失効日は登録の効力発生日以降にしてください（${r.castName}）`); return;
    }
    setBusy(true); setMsg("");
    const { error } = await supabase.rpc("set_cast_tax_profile", {
      p_cast_id: r.castId, p_mode: mode, p_invoice: invoice, p_reg_no: regNo || null,
      p_reg_valid_from: regValidFrom || null, p_reg_valid_to: regValidTo || null, p_reg_notified_on: regNotifiedOn || null,
    });
    if (error) setMsg(`${r.castName} の更新に失敗: ${errJa(error.message)}`);
    else await load();
    setBusy(false);
  }

  async function downloadCsv(onlyTargets = false) { // ★裁定482: 全員分／提出対象（年 50 万円超）だけ
    if (!/^\d{4}$/.test(year)) { setMsg("暦年は西暦4桁で入力してください"); return; }
    setBusy(true); setMsg("");
    try {
      const res = await fetch("/api/payroll/tax-report-csv", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ storeId, year, onlyTargets }),
      });
      if (!res.ok) { const j = await res.json(); setMsg(`CSVエラー(${res.status}): ${j.error ?? ""}`); return; }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url; a.download = `tax-report-${year}${onlyTargets ? "-targets" : ""}.csv`;
      document.body.appendChild(a); a.click(); a.remove();
      URL.revokeObjectURL(url);
      setMsg(`${year}年の支払調書作成用データを出力しました${onlyTargets ? "（提出対象＝年 50 万円超だけ）" : ""}`);
    } catch (e) { setMsg(`通信エラー: ${(e as Error).message}`); }
    finally { setBusy(false); }
  }

  const registered = rows?.filter((r) => r.invoice === "課税").length ?? 0;
  const exempt = rows?.filter((r) => r.invoice === "免税").length ?? 0;
  const noMynumber = rows?.filter((r) => r.mode === "委託" && !r.hasMynumber) ?? [];

  return (
    <section className="nox-cardtop" style={{ ...t.card, marginTop: 18 }}>
      <div className="nox-taxhead" style={{ display: "flex", alignItems: "center", gap: 10 }}>{/* ★便 PR-1 R-5 ①: 390px＝「再読込」を中央・幅 100% */}
        {/* E5b: t.cardTitle の再発明（800/champ）を本定数へ。パネル最上位見出しの 15px と margin はローカル上書き＝算出値は不変 */}
        <h2 style={{ ...t.cardTitle, fontSize: 15, margin: 0 }}>インボイス・支払調書</h2>
        <button onClick={() => void load()} disabled={busy} style={{ ...t.btnGhost, ...t.btnSm, marginLeft: "auto" }}>
          {rows ? "再読込" : "表示する"}
        </button>
      </div>
      <p style={{ ...t.sub, margin: "4px 0 0" }}>
        報酬（個人事業主）は支払調書・源泉徴収（10.21%）の対象。免税事業者への報酬は仕入税額控除に制限（経過措置あり）。区分・登録状況をご確認ください。
      </p>
      {msg && <Toast msg={msg} style={{ margin: "6px 0 0" }} />}

      {rows && (
        <>
          <p style={{ fontSize: 12, color: "var(--sub)", margin: "8px 0 4px" }}>
            適格請求書 登録 <b style={{ color: "var(--champ)" }}>{registered}</b> 名 ／ 免税事業者 <b style={{ color: "var(--champ)" }}>{exempt}</b> 名
            {!finalized && <span style={{ marginLeft: 8, color: "var(--sub)" }}>※源泉は当該期間の給与確定後に表示されます。</span>}
          </p>
          {/* ★本システムはマイナンバーを保管しない（入力欄を持たず CSV にも出さない＝機微を列に出さない方針）。
              システムが管理しないものを「未取得」と警告し続けるのは画面と実態の食い違いになるため、
              警告（t.alert）ではなく通常の注記トーンで「書面等で別途管理」を案内する。
              名前の列挙は残す＝誰の分を書面で揃えるべきかは実務上有用な情報。 */}
          {noMynumber.length > 0 && (
            <p style={{ fontSize: 12, color: "var(--sub)", margin: "4px 0 0", lineHeight: 1.7 }}>
              支払調書の提出にはマイナンバーが必要です。マイナンバーは マスタ › スタッフ・システム › 権限・情報管理 ›「機密情報」で登録すると暗号化して保管し、支払調書 CSV に全桁で出します。登録しない人の分は書面等で別途ご管理ください
              （対象: {noMynumber.map((r) => r.castName).join("、")}）。
            </p>
          )}
          <LegalNotice k="d" />
          <div className="nox-tablewrap plain nox-invwrap">{/* ★便 PR-1 R-5 ②: 1,024px 以上は表（横スクロールは器の中・本体は動かない）・390px はカード型（.nox-invtable） */}
            <table className="nox-invtable" style={{ borderCollapse: "collapse", width: "100%", fontSize: 12.5 }}>
              <thead>
                <tr>
                  <th style={t.th}>キャスト</th>
                  <th style={{ ...t.th, textAlign: "right" }}>源泉</th>
                  <th style={t.th}>区分</th>
                  <th style={t.th}>インボイス</th>
                  <th style={t.th}>登録番号</th>
                  <th style={t.th}>登録の効力発生日</th>
                  <th style={t.th}>失効日</th>
                  <th style={t.th}>登録通知受領日</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.castId} data-inv-row={r.castId}>
                    <td style={t.td} data-label="キャスト" className="inv-name">{r.castName}</td>
                    <td style={{ ...t.td, ...t.num, textAlign: "right" }} data-label="源泉">{r.withholding != null ? `¥${r.withholding.toLocaleString()}` : "—"}</td>
                    <td style={t.td} data-label="区分">
                      {/* ★未登録は「未設定」を選択状態にする（invoice セレクトと同じ形）。
                          value={r.mode ?? "委託"} だと未登録でも「報酬」が選択済みに見え、
                          そのまま「報酬」を選んでも値が変わらず change が発火せず保存されない
                          （＝画面は報酬なのに blocker は税区分未登録、という食い違いの原因）。 */}
                      <SegSelect value={r.mode ?? ""} onChange={(v) => { if (!v) return; void saveTax(r, { mode: v }); }}
            options={[["", "未設定"], ["委託", "報酬"], ["雇用", "給与"]] as const} disabled={busy} />
                    </td>
                    <td style={t.td} data-label="インボイス" className="inv-seg">
                      {r.mode !== "雇用" ? (
                        <SegSelect value={r.invoice ?? ""} onChange={(v) => void saveTax(r, { invoice: v || null })}
            options={[["", "—"], ["課税", "登録"], ["免税", "免税"]] as const} disabled={busy} />
                      ) : <span style={t.sub}>—</span>}
                    </td>
                    <td style={t.td} data-label="登録番号" className={r.invoice === "課税" ? "inv-opt" : "inv-opt inv-empty"}>
                      {r.invoice === "課税" ? (
                        <RegNoInput initial={r.regNo ?? ""} disabled={busy} onSave={(v) => void saveTax(r, { regNo: v })} />
                      ) : <span style={t.sub}>—</span>}
                    </td>
                    {/* mig0073: 登録の効力期間・通知受領日（登録＝課税のときだけ意味を持つ＝登録番号と同じ出し分け） */}
                    <td style={t.td} data-label="登録の効力発生日" className={r.invoice === "課税" ? "inv-opt" : "inv-opt inv-empty"}>
                      {r.invoice === "課税" ? (
                        <input type="date" value={r.regValidFrom ?? ""} disabled={busy}
                          onChange={(e) => void saveTax(r, { regValidFrom: e.target.value || null })}
                          style={{ ...t.input, width: "auto", padding: "4px 8px", fontSize: 12 }} />
                      ) : <span style={t.sub}>—</span>}
                    </td>
                    <td style={t.td} data-label="失効日" className={r.invoice === "課税" ? "inv-opt" : "inv-opt inv-empty"}>
                      {r.invoice === "課税" ? (
                        <input type="date" value={r.regValidTo ?? ""} disabled={busy}
                          onChange={(e) => void saveTax(r, { regValidTo: e.target.value || null })}
                          style={{ ...t.input, width: "auto", padding: "4px 8px", fontSize: 12 }} />
                      ) : <span style={t.sub}>—</span>}
                    </td>
                    <td style={t.td} data-label="登録通知受領日" className={r.invoice === "課税" ? "inv-opt" : "inv-opt inv-empty"}>
                      {r.invoice === "課税" ? (
                        <input type="date" value={r.regNotifiedOn ?? ""} disabled={busy}
                          onChange={(e) => void saveTax(r, { regNotifiedOn: e.target.value || null })}
                          style={{ ...t.input, width: "auto", padding: "4px 8px", fontSize: 12 }} />
                      ) : <span style={t.sub}>—</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {isOwner && (
            <div className="nox-taxcard nox-taxcsv" style={{ display: "flex", gap: 8, alignItems: "flex-end", marginTop: 12, flexWrap: "wrap" }}>{/* ★便 PR-1 R-5 ①: 390px＝支払調書CSV を中央・幅 100% */}
              <label style={{ fontSize: 12, color: "var(--sub)" }}>支払調書 暦年<br />
                <input value={year} onChange={(e) => setYear(e.target.value)} style={{ ...t.input, width: 80, padding: "8px 10px", fontSize: 13 }} maxLength={4} />
              </label>
              <button onClick={() => void downloadCsv()} disabled={busy} style={{ ...t.btnGold, ...t.btnSm }}>支払調書CSVを出力</button>
              <button onClick={() => void downloadCsv(true)} disabled={busy} style={{ ...t.btnGhost, ...t.btnSm }} data-tax-only-targets="1">提出対象（年 50 万円超）だけ</button>{/* ★裁定482 */}
              <span style={{ fontSize: 11, color: "var(--sub)" }}>※法定様式ではありません（様式は税理士にご確認ください）。owner のみ出力可。</span>
              <span style={{ fontSize: 11, color: "var(--sub)", flexBasis: "100%" }} data-tax-basis="1">{TAX_REPORT_NOTE_BASIS}。源泉徴収税額には日払い（日次精算）で引いた分も含みます。「提出対象」は年の支払金額が 50 万円を超える人です。</span>{/* ★裁定482 */}
            </div>
          )}
        </>
      )}
    </section>
  );
}

function RegNoInput({ initial, disabled, onSave }: { initial: string; disabled: boolean; onSave: (v: string) => void }) {
  const [v, setV] = useState(initial);
  return (
    <div style={{ display: "flex", gap: 4, alignItems: "center" }}>
      <input value={v} onChange={(e) => setV(e.target.value)} disabled={disabled} placeholder="T+13桁"
        style={{ ...t.input, width: 130, padding: "4px 8px", fontSize: 12 }} maxLength={14} />
      <button onClick={() => onSave(v.trim())} disabled={disabled} style={{ ...t.btnGhost, ...t.btnSm, padding: "2px 8px" }}>保存</button>
    </div>
  );
}
