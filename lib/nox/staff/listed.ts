// ★#109（Agoora の決め 2026-11-29 16:58 の 3・相談役 17:05）: スタッフの勤怠・報酬の表と、その表から作る月の確定の行（staff_attendance_confirm の p_labor）に並べる人を選ぶ純関数（DB を知らない）。
//   決めの字：「解除した月も、打刻・確定額のある人は表と確定に入れる。月給は今の式のまま。」
//   ・在籍中の人（memberships.is_active）＝今と同じ（打刻が無くても並ぶ）。
//   ・在籍を解除した人（is_active=false＝在籍の解除 staff_deactivate と、店の移動 staff_transfer_store の元の店の所属）＝その月に打刻（staff_punches）か確定額の行（staff_labor_confirmed）がある人だけ並べる。
//   ・区分（staff_attendance_days）だけの人・打刻も確定額の行も無い人は並べない（決めの字に無い＝足していない）。
//   ・額の式（staffPayOf・staffLaborRowOf・staffLaborOf）には触らない＝並んだ人は今の式のまま（月給・月額固定は月額・日給は日額×日数・時給は時給×実働＋固定手当）。
export type StaffListedMem = { id: string; is_active: boolean };

/** 1 人を表に並べるか（hasPunch＝その月に打刻が 1 つでもある・hasConfirmed＝その月の確定額の行がある） */
export const staffListedOf = (m: StaffListedMem, hasPunch: boolean, hasConfirmed: boolean): boolean => m.is_active || hasPunch || hasConfirmed;

/** 表に並べる人（並びは変えない）。punchMemIds＝その月に打刻のある所属の id・confirmedMemIds＝その月の確定額の行がある所属の id */
export function staffListedMemsOf<T extends StaffListedMem>(mems: readonly T[], punchMemIds: ReadonlySet<string>, confirmedMemIds: ReadonlySet<string>): T[] {
  return mems.filter((m) => staffListedOf(m, punchMemIds.has(m.id), confirmedMemIds.has(m.id)));
}
