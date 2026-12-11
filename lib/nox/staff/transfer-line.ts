// ★86（0309 の画面の側・2026-12-09 相談役）: 異動（staff_transfer_store）で LINE の連携がどうなるかの判定と、異動の前の確かめの窓の 1 行。
//   判定は DB の 0309（staff_transfer_store の「★異動の後始末」の LINE の枝）と同じ形＝TRANSFER_LINE_SQL の 4 行が mig と本番の本文に 1 字も違わず入っている事を
//   verify:nox-transfer-line が見張る（画面の式とその 4 行の意味を、場面の表で 1 対 1 に縛る）。純関数（DB を知らない）。
//   DB の枝の順：① 移り先（戻った店の古い行）に連携がもう有る＝前の連携を消し、移り先の連携が残る ② 前と後の店のログインチャネル（stores.line_config の login_channel_id・nullif ''）が
//   両方あって同じ＝新しい所属へ移す ③ ほか（違う・片方でも無い）＝消す。
//   ★LINE の userId がプロバイダーごとかは推測のまま。判定は「チャネルが同じ時だけ移す」＝狭い側＝プロバイダーが同じでチャネルが違う組は消す側（付け直し）。

/** 異動の前の確かめの窓に足す 1 行（字の案＝相談役 12/9・この 1 か所だけ） */
export const TRANSFER_LINE_UNLINK_NOTE = "LINE の連携が外れます。新しい店で、連携のリンクを発行して付け直してください。";

/** DB（0309 の staff_transfer_store）の判定の 4 行＝mig と本番の本文に 1 字も違わず入っている事を検査が見る */
export const TRANSFER_LINE_SQL = {
  chOld: "select nullif(s.line_config->>'login_channel_id', '') into v_ch_old from public.stores s where s.id = v_row.store_id;",
  chNew: "select nullif(s.line_config->>'login_channel_id', '') into v_ch_new from public.stores s where s.id = p_new_store_id;",
  keepTarget: "if exists (select 1 from public.line_links l where l.org_id = v_org and l.subject_kind = 'membership' and l.subject_id = v_result) then",
  move: "elsif v_ch_old is not null and v_ch_old = v_ch_new then",
} as const;

/** nullif(x, '') と同じ＝文字列で空でない時だけ値 */
export const transferLineChannelOf = (v: unknown): string | null => (typeof v === "string" && v !== "" ? v : null);

export type TransferLineOutcome = "none" | "keep_target" | "move" | "remove";

/**
 * 異動で LINE の連携がどうなるか。
 * linked＝異動元の所属に連携がある・targetLinked＝移り先の所属（戻る店の古い行）に連携がある・fromChannel／toChannel＝前と後の店の login_channel_id。
 */
export function transferLineOutcomeOf(a: { linked: boolean; targetLinked: boolean; fromChannel: unknown; toChannel: unknown }): TransferLineOutcome {
  if (!a.linked) return "none";
  if (a.targetLinked) return "keep_target";
  const o = transferLineChannelOf(a.fromChannel), n = transferLineChannelOf(a.toChannel);
  if (o !== null && o === n) return "move";
  return "remove";
}

/** 確かめの窓に足す 1 行（消える時だけ・ほかは null） */
export const transferLineNoteOf = (a: Parameters<typeof transferLineOutcomeOf>[0]): string | null =>
  transferLineOutcomeOf(a) === "remove" ? TRANSFER_LINE_UNLINK_NOTE : null;
