// ★12/16 夜（N2 スマホの窓の洗い）: 窓を開いている間、後ろの画面を動かさない。
//   globals.css の `html, body { overflow-x: hidden; }` で html の overflow が visible でないため、body だけに overflow:hidden を当てても
//   画面（viewport）へ伝わらず、窓の端で後ろの画面が回っていた（webkit の 390×844・375×667 で、窓の中を回すと後ろが 919→0 などへ動いた）。
//   html と body の両方に当て、閉じる時に元の値へ戻す（入れ子でも後から開いた物が先に戻すので元に戻る）。
export function lockPageScroll(): () => void {
  const b = document.body.style, h = document.documentElement.style;
  const pb = b.overflow, ph = h.overflow;
  b.overflow = "hidden"; h.overflow = "hidden";
  return () => { b.overflow = pb; h.overflow = ph; };
}
