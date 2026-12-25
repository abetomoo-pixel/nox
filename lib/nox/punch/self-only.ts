// ★スマホだけの便（0367・相談役 12/25 15:30／15:55・紙 S2/店の端末の便_前後案_1225.md の 1〜3・6）: 「本人のスマホだけ」の店の決まり（DB を知らない純関数）。
//   本人のスマホだけ＝punch_mode が 'store' でない ∧ 本人のスマホ ON ∧ 打刻端末 OFF（関数 punch_self_only_of と同じ式）。新しい設定の鍵は無い。
//   旗 MIG_0367_APPLIED が false の間は常に false＝画面も字も今のまま。
import { mig0367On } from "@/lib/nox/rules-0175/flag";

type Methods = { self?: boolean | null; kiosk?: boolean | null } | null | undefined;
/** 値の組み合わせだけ（旗は見ない） */
export const isSelfOnlyValue = (punchMode: unknown, pm: Methods): boolean => punchMode !== "store" && pm?.self !== false && pm?.kiosk === false;
/** 「本人のスマホだけ」の店か（旗の後だけ） */
export const punchSelfOnlyOf = (settings: Record<string, unknown> | null | undefined, pm: unknown): boolean =>
  mig0367On() && isSelfOnlyValue(settings?.punch_mode, (pm ?? null) as Methods);

export const SELF_ONLY_KIOSK_TEXT = "この店は、自分のスマホで打刻します";
export const PUNCH_METHOD_FIRST_TEXT = "先に判定方法を選んでください";
/** 「本人のスマホだけ」×「店の端末のみ」＝打刻する所が 1 つも無い組（関数の断り 'punch method first' と同じ） */
export const punchMethodFirstOf = (a: { punchMode: unknown; pm: Methods; restrictMode: string | null | undefined }): boolean =>
  mig0367On() && isSelfOnlyValue(a.punchMode, a.pm) && a.restrictMode === "tablet";

/** スタッフと店長のスマホに「打刻」の札を出すか（店の端末に PIN で入った本人の画面・経営者・打刻 OFF の店長には出さない） */
export const staffPunchCardShownOf = (a: { role: string | null | undefined; selfOnly: boolean; managerPunch: boolean; onKiosk: boolean }): boolean =>
  a.selfOnly && !a.onKiosk && (a.role === "staff" || (a.role === "manager" && a.managerPunch));

/** 打刻する所（'off duty' の字の出し分け）。device＝今の字のまま */
export type OffDutyWhere = "device" | "home" | "mine";
export const offDutyWhereOf = (selfOnly: boolean, role: string | null | undefined): OffDutyWhere => (!selfOnly ? "device" : role === "cast" ? "mine" : "home");
const WHERE_JA: Record<Exclude<OffDutyWhere, "device">, string> = { home: "ホームで", mine: "マイページで" };
export const offDutyPhoneTextOf = (where: OffDutyWhere, act: "レジを開けます" | "操作できます"): string | null =>
  where === "device" ? null : `出勤してから${act}（${WHERE_JA[where]}出勤の打刻をしてください）`;

// 字の辞書（rpc-err・errors）は店を知らない＝画面の殻（(manage)/layout の OffDutyWhereMark）が、このブラウザの店の値を入れる。サーバーでは入れない（人をまたがない）
let where: OffDutyWhere = "device";
export const setOffDutyWhere = (w: OffDutyWhere): void => { if (typeof window !== "undefined") where = w; };
export const offDutyPhoneText = (act: "レジを開けます" | "操作できます"): string | null => offDutyPhoneTextOf(where, act);
