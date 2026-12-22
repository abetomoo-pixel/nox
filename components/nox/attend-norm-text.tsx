import type { AttendNorm } from "@/lib/nox/shift/board-cell";
/** ★便 4 の 2（相談役 12/22）: 名前の下の「出勤 14 日（ノルマ達成）」＝達成は緑・「残 N 日」だけ赤の太字。シフト作成の「人から」と確定シフトの「人ごと」で同じ部品 */
export default function AttendNormText({ v, id }: { v: AttendNorm; id: string }) {
  return (
    <span className="nox-an num" data-plan-norm={id} data-plan-norm-short={v.norm === "left" ? "1" : "0"}>
      <span className="nox-nb">{v.days}</span>
      {v.norm === "done" && <span className="pp">（<span className="ok">ノルマ達成</span>）</span>}
      {v.norm === "left" && <><span className="pp">（ノルマ：</span><wbr /><span className="nox-nb"><span className="ng">残 {v.left} 日</span>）</span></>}
    </span>
  );
}
