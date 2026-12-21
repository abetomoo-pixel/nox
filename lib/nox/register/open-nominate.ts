// ★裁定591（12/7・案の紙 docs/tmp/plan_1203/N/PLAN_open_nominate_1207.md の N-3）: 開卓でお客様を選んだら、同じ窓の続き（2 段目）で指名のキャストを選ぶ。純関数（DB を知らない）。
//   591-a 飛ばせる／591-b 並びは担当が一番上／591-d 担当が 1 人なら初めから選んだ形（外せる）・複数なら選ばせる／591-e 種別の初めは本指名（場内・同伴に変えられる）／591-f 担当に足すかは聞かない。
//   担当の出どころ＝今は customers.cast_id の 1 列（customer_list_summary の cast_id）。N-2（担当の表 customer_casts の後）で配列の出どころを替える＝この lib は配列で受ける。
//   呼ぶ所は開卓の確定 1 つ：check_open → check_customer_add → check_set_nominations（関数は作り直さない＝相談役 S2 の推奨）。
import { castPickerOrder, castStatusOf, type CastPickSets, type OrderedCast } from "@/lib/nox/register/cast-picker-order";
import { defaultWeights } from "@/lib/nox/nom-shares";

/** 2 段目で選べる種別（フリー＝着卓だけは出さない＝指名なしは「指名なしで決める」） */
export type OpenNomKind = "hon" | "jonai" | "dohan";
export const OPEN_NOM_KINDS: readonly OpenNomKind[] = ["hon", "jonai", "dohan"];
export const OPEN_NOM_KIND_LABEL: Record<OpenNomKind, string> = { hon: "本指名", jonai: "場内", dohan: "同伴" };
export type OpenNom = { castId: string; kind: OpenNomKind };

export const OPEN_NOM_TITLE = "指名のキャストを選ぶ"; // 2 段目の窓の見出し（customer-pick-modal の見出しと同じ字）
export const OPEN_NOM_TANTOU = "担当";
export const OPEN_NOM_OTHERS = "ほかのキャスト";
export const OPEN_NOM_DECIDE = "この指名で決める";
export const OPEN_NOM_SKIP = "指名なしで決める";
export const OPEN_NOM_BACK = "お客様を選び直す";
export const OPEN_NOM_OFF = "未出勤";
/** Q5：段階 1（注文のみ）のキャストには 2 段目を出さず、開卓の窓にこの 1 行 */
export const OPEN_NOM_ORDER_ONLY_NOTE = "指名は、会計まで許可のある人が付けます";
/** Q6：開卓はできたが指名を付けられなかった時（開卓は残す） */
export const OPEN_NOM_FAIL_NOTE = "指名を付けられませんでした。指名タブから付けてください";

/** 2 段目を出すか（Q13 お客様を選ばない時は出さない・Q5 段階 1 は出さない・予約から開く道は別＝ここを通らない） */
export function openNominateShownOf(i: { orderOnly: boolean; hasCustomer: boolean }): boolean {
  return !i.orderOnly && i.hasCustomer;
}

/** ★便 D（相談役 12/21 夜・決めの点 A）: 開卓の窓の指名の段を出すか＝段階 1（注文のみ）でなければ、お客様が 0 人でも出す */
export function openNomRowShownOf(i: { orderOnly: boolean }): boolean {
  return !i.orderOnly;
}

/** ★便 D: 指名の名簿を送るか＝見込み（openNomSendKey）と開卓の確定（confirmOpenSeat）の 2 か所が同じこの関数を使う（1 円の決まり＝送る名簿が同じ） */
export function openNomSendOf(i: { orderOnly: boolean; noms: readonly OpenNom[] }): boolean {
  return openNomRowShownOf(i) && i.noms.length > 0;
}

export const OPEN_NOM_ADD_LABEL = "＋ 指名を追加する"; // ★便 D: 開卓の窓の指名の段の札の後ろ（お客様の「＋ お客様を足す」と同じ形）
export const OPEN_NOM_REMOVE_LABEL = "外す"; // ★便 D: 札の ✕ の読み上げの字

/** 担当（付けた順・重ねない）＝今の店で選べる人だけ（退店・別の店の人は 2 段目に出さない＝Q4） */
export function tantouOf(castIds: readonly (string | null | undefined)[], casts: readonly { id: string }[]): string[] {
  const here = new Set(casts.map((c) => c.id));
  const out: string[] = [];
  for (const id of castIds) if (id && here.has(id) && !out.includes(id)) out.push(id);
  return out;
}

/** 591-d：担当が 1 人＝その人を本指名で選んだ形（未出勤でも＝Q4）・0 人か 2 人以上＝だれも選ばない */
export function initialOpenNomsOf(tantou: readonly string[]): OpenNom[] {
  return tantou.length === 1 ? [{ castId: tantou[0], kind: "hon" }] : [];
}

/** 591-b：担当が一番上（付けた順）・ほかは今のレジの並び（castPickerOrder＝待機中→着卓中→出勤予定→遅刻→退勤／休み）・担当は重ねて出さない */
export function openNomOrderOf<T extends { id: string; name: string }>(casts: readonly T[], tantou: readonly string[], sets: CastPickSets): { tantou: (T & { working: boolean; status: ReturnType<typeof castStatusOf> })[]; others: OrderedCast<T>[] } {
  const ts = new Set(tantou);
  const byId = new Map(casts.map((c) => [c.id, c]));
  const top = tantou.map((id) => byId.get(id)).filter((c): c is T => !!c).map((c) => { const status = castStatusOf(c.id, sets); return { ...c, status, working: status === "standby" || status === "seated" }; });
  return { tantou: top, others: castPickerOrder(casts.filter((c) => !ts.has(c.id)), sets) };
}

/** 押した人を足す／外す（Q2 何人でも）。並びは担当が先（担当の順）→ほかは押した順 */
export function toggleOpenNom(list: readonly OpenNom[], castId: string, tantou: readonly string[]): OpenNom[] {
  const on = list.some((n) => n.castId === castId);
  const next = on ? list.filter((n) => n.castId !== castId) : [...list, { castId, kind: "hon" as const }];
  return orderOpenNoms(next, tantou);
}
export function orderOpenNoms(list: readonly OpenNom[], tantou: readonly string[]): OpenNom[] {
  const rank = (id: string) => { const i = tantou.indexOf(id); return i < 0 ? tantou.length : i; };
  return list.map((n, i) => ({ n, i })).sort((a, b) => rank(a.n.castId) - rank(b.n.castId) || a.i - b.i).map((x) => x.n);
}
export function setOpenNomKind(list: readonly OpenNom[], castId: string, kind: OpenNomKind): OpenNom[] {
  return list.map((n) => (n.castId === castId ? { ...n, kind } : n));
}

/** check_set_nominations に送る名簿（全置換・2 引数）。
 *  同伴＝予約から開く時と同じ写し方（nom_kind free＋is_dohan true・店の「同伴は本指名」なら関数が本指名に上げる＝Q3）・dohan_count 1。
 *  分配（weight）＝今の指名タブと同じ初めの値（defaultWeights）。同伴の人は「本指名の側」で数える（店の設定で本指名に上がる人に 0 を付けない・決め D3）。 */
export function openNomPayloadOf(list: readonly OpenNom[]): { cast_id: string; weight: number; nom_kind: "hon" | "jonai" | "free"; is_dohan: boolean; dohan_count?: number }[] {
  const ids = list.map((n) => n.castId);
  const wKinds: Record<string, string> = {};
  for (const n of list) wKinds[n.castId] = n.kind === "jonai" ? "jonai" : "hon";
  const w = defaultWeights(ids, wKinds);
  return list.map((n) => n.kind === "dohan"
    ? { cast_id: n.castId, weight: w[n.castId] ?? 0, nom_kind: "free" as const, is_dohan: true, dohan_count: 1 }
    : { cast_id: n.castId, weight: w[n.castId] ?? 0, nom_kind: n.kind, is_dohan: false });
}

/** 開卓の窓の 1 行「あかり（本指名）・みく（場内）」（名前の分からない人は出さない） */
export function openNomSummaryOf(list: readonly OpenNom[], nameOf: (id: string) => string | null | undefined): string {
  return list.map((n) => { const nm = nameOf(n.castId); return nm ? `${nm}（${OPEN_NOM_KIND_LABEL[n.kind]}）` : null; }).filter(Boolean).join("・");
}
