// ★門 18a の足し（相談役 12/14 夜便 2 D）: 分析 › キャスト の「客なし指名 N 件」を、お客様の居ない伝票の指名から直に数える（純関数・DB を知らない）。
//   前＝「その人の指名件数（get_cast_ranking）− 客リストの件数の和」。0330 の後は、お客様 2 人の伝票の指名 1 件を 2 人に 1 回ずつ数える＝和が指名件数より大きくなり、
//   客なしの伝票が同じ月にあっても差が 0 以下になって「※全指名が客に紐付いています。」と誤って出た。
//   数える物：その人の指名（check_nominations）のうち、伝票が会計済み（closed）・営業日の窓の中・指名の種類が本指名／場内／同伴で、
//   伝票にお客様が 1 人も居ない（checks.customer_id が無く・check_customers にも行が無い）物。get_cast_customer_ranking と同じ窓（月初の締めの時刻から翌月初の締めの時刻）。
export const NOM_KINDS: readonly string[] = ["hon", "jonai", "dohan"];
export type NomRow = { check_id: string; checks: { customer_id: string | null; nom_type: string | null } | null };

/** 窓＝[月初 締めの時刻, 翌月初 締めの時刻)（JST） */
export function analyticsNomWindowOf(period: string, cutoffHm: string): { from: string; to: string } {
  const [y, m] = period.split("-").map(Number);
  const next = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
  return { from: `${period}-01T${cutoffHm}:00+09:00`, to: `${next}-01T${cutoffHm}:00+09:00` };
}

/** 客なし指名の件数（withMembers＝check_customers に行がある伝票の id） */
export function noCustNomCountOf(rows: readonly NomRow[], withMembers: ReadonlySet<string>): number {
  let n = 0;
  for (const r of rows) {
    const c = r.checks;
    if (!c || !c.nom_type || !NOM_KINDS.includes(c.nom_type)) continue;
    if (c.customer_id || withMembers.has(r.check_id)) continue;
    n++;
  }
  return n;
}

/** 注の字（件数が読めない時は null＝注を出さない） */
export function noCustNomNoteOf(noCust: number | null, totalNom: number): string | null {
  if (noCust === null) return null;
  if (noCust > 0) return `※客なし指名 ${noCust} 件は対象外（お客様を登録していない伝票）。`;
  return totalNom > 0 ? "※全指名が客に紐付いています。" : "※この月の指名はありません。";
}
