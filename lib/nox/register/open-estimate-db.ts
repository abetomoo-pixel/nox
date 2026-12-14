// ★束 N の 1 節 版 2（開卓の窓の金額・相談役 12/9 の決め D-1／D-2）: 開卓の窓の見込み＝開卓の直後の伝票の合計（1 円も違わない）。DB を知らない純関数。
//   見込みの額は DB の check_open_estimate（mig 03xx・番号は未予約＝仮）が、本物の check_open → check_set_nominations →（時間が自動の店）check_time_charge_apply を
//   保存点の中で呼び、check_group_due(…, 'A') と入った行を読んで戻した物＝見込みの式を画面に持たない。ここは返りを行に並べるだけ。
//   合計＝返りの due（DB の check_group_due）そのまま。内訳の段（小計・サービス料・消費税）は、開卓の後に明細の集計（register-board の data-sum-*）が出すのと同じ dueBreakdownOf を
//   返りの行と凍結の値に当てた物。端数調整＝due から他の段を引いた残り＝足すと必ず due（入金の窓 pay-breakdown.ts と同じ作り）。
//   行の名前＝伝票の明細に入る名前そのまま（決め D-2：name_snapshot＝セット料金(60分)・VIP の行はルール名か「VIPチャージ」・本指名料・場内指名料・同伴料）。
//   開卓の引数は openCheckArgsOf 1 つから作り、開卓の確定（confirmOpenSeat）と見込みが同じ物を送る。
import { dueBreakdownOf, type DueBreakdown } from "@/lib/nox/check-calc";
import { taxMarkOf } from "@/lib/nox/register/open-estimate";

export type OpenEstLine = {
  name: string; kind: string; fee_kind: string | null; qty: number; unit: number; total: number;
  all_in: boolean | null; tax_category: string | null; cast_id: string | null; pay_group?: string | null;
};
export type OpenEstSnap = {
  service_rate: number; round_unit: number; round_mode: string;
  business_tax_status: string | null; price_display: string | null; tax_rounding: string | null; started_at?: string;
};
export type OpenEstResult =
  | { ok: true; due: number; lines: OpenEstLine[]; snap: OpenEstSnap }
  | { ok: false; reason: string };

export type OpenEstRowKey = "item" | "allin" | "net" | "service" | "tax" | "rounding";
export type OpenEstRow = {
  key: OpenEstRowKey;
  /** 行の名前（品目＝伝票の明細の名前そのまま） */
  label: string;
  /** 単価×数・キャストの名前ほか（無ければ省く） */
  detail?: string;
  /** 行の下の小さい注 */
  note?: string;
  amount: number;
  /** true＝合計に足す段（和が due）・false＝品目（小計の中身） */
  summed: boolean;
  /** 品目の fee_kind（data 属性・検査用） */
  feeKind?: string | null;
};
export type OpenEstView = {
  due: number;
  dueLabel: string;
  rows: OpenEstRow[];
  /** 内税の店の「うち消費税」（足さない・0 なら null） */
  taxIncluded: number | null;
  /** 足す行の和（＝due） */
  sum: number;
  /** 画面の dueBreakdownOf が DB の due と同じか（違えば端数調整の行が差を吸う＝検査で 0 を見る） */
  mirrorDue: number;
};

export const OPEN_EST_DUE_LABEL = "合計見込み（税込）";
/** ★字の便 1（Agoora 12/14・開卓の窓の案への足し）: 「開卓時に 1 回」の小さい行をやめ、VIP の行の名前に「（1 回）」を寄せる */
export const OPEN_EST_VIP_SUFFIX = "（1 回）";
/** ★字の便 2（#10）: 行の名前から（卓ごと）（人ごと）を外し「VIP 料金（1 回）」の形に寄せる */
export const openEstVipLabelOf = (name: string): string => { const n = name.replace(/（(卓ごと|人ごと)）/g, "").trim(); return n.endsWith(OPEN_EST_VIP_SUFFIX) ? n : `${n}${OPEN_EST_VIP_SUFFIX}`; };
export const OPEN_EST_FOLD_OPEN = "内訳を見る";
export const OPEN_EST_FOLD_CLOSE = "内訳を閉じる";
export const OPEN_EST_LOADING = "計算中…";
export const OPEN_EST_BUSY = "この卓は開いています";
export const OPEN_EST_NG = "見込みを出せませんでした（開卓の時に案内が出ます）";

const yenOf = (n: number) => "¥" + n.toLocaleString();

/** 開卓の人数の欄 → 送る値（空欄＝null＝関数の既定・正の整数でない＝"bad"＝送らない）。confirmOpenSeat の読み方と同じ */
export function openPeopleOf(raw: string): number | null | "bad" {
  const s = raw.trim();
  if (s === "") return null;
  const n = Number(s);
  return Number.isInteger(n) && n > 0 ? n : "bad";
}

/** check_open に送る引数（開卓の確定と見込みで共用）。段階 1（注文のみ）はルールと区分を送らない（★0231 と同じ） */
export function openCheckArgsOf(i: { seatId: string; people: number | null; ruleSel: string; catSel: string; orderOnly: boolean }): {
  p_seat_id: string; p_people: number | null; p_nom_type: "free"; p_set_rule_id?: string; p_category_id?: string;
} {
  return {
    p_seat_id: i.seatId, p_people: i.people, p_nom_type: "free",
    ...(i.ruleSel && !i.orderOnly ? { p_set_rule_id: i.ruleSel } : {}),
    ...(i.catSel && !i.orderOnly ? { p_category_id: i.catSel } : {}),
  };
}

/** check_open_estimate に送る引数＝check_open の引数（同じ物）＋開卓で送る指名の名簿（check_set_nominations に送るのと同じ物・無ければ []） */
export function openEstimateArgsOf(a: ReturnType<typeof openCheckArgsOf>, nominations: readonly unknown[]): {
  p_seat_id: string; p_people: number | null; p_set_rule_id: string | null; p_category_id: string | null; p_nominations: unknown[];
} {
  return { p_seat_id: a.p_seat_id, p_people: a.p_people, p_set_rule_id: a.p_set_rule_id ?? null, p_category_id: a.p_category_id ?? null, p_nominations: [...nominations] };
}

/** 返りの行と凍結の値 → 開卓の窓の行。castNameOf＝指名料・同伴料の行に出す名前 */
export function openEstimateViewOf(r: { due: number; lines: readonly OpenEstLine[]; snap: OpenEstSnap }, castNameOf: (id: string) => string | null | undefined = () => null): OpenEstView {
  const lines = r.lines.filter((l) => (l.pay_group ?? "A") === "A");
  const bd: DueBreakdown = dueBreakdownOf(lines.map((l) => ({ line_total: l.total, kind: l.kind, tax_category: l.tax_category ?? "taxable_10", fee_kind: l.fee_kind, all_in: !!l.all_in })), r.snap);
  const mark = taxMarkOf(bd.excluded);
  const detailOf = (l: OpenEstLine) => {
    const who = l.cast_id ? castNameOf(l.cast_id) : null;
    const qty = l.qty > 1 ? `${yenOf(l.unit)}×${l.qty}` : null;
    return [who, qty].filter(Boolean).join("・") || undefined;
  };
  const items: OpenEstRow[] = lines.filter((l) => l.kind !== "discount" && !l.all_in && l.total !== 0).map((l) => ({
    key: "item", label: l.fee_kind === "vip_charge" ? openEstVipLabelOf(l.name) : l.name, detail: detailOf(l), note: undefined, amount: l.total, summed: false, feeKind: l.fee_kind,
  }));
  const add: OpenEstRow[] = [];
  if (bd.net !== 0) add.push({ key: "net", label: `小計${mark}`, amount: bd.net, summed: true });
  if (bd.service !== 0) add.push({ key: "service", label: `サービス料（${r.snap.service_rate}%）`, amount: bd.service, summed: true });
  if (bd.excluded && bd.tax !== 0) add.push({ key: "tax", label: "消費税", amount: bd.tax, summed: true });
  // 込みの行（初回料金(…分) 税・サ込）＝サ料・税・丸めを掛けない段＝名前は伝票の明細のまま
  const tail: OpenEstRow[] = lines.filter((l) => l.kind !== "discount" && !!l.all_in && l.total !== 0).map((l) => ({ key: "allin", label: l.name, detail: detailOf(l), amount: l.total, summed: true, feeKind: l.fee_kind }));
  const rounding = r.due - [...add, ...tail].reduce((a, x) => a + x.amount, 0);
  if (rounding !== 0) add.push({ key: "rounding", label: "端数調整", amount: rounding, summed: true });
  const rows = [...items, ...add, ...tail];
  return {
    due: r.due, dueLabel: OPEN_EST_DUE_LABEL, rows,
    taxIncluded: !bd.excluded && bd.tax !== 0 ? bd.tax : null,
    sum: rows.filter((x) => x.summed).reduce((a, x) => a + x.amount, 0),
    mirrorDue: bd.due,
  };
}

/** 失敗の理由 → 窓の 1 行 */
export function openEstimateNgTextOf(reason: string): string {
  return reason === "seat busy" ? OPEN_EST_BUSY : OPEN_EST_NG;
}
