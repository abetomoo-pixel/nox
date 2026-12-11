// ★0309（2026-12-09・相談役の決め 2）: キオスクのセッション（kiosk_sessions）の終わりの理由（end_reason）の語＝この 1 か所。
//   DB の CHECK（kiosk_sessions_end_reason_check＝0309 で 7 語）と 1 対 1。画面と route が送る語・DB の関数が書く語が全部ここにある事を verify:nox-end-reasons が見張る
//   （0196 の kiosk_person_end は 'lock' を受けたのに CHECK に無く、「ロック」の押下で DB の終了が止まっていた＝0309 の前の食い違い）。
//   純関数（DB を知らない）。語を足す時は mig で CHECK を作り直し、ここと同じ便で直す。

/** CHECK の 7 語（並びは CHECK と同じ） */
export const KIOSK_END_REASONS = ["done", "idle", "manual", "relogin", "retired", "transferred", "lock"] as const;
export type KioskEndReason = (typeof KIOSK_END_REASONS)[number];

/** 本人セッションの終了（route /api/kiosk/person-end → kiosk_person_end）で画面が送ってよい語（idle＝無操作・manual＝キオスクへ戻る・lock＝ロック＝交代） */
export const KIOSK_PERSON_END_REASONS = ["idle", "manual", "lock"] as const satisfies readonly KioskEndReason[];
export type KioskPersonEndReason = (typeof KIOSK_PERSON_END_REASONS)[number];

/** kiosk_person_end（0196:67）が受ける語＝画面の 3 語＋done */
export const KIOSK_PERSON_END_DB_REASONS = ["done", "idle", "manual", "lock"] as const satisfies readonly KioskEndReason[];

/** 端末のロック kiosk_lock（0196:89）が受ける語 */
export const KIOSK_LOCK_REASONS = ["done", "idle", "manual"] as const satisfies readonly KioskEndReason[];

/** DB の関数が語を直に書く物（relogin＝別の人の解除・端末の再発行／retired＝退店・在籍の解除／transferred＝異動） */
export const KIOSK_DB_FIXED_REASONS = ["relogin", "retired", "transferred"] as const satisfies readonly KioskEndReason[];

export const isKioskPersonEndReason = (v: unknown): v is KioskPersonEndReason =>
  typeof v === "string" && (KIOSK_PERSON_END_REASONS as readonly string[]).includes(v);
