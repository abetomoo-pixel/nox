"use client";
// ★0292（旧 0221）（起票168・相談役 11/26 の便 M の M4・枝 shift-tier-1126・旗 MIG_0292_APPLIED の後ろ）: 出勤の時刻の段の画面（見た目だけ＝DB を知らない・取得と RPC は呼び出し側）。
//   1) 段の表（TierTableEditor）＝営業時間・定休日の画面の中のカード（D10）。最下段は「0 円以上」で固定・2〜5 段・同じ額は断る（D1/D2）。
//   2) 今の期の段の一覧（TierPeriodList）＝人・前の期の売上・前の段 → 今の段・自動／実績なし／手で直した／対象外・直す・対象外の切替・今すぐ判定（判定前だけ）。
//   3) 作成済みのシフトをそろえる（RealignBox＝D16）＝押す前に件数・押したときだけ動く・確認待ちと確定は動かさない。
//   4) ホームのお知らせの 1 枚（ShiftTierNoticeView）＝期の初日から 7 日間・誰が上がった／下がったかの人数・一覧への導線・D16 のボタン。
import { useState } from "react";
import HelpQ from "@/components/nox/help/help-q"; // ★字の便 3（相談役 12/15）
import TimeInput from "@/components/ui/time-input";
import { Message } from "@/components/ui/toast";
import * as t from "@/lib/nox/ui/theme";
import {
  activeTiersOf, realignPreviewLinesOf, REALIGN_BUTTON_LABEL, REALIGN_NOTE, TIER_MAX, TIER_MOVE_LABEL, TIER_SOURCE_LABEL,
  tierHmOf, tierInputOf, tierMoveOf, tierNoticeLinesOf, tierPeriodLabelOf, tierSpanLabelOf, tierTableIssuesOf, yenOf,
  type RealignPreview, type TierAssignment, type TierRow, type TierRunLike,
} from "@/lib/nox/shift/tier";

const secTitle: React.CSSProperties = t.cardTitle;
const cell: React.CSSProperties = { padding: "6px 8px", verticalAlign: "middle" };

/** 段の表の 1 行の保存（成功＝null・失敗＝日本語の理由） */
export type TierSaveDraft = { id: string | null; name: string; minSales: number; start: number; end: number; sort: number };

type Draft = { id: string | null; name: string; minSales: string; start: string; end: string; sort: number };
const draftOf = (r: TierRow): Draft => ({ id: r.id, name: r.name, minSales: String(r.min_sales), start: tierHmOf(r.shift_start_min), end: tierHmOf(r.shift_end_min), sort: r.sort_order });

export function TierTableEditor({ rows, onSave, onRemove, busy = false }: {
  rows: TierRow[];
  onSave: (d: TierSaveDraft) => Promise<string | null>;
  onRemove: (id: string) => Promise<string | null>;
  busy?: boolean;
}) {
  const act = activeTiersOf(rows);
  const [drafts, setDrafts] = useState<Record<string, Draft>>(() => Object.fromEntries(act.map((r) => [r.id, draftOf(r)])));
  const [adding, setAdding] = useState<Draft | null>(act.length === 0 ? { id: null, name: "基本", minSales: "0", start: "20:00", end: "25:00", sort: 0 } : null);
  const [msg, setMsg] = useState<{ key: string; text: string; bad: boolean } | null>(null);
  const issues = tierTableIssuesOf(rows);
  const baseId = act[0]?.id ?? null;

  async function save(key: string, d: Draft, isBase: boolean) {
    const o = tierInputOf({ name: d.name, minSales: d.minSales, start: d.start, end: d.end, isBase });
    if (!o.ok) { setMsg({ key, text: o.err, bad: true }); return; }
    const err = await onSave({ id: d.id, name: o.name, minSales: o.minSales, start: o.start, end: o.end, sort: d.sort });
    setMsg(err ? { key, text: err, bad: true } : { key, text: "保存しました", bad: false });
    if (!err && key === "new") setAdding(null);
  }
  async function remove(id: string) {
    const err = await onRemove(id);
    setMsg(err ? { key: id, text: err, bad: true } : { key: id, text: "外しました", bad: false });
  }

  // 1 段＝折り返す 1 行（375 の幅では 名前と額 → 時刻 → ボタン の 3 段に折り返す）
  const rowEl = (key: string, d: Draft, isBase: boolean, set: (d: Draft) => void, removable: boolean) => (
    <div key={key} data-tier-row={key} className="nox-inset" style={{ padding: "10px 12px", display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
      <input value={d.name} onChange={(e) => set({ ...d, name: e.target.value })} aria-label="段の名前" maxLength={20} style={{ ...t.input, width: 110 }} />
      {isBase ? <span className="num" style={{ fontWeight: 700, minWidth: 150 }}>前の期 ¥0 以上</span>
        : <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}><span>前の期 ¥</span><input inputMode="numeric" value={d.minSales} onChange={(e) => set({ ...d, minSales: e.target.value })} aria-label="いくら以上" style={{ ...t.input, width: 104 }} className="num" /><span>以上</span></span>}
      <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
        <TimeInput value={d.start} onChange={(x) => set({ ...d, start: x })} maxHour={23} ariaLabel="出勤の開始" width={104} />
        <span>〜</span>
        <TimeInput value={d.end} onChange={(x) => set({ ...d, end: x })} ariaLabel="出勤の終了" width={104} after={d.start || undefined} />
      </span>
      {/* ★門 h27（2026-12-10・相談役 14:55）: 主ボタンは行の中央（verify-nox-actions-center・裁定240／244 の .nox-actions）＝右寄せ（marginLeft auto）をやめ、ボタンの組を 1 行使って中央に */}
      <span className="nox-actions" style={{ flexBasis: "100%", gap: 6 }}>
        <button type="button" disabled={busy} onClick={() => void save(key, d, isBase)} style={{ ...t.btnGold, ...t.btnSm }}>保存</button>
        {removable && <button type="button" disabled={busy} onClick={() => void remove(key)} style={{ ...t.btnGhost, ...t.btnSm }}>外す</button>}
        {key === "new" && <button type="button" disabled={busy} onClick={() => setAdding(null)} style={{ ...t.btnCancel44, minWidth: 0 }}>やめる</button>}
      </span>
      {msg?.key === key && <Message kind={msg.bad ? "error" : "success"} style={{ margin: 0, fontSize: 12, flexBasis: "100%" }}>{msg.text}</Message>}
    </div>
  );

  return (
    <section className="nox-cardtop" style={t.card} data-shift-tier-table="1">
      <h2 style={{ ...secTitle, margin: 0 }}>出勤の時刻の段</h2>
      <p style={{ ...t.sub, fontSize: 12, margin: "4px 0 10px" }}>
        前の期（給与の期間）の売上で、期が替わる営業日に段を自動で付け替えます。指名料のランクや時給は変わりません。
        前の期に売上が無い人は、いちばん下の段になります。段は {TIER_MAX} つまでです。
      </p>
      <p style={{ fontSize: 14, color: "var(--ink)", lineHeight: 1.7, margin: "0 0 10px" }} data-no-effect-note="shift-tier"><b>「作成済みのシフトをそろえる」で使います。</b>新しいシフトの初めの時刻には入りません</p>{/* ★効かない設定の便（相談役 12/25 17:05） */}
      {issues.length > 0 && <Message kind="warn" style={{ margin: "0 0 8px" }}>{issues.join("・")}</Message>}
      <div style={{ display: "grid", gap: 8 }}>
            {act.slice().reverse().map((r) => rowEl(r.id, drafts[r.id] ?? draftOf(r), r.id === baseId, (d) => setDrafts((p) => ({ ...p, [r.id]: d })), r.id !== baseId))}
            {adding && rowEl("new", adding, act.length === 0, setAdding, false)}
      </div>
      {!adding && act.length < TIER_MAX && (
        <div className="nox-actions" style={{ marginTop: 10 }}>
          <button type="button" disabled={busy} style={{ ...t.btnGhost, ...t.btnSm }}
            onClick={() => setAdding({ id: null, name: "", minSales: "", start: tierHmOf(act[act.length - 1]?.shift_start_min ?? 1200), end: tierHmOf(act[act.length - 1]?.shift_end_min ?? 1500), sort: act.length })}>段を足す</button>
        </div>
      )}
    </section>
  );
}

/** 一覧の 1 人 */
export type TierPeriodCast = { id: string; name: string };

export function TierPeriodList({ periodKey, ranAt, tiers, casts, assignments, prevAssignments, excluded, onAssign, onExclude, onRunNow, busy = false, realign }: {
  periodKey: string;
  /** 判定の時刻（null＝まだ判定していない） */
  ranAt: string | null;
  tiers: TierRow[];
  casts: TierPeriodCast[];
  assignments: TierAssignment[];
  prevAssignments: TierAssignment[];
  excluded: Set<string>;
  onAssign: (castId: string, tierId: string, reason: string) => Promise<string | null>;
  onExclude: (castId: string, excluded: boolean) => Promise<string | null>;
  onRunNow: () => Promise<string | null>;
  busy?: boolean;
  realign?: React.ReactNode;
}) {
  const act = activeTiersOf(tiers);
  const tierOf = (id: string | null | undefined) => tiers.find((x) => x.id === id) ?? null;
  const [editing, setEditing] = useState<{ castId: string; tierId: string; reason: string } | null>(null);
  const [msg, setMsg] = useState<{ key: string; text: string; bad: boolean } | null>(null);
  const label = tierPeriodLabelOf(periodKey);

  return (
    <section className="nox-cardtop" style={t.card} data-shift-tier-period={periodKey}>
      <div style={{ display: "flex", alignItems: "baseline", gap: 10, flexWrap: "wrap" }}>
        <h2 style={{ ...secTitle, margin: 0 }}>{label}の段</h2>
        <span style={{ ...t.sub, fontSize: 11.5 }}>{ranAt ? `${ranAt.slice(5, 10).replace("-", "/")} ${ranAt.slice(11, 16)} に付け替え` : "まだ付け替えていません（期が替わる営業日に自動で付け替えます）"}</span>
      </div>
      {!ranAt && act.length > 0 && (
        <div className="nox-actions" style={{ marginTop: 8 }}>
          <button type="button" disabled={busy} style={{ ...t.btnGold, ...t.btnSm }} onClick={async () => { const e = await onRunNow(); setMsg({ key: "run", text: e ?? "付け替えました", bad: !!e }); }}>今すぐ付け替える</button>
        </div>
      )}
      {msg?.key === "run" && <Message kind={msg.bad ? "error" : "success"} style={{ margin: "8px 0 0" }}>{msg.text}</Message>}
      <div className="nox-tablewrap" style={{ marginTop: 10 }}>
        <table className="nox-table">
          <thead><tr><th>人</th><th>前の期の売上</th><th>前の段 → 今の段</th><th>決め方</th><th>自動の対象</th><th></th></tr></thead>
          <tbody>
            {casts.map((c) => {
              const a = assignments.find((x) => x.cast_id === c.id);
              const prev = tierOf(a?.prev_tier_id ?? prevAssignments.find((x) => x.cast_id === c.id)?.tier_id);
              const cur = tierOf(a?.tier_id);
              const isEx = excluded.has(c.id);
              const move = a ? tierMoveOf(prev, cur) : null;
              const ed = editing?.castId === c.id ? editing : null;
              return (
                <tr key={c.id} data-tier-cast={c.id}>
                  <td style={cell}><b>{c.name}</b></td>
                  <td style={cell} className="num">{a?.sales != null ? yenOf(a.sales) : "—"}</td>
                  <td style={cell}>
                    {!cur && isEx ? <b>{prev?.name ?? "—"}（引き継ぎ）</b> : (<>
                      <span>{prev?.name ?? "—"}</span><span style={{ color: "var(--sub)" }}> → </span>
                      <b>{cur?.name ?? "—"}</b>
                    </>)}
                    {move && move !== "same" && <span className="nox-stpill" style={{ marginLeft: 6, fontSize: 10.5 }}>{TIER_MOVE_LABEL[move]}</span>}
                    {(cur ?? (isEx ? prev : null)) && <div style={{ ...t.sub, fontSize: 11 }}>{tierSpanLabelOf((cur ?? prev)!)}</div>}
                  </td>
                  <td style={cell}>{isEx && !a ? "対象外" : a ? TIER_SOURCE_LABEL[a.source] : "—"}{a?.source === "manual" && a.reason ? <div style={{ ...t.sub, fontSize: 11 }}>{a.reason}</div> : null}</td>
                  <td style={cell}>
                    <button type="button" role="switch" aria-checked={!isEx} aria-label={`${c.name}を自動の対象にする`} disabled={busy}
                      onClick={async () => { const e = await onExclude(c.id, !isEx); setMsg({ key: c.id, text: e ?? (isEx ? "自動の対象に戻しました" : "自動の対象から外しました（今の段を引き継ぎます）"), bad: !!e }); }}
                      style={isEx ? { ...t.btnSm, border: "1px dashed var(--sub)", background: "transparent", color: "var(--sub)", fontWeight: 700 } : { ...t.btnGhost, ...t.btnSm }}>{isEx ? "外している" : "対象"}</button>
                  </td>
                  <td style={{ ...cell, whiteSpace: "nowrap" }}>
                    {!ed && <button type="button" disabled={busy || act.length === 0} style={{ ...t.btnGhost, ...t.btnSm }} onClick={() => setEditing({ castId: c.id, tierId: cur?.id ?? act[0]?.id ?? "", reason: "" })}>直す</button>}
                    {ed && (
                      <span style={{ display: "inline-flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
                        <select value={ed.tierId} onChange={(e) => setEditing({ ...ed, tierId: e.target.value })} aria-label="段" style={{ ...t.input, width: 110 }}>
                          {act.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                        </select>
                        <input value={ed.reason} onChange={(e) => setEditing({ ...ed, reason: e.target.value })} placeholder="理由（任意）" maxLength={200} aria-label="理由" style={{ ...t.input, width: 140 }} />
                        <button type="button" disabled={busy} style={{ ...t.btnGold, ...t.btnSm }} onClick={async () => { const e = await onAssign(c.id, ed.tierId, ed.reason); setMsg({ key: c.id, text: e ?? "直しました（この期だけ・次の期は自動に戻ります）", bad: !!e }); if (!e) setEditing(null); }}>保存</button>
                        <button type="button" style={{ ...t.btnCancel44, minWidth: 0 }} onClick={() => setEditing(null)}>やめる</button>
                      </span>
                    )}
                    {msg?.key === c.id && <Message kind={msg.bad ? "error" : "success"} style={{ margin: "6px 0 0", fontSize: 12 }}>{msg.text}</Message>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p style={{ ...t.sub, fontSize: 11.5, margin: "8px 0 0" }}>手で直した段はこの期だけです（次の期は自動に戻ります）。ずっと固定したい人は「自動の対象」を外してください。</p>
      {realign}
    </section>
  );
}

/** D16：作成済みのシフトを新しい時刻にそろえる（押す前に件数・押したときだけ） */
export function RealignBox({ preview, onPreview, onApply, busy = false, compact = false }: {
  preview: RealignPreview | null;
  onPreview: () => Promise<string | null>;
  onApply: (expected: number) => Promise<{ n: number } | { err: string }>;
  busy?: boolean;
  compact?: boolean;
}) {
  const [msg, setMsg] = useState<{ text: string; bad: boolean } | null>(null);
  const lines = preview ? realignPreviewLinesOf(preview) : [];
  return (
    <div className="nox-inset" style={{ padding: "10px 12px", marginTop: compact ? 8 : 12 }} data-shift-tier-realign="1">
      <b style={{ fontSize: 12.5 }}>{REALIGN_BUTTON_LABEL}</b>
      <p style={{ ...t.sub, fontSize: 11.5, margin: "4px 0 6px" }}>{REALIGN_NOTE}</p>
      {preview && <ul style={{ margin: "0 0 6px", paddingLeft: 18, fontSize: 12.5 }} data-realign-target={preview.target}>{lines.map((l) => <li key={l}>{l}</li>)}</ul>}
      <div className="nox-actions" style={{ marginTop: 6 }}>
        {!preview && <button type="button" disabled={busy} style={{ ...t.btnGhost, ...t.btnSm }} onClick={async () => { const e = await onPreview(); if (e) setMsg({ text: e, bad: true }); }}>件数を確かめる</button>}
        {preview && preview.target > 0 && (
          <button type="button" disabled={busy} style={{ ...t.btnGold, ...t.btnSm }}
            onClick={async () => { const r = await onApply(preview.target); setMsg("err" in r ? { text: r.err, bad: true } : { text: `${r.n} 件のシフトを新しい時刻にそろえました`, bad: false }); }}>
            {preview.target} 件をそろえる
          </button>
        )}
      </div>
      {msg && <Message kind={msg.bad ? "error" : "success"} style={{ margin: "8px 0 0" }}>{msg.text}</Message>}
    </div>
  );
}

/** ホームのお知らせ枠の 1 枚（店長とオーナー・判定から 7 日間） */
export function ShiftTierNoticeView({ run, href, realign }: { run: TierRunLike; href: string; realign?: React.ReactNode }) {
  const n = tierNoticeLinesOf(run);
  return (
    <Message kind="info" style={{ margin: "0 0 8px" }}>
      <span data-shift-tier-notice={run.period_key}>
        <b>{n.title}</b>
        <span style={{ display: "block", marginTop: 2 }}>{n.counts}</span>
        {n.note && <span style={{ display: "block", marginTop: 2, fontSize: 11.5 }} data-shift-tier-early="1">日報が締まる前に決めた<HelpQ spot="shift.tier_early" /></span>}{/* ★字の便 3（12/15）: 長い字は状態に縮め［？］（NX-0486） */}
        <a href={href} className="nox-link" style={{ display: "inline-block", marginTop: 4, fontSize: 11 }}>誰がどの段か ›</a>
      </span>
      {realign}
    </Message>
  );
}
