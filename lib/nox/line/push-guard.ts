// ★375（12/8 小さい物）: LINE の push の入口（app/api/line/push）の柵の純関数（DB を知らない）。
/** ★375: 通知の行を作ってから LINE に写せるまでの時間（同じ行の写し直しを長く残さない） */
export const LINE_PUSH_NOTIF_TTL_MS = 10 * 60_000;
/** ★375: 通知の種類 → 受けてよい lineKind（省略＝通知の種類のまま）。確定の知らせ（notifyConfirmed）は shift_added を shift_published の種類で送る */
export const linePushKindAllowedOf = (notifKind: string, lineKind: string | null): boolean =>
  lineKind === null || lineKind === notifKind || (notifKind === "shift_added" && lineKind === "shift_published");
