"use client";

// E8-1 ⑤（E8 裁定・レジ改善設計 v1 §⑤）: キャスト選択の共通部品 CastPicker。
// 検索（源氏名部分一致）＋写真グリッド（CastAvatar 大判）＋並び＝名前順で固定（裁定107）。
// ★表示と選択の UI だけを持つ純部品＝金額・RPC・選択の意味づけ（単選/複選/重み）は呼び出し側の責務。
//   置換4箇所（指名料 select／按分チップ manage・kiosk／claimPick）＋タップ時モーダル（#8）で共用。
//   「本日出勤」は punches 由来の近似（呼び出し側が Set で渡す・表示順とバッジのみ＝金額に一切関与しない）。
// ★裁定322（2026-09-29・便 X-11-5）: grouped を渡したレジの面は、並びと表示を共通化＝
//   ①接客中／場内／着卓中 → ②出勤中（in 打刻あり・out なし） → ③未出勤（シフトあり） → ④未出勤。各群は名前順（並びは lib の castPickerOrder 1 本）。
//   ①②は状態バッジ・③④はグレー＋「未出勤」ラベルで既定は折りたたみ「未出勤を表示（n 人）」。チップ（モーダル）の既定は「出勤中」。
//   検索中は未出勤も一緒に出す（探している人が折りたたみの中で見つからないのを防ぐ）。grouped を渡さない面（シフト追加・予約・kiosk）は従来どおり名前順。
import { useMemo, useState } from "react";
import CastAvatar from "@/components/ui/cast-avatar";
import * as t from "@/lib/nox/ui/theme";
import { castPickerOrder, castStatusOf, castStatusLabelOf, lateContactLabelOf, CAST_STATUS_LABEL, CAST_STATUS_ORDER, CAST_STATUS_TONE, offDutyToggleLabelOf, castPickerEmptyTextOf, type CastPickGroup, type CastStatus } from "@/lib/nox/register/cast-picker-order"; // ★便 M2 M-18: 状態 5 つ（待機中・着卓中・出勤予定・遅刻・退勤／休み）
import { ROSTER_CHIPS, servingBadgeOf, servingLabelOf } from "@/lib/nox/register/seat-roster"; // ★便 S（S-6 ①）: チップ 出勤中／全員・他卓の「着卓中（B2）」

export type PickerCast = { id: string; name: string };

// E8-1d: 種別付きバッジ（本指名=gold／場内=gold2／同伴・フリー=muted）。呼び出し側が判定して渡す＝
//   本部品は表示のみ（判定ロジックを持たない）。エントリがある id は「着卓中」の代わりにこれを出す。
export type PickerBadge = { label: string; tone: "gold" | "gold2" | "muted" | "ok" | "blue" | "bad"; order?: number }; // ★便 M2 M-18: ok＝待機中（緑）・blue＝出勤予定（青）・bad＝遅刻（赤）・order＝並び（あれば名前順の前に効く）
const BADGE_STYLE: Record<PickerBadge["tone"], { color: string; borderColor: string }> = {
  gold: { color: "var(--gold)", borderColor: "rgba(212, 175, 55, .5)" },
  gold2: { color: "var(--gold2)", borderColor: "rgba(201, 162, 74, .45)" },
  muted: { color: "var(--sub)", borderColor: "var(--line2)" },
  ok: { color: "var(--ok)", borderColor: "rgba(119, 186, 131, .45)" },
  blue: { color: "var(--primary)", borderColor: "rgba(79, 140, 255, .45)" },
  bad: { color: "var(--bad)", borderColor: "rgba(217, 138, 138, .5)" },
};

/** ★便 X13-G W-4: この伝票での指名区分（本指名／場内／フリー）→ 担当中タブのチップ（色は既存トークン 3 種） */
export const NOM_KIND_BADGE: Record<"hon" | "jonai" | "free", PickerBadge> = {
  hon: { label: "本指名", tone: "gold" },
  jonai: { label: "場内", tone: "gold2" },
  free: { label: "フリー", tone: "muted" },
};
export function nomKindBadgesOf(kinds: Record<string, "hon" | "jonai" | "free">, seatedIds: Iterable<string>): Map<string, PickerBadge> {
  const m = new Map<string, PickerBadge>();
  for (const id of seatedIds) { const k = kinds[id]; if (k) m.set(id, NOM_KIND_BADGE[k]); }
  return m;
}

/** ★裁定384（GV-B W-14・2026-10-15）: 既定チップ＝この伝票を担当中（seated）がいれば「担当中」→いなければ「出勤中」→それも 0 なら「すべて」 */
export function pickerDefaultChipOf(i: { seated: number; working: number }): "seated" | "working" | "" {
  return i.seated > 0 ? "seated" : i.working > 0 ? "working" : "";
}

export default function CastPicker({
  casts, photoUrls, seatedIds, todayIds, attendIds, servingIds, shiftIds, lateIds, outIds, lateEta, rankNames, chips = false, grouped = false,
  selectedIds, badges, seatedBadges, onPick, size = 44, dense = false, defaultChip, servingSeat, chipSet, selTone,
}: {
  /** ★便 S（S-6 ①）: 他卓に着いている人の卓名（cast_id → 「B2」）＝ラベル「着卓中（B2）」。無い id は「着卓中」 */
  servingSeat?: Map<string, string>;
  /** ★便 S（S-6 ①）: "two"＝チップを「出勤中（既定）／全員」の 2 つにする（レジの指名・席） */
  chipSet?: "two";
  /** ★便 X13-G W-4: 「担当中」タブでだけ出す区分チップ（本指名／場内／フリー）＝着卓中の代わり。他のタブは状態チップのまま */
  seatedBadges?: Map<string, PickerBadge>;
  /** ★裁定384: 既定チップ（pickerDefaultChipOf）。省略＝従来（grouped＆chips なら出勤中） */
  defaultChip?: "" | "working" | "seated";
  casts: PickerCast[];
  /** 署名 URL の Map（無い環境＝kiosk は頭文字アバターへ自動フォールバック） */
  photoUrls?: Map<string, string>;
  /** 着卓中（この伝票の指名・按分重み>0）＝最優先で先頭＋「着卓中」バッジ */
  seatedIds?: Set<string>;
  /** 打刻（最終打刻が 'in' の近似）＝「打刻」バッジ（★B3 裁定209: attendance が正・打刻のみはこの語）。★裁定322: grouped では ②出勤中 の判定 */
  todayIds?: Set<string>;
  /** ★B3 裁定209（#64）: 営業日の attendance（shukkin/dohan/late）にある＝「出勤中」バッジ */
  attendIds?: Set<string>;
  /** ★B3 裁定211（#64）: 他卓の open 伝票の名簿に載る＝「接客中」バッジ（自伝票は seatedIds＝着卓中が優先） */
  servingIds?: Set<string>;
  /** ★裁定322: 当日の確定シフトがある id（③未出勤（シフトあり）の判定） */
  shiftIds?: Set<string>;
  /** ★便 M2 M-18: 遅刻（シフトの開始を過ぎても打刻なし）・退勤（最終打刻 out）＝grouped の状態に使う */
  lateIds?: Set<string>;
  outIds?: Set<string>;
  /** ★便 M2 M-18（補遺）: 遅刻連絡の見込み（cast_id → HH:MM・空＝見込みなし）＝「遅刻連絡 見込み HH:MM」 */
  lateEta?: Map<string, string>;
  /** ★B3 裁定210（#64）: ランク名（cast_ranks が読めた id だけ・無い id／ロールでは要素を出さない） */
  rankNames?: Map<string, string>;
  /** ★B3 裁定212（R34）: チップ＝絞込。★裁定322: grouped では［出勤中］（既定）［担当中］［すべて］ */
  chips?: boolean;
  /** ★裁定322: レジの共通の並び（①〜④の群＋未出勤の折りたたみ） */
  grouped?: boolean;
  /** 選択中（単選でも Set で渡す） */
  selectedIds?: Set<string>;
  /** ★便 D の直し 3（相談役 12/21 夜の 3）: "blue"＝選んだ札を青の枠・白の太字（開卓の指名の窓だけ）・無い時は今の金のまま */
  selTone?: "blue";
  /** E8-1d: 種別付きバッジ（あれば「着卓中」より優先表示・並びは着卓中と同じ最優先群） */
  badges?: Map<string, PickerBadge>;
  onPick: (id: string) => void;
  size?: number;
  dense?: boolean;
}) {
  const [q, setQ] = useState("");
  // ★B3 裁定212: チップの絞込。★裁定322: grouped かつ chips の既定は「出勤中」（working）
  const [chip, setChip] = useState<"" | "attend" | "seated" | "working">(defaultChip ?? (grouped && chips ? "working" : "")); // ★裁定384: 既定＝担当中→出勤中→すべて
  const [offOpen, setOffOpen] = useState(false);
  const needle = q.trim();
  const sorted = useMemo(() => {
    const base = [...casts].filter((c) => needle === "" || c.name.includes(needle));
    if (grouped) {
      // ★裁定322: ①〜④の群 → 名前順（種別バッジのある id は名簿＝①に含める）
      const seated = new Set<string>([...(seatedIds ?? []), ...(badges ? [...badges.keys()] : [])]);
      return castPickerOrder(base, { seatedIds: seated, servingIds, punchedInIds: todayIds, shiftIds, lateIds, outIds })
        .filter((c) => chip === "" || chip === "working" ? true : chip === "seated" ? (seatedIds?.has(c.id) ?? false) : c.working);
    }
    // ★0121（裁定107 段1-(1)）: grouped でない面は名前順で固定（選択・着卓・出勤は枠色とバッジのみ）
    return base
      .filter((c) => chip === "" || (chip === "attend" ? (attendIds?.has(c.id) ?? false) : (seatedIds?.has(c.id) ?? false)))
      .sort((a, b) => (badges?.get(a.id)?.order ?? 9) - (badges?.get(b.id)?.order ?? 9) || a.name.localeCompare(b.name, "ja")) // ★便 M2 M-18: バッジに並び（order）があれば状態の順→名前順
      .map((c) => ({ ...c, group: 1 as CastPickGroup, working: true }));
  }, [casts, needle, chip, grouped, attendIds, seatedIds, servingIds, todayIds, shiftIds, lateIds, outIds, badges]);
  const working = grouped ? sorted.filter((c) => c.working) : sorted;
  const offDuty = grouped ? sorted.filter((c) => !c.working) : [];
  // 「出勤中」チップでは未出勤を出さない（検索中は探せるように出す）。それ以外は折りたたみ（検索中は開く）
  const showOffSection = grouped && offDuty.length > 0 && (chip !== "working" || needle !== "");
  const offVisible = showOffSection && (offOpen || needle !== "");

  // ★便 M5 M-48（2026-10-30）: 他卓に着卓中のバッジ＝2 段（着卓中／卓名）。卓名は max-width 100％＋省略記号・title に全文「着卓中（テーブル10番席）」。
  const servingBadge = (id: string, seat: string | null | undefined) => {
    const b = servingBadgeOf(seat);
    return (
      <span data-serving-badge={id} title={b.title} style={{ ...t.tag, fontSize: 9.5, padding: "1px 7px", color: "var(--gold2)", borderColor: "rgba(201, 162, 74, .45)", display: "grid", maxWidth: "100%", boxSizing: "border-box", lineHeight: 1.25, textAlign: "center" }}>
        <span>{b.top}</span>
        {b.seat && <span data-serving-seat="1" style={{ display: "block", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: "100%" }}>{b.seat}</span>}
      </span>
    );
  };
  const card = (c: { id: string; name: string; group: CastPickGroup; working: boolean }) => {
    const sel = selectedIds?.has(c.id) ?? false;
    const seated = seatedIds?.has(c.id) ?? false;
    const today = todayIds?.has(c.id) ?? false;
    const attend = attendIds?.has(c.id) ?? false;
    const serving = servingIds?.has(c.id) ?? false;
    const rank = rankNames?.get(c.id) ?? null;
    const off = grouped && !c.working;
    // ★B3 裁定209/211: 状態語の優先＝着卓中（自伝票）＞接客中（他卓）＞出勤中＞打刻。★裁定322: grouped では in 打刻あり＝「出勤中」・③④＝「未出勤」
    // ★便 X13-G W-4: grouped（レジ）では「接客中」も「着卓中」に統一
    // ★便 M2 M-18: grouped（レジ）は状態 5 つ＝待機中（緑）・着卓中（金）・出勤予定（青）・遅刻（赤）・退勤／休み（グレー）
    const sets = { seatedIds, servingIds, punchedInIds: todayIds, shiftIds, lateIds, outIds };
    const status = grouped ? castStatusOf(c.id, sets) : null;
    const etaLabel = status === "late" && lateEta?.has(c.id) ? lateContactLabelOf(lateEta.get(c.id)) : null; // ★便 M2 M-18（補遺）
    const stateLabel = seated ? "着卓中" : serving ? (grouped ? servingLabelOf(servingSeat?.get(c.id)) : "接客中") : grouped ? etaLabel ?? castStatusLabelOf(c.id, sets) : attend ? "出勤中" : today ? "打刻" : null;
    const serving2 = !seated && serving && grouped; // ★便 M5 M-48: 他卓の「着卓中（卓名）」はカード幅に収まる 2 段バッジ（1 段目＝着卓中・2 段目＝卓名を省略記号・title に全文） // ★便 S（S-6 ①）: 他卓＝「着卓中（B2）」
    const stateTone = status ? BADGE_STYLE[CAST_STATUS_TONE[status]] : null;
    const badge = badges?.get(c.id) ?? (chip === "seated" ? seatedBadges?.get(c.id) ?? null : null);
    return (
      <button
        key={c.id}
        type="button"
        onClick={() => onPick(c.id)}
        aria-pressed={sel}
        style={{
          display: "flex", flexDirection: "column", alignItems: "center", gap: 4,
          padding: "9px 4px", borderRadius: 11, cursor: "pointer", fontFamily: "inherit",
          minWidth: 0, maxWidth: "100%", boxSizing: "border-box", // ★便 M5 M-48: グリッドの min-width（94／78px）で崩さない＝中身（バッジ）がカード幅に収まる
          // 選択状態は .nox-chip.on と同言語（--goldface2 地＋gold 枠＋champ 文字）
          // ★DP2 T2: 生 hex #1B1710 → var(--goldface2)（値は同一＝見た目不変）。
          background: sel ? (selTone === "blue" ? "var(--primary-soft)" : "var(--goldface2)") : "var(--card2)",
          border: sel ? (selTone === "blue" ? "1.5px solid var(--primary-fill)" : "1px solid var(--gold)") : "1px solid var(--line)",
          color: sel ? (selTone === "blue" ? "var(--ink)" : "var(--champ)") : off ? "var(--sub)" : "var(--ink)",
          opacity: off && !sel ? 0.7 : 1, // ★裁定322: 未出勤はグレー
        }}
      >
        <CastAvatar name={c.name} url={photoUrls?.get(c.id)} size={size} />
        <span style={{ fontSize: 12, fontWeight: sel && selTone === "blue" ? 800 : 700, lineHeight: 1.2 }}>{c.name}</span>
        {/* ★B3 裁定210: ランク名＝読めた id だけ（要素ごと非表示・空チップは出さない） */}
        {rank && <span style={{ fontSize: 10, color: "var(--sub)", lineHeight: 1.1 }}>{rank}</span>}
        {badge && (
          // E8-1d: 種別付きバッジ（呼び出し側判定・「着卓中」より優先）。★裁定415（S-7）: 他卓に着卓中なら「着卓中（A3）」も並べて出す（指名を入れても着卓情報を消さない）
          <span style={{ ...t.tag, fontSize: 9.5, padding: "1px 7px", ...BADGE_STYLE[badge.tone] }}>
            {badge.label}
          </span>
        )}
        {badge && serving && grouped && servingBadge(c.id, servingSeat?.get(c.id))}
        {!badge && serving2 && servingBadge(c.id, servingSeat?.get(c.id))}
        {!badge && !serving2 && stateLabel && (
          <span style={{
            ...t.tag, fontSize: 9.5, padding: "1px 7px",
            // 着卓中／接客中＝gold2 系・出勤中／打刻＝ok 系・未出勤＝muted（既存の色の範囲内・新色なし）
            ...(stateTone ?? {
              color: (seated || serving) ? "var(--gold2)" : off ? "var(--sub)" : "var(--ok)",
              borderColor: (seated || serving) ? "rgba(201, 162, 74, .45)" : off ? "var(--line2)" : "rgba(119, 186, 131, .45)",
            }),
          }}>
            {stateLabel}
          </span>
        )}
      </button>
    );
  };
  // ★便 S（S-6 ④）: 格子は globals.css .nox-castgrid（auto-fill 94／dense 78・≤430px は 3 列）
  const chipOptions = chipSet === "two" ? ROSTER_CHIPS : grouped
    ? ([["working", "出勤中"], ["seated", "担当中"], ["", "すべて"]] as const)
    : ([["", "すべて"], ["attend", "出勤中"], ["seated", "担当中"]] as const);

  const allLabel = (chipOptions.find(([k]) => k === "")?.[1]) ?? "すべて";
  const emptyText = castPickerEmptyTextOf({ grouped: !!grouped, chip, allLabel, workingCount: working.length, offCount: offDuty.length, offVisible, needle }); // ★門 8

  return (
    <div>
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="キャストを検索"
        aria-label="キャストを検索"
        style={{ ...t.input, width: "100%", maxWidth: 260, marginBottom: 8 }}
      />
      {grouped && (/* ★便 M2 M-18（補遺）: キャスト一覧の上に凡例 1 行（状態の色＝既存トークン・並びも同じ順） */
        <div data-cast-status-legend="1" style={{ display: "flex", flexWrap: "wrap", gap: 4, marginBottom: 8 }}>
          {(Object.keys(CAST_STATUS_ORDER) as CastStatus[]).map((k) => (
            <span key={k} style={{ ...t.tag, fontSize: 9.5, padding: "1px 7px", ...BADGE_STYLE[CAST_STATUS_TONE[k]] }}>{k === "off" ? "退勤／休み" : CAST_STATUS_LABEL[k]}</span>
          ))}
        </div>
      )}
      {chips && (
        <div className="nox-seg" style={{ display: "inline-flex", marginBottom: 8 }}>
          {chipOptions.map(([k, label]) => (
            <button key={k} type="button" className={chip === k ? "on" : ""} onClick={() => setChip(k)}>{label}</button>
          ))}
        </div>
      )}
      <div className="nox-castgrid" data-dense={dense ? "1" : undefined}>
        {working.map(card)}
        {emptyText && (/* ★門 8（相談役 12/12 19:20 の 2・3）: チップの名前にそろえた字・折りたたみだけに人がいる時は案内（castPickerEmptyTextOf） */
          <p style={{ fontSize: 12, color: "var(--sub)", gridColumn: "1 / -1", margin: 0 }} data-cast-pick-empty={working.length === 0 && offDuty.length > 0 ? "off-only" : "none"}>
            {emptyText}
          </p>
        )}
      </div>
      {/* ★裁定322: 未出勤（③シフトあり → ④）＝既定は折りたたみ */}
      {showOffSection && (
        <div style={{ marginTop: 8 }}>
          {needle === "" && (
            <button type="button" style={{ ...t.btnGhost, ...t.btnSm }} aria-expanded={offOpen} onClick={() => setOffOpen((v) => !v)}>
              {offDutyToggleLabelOf(offDuty.length, offOpen)}
            </button>
          )}
          {offVisible && <div className="nox-castgrid" data-dense={dense ? "1" : undefined} style={{ marginTop: 8 }}>{offDuty.map(card)}</div>}
        </div>
      )}
    </div>
  );
}
