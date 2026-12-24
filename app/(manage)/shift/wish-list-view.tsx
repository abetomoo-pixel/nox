"use client";
// ★上の段の便 C（相談役 12/23 夜・Agoora の決め＝見本 S2/参考_上の段_1223/NOX-希望の一覧_同じ日を1行に.html）: 希望の一覧の中身（数の帯 3 つ・まとめのボタン 2 つ・日付順／人ごと・1 日 1 行）。
//   書く事は親（shift-board）が持つ＝ここは出すだけ。青い塗りは［希望どおり一括採用］と選んだ切り替えだけ・行のボタンは枠。
import { Fragment } from "react";
import { Message } from "@/components/ui/toast";
import { declineTextOf } from "@/lib/nox/shift/decline";
import { planDayLabelOf } from "@/lib/nox/shift/plan";
import { wishListTagOf, wishListTimeOf, type WishListRow } from "@/lib/nox/shift/wish-list";

export type WishListActs<R> = { adopt: (r: R) => void; adjustWish: (r: R) => void; reject: (r: R) => void; confirm: (r: R) => void; adjust: (r: R) => void; remove: (r: R) => void };

export default function WishListView<R extends WishListRow>({ rows, nums, adoptIds, adoptWhy, draftIds, err, canEdit, group, onGroup, folded, onFold, nameOf, closedOf, onAdoptAll, onConfirmAll, acts }: {
  rows: readonly R[]; nums: { pending: number; drafts: number; applicants: number };
  /** 一括採用する希望（印の日を除いた後）・adoptWhy＝0 件で押せない時の理由 */
  adoptIds: readonly string[]; adoptWhy: string | null; draftIds: readonly string[];
  /** 断りの字（画面の一番上と同じ字を、一覧の箱の中にも） */
  err: string | null; canEdit: boolean;
  group: "date" | "cast"; onGroup: (g: "date" | "cast") => void; folded: ReadonlySet<string>; onFold: (castId: string) => void;
  nameOf: (castId: string) => string; closedOf: (r: R) => boolean;
  onAdoptAll: () => void; onConfirmAll: () => void; acts: WishListActs<R>;
}) {
  const list = group === "cast" ? [...rows].sort((a, b) => nameOf(a.castId).localeCompare(nameOf(b.castId), "ja") || (a.castId < b.castId ? -1 : a.castId > b.castId ? 1 : a.date < b.date ? -1 : a.date > b.date ? 1 : 0)) : rows;
  return (
    <div className="nox-wl" data-wish-list="1">
      {err && <div style={{ marginBottom: 10 }} data-wish-list-err="1"><Message kind="error">{err}</Message></div>}
      <div className="nox-wl-nums" data-queue-kpi="1">
        {([["未処理", nums.pending, "件"], ["下書き", nums.drafts, "件"], ["申請者", nums.applicants, "人"]] as const).map(([l, v, u]) => (
          <div key={l} data-queue-kpi-item={l}>{l}<b className="num" data-queue-kpi-value={v}>{v} {u}</b></div>
        ))}
      </div>
      {canEdit && (adoptIds.length > 0 || !!adoptWhy || draftIds.length > 0) && (
        <div className="nox-wl-bulk">
          {adoptIds.length > 0 && <button type="button" className="fill" data-wish-bulk="1" onClick={onAdoptAll}>希望どおり一括採用（{adoptIds.length}件）</button>}
          {adoptIds.length === 0 && adoptWhy && <button type="button" className="off" data-wish-bulk="0" disabled>希望どおり一括採用（0件）</button>}
          {draftIds.length > 0 && <button type="button" data-queue-proxy={draftIds.length} onClick={onConfirmAll}>下書き {draftIds.length} 件を確定</button>}
        </div>
      )}
      {canEdit && adoptIds.length === 0 && adoptWhy && <p className="nox-wl-why" data-wish-bulk-why="1">{adoptWhy}</p>}
      {rows.length === 0 ? <p className="nox-wl-none">未処理のシフト希望はありません。</p> : (<>
        <div className="nox-wl-seg" data-queue-group={group}>
          {([["date", "日付順"], ["cast", "人ごと"]] as const).map(([k, label]) => <button key={k} type="button" aria-pressed={group === k} className={group === k ? "on" : ""} onClick={() => onGroup(k)}>{label}</button>)}
        </div>
        <div className="nox-wl-list">
          <div className="nox-wl-head"><span>名前・日</span><span>時間</span><span>今の状態</span><span>操作</span></div>
          {list.map((r, i) => {
            const tag = wishListTagOf(r), time = wishListTimeOf(r), closed = closedOf(r), first = group === "cast" && (i === 0 || list[i - 1].castId !== r.castId);
            const hide = group === "cast" && folded.has(r.castId), declined = r.shift ? declineTextOf(r.shift as Parameters<typeof declineTextOf>[0]) : null;
            return (
              <Fragment key={r.key}>
                {first && <button type="button" className="nox-wl-who" data-queue-cast={r.castId} aria-expanded={!hide} onClick={() => onFold(r.castId)}><span aria-hidden="true">{hide ? "▸" : "▾"}</span>{nameOf(r.castId)}<span className="num">（{list.filter((x) => x.castId === r.castId).length}件）</span></button>}
                {!hide && (
                  <article className="nox-wl-row" data-wish-row={r.kind} data-wish-row-date={r.date}>
                    <div className="who"><b>{nameOf(r.castId)}</b><span className="day num">{planDayLabelOf(r.date)}</span></div>
                    <div className="time num"><span className={time.off ? "off" : undefined}>{time.own}</span>{time.store && <><span className="arrow">→</span><span className="store">管理側 {time.store}</span></>}</div>
                    <div className="st"><span className={`pill ${tag.tone}`}>{tag.word}</span>{closed && <span className="note">定休日</span>}{declined && <span className="note warn" data-queue-declined="1">{declined}</span>}</div>
                    {!canEdit ? <div /> : r.shift ? (
                      <div className="btns b3" data-wish-ops="draft">
                        <button type="button" className="main" disabled={closed} data-queue-confirm-one={r.shift.id} onClick={() => acts.confirm(r)}>確定</button>
                        <button type="button" disabled={closed} onClick={() => acts.adjust(r)}>調整</button>
                        <button type="button" className="red" onClick={() => acts.remove(r)}>削除</button>
                      </div>
                    ) : r.off || r.past ? (
                      <div className="btns b1" data-queue-off-ops="1"><button type="button" onClick={() => acts.reject(r)}>見送り</button></div>
                    ) : (
                      <div className="btns bw" data-wish-ops="wish">
                        <button type="button" className="main" disabled={closed} title={closed ? "この希望日は定休日に設定されています（見送りは可能）" : undefined} onClick={() => acts.adopt(r)}>希望どおり採用</button>
                        <button type="button" disabled={closed} data-wish-adjust-btn="1" onClick={() => acts.adjustWish(r)}>調整</button>
                        <button type="button" onClick={() => acts.reject(r)}>見送り</button>
                      </div>
                    )}
                  </article>
                )}
              </Fragment>
            );
          })}
        </div>
      </>)}
    </div>
  );
}
