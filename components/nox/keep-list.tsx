"use client";
// ★連続便 3 追補 P-9（裁定419 候補・0175 v2 ★22）: 店の全キープの一覧＝検索つき。顧客管理の「ボトルキープ」のタブで使う。
// ★レジの便 5（F-1〜F-3・相談役 12/22）: レジの［ボトルキープ］でも同じ一覧（mode="register"＝列はお客様・ボトル・タグ名・残量・棚・状態・登録の日・メモ／新しい順）。行を押すと見る・直す窓（keep-edit-modal.tsx）。
//   読みは店で絞ってから最後まで（1,000 件で切れない）。見える行は RLS のまま＝オーナー・店長・顧客の権限のあるスタッフは自店の全部／レジの許可だけのスタッフとキャストは開いている伝票のお客様の分だけ（裁定543-5）。
import { useCallback, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import * as t from "@/lib/nox/ui/theme";
import Loading from "@/components/ui/loading";
import { Message } from "@/components/ui/toast"; // ★裁定281: メッセージ表示の共通部品
import { LoadMoreBar, useLoadMore } from "@/components/ui/load-more";
import KeepEditModal from "@/components/nox/keep-edit-modal";
import { bizDateOf } from "@/lib/nox/biz-date";
import { histReadAllOf } from "@/lib/nox/register/history";
import { keepPctLabelOf, keepSearchOf, keepSortOf, keepStatusLabelOf, keepTagOf, cutoffHmOf, type KeepEditLevel, type KeepListRow } from "@/lib/nox/rules-0175/keeps";

type Raw = { id: string; customer_id: string | null; bottle_name: string | null; tag_label: string | null; remaining_pct: number | null; shelf_no: string | null; last_used_at: string | null; status: string; note: string | null; opened_at: string | null; created_at: string; customers: { name: string; cast_id: string | null } | null; products: { name: string } | null };
type Row = KeepListRow & { note: string | null; opened: string };
const md = (iso: string | null, cutoffHm: string) => { if (!iso) return "—"; const d = bizDateOf(iso, cutoffHm); return `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`; };

export default function KeepList({ storeId, casts = [], mode = "customers", level, reloadKey = 0, customerLink = false }: {
  storeId: string | null; casts?: { id: string; name: string }[]; mode?: "customers" | "register"; level: KeepEditLevel; reloadKey?: number; customerLink?: boolean;
}) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [q, setQ] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [cutoffHm, setCutoffHm] = useState("06:00"); // 日付は店の営業日で
  const reg = mode === "register";

  const load = useCallback(async () => {
    const supabase = createClient();
    if (storeId) { const { data: st } = await supabase.from("stores").select("settings_json").eq("id", storeId).maybeSingle(); setCutoffHm(cutoffHmOf((st as { settings_json: Record<string, unknown> | null } | null)?.settings_json)); }
    const raw = await histReadAllOf<Raw>(async (a, b) => {
      let kq = supabase.from("bottle_keeps").select("id, customer_id, bottle_name, tag_label, remaining_pct, shelf_no, last_used_at, status, note, opened_at, created_at, customers(name, cast_id), products(name)").in("status", ["active", "pending", "empty"]);
      if (storeId) kq = kq.eq("store_id", storeId);
      const { data, error } = await kq.order("created_at", { ascending: false }).order("id").range(a, b);
      return error ? null : ((data ?? []) as unknown as Raw[]);
    });
    if (!raw) { setErr("ボトルキープを読めませんでした。もう一度開いてください。"); setRows([]); return; }
    setErr(null);
    setRows(raw.map((k) => {
      const bottle = k.bottle_name ?? k.products?.name ?? "（ボトル）";
      return { id: k.id, tag: keepTagOf(k, k.customers?.name, bottle), customer: k.customers?.name ?? "—", cast: (k.customers?.cast_id && casts.find((x) => x.id === k.customers?.cast_id)?.name) || "フリー", bottle, remaining_pct: k.remaining_pct, shelf_no: k.shelf_no, last_used_at: k.last_used_at, status: k.status, customer_id: k.customer_id, note: k.note, opened: k.opened_at ?? k.created_at };
    }));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storeId, casts.length]);
  useEffect(() => { void load(); }, [load, reloadKey]);

  const shown = useMemo(() => { const f = keepSearchOf(rows ?? [], q); return reg ? f : keepSortOf(f); }, [rows, q, reg]);
  const lm = useLoadMore(shown, 50, q);
  const press = (id: string) => ({ role: "button", tabIndex: 0, onClick: () => { setOk(null); setOpen(id); }, onKeyDown: (e: React.KeyboardEvent) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setOk(null); setOpen(id); } } });
  const st = (r: Row) => <em className={r.status === "active" ? "ok" : "mu"}>{keepStatusLabelOf(r.status)}</em>;

  return (
    <div data-keep-list={mode}>
      <div className="nox-ctoolbar" style={{ marginBottom: 10 }}>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="タグ名・お客様・ボトル名で検索" aria-label="ボトルキープの検索" style={{ ...t.input, width: 280, minHeight: 44 }} />
        <span style={{ fontSize: 14, color: "var(--sub)" }}>{rows === null ? "読み込み中…" : `${shown.length} 本`}</span>
      </div>
      {err && <Message kind="error">{err}</Message>}
      {ok && <Message kind="success" style={{ margin: "0 0 8px" }}>{ok}</Message>}
      {rows === null ? <Loading /> : shown.length === 0 && !err ? <p className="nox-hist-none">{q ? "合うボトルはありません。" : "ボトルキープはありません。"}</p> : (
        <div className={reg ? "nox-hist-tb keep reg" : "nox-hist-tb keep"}>
          <div className="r hd" aria-hidden="true">{(reg ? ["お客様", "ボトル", "タグ名", "残量", "棚", "状態", "登録の日"] : ["タグ名", "お客様", "担当", "ボトル", "残量", "棚", "最終利用日", "状態"]).map((h) => <span key={h}>{h}</span>)}</div>
          {lm.shown.map((r) => (
            <div key={r.id} className="r go" data-keep-row={r.id} aria-label={`${r.customer}・${r.bottle}を開く`} {...press(r.id)}>
              {reg ? (
                <>
                  <b className="k1">{r.customer}</b><span className="k2">{r.bottle}{r.note && <small>{r.note}</small>}</span><span className="k3">{r.tag}</span>
                  <span className="k4" data-l="残量">{keepPctLabelOf(r.remaining_pct)}</span><span className="k5" data-l="棚">{r.shelf_no ?? "—"}</span><span className="k6">{st(r)}</span><span className="k7 num" data-l="登録">{md(r.opened, cutoffHm)}</span>
                </>
              ) : (
                <>
                  <b className="k1">{r.tag}</b><span className="k2">{r.customer}</span><span className="k3" data-l="担当">{r.cast}</span><span className="k2">{r.bottle}</span>
                  <span className="k4" data-l="残量">{keepPctLabelOf(r.remaining_pct)}</span><span className="k5" data-l="棚">{r.shelf_no ?? "—"}</span><span className="k7 num" data-l="最終利用">{md(r.last_used_at, cutoffHm)}</span><span className="k6">{st(r)}</span>
                </>
              )}
            </div>
          ))}
        </div>
      )}
      <LoadMoreBar {...lm} unit="本" testId="keeps" />
      {open && <KeepEditModal keepId={open} level={level} customerLink={customerLink} onClose={() => setOpen(null)} onSaved={() => { setOpen(null); setOk("ボトルキープを直しました"); void load(); }} />}
    </div>
  );
}
