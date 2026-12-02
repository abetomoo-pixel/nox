// ★#234（【重大】の残り・裁定512-16a の続き・2026-12-01 起草）: 紹介料の支払の窓（マスタ「紹介者」の未払一覧）で、
//   源泉区分が「給与側で源泉」（employee）の紹介者の紹介料を払う前に、区分を直すよう促す赤の 1 行。DB を知らない。
//   47cc5c26 で新しくは選べなくしたが、前からその区分の紹介者は保存し直すまで残る。支払の関数は区分 employee を源泉 0 で確定し、
//   給与の計算は紹介料を読まない＝どこでも源泉が引かれない。源泉を計算する所を作るかは専門家の答え待ち（裁定512 の題）＝ここでは作らない。
//   区分は支払のときの紹介者の今の区分を関数が読む（0256 の referral_payout_pay）＝払う前に直せば、直した区分で源泉が決まる。
//   支払は止めない・お金の式は変えない（文だけ）。
// ★税の束（#234 (イ)・税理士の答え 12/2「スタッフ（雇用）が紹介者の時の紹介料は、給与所得に含めて源泉徴収する」・決め 6-A (イ)＋月の合計・6-C 戻す＝Agoora の承認待ち）:
//   NOX は紹介料を給与に足さない（お金の式は変えない）。赤の 1 行の字を答えに合わせ、「給与側で源泉」をスタッフ（所属を選んだ人＝キャストでない）の紹介者にだけ選べるよう戻し、
//   給与 › スタッフの開いた行に「その月に支払った紹介料の合計」を読むだけで出す（給与の確定の時に「源泉所得税」の手入力に含めてもらう）。
//   キャスト（雇用）が紹介者の時は止めたまま（紹介者の画面の所属の名簿はキャストを出さない＝page.tsx・ここでも選べない）。委託のキャスト・店の外の人の区分（none／salesperson）は変えない。

/** 未払一覧のうち、源泉区分が「給与側で源泉」の行の数 */
export function employeeWhCount(rows: ReadonlyArray<{ withholding_category: string }> | null | undefined): number {
  return (rows ?? []).filter((r) => r.withholding_category === "employee").length;
}

/** 支払の窓の赤の 1 行（n＝その区分の未払の件数）★税の束（#234 (イ)）: 直し先を「源泉なし／外交員報酬」から、給与に含めて源泉を引く案内に替えた */
export function employeeWhPayText(n: number): string {
  return `源泉区分が「給与側で源泉」の紹介者の紹介料が ${n} 件あります。NOX はこの紹介料から源泉を引きません（源泉 0 で支払います）。紹介者が店に雇われている人なら、この紹介料はその人の給与に含めて源泉を引いてください（給与 › スタッフの確定の時に「源泉所得税」の手入力に含めます）。雇われていない人なら、紹介者一覧の「編集」で源泉区分を直してください（どれにするかは顧問税理士にご確認ください）。`;
}

/** ★税の束（#234・決め 6-C）: 「給与側で源泉」を選べるのは、区分「スタッフ」で所属（キャストでない名簿＝memberIds）を選んだ紹介者だけ */
export function employeeWhSelectableOf(kind: string, membershipId: string | null | undefined, memberIds: ReadonlyArray<string>): boolean {
  return kind === "staff" && !!membershipId && memberIds.includes(membershipId);
}
/** 保存の断り（区分「外部」・所属なし・名簿に無い所属＝キャストか退店の人） */
export const WH_EMPLOYEE_ERR = "「給与側で源泉」は、店に雇われているスタッフ（区分「スタッフ」で所属を選んだ人）だけ選べます。それ以外の紹介者は「源泉なし」か「外交員報酬」を選んでください（どちらにするかは顧問税理士にご確認ください）";
/** 「給与側で源泉」を選んだ時の欄の下の 1 行 */
export const WH_EMPLOYEE_NOTE = "給与側で源泉：NOX はこの紹介料から源泉を引きません（源泉 0 で支払います）。紹介料はこの人の給与に含めて、給与 › スタッフの確定の時に「源泉所得税」の手入力に含めてください。";

/** 'YYYY-MM' の JST の暦月の始まりと次の月の始まり（timestamptz の比べに使う ISO・+09:00） */
export function jstMonthBoundsOf(ym: string): { from: string; to: string } {
  const [y, m] = ym.slice(0, 7).split("-").map(Number);
  const p = (n: number) => String(n).padStart(2, "0");
  const ny = m === 12 ? y + 1 : y, nm = m === 12 ? 1 : m + 1;
  return { from: `${y}-${p(m)}-01T00:00:00+09:00`, to: `${ny}-${p(nm)}-01T00:00:00+09:00` };
}

export type StaffReferrerRow = { id: string; kind: string; membership_id: string | null };
export type ReferralPaidRow = { referrer_id: string; amount: number; withholding: number; status: string };
export type StaffReferralMonth = { n: number; total: number; withheld: number };

/** 所属（membership）ごとの、その月に支払済みにした紹介料（区分「スタッフ」の紹介者の分・区分は問わない）＝件数・額面・NOX が引いた源泉。payouts は呼び出し側で paid_at の月に絞る */
export function staffReferralMonthOf(referrers: ReadonlyArray<StaffReferrerRow>, payouts: ReadonlyArray<ReferralPaidRow>): Record<string, StaffReferralMonth> {
  const memOf = new Map<string, string>();
  for (const r of referrers) if (r.kind === "staff" && r.membership_id) memOf.set(r.id, r.membership_id);
  const out: Record<string, StaffReferralMonth> = {};
  for (const p of payouts) {
    if (p.status !== "paid") continue;
    const mid = memOf.get(p.referrer_id);
    if (!mid) continue;
    const s = (out[mid] ??= { n: 0, total: 0, withheld: 0 });
    s.n += 1; s.total += p.amount; s.withheld += p.withholding;
  }
  return out;
}

/** 給与 › スタッフの開いた行の 1 行（合計 0 なら出さない＝null） */
export function staffReferralMonthText(s: StaffReferralMonth | null | undefined): string | null {
  if (!s || s.total <= 0) return null;
  const yen = (v: number) => "¥" + v.toLocaleString("en-US");
  const wh = s.withheld > 0 ? `うち NOX が支払の時に引いた源泉 ${yen(s.withheld)}` : "NOX は源泉 0 で支払済み";
  return `この月に支払った紹介料 ${yen(s.total)}（${s.n} 件・${wh}）。この人が店に雇われているなら、紹介料は給与に含めて源泉を引きます。確定の前に「源泉所得税」の手入力に含めてください（NOX は給与に足しません）。`;
}
