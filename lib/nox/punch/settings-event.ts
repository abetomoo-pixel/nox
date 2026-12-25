// ★スマホだけの便（0367・紙の 1）: 店舗設定 ›「シフトと打刻」の 2 つのカード（打刻／打刻の設定）の間の知らせ。片方を保存したら、もう片方の選びをその場で合わせる（保存していない欄は消さない）。
export const PUNCH_SETTINGS_EVENT = "nox-punch-settings";
export type PunchSettingsDetail = { storeId: string; restrictMode?: string | null; punchMode?: string | null; methods?: { self: boolean; kiosk: boolean } };
/** 判定方法の欄へ動いて、青い枠を付ける（設定の入口の ?at= と同じ形 .nox-at-on・3 秒） */
export function goPunchMethod(): void {
  const el = document.querySelector<HTMLElement>('[data-punch-method="1"]');
  if (!el) return;
  el.style.scrollMarginTop = "88px";
  el.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "center" });
  el.style.outline = "2px solid var(--primary)"; el.style.outlineOffset = "2px"; el.style.borderRadius = "10px";
  window.setTimeout(() => { el.style.outline = ""; el.style.outlineOffset = ""; el.style.borderRadius = ""; }, 3000);
}
