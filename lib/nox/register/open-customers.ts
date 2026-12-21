// ★お客様 2 人以上（相談役 12/12 20:25・Agoora の決め＝案 A・mig なし）: 開卓の窓でお客様を何人でも選ぶ。
//   1 人目＝来店の名義（開卓の直後の check_customer_add の 1 本目＝position 1）。2 人目からも開卓の直後に check_customer_add を人数分（同じ道）。
//   1 人目を外すと 2 人目が 1 人目に繰り上がる（並びの順のまま）。窓の見込みの額（0313）はお客様の数では変わらない。
//   売上はお客様ごとに付けない（案 C は作らない）＝本指名が 2 人以上なら今の分配率（初めは等分・伝票ごとに % を変えられる）。
//   DB を知らない純関数と字。
import type { OpenNom } from "@/lib/nox/register/open-nominate";

export type OpenCust = { id: string; name: string };

export const OPEN_CUST_ADD_LABEL = "＋ お客様を追加する"; // ★便 D の直し 1（相談役 12/21 夜の 3）: 「＋お客様を足す」→ 指名と同じ「＋ … を追加する」
export const OPEN_CUST_REMOVE_LABEL = "外す";
export const OPEN_HON_SPLIT_NOTE = "本指名が 2 人の時の売上は、開卓の後に「指名・席」で % を変えられます（初めは等分）";

/** 足す（同じ人は 2 回並べない） */
export function addOpenCustOf(list: readonly OpenCust[], c: OpenCust): OpenCust[] {
  return list.some((x) => x.id === c.id) ? [...list] : [...list, c];
}

/** 1 人目を選び直す（変更）。選び直した人が 2 人目以降にいれば、そこからは外す */
export function replaceFirstOpenCustOf(list: readonly OpenCust[], c: OpenCust): OpenCust[] {
  return [c, ...list.slice(1).filter((x) => x.id !== c.id)];
}

/** 外す（1 人目を外すと 2 人目が 1 人目に繰り上がる） */
export function removeOpenCustOf(list: readonly OpenCust[], id: string): OpenCust[] {
  return list.filter((x) => x.id !== id);
}

/** 2 人目以降の check_customer_add が失敗した時の字（開卓は巻き戻さない） */
export const openCustAddFailNoteOf = (nth: number): string =>
  `お客様 ${nth} 人目を付けられませんでした。「指名・席」の「＋お客様を追加」から付けてください`;

/** 本指名が 2 人以上の時だけ、分配率の字を出す */
export function openHonSplitNoteShownOf(noms: readonly OpenNom[]): boolean {
  return noms.filter((n) => n.kind === "hon").length >= 2;
}
