// ★食い違い 62 の★5（相談役 2026-11-28 15:25）: 有効な所属が 1 つも無い人（退店・在籍解除の後の人）が入ったとき＝ログアウトして、訳の文を 1 つ出す（純関数・DB を知らない）。
//   権限の判定は変えない（だれがどの画面に入れるかは今のまま）。変えるのは「役が無くてログインの画面へ戻す」ときの動きだけ。
//   役（auth_role）が null になるのは所属の無い人だけではない＝次の人は今の動きのまま（ログアウトさせない・文を出さない）:
//     ログインしていない人／店の端末のアカウント（kiosk_devices）／運営者（ops_operators）／デモの入口のユーザー（env DEMO_USERS＝入れ直しの間は所属が消える）／
//     読みが失敗して分からなかった人（auth_role の RPC がエラー・端末と運営者の読みが失敗）。「分からない」は全部、今の動きへ倒す。
//   道＝サーバーの殻（cookie を書けない）は印つきの /login へ送るだけ（no-access-server.ts）→ ログインの画面が本人のセッションでもう一度確かめてからログアウトして文を出す（no-access-client.ts）。
//   印だけでは動かない＝ログイン中のふつうの人に印つきのリンクを踏ませても、ログアウトもしないし文も出ない。
export const NO_ACCESS_TEXT = "このアカウントは、現在ご利用いただけません。お店の管理者にお問い合わせください。";
export const NO_ACCESS_REASON = "noaccess";
export const LOGIN_PATH = "/login";
export const NO_ACCESS_LOGIN_PATH = `${LOGIN_PATH}?reason=${NO_ACCESS_REASON}`;

export type NoAccessFacts = {
  /** ログインしている（auth のユーザーがある） */ hasUser: boolean;
  /** auth_role の RPC が成功した（エラーで null になっただけの人を分ける） */ roleRead: boolean;
  /** RPC が返した役（成功して null＝有効な所属が無い） */ role: string | null;
  /** 端末かどうかを読めた */ kioskRead: boolean;
  /** 店の端末のアカウント */ isKiosk: boolean;
  /** 運営者かどうかを読めた */ opsRead: boolean;
  /** 運営者 */ isOps: boolean;
  /** デモの入口のユーザー（サーバーだけが分かる・ブラウザの確かめでは false） */ isDemoUser: boolean;
};

/** 所属の無い人と言い切れるときだけ true（どれか 1 つでも分からなければ false＝今の動き） */
export function noAccessOf(f: NoAccessFacts): boolean {
  return f.hasUser && f.roleRead && f.role === null && f.kioskRead && !f.isKiosk && f.opsRead && !f.isOps && !f.isDemoUser;
}

// ★門 16（88）: 店の端末の ID・運営者が店のログインで入った時は、印（reason）を付けて 1 行を出す。ログアウトはしない（だれがどこへ入れるかは変えない）。
export const KIOSK_ACCOUNT_REASON = "kiosk";
export const OPS_ACCOUNT_REASON = "ops";
export const KIOSK_ACCOUNT_TEXT = "このアカウントは店の端末用です。店の端末の画面から使ってください。";
export const OPS_ACCOUNT_TEXT = "このアカウントは運営者用です。運営の画面から入ってください。";

/** 役が無い人をログインの画面へ戻すときの行き先（所属の無い人＝noaccess・店の端末＝kiosk・運営者＝ops の印つき・ほかは今までどおり /login） */
export const noRoleLoginPathOf = (f: NoAccessFacts): string => (noAccessOf(f) ? NO_ACCESS_LOGIN_PATH
  : f.hasUser && f.kioskRead && f.isKiosk ? `${LOGIN_PATH}?reason=${KIOSK_ACCOUNT_REASON}`
  : f.hasUser && f.opsRead && f.isOps ? `${LOGIN_PATH}?reason=${OPS_ACCOUNT_REASON}`
  : LOGIN_PATH);

/** ★門 16（88）: ログインの画面の印から出す 1 行（印が無い・ほかの印は null）。印だけで文を出す＝ログアウトしない・権限は変えない */
export const accountKindNoteOf = (search: string | null | undefined): string | null => {
  const r = new URLSearchParams(search ?? "").get("reason");
  return r === KIOSK_ACCOUNT_REASON ? KIOSK_ACCOUNT_TEXT : r === OPS_ACCOUNT_REASON ? OPS_ACCOUNT_TEXT : null;
};

/** ログインの画面が印つきで開かれたか（?reason=noaccess） */
export const noAccessMarkOf = (search: string | null | undefined): boolean => new URLSearchParams(search ?? "").get("reason") === NO_ACCESS_REASON;
