// ★12/16 夜（N2 スマホの窓の洗い）: 窓を開いている間、後ろの画面を動かさない。
//   globals.css の `html, body { overflow-x: hidden; }` で html の overflow が visible でないため、body だけに overflow:hidden を当てても
//   画面（viewport）へ伝わらず、窓の端で後ろの画面が回っていた（webkit の 390×844・375×667 で、窓の中を回すと後ろが 919→0 などへ動いた）。
//   html と body の両方に当て、閉じる時に元の値へ戻す。
// ★便 8（相談役 12/17 09:58・日付の小窓）: 止めが 2 重になる時（Modal の中で時刻・日付の小窓を開く）は、閉じる順が逆でも止めが残らないよう数で数える。
//   最初に止めた時だけ元の値を取っておき、最後の戻しで元へ戻す（前は「後から開いた物が先に戻す」前提＝窓が先に閉じると小窓の戻しで hidden が残った）。
//   戻しは 1 回だけ効く（2 度呼んでも数は 1 つしか減らない）。
let held = 0;
let pb = "", ph = "";
export function lockPageScroll(): () => void {
  const b = document.body.style, h = document.documentElement.style;
  if (held === 0) { pb = b.overflow; ph = h.overflow; b.overflow = "hidden"; h.overflow = "hidden"; }
  held++;
  let done = false;
  return () => {
    if (done) return; done = true;
    held = Math.max(0, held - 1);
    if (held === 0) { b.overflow = pb; h.overflow = ph; }
  };
}
/** 今いくつの窓・小窓が後ろを止めているか（検査と写しの台本で見る） */
export function pageLockCountOf(): number { return held; }
