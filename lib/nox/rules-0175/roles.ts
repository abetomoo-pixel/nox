import { mig0193On } from "./flag"; // ★0193
// ★追補 3 R-8 役割「管理者」（裁定425 候補・0175 v2 ★28・2026-10-23）: 純関数（DB を知らない）。
//   序列＝owner → admin → manager → staff → cast。管理者＝オーナーと同じ権限で、次の 4 つだけオーナー限定＝
//   ①店舗の解約／削除 ②オーナーの変更（移譲） ③NOX の契約と請求（Stripe・プラン・規約の同意） ④管理者の任命と解除。
//   DB 側＝auth_role() が admin→'owner' を返す（RLS 70 本・RPC 210 本の owner 判定を書き換えずに広げる）・本来の役割は auth_role_raw()。
//   client＝getSessionRole() の roleRaw（フラグ true のとき auth_role_raw）。RULES_0175_APPLIED=false の間は従来の role だけ。

export const ROLE_ORDER = ["owner", "admin", "manager", "staff", "cast"] as const;
export type Role0175 = (typeof ROLE_ORDER)[number];

export const ROLE_LABEL_0175: Record<string, string> = { owner: "オーナー", admin: "管理者", manager: "店長", staff: "スタッフ", cast: "キャスト" };
/** 表示名（admin＝「管理者」・他は従来と同じ語） */
/** ★0193（Agoora 11/02）: 表示だけ owner＝「管理者」（内部の値は owner のまま）・既存の admin（本番 0 行）は「管理者（請求なし）」。肩書があれば肩書を出す */
export const ROLE_LABEL_0193: Record<string, string> = { owner: "管理者", admin: "管理者（請求なし）", manager: "店長", staff: "スタッフ", cast: "キャスト" };
export const roleLabelOf = (role: string | null | undefined, title?: string | null): string => (title && title.trim() ? title.trim() : role ? (mig0193On() ? ROLE_LABEL_0193 : ROLE_LABEL_0175)[role] ?? role : "");

/** 序列（小さいほど上位・未知は末尾） */
export const roleRankOf = (role: string): number => { const i = (ROLE_ORDER as readonly string[]).indexOf(role); return i < 0 ? ROLE_ORDER.length : i; };

/** DB の auth_role() と同じ式＝権限判定に使う役割（admin は owner） */
export const effectiveRoleOf = (raw: string | null | undefined): string | null => (raw == null ? null : raw === "admin" ? "owner" : raw);

/** オーナー本人か（owner 限定 4 つの表示に使う＝admin は false） */
export const isOwnerRawOf = (raw: string | null | undefined): boolean => raw === "owner";

/** オーナー限定 4 つ（表示の注記と suite の列挙） */
export const OWNER_ONLY = [
  { key: "cancel", label: "店舗の解約・削除", where: "Stripe ポータル（ご契約）＝RPC なし" },
  { key: "transfer", label: "管理者の変更（移譲）", where: "owner_transfer" },
  { key: "billing", label: "NOX の契約と請求", where: "/billing・api/billing・org_billing RLS・terms_accept" },
  { key: "admin", label: "管理者の任命と解除", where: "set_membership_role" },
] as const;

/** 管理者が見るオーナー限定の注記（オーナー本人には出さない） */
export const ownerOnlyNoteOf = (raw: string | null | undefined): string | null => (raw === "admin" ? "管理者のみ" : null);

/** スタッフ画面の一覧に出す役割（フラグ true で admin を含む） */
export const staffListRolesOf = (on: boolean): string[] => (on ? ["staff", "manager", "admin"] : ["staff", "manager"]);
/** ★起票281（相談役 11/26 22:10 夜便 N 改・段ア）: 0193 の後の「管理者にする」は role を owner にする＝一覧（staff／manager／admin）から消え、「店長に戻す」に届かなかった。
 *  表示だけ＝オーナー（本来の役割 owner）が見るときに role owner の行も読む（役割の変更の判定・関数は変えない） */
export const staffListOwnerRowsShownOf = (on0193: boolean, viewerRaw: string | null | undefined): boolean => on0193 && viewerRaw === "owner";
/** ★起票281: 一覧に残す行＝管理者（owner）の行は在籍中で自分でない人だけ（自分の役割は変えられない・解除済みの再雇用は関数が owner を受けない）。ほかの役割は今のまま全部 */
export const staffListOwnerRowKeptOf = (m: { role: string; is_active: boolean }, rowAuthUserId: string | null, myAuthUserId: string): boolean =>
  m.role !== "owner" || (m.is_active && rowAuthUserId !== null && rowAuthUserId !== myAuthUserId);
/** ★起票281: 管理者の行の編集の窓の 1 行（名前・連絡先・PIN・働き方・異動は扱わない） */
export const STAFF_OWNER_ROW_NOTE = "管理者の行です。ここで変えられるのは肩書・役割（店長に戻す）・個人情報・在籍の解除です。名前・連絡先・PIN・働き方・異動は、この行では扱いません。";

/** 役割変更の候補＝呼び手（本来の役割）× 相手の今の役割。owner＝staff／manager に admin を足せる・admin を解除できる。admin＝staff↔manager だけ */
export function roleChangeTargetsOf(callerRaw: string | null | undefined, targetRole: string): string[] {
  if (callerRaw !== "owner" && callerRaw !== "admin") return [];
  if (targetRole === "admin") return callerRaw === "owner" ? ["manager", "staff"] : [];
  const base = targetRole === "staff" ? ["manager"] : targetRole === "manager" ? ["staff"] : [];
  // ★0193（相談役 11/03 §0-2 ③）: 0193 の後は admin を選択肢に出さない（既存の admin の解除は残す・CHECK から外すのは 0194）＝管理者の任命は Staff0193 の「管理者にする」（owner）
  return callerRaw === "owner" && base.length && !mig0193On() ? [...base, "admin"] : base;
}

/** ボタンの文言＝「店長に昇格」「スタッフに降格」「管理者に昇格」 */
export const roleChangeTextOf = (from: string, to: string): string => `${roleLabelOf(to)}に${roleRankOf(to) < roleRankOf(from) ? "昇格" : "降格"}`;

/** 役割ピルの色＝admin はオーナーの隣（濃い地）・manager は金・他は無地 */
export const rolePillKindOf = (role: string): "admin" | "manager" | "plain" => (role === "admin" ? "admin" : role === "manager" ? "manager" : "plain");

/** RPC の例外→日本語（set_membership_role／owner_transfer） */
export function roleRpcErrJaOf(msg: string): string {
  if (/\bself\b/.test(msg)) return "自分の役割は変えられません";
  if (/bad target/.test(msg)) return "この方の役割は変えられません（管理者の変更は「移譲」・キャストはキャスト管理）";
  if (/bad role/.test(msg)) return "役割の指定が正しくありません";
  if (/no change/.test(msg)) return "すでにその役割です";
  if (/forbidden/.test(msg)) return "管理者の任命・解除と管理者の変更は管理者のみ行えます";
  if (/billing locked/.test(msg)) return "ご契約の状態により、この操作は現在できません" /* ★下書き 12/8（食い違い 172 案 A）: 前「ご契約の手続きが必要です」＝辞書 lib/nox/errors の字へ */;
  return msg;
}
