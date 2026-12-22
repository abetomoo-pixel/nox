"use client";
// ★過去の伝票を見る（相談役 12/3 13:44・Agoora の承認・束 N1 の次）: 会計済み（と取消済み）の伝票の中身の窓＝明細・入金・指名・領収書。
//   読むだけ（書込は無い＝領収書を出すのは register-board の reopenReceipt・再発行は領収書の台帳）。mig なし・今の RLS のまま：
//   checks・check_lines・payments・check_nominations＝0201e3（オーナー全店・店長自店・レジの許可のあるスタッフ自店）／receipt_issues＝0099:57-61（オーナー・自店の店長だけ＝店長未満は読まない）。
//   キャストのレジにはこの窓を出さない（一覧ごと castLevel === null の時だけ）。
// ★レジの便 5（相談役 12/22・見本 v11）: 題「A1 の伝票の記録」・頭の箱・会計ごとの明細・合計の内訳（会計の時に固めた決まりから dueBreakdownOf で計算し直し、残っている合計と 1 円も違わない伝票だけ＝histBreakdownOf）。
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import * as t from "@/lib/nox/ui/theme";
import Modal from "@/components/ui/modal";
import Loading from "@/components/ui/loading";
import { Message } from "@/components/ui/toast";
import type { CheckDueSettings } from "@/lib/nox/check-calc";
import { receiptSerialNo } from "@/lib/nox/register/closed-void";
import { histBreakdownOf, histDateLabelOf, histTimeOf } from "@/lib/nox/register/history";
import { PAST_RECEIPT_STAFF_NOTE, PAST_TOTAL_NOTE, nomKindJa, pastLinesByGroupOf, pastPaidSumOf, pastStatusJa, payMethodJa, type PastLine, type PastPayment, type PastRow } from "@/lib/nox/register/past-checks";

type Nom = { cast_id: string; ratio_weight: number; nom_kind: string | null; is_dohan: boolean; created_at: string | null; ended_at: string | null };
type Rcpt = { id: string; serial: number; amount: number; recipient: string | null; proviso: string | null; voided: boolean; biz_date: string; token: string };
type Line = PastLine & { fee_kind: string | null; tax_category: string | null; all_in: boolean | null };
const yen = (n: number) => (n < 0 ? "−¥" : "¥") + Math.abs(n).toLocaleString();
const sama = (n: string) => (/様$/.test(n) ? n : `${n}様`);

export default function PastCheckDetail({ row, bizDay, cutoffHm, seatName, castName, isManagerUp, onClose, onReceipt }: {
  row: PastRow; bizDay: string; cutoffHm: string; seatName: string; castName: (id: string | null) => string; isManagerUp: boolean;
  onClose: () => void; onReceipt: (() => void) | null; // null＝領収書を出せない（取消済み・発行済みが合計に達した）
}) {
  const supabase = createClient();
  const [lines, setLines] = useState<Line[] | null>(null);
  const [rule, setRule] = useState<{ s: CheckDueSettings; referral: number } | null>(null); // 会計の時に固めた決まり
  const [pays, setPays] = useState<PastPayment[]>([]);
  const [noms, setNoms] = useState<Nom[]>([]);
  const [rcpts, setRcpts] = useState<Rcpt[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const hm = (iso: string | null) => histTimeOf(iso, bizDay, cutoffHm);

  useEffect(() => {
    let live = true;
    void (async () => {
      const [ls, ps, ns, rs, ck, rf] = await Promise.all([
        supabase.from("check_lines").select("id, kind, pay_group, name_snapshot, unit_price_snapshot, qty, line_total, cast_id, customer_id, fee_kind, tax_category, all_in").eq("check_id", row.id).order("sort_order").order("created_at"),
        supabase.from("payments").select("pay_group, method, amount, tendered, method_detail, paid_at").eq("check_id", row.id).order("paid_at"),
        supabase.from("check_nominations").select("cast_id, ratio_weight, nom_kind, is_dohan, created_at, ended_at").eq("check_id", row.id).order("position"),
        isManagerUp ? supabase.from("receipt_issues").select("id, serial, amount, recipient, proviso, voided, biz_date, token").eq("check_id", row.id).order("serial") : Promise.resolve({ data: null, error: null }),
        supabase.from("checks").select("service_rate, round_unit, round_mode, business_tax_status, price_display, tax_rounding").eq("id", row.id).maybeSingle(),
        supabase.from("check_referrals").select("burden, amount").eq("check_id", row.id).maybeSingle(),
      ]);
      if (!live) return;
      const e = ls.error ?? ps.error ?? ns.error ?? rs.error;
      if (e) { setErr("伝票の中身を読めませんでした。もう一度開いてください。"); setLines([]); return; }
      const r0 = rf.data as { burden: string; amount: number } | null;
      setRule(ck.data && !rf.error ? { s: ck.data as unknown as CheckDueSettings, referral: r0?.burden === "customer" ? r0.amount : 0 } : null); // 決まりを読めなかった時は内訳を出さない（今の注）
      setLines((ls.data ?? []) as Line[]); setPays((ps.data ?? []) as PastPayment[]); setNoms((ns.data ?? []) as Nom[]); setRcpts((rs.data ?? null) as Rcpt[] | null);
    })();
    return () => { live = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [row.id, isManagerUp]);

  const custName = (id: string | null | undefined) => (id ? row.custs.find((c) => c.id === id)?.name ?? null : null);
  const groups = pastLinesByGroupOf(lines ?? []);
  const multi = groups.length > 1;
  const isVoid = row.status === "void";
  const bd = lines && rule ? histBreakdownOf(lines, rule.s, rule.referral, row.total) : null;

  return (
    <Modal onClose={onClose} maxWidth={560} scroll>
      <div data-past-check={row.id} className="nox-pcd">
        <div className="top">
          <div>
            <h3 style={{ ...t.cardTitle, margin: 0 }}>{seatName} の伝票の記録</h3>
            <p>{histDateLabelOf(bizDay)}の営業日 <em className={isVoid ? "bad" : "ok"} data-past-status={row.status}>{pastStatusJa(row.status)}</em></p>
          </div>
          <button type="button" className="x" aria-label="窓を閉じる" onClick={onClose}>✕</button>
        </div>
        {isVoid && <Message kind="error" style={{ margin: "0 0 8px", fontSize: 14 }}>{`この伝票は ${row.voided_at ? `${histDateLabelOf(bizDay)} ${hm(row.voided_at)} ` : ""}に取り消されています（売上・入金・キャストのバックに入りません）。理由：${row.void_reason ?? "—"}`}</Message>}
        <dl className="box">
          <dt>時刻</dt><dd className="num">{hm(row.started_at)} 入店{row.closed_at ? ` → ${hm(row.closed_at)} 会計` : ""}</dd>
          <dt>人数</dt><dd>{row.people ? `${row.people} 名` : "—"}</dd>
          <dt>お客様</dt><dd>{row.custs.length > 0 ? row.custs.map((c) => (c.name ? sama(c.name) : "（名前は顧客の権限のある人だけ）")).join("・") : "—"}</dd>
          <dt>指名</dt><dd>{noms.length === 0 ? (lines === null ? "…" : "—") : noms.map((n, i) => (
            <span key={n.cast_id} data-past-nom={n.cast_id}>{i > 0 && "／"}{castName(n.cast_id)}（{nomKindJa(n.nom_kind, n.is_dohan)}・分配 {n.ratio_weight}{n.created_at ? <>・<span className="num">{hm(n.created_at)}〜{n.ended_at ? hm(n.ended_at) : ""}</span></> : null}）</span>
          ))}</dd>
        </dl>
        {err && <Message kind="error">{err}</Message>}
        {lines === null ? <Loading /> : (
          <>
            <h4>明細</h4>
            {groups.length === 0 ? <p className="none">明細はありません。</p>
              : groups.map((g) => (
                <div key={g.group} data-past-group={g.group}>
                  {multi && <div className="grp">会計 {g.group}</div>}
                  {g.lines.map((l) => (
                    <div key={l.id} className="ln">
                      <span className="n">{l.name_snapshot}
                        {(l.cast_id || custName(l.customer_id)) && <small>{[l.cast_id ? castName(l.cast_id) : null, custName(l.customer_id) ? `注文 ${sama(custName(l.customer_id)!)}` : null].filter(Boolean).join("・")}</small>}
                      </span>
                      <span className="num q">{yen(l.unit_price_snapshot)} × {l.qty}</span>
                      <b className="num a">{l.kind === "discount" ? yen(-Math.abs(l.line_total)) : yen(l.line_total)}</b>
                    </div>
                  ))}
                  <div className="ln sum"><span className="n">{multi ? `会計 ${g.group} の明細の計` : "明細の計"}</span><span className="num">{yen(g.sum)}</span></div>
                </div>
              ))}
            <h4>合計</h4>
            {bd && bd.rows.map((r) => <div key={r.key} className="ln bd" data-past-bd={r.key}><span className="n">{r.label}</span><span className="num">{yen(r.amount)}</span></div>)}
            <div className={bd ? "ln total line" : "ln total"}><b className="n">合計（税込）</b><b className="num" data-past-total="1">{yen(row.total)}</b></div>
            {bd && bd.taxIn > 0 && <div className="ln bd" data-past-bd="taxin"><span className="n">うち消費税</span><span className="num">{yen(bd.taxIn)}</span></div>}
            {!bd && <p className="none" data-past-bd-note="1">{PAST_TOTAL_NOTE}</p>}
            <h4>入金</h4>
            {pays.length === 0 ? <p className="none">入金の記録はありません。</p>
              : (
                <>
                  {pays.map((p, i) => (
                    <div key={i} className="ln" data-past-pay={i}>
                      <span className="n">{multi ? `会計 ${p.pay_group}・` : ""}{payMethodJa(p.method, p.method_detail)}
                        <small className="num">{hm(p.paid_at)}{p.tendered != null && p.tendered > p.amount ? `・預り ${yen(p.tendered)}・釣 ${yen(p.tendered - p.amount)}` : ""}</small></span>
                      <b className="num a">{yen(p.amount)}</b>
                    </div>
                  ))}
                  <div className="ln sum"><span className="n">入金の計</span><span className="num">{yen(pastPaidSumOf(pays))}</span></div>
                </>
              )}
            <h4>領収書</h4>
            {!isManagerUp ? <p className="none" data-past-rcpt-staff="1">{PAST_RECEIPT_STAFF_NOTE}</p>
              : (rcpts ?? []).length === 0 ? <p className="none">発行した領収書はありません。</p>
              : (rcpts ?? []).map((r) => (
                <div key={r.id} className="ln" data-past-rcpt={r.serial}>
                  <span className="n"><span className="num">{receiptSerialNo(r.serial)}</span>
                    <small>{r.recipient || "（宛名なし）"}{r.proviso ? `・${r.proviso}` : ""}{r.voided ? <b style={{ color: "var(--bad)" }}>・取消済み</b> : null}</small></span>
                  {!r.voided && <a href={`/r/${r.token}`} target="_blank" rel="noreferrer" className="lk">確認用ページ</a>}
                  <b className="num a">{yen(r.amount)}</b>
                </div>
              ))}
          </>
        )}
        <div className="nox-pcd-act" data-past-actions="1">{/* C-5: 中央・390 は 2 段（［領収書を出す］が下の段の幅いっぱい） */}
          <button type="button" className="b" onClick={onClose}>閉じる</button>
          {isManagerUp && <a href="/receipts" className="b" data-past-ledger="1">領収書の台帳（再発行）</a>}
          {onReceipt && <button type="button" className="b on" onClick={onReceipt} data-past-receipt="1">領収書を出す</button>}
        </div>
      </div>
    </Modal>
  );
}
