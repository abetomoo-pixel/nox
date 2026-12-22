// ★連続便 3 追補 P-9（裁定419 候補・0175 v2 ★22）: キープボトルのタグ名（tag_label）と店の全キープ一覧の純関数。
//   既定のタグ名＝「{顧客名} {ボトル名}」（RPC bottle_keep_register も同じ式で自動生成）。棚＝既存の shelf_no。
//   RULES_0175_APPLIED=false の間は一覧タブ・タグ欄は出ない（従来の表示）。
import { bizDateOf } from "../biz-date"; // ★12/01: キープの日付は店の営業日で
export type KeepStatus = "active" | "pending" | "empty" | "removed";
export const KEEP_STATUS_LABEL: Record<string, string> = { active: "保管中", pending: "会計前", empty: "飲み切り", removed: "処分" }; // ★便 5（F-6）: 前は「空」「返却」
export const keepStatusLabelOf = (s: string | null | undefined): string => KEEP_STATUS_LABEL[s ?? ""] ?? "終了";

/** タグ名の既定値＝「{顧客名} {ボトル名}」（60 字まで） */
export function tagLabelDefaultOf(customerName: string | null | undefined, bottleName: string | null | undefined): string {
  return `${(customerName ?? "").trim() || "（顧客）"} ${(bottleName ?? "").trim() || "（ボトル）"}`.slice(0, 60);
}
/** 表示用のタグ名＝tag_label が無ければ既定を組む */
export const keepTagOf = (k: { tag_label?: string | null }, customerName: string | null | undefined, bottleName: string | null | undefined): string => (k.tag_label && k.tag_label.trim()) || tagLabelDefaultOf(customerName, bottleName);

export type KeepListRow = {
  id: string; tag: string; customer: string; cast: string; bottle: string; remaining_pct: number | null; shelf_no: string | null;
  last_used_at: string | null; status: string; customer_id: string | null;
};
/** 検索＝タグ名・顧客名・ボトル名の部分一致（空＝全件） */
export function keepSearchOf<T extends { tag: string; customer: string; bottle: string }>(rows: readonly T[], q: string): T[] {
  const needle = q.trim();
  if (!needle) return [...rows];
  return rows.filter((r) => r.tag.includes(needle) || r.customer.includes(needle) || r.bottle.includes(needle));
}
/** 並び＝棚（空は末尾）→最終利用日（新しい順・無しは末尾） */
export function keepSortOf<T extends { shelf_no: string | null; last_used_at: string | null }>(rows: readonly T[]): T[] {
  return [...rows].sort((a, b) => {
    const sa = a.shelf_no ?? "￿", sb = b.shelf_no ?? "￿";
    if (sa !== sb) return sa < sb ? -1 : 1;
    const la = a.last_used_at ?? "", lb = b.last_used_at ?? "";
    return la === lb ? 0 : la > lb ? -1 : 1;
  });
}
/** レジのキープ呼び出しの表示＝タグ名で（「H様 山崎 10/23」の型＝tag＋最終利用日の月日） */
//   ★12/01 17:22 相談役: 月日は店の営業日（biz_date_of と同じ数え方＝lib/nox/biz-date.ts の bizDateOf・切替時刻は店の biz_cutoff_hm・既定 06:00）。前は DB の時刻の字（UTC）の頭 10 字＝JST の 6〜9 時の利用が前の日に出ていた
export function keepCallTextOf(tag: string, lastUsedAt: string | null | undefined, cutoffHm = "06:00"): string {
  if (!lastUsedAt) return tag;
  const d = bizDateOf(lastUsedAt, cutoffHm); const m = Number(d.slice(5, 7)), day = Number(d.slice(8, 10));
  return Number.isFinite(m) && Number.isFinite(day) && m > 0 ? `${tag} ${m}/${day}` : tag;
}

// ── ★レジの便 5（F・相談役 12/22）: レジと顧客管理の表で使う「見る・直す窓」の決まり（DB を知らない）──
/** 直せる範囲（F-9・Agoora の決め 案 2）: all＝店長以上／staff＝レジ＋顧客の権限のあるスタッフ（残量・棚・タグ名だけ・0360 を当てた後）／none＝見るだけ。真の防御は bottle_keep_update */
export type KeepEditLevel = "all" | "staff" | "none";
export const keepEditLevelOf = (a: { isManagerUp: boolean; canRegister: boolean; canCrm: boolean; on: boolean }): KeepEditLevel =>
  a.isManagerUp ? "all" : a.on && a.canRegister && a.canCrm ? "staff" : "none";
/** 残量の選び（F-5）。別の数の行は「60%」と出し、選ばなければ変えない */
export const KEEP_PCT_CHOICES: readonly { pct: number; label: string }[] = [{ pct: 100, label: "満" }, { pct: 75, label: "3/4" }, { pct: 50, label: "半分" }, { pct: 25, label: "1/4" }, { pct: 10, label: "少し" }];
export const keepPctLabelOf = (pct: number | null | undefined): string => (pct == null ? "—" : KEEP_PCT_CHOICES.find((c) => c.pct === pct)?.label ?? `${pct}%`);
export const KEEP_STATUS_CHOICES: readonly KeepStatus[] = ["active", "empty", "removed"];
export type KeepFull = { id: string; status: string; remaining_pct: number | null; shelf_no: string | null; tag_label: string | null; expires_on: string | null; note: string | null; bottle_name: string | null };
export type KeepForm = { pct: number | null; shelf: string; tag: string; status: string };
export const keepFormOf = (k: KeepFull, shownTag: string): KeepForm => ({ pct: k.status === "empty" ? null : k.remaining_pct, shelf: k.shelf_no ?? "", tag: shownTag, status: k.status });
/** 状態を選んだ時（F-14）: 飲み切り＝残量は空・飲み切りから戻した時は「未設定」から選び直す */
export const keepPickStatusOf = (f: KeepForm, status: string): KeepForm => ({ ...f, status, pct: status === f.status ? f.pct : status === "empty" || f.status === "empty" ? null : f.pct });
/** bottle_keep_update に送る値（F-4）: 窓に出さない期限・メモ・ボトル名は今の値のまま・スタッフは状態も今のまま・飲み切りは残量 null。
 *  タグ名は変えた時だけ送る（null＝据え置き＝匿名化したお客様の行でも残量・棚は直せる） */
export function keepUpdateArgsOf(k: KeepFull, f: KeepForm, shownTag: string, level: KeepEditLevel) {
  const status = level === "all" ? f.status : k.status;
  return {
    p_id: k.id, p_remaining_pct: status === "empty" ? null : f.pct, p_expires_on: k.expires_on, p_shelf_no: f.shelf.trim() || null, p_status: status,
    p_note: k.note, p_bottle_name: k.bottle_name, p_tag_label: f.tag.trim() === shownTag.trim() ? null : f.tag.trim(),
  };
}
export const KEEP_PENDING_NOTE = "会計前のボトルは、まだ直せません。会計が済むと直せます";
export const KEEP_STATUS_STAFF_NOTE = "状態を変えられるのは、店長とオーナーだけです";
export const KEEP_EMPTY_NOTE = "飲み切りで保存すると、残量は空になります";
export const KEEP_ANON_NOTE = "削除（匿名化）したお客様のボトルです。タグ名は変えられません";
export const KEEP_VIEW_NOTE = "見るだけです。直せるのは、店長・オーナーと、レジと顧客の許可があるスタッフです";
export const KEEP_LIMITED_NOTE = "いま来店中のお客様のボトルだけが出ます";
/** ★言葉の便（相談役 12/22 夕の 7）:［ボトルキープを登録］が押せない訳（ボタンの下に 14 で） */
export const KEEP_NO_BOTTLE_TEXT = "種類が「ボトル」の商品がまだありません。商品管理で登録すると、ここから登録できます。";
export const KEEP_NO_CUSTOMER_TEXT = "お客様がまだ登録されていません。顧客管理で登録すると、ここから登録できます。";
/** bottle_keep_update の断りの字（F-11）。無い語は null＝共通の辞書へ */
export function keepUpdateErrJa(msg: string | null | undefined): string | null {
  const m = msg ?? "";
  if (m.includes("keep pending")) return KEEP_PENDING_NOTE;
  if (m.includes("keep status manager only")) return KEEP_STATUS_STAFF_NOTE;
  if (m.includes("keep fields manager only")) return "ほかの人が先に直したようです。開き直してください";
  if (m.includes("anonymized")) return "削除（匿名化）したお客様のボトルは、タグ名・メモ・ボトル名を変えられません（状態・残量・保管期限・棚は変えられます）";
  if (m.includes("bad remaining")) return "残量は 0〜100 の整数で入力してください";
  if (m.includes("bad status")) return "状態の指定が不正です";
  return null;
}
/** ★言葉の便（相談役 12/22 夜の 11）: 窓の日付＝「12/21（月）」・今年でない時は「2025/12/21（日）」 */
export function keepDateLabelOf(ymd: string, todayYmd: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(ymd); if (!m) return ymd;
  const dow = "日月火水木金土"[new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))).getUTCDay()];
  return `${m[1] === todayYmd.slice(0, 4) ? "" : `${m[1]}/`}${Number(m[2])}/${Number(m[3])}（${dow}）`;
}
/** 店の設定から営業日の切り替え（既定 06:00） */
export const cutoffHmOf = (sj: Record<string, unknown> | null | undefined): string => (typeof sj?.biz_cutoff_hm === "string" && sj.biz_cutoff_hm ? sj.biz_cutoff_hm : "06:00");
