// ★席種のタブ（Agoora 12/1 19:21 の要望・案＝画面だけ・DB を知らない純関数）: レジの床（卓の一覧）を席種で絞る。
//   タブ＝「すべて」＋その店の有効な席に 1 つ以上ある席種。席種が 1 つだけ（または席が 0）の店ではタブを出さない（[] を返す）。
//   空席は隠さない（タブで絞るだけ）。数え方は床の見出し「使用中 N / M卓」と同じ＝使用中＝その席を主の席とする会計前の伝票がある（相席で足した席は数えない）・全部＝一覧に出ている席の数。
//   席種の値は seats.kind（CHECK で '卓'／'カウンター'／'VIP'・null 可）。null は '卓' として扱う（料金の pricing_resolve・サービス率の serviceRateForSeatOf・席移動の rankOf と同じ読み）。
export const SEAT_TAB_ALL = "all";
/** 並び＝カウンター → 卓 → VIP（Agoora の言い方の順）。この外の値（今は CHECK で入らない）は一覧に出てきた順で後ろに */
export const SEAT_KIND_ORDER: readonly string[] = ["カウンター", "卓", "VIP"];
export const SEAT_KIND_DEFAULT = "卓";

export type SeatTab = { key: string; label: string; used: number; total: number };

/** 席種の鍵（null・空は '卓'） */
export function seatKindKeyOf(kind: string | null | undefined): string {
  const k = (kind ?? "").trim();
  return k === "" ? SEAT_KIND_DEFAULT : k;
}

/** タブの一覧（先頭は「すべて」）。席種が 2 つ未満なら []（タブを出さない） */
export function seatTabsOf(seats: readonly { id: string; kind: string | null }[], openMap: Readonly<Record<string, string>>): SeatTab[] {
  const byKind = new Map<string, { used: number; total: number }>();
  let used = 0;
  for (const s of seats) {
    const k = seatKindKeyOf(s.kind);
    const row = byKind.get(k) ?? { used: 0, total: 0 };
    row.total += 1;
    if (openMap[s.id]) { row.used += 1; used += 1; }
    byKind.set(k, row);
  }
  if (byKind.size < 2) return [];
  const rank = (k: string) => { const i = SEAT_KIND_ORDER.indexOf(k); return i < 0 ? SEAT_KIND_ORDER.length : i; };
  const appear = [...byKind.keys()];
  const kinds = appear.slice().sort((a, b) => rank(a) - rank(b) || appear.indexOf(a) - appear.indexOf(b));
  return [
    { key: SEAT_TAB_ALL, label: "すべて", used, total: seats.length },
    ...kinds.map((k) => ({ key: k, label: k, ...byKind.get(k)! })),
  ];
}

/** 選んだタブで席を絞る（「すべて」・タブが無い店・無い鍵は全部＝並びは元のまま） */
export function seatsOfTab<T extends { kind: string | null }>(seats: readonly T[], tab: string, tabs: readonly SeatTab[]): T[] {
  if (tab === SEAT_TAB_ALL || !tabs.some((t) => t.key === tab)) return seats.slice();
  return seats.filter((s) => seatKindKeyOf(s.kind) === tab);
}

/** ★v2（Agoora 12/1 19:26）: 床に並べる群。「すべて」のタブ（タブのある店）＝席種ごとの見出し（席種の名前＋使用中 n / m）つきの群をタブの順で・その店に無い席種の群は作らない。
 *  席種のタブを選んだ時・タブの無い店（席種が 1 つ）＝見出し無しの 1 群（今のまま）。群の中の並びは元のまま（sort_order） */
export type SeatGroup<T> = { key: string; head: { label: string; used: number; total: number } | null; seats: T[] };
export function seatGroupsOf<T extends { kind: string | null }>(seats: readonly T[], tab: string, tabs: readonly SeatTab[]): SeatGroup<T>[] {
  if (tabs.length === 0) return [{ key: SEAT_TAB_ALL, head: null, seats: seats.slice() }];
  if (tab !== SEAT_TAB_ALL && tabs.some((t) => t.key === tab)) return [{ key: tab, head: null, seats: seatsOfTab(seats, tab, tabs) }];
  return tabs.filter((t) => t.key !== SEAT_TAB_ALL).map((t) => ({
    key: t.key, head: { label: t.label, used: t.used, total: t.total }, seats: seats.filter((s) => seatKindKeyOf(s.kind) === t.key),
  }));
}

/** ★v2: VIP の席か＝seats.kind が 'VIP' そのもの（0005:106 の CHECK で 3 値に決まっている・店は足せない）。料金の区分（checks.category_name）や席の名前では見ない */
export function isVipSeatOf(kind: string | null | undefined): boolean {
  return kind === "VIP";
}

/** 覚えていたタブを今のタブに合わせる（無い席種・タブが無い店・壊れた値は「すべて」） */
export function seatTabRestoreOf(saved: unknown, tabs: readonly SeatTab[]): string {
  return typeof saved === "string" && tabs.some((t) => t.key === saved) ? saved : SEAT_TAB_ALL;
}

/** 端末で覚える鍵（店ごと） */
export function seatTabStorageKeyOf(storeId: string): string {
  return `nox.register.seatTab.${storeId || "-"}`;
}
