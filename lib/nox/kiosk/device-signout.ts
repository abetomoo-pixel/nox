// ★0368（Agoora の決め 12/25・裁定511-3 を改める）: 店の端末のログアウトの字と分岐（純関数・DB を知らない）。
//   店長か経営者の PIN の時だけログアウトする。PIN の照合・失敗の数え・ロックは kiosk_device_signout の中の kiosk_unlock（今の関数のまま）。
import { bindErrJa } from "./device-fp";
import { lockRemainOf } from "@/lib/nox/rules-0175/kiosk";
import { BILLING_LOCKED_MSG_KIOSK, isBillingLocked } from "@/lib/billing/messages";

export const SIGNOUT_OPEN = "この端末からログアウト";
export const SIGNOUT_TITLE = "この端末からログアウトしますか？";
export const SIGNOUT_BODY = "もう一度使うには、この端末のログイン ID とパスワードが要ります。控えが無い時は、設定の「店の端末」で再発行してください。";
export const SIGNOUT_ROLE = "店長か経営者の PIN を入れてください";
export const SIGNOUT_WRONG = "PIN が違います";
export const SIGNOUT_NET = "ログアウトできませんでした。つながってから、もう一度お試しください";

export type SignoutResult = { ok?: boolean; reason?: string; locked_until?: string | null } | null | undefined;

/** 関数の返り → 出す字（null＝通った＝ログアウトしてよい）。形の違う返りは通さない */
export function signoutErrOf(r: SignoutResult, now: number = Date.now()): string | null {
  if (r?.ok === true) return null;
  switch (r?.reason) {
    case "role": return SIGNOUT_ROLE;
    case "bad_pin": return "PIN は 4〜6 桁の数字です";
    case "wrong_pin": case "ambiguous": return SIGNOUT_WRONG; // 同じ PIN の人が 2 人いる時も通さない
    case "locked": case "device_locked": {
      const remain = lockRemainOf(r.locked_until, now);
      return remain ? `失敗が続いたためロック中です（${remain}）` : "失敗が続いたためロック中です（しばらくしてから）";
    }
    default: return SIGNOUT_NET;
  }
}
/** 関数が返す前に止まった時（通信・権限・固定・契約） */
export function signoutRpcErrOf(msg: string | null | undefined): string {
  const m = msg ?? "";
  if (isBillingLocked(m)) return BILLING_LOCKED_MSG_KIOSK;
  if (m.includes("device bound") || m.includes("forbidden")) return bindErrJa(m);
  return SIGNOUT_NET;
}
