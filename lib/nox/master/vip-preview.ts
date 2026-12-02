// ★#333（【重大】の残り・裁定511-20 の続き・2026-12-01 起草）: 料金の確かめ（プレビュー）の VIPチャージの表示を、開卓（check_open）の実の当たり方に合わせる。DB を知らない。
//   開卓は席種に関係なく pricing_resolve_core(店, 時刻, 'vip_charge', 席の種類, null, 区分) を呼び、
//   当たった行の額×数が 0 より大きいときだけ明細に行を作る（0247／0259 の check_open）。
//   行の席種が空（全席種）だと、卓・カウンターにも当たる（pricing_resolve_core の `r.seat_kind is null or r.seat_kind = v_seat`）。
//   新しくは画面が席種「VIP」でないと保存させない（47cc5c26）が、前からある全席種の行は残る＝確かめもそのまま見せる。
//   お金の式・関数は変えない（表示だけ）。

/** 確かめで当たった VIPチャージ（pricing_resolve の 1 行・当たらなければ null） */
export type VipResolved = { amount: number; rule_id: string | null } | null;

/** none＝明細に入らない／vip＝VIP 席で入る／non_vip＝VIP 以外の席で入る（全席種の行が当たった） */
export type VipPreviewKind = "none" | "vip" | "non_vip";

/** 確かめの席（"" は卓＝pricing_resolve_core の既定と同じ）と当たった行から、開卓で明細に入るかを返す */
export function vipPreviewKindOf(seat: string, hit: VipResolved): VipPreviewKind {
  if (!hit || hit.rule_id == null || !(hit.amount > 0)) return "none";
  return seat === "VIP" ? "vip" : "non_vip";
}

/** VIP 以外の席で全席種の VIPチャージが当たったときの赤の 1 行（確かめの欄） */
export const VIP_NON_VIP_HIT_TEXT = "席種「全席種」の VIPチャージの行が、この席にも当たっています。この席で開卓すると明細に VIPチャージが入ります。VIP 席だけにするには、その帯の VIPチャージを空にして、席種「VIP」の帯に入れ直してください。";

/** 料金適用ルールに席種「全席種」の VIPチャージの行が残っているときの赤の 1 行（VIP料金方式のカード） */
export function vipAllSeatRulesText(n: number): string {
  return `席種「全席種」の VIPチャージの行が ${n} 件あります。この行は卓・カウンターの開卓にも加算されます。VIP 席だけにするには、その帯の VIPチャージを空にして、席種「VIP」の帯に入れ直してください。`;
}

/** 有効な VIPチャージの行のうち、席種が空（全席種）の行の数 */
export function vipAllSeatRuleCount(rules: ReadonlyArray<{ fee_kind: string; seat_kind: string | null; is_active: boolean }>): number {
  return rules.filter((r) => r.fee_kind === "vip_charge" && r.is_active && r.seat_kind == null).length;
}
