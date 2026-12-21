"use client";

// ★裁定591（N-3）: 開卓の「お客様を選ぶ」の窓の 2 段目＝指名のキャスト（同じ窓の中で中身が替わる＝窓を重ねない・Q1）。
//   上から：選んだお客様 → 担当（591-b・未出勤の印）→ ほかのキャスト（レジの共通の CastPicker＝並び・出勤中／全員のチップ・未出勤の折りたたみ）→ 選んだ人ごとの種別（本指名／場内／同伴・初めは本指名＝591-e）→ ボタン。
//   この部品は選ぶだけ（RPC を呼ばない）。送るのは開卓の確定（register-board の confirmOpenSeat）。
import { useMemo, useState } from "react";
import CastAvatar from "@/components/ui/cast-avatar";
import CastPicker from "@/components/nox/cast-picker";
import * as t from "@/lib/nox/ui/theme";
import { castStatusLabelOf, type CastPickSets } from "@/lib/nox/register/cast-picker-order";
import {
  OPEN_NOM_BACK, OPEN_NOM_DECIDE, OPEN_NOM_KINDS, OPEN_NOM_KIND_LABEL, OPEN_NOM_OFF, OPEN_NOM_OTHERS, OPEN_NOM_SKIP, OPEN_NOM_TANTOU,
  openNomOrderOf, setOpenNomKind, toggleOpenNom, type OpenNom,
} from "@/lib/nox/register/open-nominate";

export default function OpenNominateStep({ customerName, casts, photoUrls, tantou, sets, servingSeat, initial, busy = false, onDecide, onBack }: {
  /** ★便 D: 省ける（開卓の窓の［＋ 指名を追加する］から開く時＝お客様なしでも選べる） */
  customerName?: string;
  casts: { id: string; name: string }[];
  photoUrls?: Map<string, string>;
  /** 担当（付けた順・tantouOf 済み） */
  tantou: string[];
  sets: CastPickSets;
  servingSeat?: Map<string, string>;
  /** 初めの選び（initialOpenNomsOf か、開卓の窓の「変更」で戻った時の今の選び） */
  initial: OpenNom[];
  busy?: boolean;
  /** 決める（空＝指名なし＝591-a の飛ばす） */
  onDecide: (noms: OpenNom[]) => void;
  /** お客様を選び直す（1 段目へ）。★便 D: 省ける（省くと「お客様を選び直す」を出さない） */
  onBack?: () => void;
}) {
  const [noms, setNoms] = useState<OpenNom[]>(initial);
  const order = useMemo(() => openNomOrderOf(casts, tantou, sets), [casts, tantou, sets]);
  const sel = useMemo(() => new Set(noms.map((n) => n.castId)), [noms]);
  const nameOf = (id: string) => casts.find((c) => c.id === id)?.name ?? "";
  const tantouSet = new Set(tantou);
  const pick = (id: string) => setNoms((v) => toggleOpenNom(v, id, tantou));
  const seg = (on: boolean) => ({ ...(on ? t.btnGold : t.btnGhost), ...t.btnSm, minHeight: 36, padding: "4px 12px", fontWeight: 800 });

  return (
    <div data-open-nom="1" data-open-nom-count={noms.length}>
      {customerName && <p style={{ fontSize: 13, margin: "4px 0 10px" }} data-open-nom-cust="1">お客様：<b style={{ color: "var(--champ)" }}>{customerName}</b></p>}
      {order.tantou.length > 0 && (
        <div data-open-nom-tantou="1" style={{ marginBottom: 12 }}>
          <div style={{ fontSize: 11, fontWeight: 800, color: "var(--ink)", marginBottom: 6 }}>{OPEN_NOM_TANTOU}</div>
          <div className="nox-castgrid" data-dense="1">
            {order.tantou.map((c) => {
              const on = sel.has(c.id);
              return (
                <button key={c.id} type="button" aria-pressed={on} disabled={busy} onClick={() => pick(c.id)} data-open-nom-tantou-id={c.id} data-open-nom-off={c.working ? undefined : "1"}
                  style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 4, padding: "9px 4px", borderRadius: 11, cursor: "pointer", fontFamily: "inherit", minWidth: 0, maxWidth: "100%", boxSizing: "border-box",
                    background: on ? "var(--primary-soft)" : "var(--card2)", border: on ? "1.5px solid var(--primary-fill)" : "1px solid var(--line)", color: "var(--ink)", fontWeight: on ? 800 : undefined }}>{/* ★便 D の直し 3（相談役 12/21 夜の 3）: 選んだ札は青の枠・名前は白の太字（金は題とヘルプだけ） */}
                  <CastAvatar name={c.name} url={photoUrls?.get(c.id)} size={44} />
                  <span style={{ fontSize: 12, fontWeight: 700, lineHeight: 1.2 }}>{c.name}</span>
                  <span style={{ ...t.tag, fontSize: 9.5, padding: "1px 7px", color: c.working ? "var(--ok)" : "var(--sub)" }}>{c.working ? castStatusLabelOf(c.id, sets) : OPEN_NOM_OFF}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
      <div data-open-nom-others="1" style={{ marginBottom: 12 }}>
        <div style={{ fontSize: 11, fontWeight: 800, color: "var(--ink)", marginBottom: 6 }}>{OPEN_NOM_OTHERS}</div>{/* ★便 D の直し 3: 小見出しの金をやめる */}
        <CastPicker casts={order.others} photoUrls={photoUrls} todayIds={sets.punchedInIds as Set<string> | undefined} servingIds={sets.servingIds as Set<string> | undefined}
          shiftIds={sets.shiftIds as Set<string> | undefined} lateIds={sets.lateIds as Set<string> | undefined} outIds={sets.outIds as Set<string> | undefined}
          grouped chips chipSet="two" defaultChip="working" dense selectedIds={sel} selTone="blue" servingSeat={servingSeat} onPick={(id) => { if (!busy) pick(id); }} />
      </div>
      {noms.length > 0 && (
        <div className="nox-inset" data-open-nom-picked="1" style={{ padding: "8px 12px", marginBottom: 12, display: "grid", gap: 8 }}>
          {noms.map((n) => (
            <div key={n.castId} data-open-nom-row={n.castId} data-open-nom-kind={n.kind} style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <span style={{ fontWeight: 700, minWidth: 72 }}>{nameOf(n.castId)}{tantouSet.has(n.castId) ? <span style={{ fontSize: 10.5, color: "var(--sub)", marginLeft: 4 }}>担当</span> : null}</span>
              <span style={{ display: "inline-flex", gap: 4 }}>
                {OPEN_NOM_KINDS.map((k) => (
                  <button key={k} type="button" aria-pressed={n.kind === k} disabled={busy} style={seg(n.kind === k)} data-open-nom-set={k} onClick={() => setNoms((v) => setOpenNomKind(v, n.castId, k))}>{OPEN_NOM_KIND_LABEL[k]}</button>
                ))}
              </span>
              <button type="button" className="nox-link" disabled={busy} style={{ background: "none", border: 0, fontSize: 12.5, cursor: "pointer", color: "var(--sub)" }} data-open-nom-x={n.castId} onClick={() => pick(n.castId)}>外す</button>
            </div>
          ))}
        </div>
      )}
      <div style={{ ...t.btnRow48, flexWrap: "wrap" }}>
        <button type="button" style={{ ...t.btnPrimary56, opacity: busy || noms.length === 0 ? 0.5 : 1 }} disabled={busy || noms.length === 0} data-open-nom-decide="1" onClick={() => onDecide(noms)}>{OPEN_NOM_DECIDE}</button>
        <button type="button" style={t.btnSecondary48} disabled={busy} data-open-nom-skip="1" onClick={() => onDecide([])}>{OPEN_NOM_SKIP}</button>
      </div>
      {onBack && <div style={{ textAlign: "center", marginTop: 8 }}>
        <button type="button" className="nox-link" disabled={busy} style={{ background: "none", border: 0, fontSize: 13, cursor: "pointer", color: "var(--sub)" }} data-open-nom-back="1" onClick={onBack}>{OPEN_NOM_BACK}</button>
      </div>}
    </div>
  );
}
