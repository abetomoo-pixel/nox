"use client";
// ★過去の伝票を見る（相談役 12/3 13:44・Agoora の承認・束 N1 の次）: 会計済み（と取消済み）の伝票の中身の窓＝明細・入金・指名・領収書。
//   読むだけ（書込は無い＝領収書を出すのは register-board の reopenReceipt・再発行は領収書の台帳）。mig なし・今の RLS のまま：
//   check_lines・payments・check_nominations＝0201e3（オーナー全店・店長自店・レジの許可のあるスタッフ自店）／receipt_issues＝0099:57-61（オーナー・自店の店長だけ＝店長未満は読まない）。
//   キャストのレジにはこの窓を出さない（一覧ごと castLevel === null の時だけ）。
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import * as t from "@/lib/nox/ui/theme";
import Modal from "@/components/ui/modal";
import Loading from "@/components/ui/loading";
import { Message } from "@/components/ui/toast";
import { receiptSerialNo } from "@/lib/nox/register/closed-void";
import { PAST_RECEIPT_STAFF_NOTE, PAST_TOTAL_NOTE, nomKindJa, pastLinesByGroupOf, pastPaidSumOf, pastStatusJa, payMethodJa, type PastLine, type PastPayment, type PastRow } from "@/lib/nox/register/past-checks";

type Nom = { cast_id: string; ratio_weight: number; nom_kind: string | null; is_dohan: boolean; created_at: string | null; ended_at: string | null };
type Rcpt = { id: string; serial: number; amount: number; recipient: string | null; proviso: string | null; voided: boolean; biz_date: string; token: string };
const yen = (n: number) => "¥" + n.toLocaleString();
const hm = (iso: string | null) => (iso ? new Date(iso).toLocaleTimeString("ja-JP", { timeZone: "Asia/Tokyo", hour: "2-digit", minute: "2-digit" }) : "—");
const sec = { fontSize: 12, fontWeight: 800, color: "var(--champ)", margin: "12px 0 4px" } as const;
const rowSt = { display: "flex", gap: 8, alignItems: "baseline", fontSize: 13, padding: "3px 0", borderBottom: "1px solid var(--line)" } as const;

export default function PastCheckDetail({ row, dayLabel, seatName, castName, isManagerUp, onClose, onReceipt }: {
  row: PastRow; dayLabel: string; seatName: string; castName: (id: string | null) => string; isManagerUp: boolean;
  onClose: () => void; onReceipt: (() => void) | null; // null＝領収書を出せない（取消済み・発行済みが合計に達した）
}) {
  const supabase = createClient();
  const [lines, setLines] = useState<PastLine[] | null>(null);
  const [pays, setPays] = useState<PastPayment[]>([]);
  const [noms, setNoms] = useState<Nom[]>([]);
  const [rcpts, setRcpts] = useState<Rcpt[] | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    void (async () => {
      const [ls, ps, ns, rs] = await Promise.all([
        supabase.from("check_lines").select("id, kind, pay_group, name_snapshot, unit_price_snapshot, qty, line_total, cast_id, customer_id").eq("check_id", row.id).order("sort_order").order("created_at"),
        supabase.from("payments").select("pay_group, method, amount, tendered, method_detail, paid_at").eq("check_id", row.id).order("paid_at"),
        supabase.from("check_nominations").select("cast_id, ratio_weight, nom_kind, is_dohan, created_at, ended_at").eq("check_id", row.id).order("position"),
        isManagerUp ? supabase.from("receipt_issues").select("id, serial, amount, recipient, proviso, voided, biz_date, token").eq("check_id", row.id).order("serial") : Promise.resolve({ data: null, error: null }),
      ]);
      if (!live) return;
      const e = ls.error ?? ps.error ?? ns.error ?? rs.error;
      if (e) { setErr("伝票の中身を読めませんでした。もう一度開いてください。"); setLines([]); return; }
      setLines((ls.data ?? []) as PastLine[]); setPays((ps.data ?? []) as PastPayment[]); setNoms((ns.data ?? []) as Nom[]); setRcpts((rs.data ?? null) as Rcpt[] | null);
    })();
    return () => { live = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [row.id, isManagerUp]);

  const custName = (id: string | null | undefined) => (id ? row.custs.find((c) => c.id === id)?.name ?? null : null);
  const groups = pastLinesByGroupOf(lines ?? []);
  const multi = groups.length > 1;
  const isVoid = row.status === "void";

  return (
    <Modal onClose={onClose} maxWidth={560} scroll>
      <div data-past-check={row.id}>
        <h3 style={{ ...t.cardTitle, margin: "0 0 4px" }}>{seatName}・{dayLabel}</h3>
        <p style={{ fontSize: 12.5, color: "var(--sub)", margin: "0 0 6px" }}>
          <span className="num">{hm(row.started_at)}〜{hm(row.closed_at)}</span>{row.people ? `・${row.people}名` : ""}・
          <b style={{ color: isVoid ? "var(--bad)" : "var(--ok)" }} data-past-status={row.status}>{pastStatusJa(row.status)}</b>
        </p>
        {isVoid && <Message kind="error" style={{ margin: "0 0 6px" }}>{`この伝票は ${row.voided_at ? new Date(row.voided_at).toLocaleString("ja-JP", { timeZone: "Asia/Tokyo", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" }) : ""} に取り消されています（売上・入金・キャストのバックに入りません）。理由：${row.void_reason ?? "—"}`}</Message>}
        {row.custs.length > 0 && <p style={{ fontSize: 13, margin: "0 0 4px" }}>お客様：{row.custs.map((c) => c.name ?? "（名前は顧客の権限のある人だけ）").join("・")}</p>}
        {err && <Message kind="error">{err}</Message>}
        {lines === null ? <Loading /> : (
          <>
            <div style={sec}>指名・着席</div>
            {noms.length === 0 ? <p style={{ fontSize: 12, color: "var(--sub)", margin: 0 }}>指名・着席の記録はありません。</p>
              : noms.map((n) => (
                <div key={n.cast_id} style={rowSt} data-past-nom={n.cast_id}>
                  <b style={{ minWidth: 80 }}>{castName(n.cast_id)}</b>
                  <span>{nomKindJa(n.nom_kind, n.is_dohan)}</span>
                  <span style={{ color: "var(--sub)", fontSize: 12 }}>分配 {n.ratio_weight}</span>
                  <span style={{ flex: 1 }} />
                  <span className="num" style={{ color: "var(--sub)", fontSize: 12 }}>{hm(n.created_at)}〜{n.ended_at ? hm(n.ended_at) : ""}</span>
                </div>
              ))}
            <div style={sec}>明細</div>
            {groups.length === 0 ? <p style={{ fontSize: 12, color: "var(--sub)", margin: 0 }}>明細はありません。</p>
              : groups.map((g) => (
                <div key={g.group} data-past-group={g.group}>
                  {multi && <div style={{ fontSize: 12, fontWeight: 700, margin: "6px 0 2px" }}>会計 {g.group}</div>}
                  {g.lines.map((l) => (
                    <div key={l.id} style={rowSt}>
                      <span style={{ flex: "1 1 auto", minWidth: 0, overflowWrap: "anywhere" }}>{l.name_snapshot}
                        {(l.cast_id || custName(l.customer_id)) && <small style={{ display: "block", color: "var(--sub)" }}>{[l.cast_id ? castName(l.cast_id) : null, custName(l.customer_id) ? `注文 ${custName(l.customer_id)}` : null].filter(Boolean).join("・")}</small>}
                      </span>
                      <span className="num" style={{ color: "var(--sub)", whiteSpace: "nowrap" }}>{yen(l.unit_price_snapshot)}×{l.qty}</span>
                      <span className="num" style={{ fontWeight: 700, whiteSpace: "nowrap", minWidth: 72, textAlign: "right" }}>{yen(l.line_total)}</span>
                    </div>
                  ))}
                  <div style={{ ...rowSt, borderBottom: "none", color: "var(--sub)", fontSize: 12 }}><span style={{ flex: 1 }}>明細の計{multi ? `（会計 ${g.group}）` : ""}</span><span className="num">{yen(g.sum)}</span></div>
                </div>
              ))}
            <div style={{ ...rowSt, fontSize: 14, borderBottom: "none" }}><b style={{ flex: 1 }}>伝票の合計</b><b className="num" data-past-total="1">{yen(row.total)}</b></div>
            <p style={{ fontSize: 11, color: "var(--sub)", margin: "0 0 4px", lineHeight: 1.6 }}>{PAST_TOTAL_NOTE}</p>
            <div style={sec}>入金</div>
            {pays.length === 0 ? <p style={{ fontSize: 12, color: "var(--sub)", margin: 0 }}>入金の記録はありません。</p>
              : (
                <>
                  {pays.map((p, i) => (
                    <div key={i} style={rowSt} data-past-pay={i}>
                      <span className="num" style={{ color: "var(--sub)", fontSize: 12 }}>{hm(p.paid_at)}</span>
                      {multi && <span style={{ fontSize: 12 }}>会計 {p.pay_group}</span>}
                      <span>{payMethodJa(p.method, p.method_detail)}</span>
                      <span style={{ flex: 1 }} />
                      {p.tendered != null && p.tendered > p.amount && <span className="num" style={{ color: "var(--sub)", fontSize: 12 }}>預り {yen(p.tendered)}・釣 {yen(p.tendered - p.amount)}</span>}
                      <span className="num" style={{ fontWeight: 700 }}>{yen(p.amount)}</span>
                    </div>
                  ))}
                  <div style={{ ...rowSt, borderBottom: "none", color: "var(--sub)", fontSize: 12 }}><span style={{ flex: 1 }}>入金の計</span><span className="num">{yen(pastPaidSumOf(pays))}</span></div>
                </>
              )}
            <div style={sec}>領収書</div>
            {!isManagerUp ? <p style={{ fontSize: 12, color: "var(--sub)", margin: 0 }} data-past-rcpt-staff="1">{PAST_RECEIPT_STAFF_NOTE}</p>
              : (rcpts ?? []).length === 0 ? <p style={{ fontSize: 12, color: "var(--sub)", margin: 0 }}>発行した領収書はありません。</p>
              : (rcpts ?? []).map((r) => (
                <div key={r.id} style={rowSt} data-past-rcpt={r.serial}>
                  <span className="num" style={{ fontWeight: 700, whiteSpace: "nowrap" }}>{receiptSerialNo(r.serial)}</span>
                  <span style={{ flex: "1 1 auto", minWidth: 0, overflowWrap: "anywhere", fontSize: 12 }}>{r.recipient || "（宛名なし）"}{r.proviso ? `・${r.proviso}` : ""}{r.voided ? <b style={{ color: "var(--bad)" }}>・取消済み</b> : null}</span>
                  <span className="num">{yen(r.amount)}</span>
                  {!r.voided && <a href={`/r/${r.token}`} target="_blank" rel="noreferrer" style={{ ...t.link, fontSize: 12, whiteSpace: "nowrap" }}>確認用ページ</a>}
                </div>
              ))}
          </>
        )}
        <div className="nox-actions nox-actions--stack" style={{ marginTop: 12 }} data-past-actions="1">{/* ★12/4 相談役 14:02 の 3d（束 L）: 幅 375 で 2 段（2＋1）に割れていた＝狭い時は縦に 1 列（globals.css の .nox-actions--stack） */}
          <button type="button" style={t.btnGhost} onClick={onClose}>閉じる</button>
          {isManagerUp && <a href="/receipts" style={{ ...t.btnGhost, textDecoration: "none" }} data-past-ledger="1">領収書の台帳（再発行）</a>}
          {onReceipt && <button type="button" style={t.btnGold} onClick={onReceipt} data-past-receipt="1">領収書を出す</button>}
        </div>
      </div>
    </Modal>
  );
}
