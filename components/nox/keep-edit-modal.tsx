"use client";
// ★レジの便 5（F-2・F-4〜F-14・相談役 12/22）: ボトルキープを見る・直す窓＝レジの［ボトルキープ］と顧客管理の表で同じ 1 つ。
//   開く時に 1 行を読み直す（窓に出さない期限・メモ・ボトル名は、その値をそのまま送る）。書込は bottle_keep_update だけ。
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import * as t from "@/lib/nox/ui/theme";
import Modal from "@/components/ui/modal";
import Loading from "@/components/ui/loading";
import { Message } from "@/components/ui/toast";
import { errJa } from "@/lib/nox/errors";
import { bizDateOf } from "@/lib/nox/biz-date";
import { KEEP_ANON_NOTE, KEEP_EMPTY_NOTE, KEEP_PCT_CHOICES, KEEP_PENDING_NOTE, KEEP_STATUS_CHOICES, KEEP_STATUS_STAFF_NOTE, KEEP_VIEW_NOTE, keepDateLabelOf, keepFormOf, keepPctLabelOf, keepPickStatusOf, keepStatusLabelOf, keepTagOf, keepUpdateArgsOf, keepUpdateErrJa, cutoffHmOf, type KeepEditLevel, type KeepForm, type KeepFull } from "@/lib/nox/rules-0175/keeps";

type Row = KeepFull & { opened_at: string | null; created_at: string; customer_id: string | null; customers: { name: string | null; anonymized_at: string | null } | null; products: { name: string } | null; stores: { settings_json: Record<string, unknown> | null } | null };

export default function KeepEditModal({ keepId, level, customerLink = false, onClose, onSaved }: {
  keepId: string; level: KeepEditLevel;
  /** 顧客の詳細への行き先を出す（顧客の権限のある人だけ） */
  customerLink?: boolean;
  onClose: () => void; onSaved: () => void;
}) {
  const [row, setRow] = useState<Row | null | undefined>(undefined); // undefined＝読み込み中・null＝読めない
  const [form, setForm] = useState<KeepForm | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const bottle = row ? row.bottle_name ?? row.products?.name ?? "（ボトル）" : "";
  const tag = row ? keepTagOf(row, row.customers?.name, bottle) : "";

  useEffect(() => {
    let live = true;
    void (async () => {
      const { data } = await createClient().from("bottle_keeps").select("id, status, remaining_pct, shelf_no, tag_label, expires_on, note, bottle_name, opened_at, created_at, customer_id, customers(name, anonymized_at), products(name), stores(settings_json)").eq("id", keepId).maybeSingle();
      if (!live) return;
      const r = (data ?? null) as unknown as Row | null;
      setRow(r); if (r) setForm(keepFormOf(r, keepTagOf(r, r.customers?.name, r.bottle_name ?? r.products?.name ?? "（ボトル）")));
    })();
    return () => { live = false; };
  }, [keepId]);

  const pending = row?.status === "pending"; const anon = !!row?.customers?.anonymized_at;
  const can = !pending && level !== "none"; const canStatus = can && level === "all";
  async function save() {
    if (!row || !form || !can || busy) return;
    setBusy(true); setErr(null);
    const { error } = await createClient().rpc("bottle_keep_update", keepUpdateArgsOf(row, form, tag, level));
    setBusy(false);
    if (error) { setErr(keepUpdateErrJa(error.message) ?? errJa(error.message)); return; }
    onSaved();
  }
  const cutoffHm = cutoffHmOf(row?.stores?.settings_json), today = bizDateOf(new Date().toISOString(), cutoffHm);
  const close = () => { if (!busy) onClose(); };
  const b44 = { ...t.btnGhost, minHeight: 44, fontSize: 16, padding: "0 12px" } as const;
  const on44 = { ...t.btnGold, minHeight: 44, fontSize: 16, padding: "0 12px" } as const;
  return (
    <Modal onClose={close} maxWidth={520} scroll>
      <div className="nox-pcd nox-keepw" data-keep-modal={keepId} data-keep-level={level}>
        <div className="top">
          <div><h3 style={{ ...t.cardTitle, margin: 0 }}>ボトルキープ</h3><p className="who" data-keep-who="1">{row ? <><b>{row.customers?.name ?? "—"}</b><em className={row.status === "active" ? "ok" : "mu"}>{keepStatusLabelOf(row.status)}</em></> : null}</p></div>
          <button type="button" className="x" aria-label="窓を閉じる" disabled={busy} onClick={close}>✕</button>
        </div>
        {row === undefined ? <Loading /> : row === null || !form ? <Message kind="error">ボトルキープを読めませんでした。もう一度開いてください。</Message> : (
          <>
            <dl className="box">
              <dt>ボトル</dt><dd><b className="bt" data-keep-bottle="1">{bottle}</b></dd>
              <dt>登録の日</dt><dd className="num">{keepDateLabelOf(bizDateOf(row.opened_at ?? row.created_at, cutoffHm), today)}</dd>
              {row.expires_on && <><dt>保管期限</dt><dd className="num">{keepDateLabelOf(row.expires_on, today)}</dd></>}
              {row.note && <><dt>メモ</dt><dd>{row.note}</dd></>}
              {!can && <><dt>タグ名</dt><dd>{tag}</dd><dt>残量</dt><dd>{keepPctLabelOf(row.remaining_pct)}</dd><dt>棚</dt><dd>{row.shelf_no ?? "—"}</dd></>}
            </dl>
            {pending ? <p className="none" data-keep-note="pending">{KEEP_PENDING_NOTE}</p> : level === "none" ? <p className="none" data-keep-note="view">{KEEP_VIEW_NOTE}</p> : (
              <>
                <h4>残量</h4>
                <div className="chips" role="group" aria-label="残量">
                  {form.pct === null && form.status !== "empty" && <span className="now" style={on44} data-keep-pct-now="none">未設定</span>}
                  {form.pct !== null && !KEEP_PCT_CHOICES.some((c) => c.pct === form.pct) && <span className="now num" style={on44} data-keep-pct-now={form.pct}>{form.pct}%</span>}
                  {KEEP_PCT_CHOICES.map((c) => <button key={c.pct} type="button" aria-pressed={form.pct === c.pct} data-keep-pct={c.pct} disabled={busy || form.status === "empty"} style={form.pct === c.pct ? on44 : b44} onClick={() => setForm({ ...form, pct: c.pct })}>{c.label}</button>)}
                </div>
                {form.status === "empty" && <p className="none" data-keep-note="empty">{KEEP_EMPTY_NOTE}</p>}
                <h4>棚</h4>
                <input value={form.shelf} maxLength={20} disabled={busy} aria-label="棚" onChange={(e) => setForm({ ...form, shelf: e.target.value })} style={{ ...t.input, width: "100%", minHeight: 44 }} />
                <h4>タグ名</h4>
                <input value={form.tag} maxLength={60} disabled={busy || anon} aria-label="タグ名" onChange={(e) => setForm({ ...form, tag: e.target.value })} style={{ ...t.input, width: "100%", minHeight: 44 }} />
                {anon && <p className="none" data-keep-note="anon">{KEEP_ANON_NOTE}</p>}
                <h4>状態</h4>
                <div className="chips" role="group" aria-label="状態">
                  {KEEP_STATUS_CHOICES.map((s) => <button key={s} type="button" aria-pressed={form.status === s} data-keep-status={s} disabled={busy || !canStatus} style={form.status === s ? on44 : b44} onClick={() => setForm(keepPickStatusOf(form, s))}>{keepStatusLabelOf(s)}</button>)}
                </div>
                {!canStatus && <p className="none" data-keep-note="status">{KEEP_STATUS_STAFF_NOTE}</p>}
              </>
            )}
            {err && <Message kind="error">{err}</Message>}
          </>
        )}
        <div className="nox-pcd-act">
          <button type="button" className="b" disabled={busy} onClick={close}>閉じる</button>
          {customerLink && row?.customer_id && <a href={`/customers/${row.customer_id}#keeps`} className="b" data-keep-customer="1">お客様の詳細</a>}
          {row && can && <button type="button" className="b on" disabled={busy} data-keep-save="1" onClick={() => void save()}>保存</button>}
        </div>
      </div>
    </Modal>
  );
}
