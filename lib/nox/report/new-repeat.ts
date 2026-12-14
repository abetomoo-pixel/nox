// ★門 18a（相談役 12/14 夜 13-2 の 3・13-3＝食い違い 487）: 日報の新規・リピートを「人」で数える純関数（画面と検査が同じ関数を使う）。
//   当日：closed の伝票に居るお客様の全員（check_customers ∪ checks.customer_id）。同じ人が当日 2 回来ても 1 人。
//   前の来店：範囲の始めより前の closed の伝票に居た人（取消 void・未会計 open の伝票は数えない＝487）。2 人目（position 1〜）だった人も入る。
//   新規＝当日のお客様のうち前の来店が無い人・リピート＝ある人・お客様の居ない組は人に入れず noCustGroups に別に数える。

export type DayCheck = { customerId: string | null; members: readonly string[] };

/** 伝票のお客様の全員＝checks.customer_id ∪ check_customers の customer_id（重ねない） */
export function checkMembersOf(customerId: string | null | undefined, ccIds: readonly (string | null | undefined)[]): string[] {
  const s = new Set<string>();
  if (customerId) s.add(customerId);
  for (const x of ccIds) if (x) s.add(x);
  return [...s];
}

export function reportNewRepeatOf(today: readonly DayCheck[], prev: ReadonlySet<string>): { newCust: number; repeatCust: number; noCustGroups: number } {
  const people = new Set<string>();
  let noCustGroups = 0;
  for (const c of today) {
    const m = checkMembersOf(c.customerId, c.members);
    if (m.length === 0) noCustGroups++;
    for (const id of m) people.add(id);
  }
  let repeatCust = 0;
  for (const id of people) if (prev.has(id)) repeatCust++;
  return { newCust: people.size - repeatCust, repeatCust, noCustGroups };
}
