// ★M-123（裁定464 付帯①・2026-11-09・0198 のフラグ便）: 貸付台帳（view cast_loans）と「同意未」の印（comp_plans.advance_loan_agreed=false）・返済済の表示。DB を知らない純関数。
//   同意＝キャストの「現在の待遇プラン」（cast_plan の valid_from ≤ 今日 ≤ valid_to）の advance_loan_agreed。プランが無い・列が無い＝同意未。
export type LoanRow = { id: string; cast_id: string; cast_name: string; biz_date: string; amount: number; repaid: number; remaining: number; status: string; ack_method: string | null; note?: string | null; bulk?: boolean };
export type CastPlanRow = { cast_id: string; plan_id: string; valid_from: string | null; valid_to: string | null };

export const LOAN_STATUS_LABEL: Record<string, string> = { open: "未回収", deducted: "返済済", cancelled: "取消" };
export const LOAN_ACK_LABEL: Record<string, string> = { none: "—", manager: "立会い", pin: "PIN" };
export const LOAN_NOT_AGREED = "同意未";
export const LOAN_NOT_AGREED_NOTE = "待遇プランに「前借り（貸付）の取扱いに同意」がありません（発行は止めません）";
export const LOAN_LEDGER_HEAD = "貸付台帳（直近）";
/** ★税の束（#137・税理士の答え 12/2「貸倒れや債務免除を行う場合は、原因に応じて税務上の取扱いを判定する」・決め 3＝3 か所に出す）: 赤の 1 行。
 *  置き場＝給与の貸付残高一覧の説明の下・未回収の貸付（現金で返してもらう）の説明の下・一括の窓の当日一覧で前借りを「取り消す」確かめの 2 段目。文だけ（操作は増やさない・止めない） */
export const LOAN_WRITEOFF_TAX_NOTE = "回収できない貸付を貸倒や免除にする時の税務上の扱いは、原因によって変わります。顧問税理士にご確認ください（NOX に貸倒・免除の操作はありません）。";
export const LOAN_CANCEL_TAX_NOTE = "渡した後の取消は、貸付の免除に当たることがあります。誤って記録した時だけ取り消してください。";

export const loanStatusLabelOf = (status: string | null | undefined): string => LOAN_STATUS_LABEL[status ?? ""] ?? (status ?? "");
export const loanAckLabelOf = (ack: string | null | undefined, bulk?: boolean): string => (bulk && (ack ?? "none") === "none" ? LOAN_ACK_BULK_LABEL : LOAN_ACK_LABEL[ack ?? "none"] ?? (ack ?? "—"));
/** ★裁定511-18a（#136・2026-11-26 Agoora）: 一括の前借りは本人確認なしのまま・台帳に「一括」と出す。
 *  一括の印＝advances.idem_key が入っている（adv_issue_bulk だけが件ごとの idem_key を入れる・1 件ずつの adv_issue／cast_loan_grant は入れない＝0157／0198）。表示だけ */
export const LOAN_BULK_LABEL = "一括";
export const LOAN_ACK_BULK_LABEL = "なし（一括）";

/** キャスト別の同意（現在のプラン）＝true／false。プランが無いキャストは false */
export function loanAgreedMapOf(plans: readonly CastPlanRow[], agreedByPlan: Readonly<Record<string, boolean | null | undefined>>, today: string): Record<string, boolean> {
  const out: Record<string, boolean> = {};
  for (const p of plans) {
    const inRange = (!p.valid_from || p.valid_from <= today) && (!p.valid_to || p.valid_to >= today);
    if (!inRange) continue;
    if (agreedByPlan[p.plan_id] === true) out[p.cast_id] = true; else if (out[p.cast_id] !== true) out[p.cast_id] = false;
  }
  return out;
}
export const loanAgreedOf = (map: Readonly<Record<string, boolean>>, castId: string): boolean => map[castId] === true;
