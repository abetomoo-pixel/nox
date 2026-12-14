"use client";

// ★裁定302（2026-09-25・302-1／302-3）＋304: 前借り／送り実費の一括発行フォーム＝チェックボックス一覧型（マスタ「控除・送り」のみ。
//   casts 詳細・給与右パネルは 1 人型 advance-okuri-form のまま）。
//   候補＝当日（営業日）の出勤者（attendance 出勤打刻あり）を上・他は下・検索で絞り込み・「出勤者を全員チェック」「全解除」・
//   行ごと金額欄（送り実費はベース額プリフィル）・共通メモ 1 欄・「n 人・合計 ¥m」・「一括発行」1 回 → route → bulk RPC（1 tx・件ごと idem）。
//   フォーム直下に当日（営業日）の発行済み一覧（cast・額・メモ・取消＝既存 adv_cancel／transport_cancel の route）。
//   メッセージは裁定281 の型（Message・同じカード内・×で消す）。余白は 301-4 の段階（4/8/12/16/24）。取消の確認はインライン 2 段（265: prompt 不使用）。
import { Fragment, useCallback, useEffect, useState } from "react";
import MoneyInput from "@/components/ui/money-input"; // ★便 X-11-6: 金額欄の共通部品（数字のみ・3 桁区切り・右に「円」）
import { createClient } from "@/lib/supabase/client";
import SegSelect from "@/components/ui/seg-select";
import { OKURI_MODE_LABEL, okuriModeOf, okuriTiersInEffectOf, okuriTierAmountOf } from "@/lib/nox/shift/okuri-mode"; // ★便 ON-4（0177 残り）・★0236（#64）: 距離区分
import { okuriTiersOn } from "@/lib/nox/rules-0175/flag"; // ★0236（#64）

/** ★便 ON-4（0177 残り・裁定414）: 一括フォームの見出し＝店の送り方式で。なし＝前借りだけ
 *  ★税の束 0270（#135【重大】・裁定458 ⑤）: 日次の店（dailyStore）は前借り（貸付）を出さない＝見出しから前借りを外す（第 2 引数を渡さない呼び出しは今と同じ字） */
export function bulkHeadOf(mode: string | null | undefined, dailyStore = false): string {
  const m = okuriModeOf({ okuri_mode: mode ?? undefined });
  if (dailyStore) return m === "none" ? "一括発行（日払いの店＝前借りなし・送りは「なし」の店）" : m === "actual" ? "送り（タクシー代の立替）の一括記録" : `送り（${OKURI_MODE_LABEL[m]}）の一括記録`;
  return m === "none" ? "前借り（貸付）の一括発行（送りは「なし」の店）" : m === "actual" ? "前借り（貸付）／送り（タクシー代の立替）の一括発行" : `前借り（貸付）／送り（${OKURI_MODE_LABEL[m]}）の一括発行`;
}
import { Message } from "@/components/ui/toast";
import * as t from "@/lib/nox/ui/theme";
import { bizDateOf } from "@/lib/nox/biz-date";
import { ISSUE_DATE_LABEL, ISSUE_LABEL, okuriEnabledOf, carriedBulkNoteOf, ADVANCE_DAILY_STORE_BULK_NOTE, type IssueKind } from "@/lib/nox/payroll/advance-okuri";
import { bulkBodyOf, bulkErrJa, bulkSuccessTextOf, bulkSummaryOf, candidatesOf, checkAttended, issuedRowsOf, uncheckAll, type BulkRow, type IssuedRow } from "@/lib/nox/payroll/issue-bulk";
import { attendedOnOf, loadAttendedDatesByCast } from "@/lib/nox/payroll/attend-days-load"; // ★門 17（夜便 3 決め 4）
import { LOAN_CANCEL_TAX_NOTE } from "@/lib/nox/payroll/loan-ledger"; // ★税の束（#137・決め 3）: 前借りを取り消す確かめの 2 段目に赤の 1 行

export type BulkCast = { id: string; name: string };
type IssuedRaw = { id: string; cast_id: string; amount: number; note: string | null; status: string };

export default function IssueBulkForm({ storeId, casts, okuriMode, okuriBase = 0, bizCutoffHm = "06:00", dailyStore = false }: {
  storeId: string;
  casts: BulkCast[];
  /** 店の送り方式（'actual' のときだけ送り実費を有効化） */
  okuriMode?: string | null;
  /** 送りベース額（送り実費のプリフィル・0＝空） */
  okuriBase?: number;
  /** 営業日切替（stores.settings_json.biz_cutoff_hm・既定 06:00） */
  bizCutoffHm?: string;
  /** ★税の束 0270（#135【重大】・裁定458 ⑤）: 精算方式が日次の店（settings_json.settlement_cycle＝'daily'）＝前借り（貸付）を出さない（送りだけ）。当日一覧の前借りの取消は残す */
  dailyStore?: boolean;
}) {
  const supabase = createClient();
  const bizToday = bizDateOf(new Date().toISOString(), bizCutoffHm);
  const okuriOn = okuriEnabledOf(okuriMode);
  const [kind, setKind] = useState<IssueKind>(dailyStore ? "transport" : "advance"); // ★税の束 0270: 日次の店は送りから
  const [date, setDate] = useState(bizToday);
  const [q, setQ] = useState("");
  const [attended, setAttended] = useState<string[]>([]);
  const [rows, setRows] = useState<BulkRow[]>(() => candidatesOf(casts, []));
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: "success" | "error" | "info"; text: string } | null>(null);
  const [idemKey, setIdemKey] = useState<string>(() => crypto.randomUUID());
  const [issued, setIssued] = useState<IssuedRow[] | null>(null); // null＝未取得（件数を描かない）
  const [issuedErr, setIssuedErr] = useState(false);
  const [cancelArm, setCancelArm] = useState<string | null>(null);
  const [cancelBusy, setCancelBusy] = useState<string | null>(null);
  const prefillOf = useCallback((k: IssueKind) => (k === "transport" ? okuriBase : 0), [okuriBase]);
  // ★0236（#64・重大 R15）: 送りの行の既定＝キャストの送り区分の額（無ければベース額・額 0 の区分は空欄＝記録しない＝Agoora の決め 11/26 22:50）。店の区分とキャストの区分は 0180 の後だけ 2 本読む
  const [tierAmt, setTierAmt] = useState<Record<string, number>>({});
  useEffect(() => {
    if (!okuriTiersOn()) return;
    let alive = true;
    void Promise.all([supabase.from("stores").select("settings_json").eq("id", storeId).maybeSingle(), supabase.from("casts").select("id, okuri_tier").eq("store_id", storeId).not("okuri_tier", "is", null)]).then(([st, cs]) => {
      const tiers = okuriTiersInEffectOf(((st.data ?? null) as { settings_json?: Record<string, unknown> | null } | null)?.settings_json ?? null); /* ★0236 決め d: 定額の店だけ */
      const m: Record<string, number> = {};
      for (const c of (cs.data ?? []) as { id: string; okuri_tier: string | null }[]) { if (tiers.some((x) => x.code === c.okuri_tier)) m[c.id] = okuriTierAmountOf(tiers, c.okuri_tier, 0); }   // 額 0 の区分も 0 で持つ
      if (alive) setTierAmt(m);
    });
    return () => { alive = false; };
  }, [supabase, storeId]);

  // ★302-1: 当日（営業日）の出勤者と発行済み一覧＝1 回の取得（attendance／advances／transport の 3 クエリ並列・他に既存取得なし＝+1）
  const load = useCallback(async () => {
    const [at, ad, tr] = await Promise.all([
      // ★門 17（夜便 3 決め 4）: 出勤者＝484 の出勤した日（給与と同じ関数・予定の無い日の打刻も入る）。前は勤怠の記録だけ
      loadAttendedDatesByCast(supabase, { storeId, month: bizToday.slice(0, 7) }).catch(() => null),
      supabase.from("advances").select("id, cast_id, amount, note, status").eq("store_id", storeId).eq("advanced_on", bizToday).order("created_at"),
      supabase.from("transport").select("id, cast_id, amount, note, status").eq("store_id", storeId).eq("biz_date", bizToday).order("created_at"),
    ]);
    if (!at || ad.error || tr.error) { setIssuedErr(true); return; }
    const ids = attendedOnOf(at, bizToday);
    setAttended(ids);
    setIssuedErr(false);
    setIssued(issuedRowsOf((ad.data ?? []) as IssuedRaw[], (tr.data ?? []) as IssuedRaw[]));
  }, [supabase, storeId, bizToday]);
  useEffect(() => { void load(); }, [load]);
  // 候補の並び（出勤者が上）とプリフィルは attended／kind が決まるたびに組み直す（チェックと金額はリセット＝発行の取り違え防止）
  useEffect(() => { setRows(candidatesOf(casts, attended, prefillOf(kind)).map((r) => (kind === "transport" && okuriBase > 0 && tierAmt[r.castId] !== undefined ? { ...r, amount: tierAmt[r.castId] > 0 ? String(tierAmt[r.castId]) : "" } : r))); }, [casts, attended, kind, prefillOf, okuriBase, tierAmt]); // ★0236（#64）: 区分のあるキャストは区分の額

  const label = ISSUE_LABEL[kind];
  const disabled = kind === "transport" && !okuriOn;
  const summary = bulkSummaryOf(rows);
  const nq = q.trim().toLowerCase();
  const shown = nq ? rows.filter((r) => r.name.toLowerCase().includes(nq)) : rows;
  const nameOf = (castId: string) => casts.find((c) => c.id === castId)?.name ?? "(不明)";
  const setRow = (castId: string, patch: Partial<BulkRow>) => setRows((rs) => rs.map((r) => (r.castId === castId ? { ...r, ...patch } : r)));

  async function submit() {
    if (busy || disabled) return;
    setMsg(null);
    const b = bulkBodyOf({ kind, storeId, date, note, rows, idemKey });
    if (!b.ok) { setMsg({ kind: "error", text: b.err }); return; }
    setBusy(true);
    try {
      const res = await fetch(b.endpoint, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b.body) });
      const j = (await res.json().catch(() => ({}))) as { ids?: string[]; error?: string };
      if (!res.ok) { setMsg({ kind: "error", text: bulkErrJa(res.status, j.error) }); return; } // 失敗時は同じ idemKey で再送＝冪等
      // ★裁定312（便 AB-8）: 前借りの一括発行も、発行後に advances を再読して繰り下げ先を添える
      let carried = "";
      if (kind === "advance" && j.ids?.length) {
        const { data: adv } = await supabase.from("advances").select("deduct_period").in("id", j.ids);
        carried = carriedBulkNoteOf(date, ((adv ?? []) as { deduct_period: string | null }[]).map((a) => a.deduct_period));
      } else if (kind === "transport" && j.ids?.length) { // ★0239（裁定511-8a）: 送りの一括も控除先の月を読む
        const { data: tr } = await supabase.from("transport").select("deduct_period").in("id", j.ids);
        carried = carriedBulkNoteOf(date, ((tr ?? []) as { deduct_period: string | null }[]).map((a) => a.deduct_period));
      }
      setMsg({ kind: "success", text: bulkSuccessTextOf(kind, b.body.items.length, summary.total, date) + (carried ? `・${carried}` : "") });
      setIdemKey(crypto.randomUUID());
      setRows((rs) => uncheckAll(rs));
      setNote("");
      await load();
    } catch (e) {
      setMsg({ kind: "error", text: `通信エラー: ${(e as Error).message}` });
    } finally { setBusy(false); }
  }

  async function cancelIssued(row: IssuedRow) {
    if (cancelBusy) return;
    setCancelBusy(row.id);
    setMsg(null);
    try {
      const endpoint = row.kind === "advance" ? "/api/advance/cancel" : "/api/transport/cancel";
      const body = row.kind === "advance" ? { advanceId: row.id } : { transportId: row.id };
      const res = await fetch(endpoint, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      const j = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) { setMsg({ kind: "error", text: bulkErrJa(res.status, j.error) }); return; }
      setMsg({ kind: "info", text: `${nameOf(row.castId)} の${ISSUE_LABEL[row.kind]} ¥${row.amount.toLocaleString("en-US")} を取り消しました` });
      setCancelArm(null);
      await load();
    } catch (e) {
      setMsg({ kind: "error", text: `通信エラー: ${(e as Error).message}` });
    } finally { setCancelBusy(null); }
  }

  const lbl: React.CSSProperties = { fontSize: 12, color: "var(--sub)", marginBottom: 6 };
  const inp: React.CSSProperties = { ...t.input, width: "100%", padding: "8px 10px", fontSize: 13 };
  const smallBtn: React.CSSProperties = { ...t.btnGhost, ...t.btnSm };

  return (
    <section className="nox-cardtop" style={{ ...t.card, marginBottom: 0, paddingBottom: 16 }}>
      {/* ★301-4: 見出し→12→ブロック（ラベル→6→入力）→16→…→注記 8→カード下端 16 */}
      <h3 style={{ fontSize: 13.5, fontWeight: 800, color: "var(--champ)", margin: "0 0 12px" }} data-bulk-head={okuriMode ?? "actual"}>{bulkHeadOf(okuriMode, dailyStore)}</h3>{/* ★便 ON-4（0177 残り・裁定414）: 見出しは店の送り方式で（実費立替／定額徴収／店負担／なし） */}
      <div style={{ display: "flex", gap: 16, flexWrap: "wrap", marginBottom: 16 }}>
        <div>
          <div style={lbl}>種別</div>
          <SegSelect value={kind} onChange={(v) => setKind(v as IssueKind)} options={dailyStore ? [["transport", "送り"]] : [["advance", "前借り（貸付）"], ["transport", "送り"]]} ariaLabel="発行の種別" />{/* ★税の束 0270（#135【重大】）: 日次の店は送りだけ */}
        </div>
        <label style={{ fontSize: 12, color: "var(--sub)", minWidth: 160 }}><span style={{ display: "block", marginBottom: 6 }}>{ISSUE_DATE_LABEL[kind]}</span>
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} disabled={disabled} style={inp} />
        </label>
        <label style={{ fontSize: 12, color: "var(--sub)", flex: "1 1 180px" }}><span style={{ display: "block", marginBottom: 6 }}>検索</span>
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="キャスト名で絞り込み" style={inp} />
        </label>
      </div>
      {dailyStore && <p style={{ fontSize: 12, color: "var(--sub)", margin: "0 0 16px" }} data-advance-daily-hidden="bulk">{ADVANCE_DAILY_STORE_BULK_NOTE}</p>}{/* ★税の束 0270（#135【重大】・裁定458 ⑤）: 1 人の窓（advance-okuri-form）と同じ扱い */}
      {disabled && <p style={{ fontSize: 12, color: "var(--sub)", margin: "0 0 16px" }}>※送り方式が「なし」の店では送りを記録できません（控除・送りで切替）。</p>}
      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginBottom: 12 }}>
        <button type="button" style={smallBtn} onClick={() => setRows((rs) => checkAttended(rs))} disabled={disabled}>出勤者を全員チェック</button>
        <button type="button" style={smallBtn} onClick={() => setRows((rs) => uncheckAll(rs))} disabled={disabled}>全解除</button>
        <span style={{ fontSize: 12, color: "var(--sub)" }}>出勤者 {attended.length} 人（{bizToday} の出勤打刻あり）が上に並びます</span>
      </div>
      <div className="nox-bulk-list" style={{ display: "grid", gap: 8, marginBottom: 16 }}>
        {shown.length === 0 && <p style={{ fontSize: 12, color: "var(--sub)", margin: 0 }}>（対象なし）</p>}
        {shown.map((r) => (
          <label key={r.castId} className="nox-bulk-row" style={{ display: "grid", gridTemplateColumns: "auto 1fr 140px", gap: 8, alignItems: "center", opacity: disabled ? 0.6 : 1 }}>
            <input type="checkbox" checked={r.checked} onChange={(e) => setRow(r.castId, { checked: e.target.checked })} disabled={disabled} aria-label={`${r.name} を選択`} />
            <span style={{ fontSize: 13 }}>
              {r.name}
              {r.attended && <span style={{ marginLeft: 8, fontSize: 10.5, fontWeight: 800, borderRadius: 999, padding: "2px 8px", border: "1px solid var(--line2)", color: "var(--champ)" }}>出勤</span>}
            </span>
            <MoneyInput value={r.amount} placeholder="金額" ariaLabel={`${r.name} の金額`}
              onChange={(v) => setRow(r.castId, { amount: v })} disabled={disabled} style={inp} />
          </label>
        ))}
      </div>
      <label style={{ fontSize: 12, color: "var(--sub)", display: "block", marginBottom: 16 }}><span style={{ display: "block", marginBottom: 6 }}>メモ（全員共通）</span>
        <input type="text" value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} disabled={disabled} style={inp} />
      </label>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
        <span className="num" style={{ fontSize: 13, fontWeight: 800 }}>{summary.label}</span>
        <button type="button" className="nox-btn" onClick={() => void submit()} disabled={busy || disabled || summary.n === 0}>{busy ? "発行中…" : `${label}を一括発行`}</button>{/* 実行＝青塗り（裁定242） */}
      </div>
      <p style={{ fontSize: 12, color: "var(--sub)", margin: "8px 0 0" }}>
        {kind === "advance" ? "給与から天引きされます（手取り不足時は翌月へ繰越）。1 回の発行は 1 まとまり＝1 人でも拒否されると全員分が発行されません。" : "乗車日の月の給与で精算（繰越なし）。確定済みの月の日付で記録した分は、次の確定していない月の給与で精算します。金額は送りの基本額をあらかじめ入れています（行ごとに変更可）。"}
      </p>
      {msg && <Message kind={msg.kind} onDismiss={() => setMsg(null)}>{msg.text}</Message>}

      {/* ★302-3: 当日（営業日）の発行済み一覧＝cast・額・メモ・取消（既存 route） */}
      <h3 style={{ fontSize: 13.5, fontWeight: 800, color: "var(--champ)", margin: "24px 0 12px" }}>本日（{bizToday}）の発行済み</h3>
      {issuedErr && <p style={{ fontSize: 12, color: "var(--sub)", margin: 0 }}>取得できませんでした</p>}
      {!issuedErr && issued === null && <p style={{ fontSize: 12, color: "var(--sub)", margin: 0 }}>—</p>}
      {issued !== null && !issuedErr && issued.length === 0 && <p style={{ fontSize: 12, color: "var(--sub)", margin: 0 }}>本日の発行はありません</p>}
      {issued !== null && !issuedErr && issued.length > 0 && (
        <div style={{ display: "grid", gap: 8 }}>
          {issued.map((r) => (<Fragment key={`${r.kind}-${r.id}`}>
            <div className="nox-bulk-issued" style={{ display: "grid", gridTemplateColumns: "72px 1fr auto auto", gap: 8, alignItems: "center", fontSize: 13, opacity: r.status === "cancelled" ? 0.6 : 1 }}>
              <span style={{ fontSize: 11, fontWeight: 800, color: "var(--sub)" }}>{ISSUE_LABEL[r.kind]}</span>
              <span>{nameOf(r.castId)}{r.note && <span style={{ marginLeft: 8, fontSize: 12, color: "var(--sub)" }}>{r.note}</span>}</span>
              <span className="num">¥{r.amount.toLocaleString("en-US")}</span>
              {r.status === "cancelled" ? (
                <span style={{ fontSize: 12, color: "var(--sub)" }}>取消済</span>
              ) : cancelArm === r.id ? (
                <span style={{ display: "flex", gap: 8 }}>
                  <button type="button" style={{ ...smallBtn, color: "var(--bad)", borderColor: "var(--bad)" }} onClick={() => void cancelIssued(r)} disabled={cancelBusy === r.id}>{cancelBusy === r.id ? "取消中…" : "取り消す"}</button>
                  <button type="button" style={smallBtn} onClick={() => setCancelArm(null)}>やめる</button>
                </span>
              ) : (
                <button type="button" style={smallBtn} onClick={() => setCancelArm(r.id)}>取消</button>
              )}
            </div>
            {cancelArm === r.id && r.kind === "advance" && r.status !== "cancelled" && <p style={{ fontSize: 12, color: "var(--bad)", margin: 0 }} data-loan-cancel-tax-note={r.id}>{LOAN_CANCEL_TAX_NOTE}</p>}{/* ★税の束（#137・決め 3）: 取消の確かめの 2 段目＝文だけ（取消は止めない） */}
          </Fragment>))}
        </div>
      )}
    </section>
  );
}
