// ★#259（裁定559-1・Agoora 2026-11-29 16:58「退店した人の機密を開けるのは管理者だけ」）: 機密・税務情報（マスタ › スタッフ・システム）の人の選びに、退店した人を入れてよい役。
//   管理者＝getSessionRole の role が "owner"（auth_role の返り＝生の admin も owner に写る・表示名は 0193 から「管理者」）。店長は自店でも在籍の人だけ＝今までどおり。
export const canPickRetiredSensitiveOf = (role: string | null | undefined): boolean => role === "owner";
/** 選びに出す名前＝退店した人（casts.is_active が false）は「{名前}（退店）」 */
export const sensitivePickerNameOf = (c: { name: string; is_active: boolean }): string => (c.is_active ? c.name : `${c.name}（退店）`);
