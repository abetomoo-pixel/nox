// ★便 ON-3（2026-10-26・0176 ★2＝399 の残り I-1）: スタッフの「登録→招待の 2 段」の純関数（DB を知らない・ブラウザでも使う）。
//   登録＝staff_invite_create（Auth を作らない・staff_invites 1 行・平文トークンは 1 回だけ返る）→ 招待リンク <site>/i/<token> を本人へ →
//   受諾＝/i/[token]（公開面）で本人がパスワードを決める → POST /api/staff/invite/accept（service_role＝Auth を作って staff_invite_accept）→ そのままログイン。
//   既存の「初期パスワードを発行（今すぐ）」（POST /api/staff/create）は残す＝モーダルの「ログインの方法」で選ぶ（招待はメール必須）。
import { payAmountKeyOf, payKindOptsOf } from "../staff/work"; // ★決め 4（#27）: 額の列名（monthly_fixed は monthly 列）

export const INVITE_TOKEN_RE = /^[0-9a-f]{64}$/; // gen_random_uuid 2 本の 16 進（0176 staff_invite_create）
export const INVITE_DAYS = 14;
export const INVITE_PATH_PREFIX = "/i/";

/** 招待リンク（site は末尾の / を落とす） */
export const inviteUrlOf = (site: string, token: string): string => `${site.replace(/\/+$/, "")}${INVITE_PATH_PREFIX}${token}`;

export type InviteState = "ok" | "accepted" | "expired";
export const INVITE_STATE_LABEL: Record<InviteState, string> = { ok: "招待中", accepted: "受諾済み", expired: "期限切れ" };
export function inviteStateOf(row: { accepted_at: string | null; expires_at: string }, nowMs: number): InviteState {
  if (row.accepted_at) return "accepted";
  return new Date(row.expires_at).getTime() < nowMs ? "expired" : "ok";
}
/** '11/9 まで'（JST の日付） */
export function inviteExpiryTextOf(expiresAt: string): string {
  const d = new Date(new Date(expiresAt).getTime() + 9 * 3600_000);
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()} まで`;
}

export type LoginMethod = "password" | "invite";
// ★起票157（相談役 11/24 夜 N2）: 縦に 2 枚のカード・上がおすすめで既定（リンクを送って本人が決める）。並びは画面の上から
export const LOGIN_METHOD_OPTIONS = [["invite", "リンクを送って本人が決める（おすすめ）"], ["password", "その場でパスワードを渡す"]] as const;
/** ★起票157: 既定のログインの方法＝招待リンク */
export const LOGIN_METHOD_DEFAULT: LoginMethod = "invite";
/** ★起票157: メールの欄のラベル＝招待は必須・初期パスワードは任意 */
export const loginEmailLabelOf = (m: LoginMethod): string => (m === "invite" ? "メールアドレス（必須）" : "メールアドレス（任意）");
export const LOGIN_METHOD_NOTE: Record<LoginMethod, string> = {
  password: "ログインIDと初期パスワードを登録直後に 1 回だけ表示します（メール未入力なら ID を自動発行）。",
  invite: `メールアドレス宛の招待リンク（${INVITE_DAYS} 日有効）を表示します。本人がリンクを開いてパスワードを決めるとログインできます。`,
};
/** 登録モーダルの入力検査（route／RPC と同じ上限） */
export function inviteFormErrorOf(f: { name: string; email: string; method: LoginMethod }): string | null {
  if (!f.name.trim()) return "名前を入力してください";
  if (f.name.trim().length > 50) return "名前は 50 文字までです";
  if (f.method === "invite") {
    const e = f.email.trim().toLowerCase();
    if (!e) return "招待リンクにはメールアドレスが必要です";
    if (e.length > 254 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) return "メールアドレスの形式を確認してください";
  }
  return null;
}

/** 雇用形態と給与の形が合わないとき（staff_contract_set の 'bad pay_kind for contract' と同じ線） */
export const INVITE_CONTRACT_PAIR_ERR = "業務委託は「日給」「月額固定」「時給」、アルバイト・パートと正社員は「時給」か「月給」を選んでください（額を空にすると、働き方は後から入れられます）"; // ★問い 102-1（起草）: 委託の時給を足した・月額固定の抜け（102-3）も直した
/** ★決め 4（#27・Agoora 2026-11-28）: 招待に載せる働き方（staff_invites.contract）＝追加の窓の 3 欄（雇用形態・給与の形・額）から作る。
 *  額が空＝載せない（contract null＝今までどおり・受諾の staff_invite_accept はアルバイト・時給 0 円の行を作る）。
 *  額があるとき＝初期パスワードの道の staff_contract_set と同じ形 { contract_kind, pay_kind, [額の列]: 額 }。
 *  staff_invite_create／staff_invite_accept（0176）は中身を検査しないので、staff_contract_set と同じ検査（業務委託＝日給・月額固定・時給（問い 102-1 の起草）／雇用＝時給・月給）と
 *  額の検査（0 以上の整数・受諾の ::int に入る大きさ）をここで済ませる（受諾の時に落ちると本人が受け取れなくなるため） */
export function inviteContractOf(w: { contract_kind: string; pay_kind: string; amount: string }): { contract: Record<string, string | number> | null; error: string | null } {
  const raw = w.amount.trim();
  if (raw === "") return { contract: null, error: null };
  const n = Number(raw.replace(/[,，\s円¥]/g, ""));
  if (!Number.isInteger(n) || n < 0 || n > 2_147_483_647) return { contract: null, error: "働き方の額は 0 以上の整数（円）で入力してください" };
  if (!["contractor", "parttime", "employee"].includes(w.contract_kind) || !["hourly", "monthly", "daily", "monthly_fixed"].includes(w.pay_kind)) return { contract: null, error: "働き方の選び直しをお願いします" };
  if (!payKindOptsOf(w.contract_kind).some(([k]) => k === w.pay_kind)) return { contract: null, error: INVITE_CONTRACT_PAIR_ERR }; // ★問い 102-1（起草）: 線は payKindOptsOf 1 か所（staff_contract_set 0268 と同じ＝委託＝日給・月額固定・時給／雇用＝時給・月給）
  return { contract: { contract_kind: w.contract_kind, pay_kind: w.pay_kind, [payAmountKeyOf(w.pay_kind)]: n }, error: null };
}
/** 追加の窓・招待リンクのときの注記（電話・LINE ID の欄を出さない訳と、額が空のときの契約） */
export const INVITE_ADD_NOTE = "電話番号・LINE ID は、本人が招待を受け取った後にスタッフの編集から入れます。働き方は招待と一緒に保存されます（額が空のときは、受け取った時点でアルバイト・パートの時給 0 円になります。後から「勤怠・報酬」で入れてください）。";

export const INVITE_PASSWORD_MIN = 8;
/** 受諾面のパスワード検査（8 文字以上・2 回一致） */
export function invitePasswordErrorOf(pw: string, pw2: string): string | null {
  if (pw.length < INVITE_PASSWORD_MIN) return `パスワードは ${INVITE_PASSWORD_MIN} 文字以上にしてください`;
  if (pw.length > 72) return "パスワードは 72 文字までです";
  if (pw !== pw2) return "確認用のパスワードが一致しません";
  return null;
}
/** 受諾面の見出し */
export const INVITE_ACCEPT_TITLE = "スタッフ登録の招待";
export const INVITE_NOT_FOUND = "この招待は見つからないか、期限切れです。お店に再発行を依頼してください。";
export const INVITE_ACCEPTED_NOTE = "この招待はすでに使われています。ログイン画面からお入りください。";
/** RPC／route のエラー語→日本語（staff_invite_create） */
export function inviteErrJa(msg: string): string {
  if (/email in use/.test(msg)) return "このメールアドレスは登録済みです（既存のスタッフは再配属から）";
  if (/invite exists/.test(msg)) return "このメールアドレスには有効な招待があります（一覧の「招待中」から再表示できます）";
  if (/bad email/.test(msg)) return "メールアドレスの形式を確認してください";
  if (/bad role/.test(msg)) return "役職が正しくありません";
  if (/billing locked/.test(msg)) return "ご契約の状態により、この操作は現在できません" /* ★下書き 12/8（食い違い 172 案 A）: 前「現在このお店では操作できません（ご契約をご確認ください）」＝辞書 lib/nox/errors の字へ */;
  if (/forbidden/.test(msg)) return "権限がありません";
  if (/bad token/.test(msg)) return INVITE_NOT_FOUND;
  if (/user exists/.test(msg)) return "このログインはすでに登録されています";
  // ★0211（相談役 11/25 の便 D1）: 出し直し・取り消し
  if (/too many/.test(msg)) return "今日はこれ以上出し直せません（1 つの招待につき 1 日 5 回まで・明日またお試しください）";
  if (/revoked/.test(msg)) return "この招待は取り消されています（新しく登録してください）";
  if (/already accepted/.test(msg)) return "この招待はすでに使われています（一覧を読み直してください）";
  if (/not found/.test(msg)) return "招待が見つかりません（一覧を読み直してください）";
  return msg;
}
