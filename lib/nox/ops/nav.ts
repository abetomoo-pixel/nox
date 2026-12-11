// ★運営の画面の作り直し（相談役 12/10 15:45・下書き・版 3＝16:15 の 2 で優先して対応に支払い遅れとお試しの期限を足した・版 4＝17:05 で 1 社 1 行と期限切れ）: 導線の 4 つ（ホーム・会社・問い合わせ・その他）とホームの 3 つの数＝表示だけの純関数（DB を知らない・DB 変更 0）。
//   言葉は「会社」（「テナント」は使わない）。区分の字は今の画面の字（OPS_KIND_LABEL・OPS_KIND_FILTERS）のまま。
import { OPS_HIDDEN_KINDS } from "./view";
import { fmtJst, type OpsOrgRow } from "./labels";

export type OpsNavKey = "home" | "orgs" | "inquiries" | "more";
export const OPS_NAV_LABEL: Record<OpsNavKey, string> = { home: "ホーム", orgs: "会社", inquiries: "問い合わせ", more: "その他" };
/** ★相談役 12/11 15:25（下書き・門 6）: 運営の画面の本文の枠の最大幅（運営者・会社の詳細・その他（PC）で同じ値＝ここ 1 か所）。
 *  その他は 800px 以下（下に 4 つのボタンの形）では今の 560px のまま（スマホの見た目は変えない） */
export const OPS_PAGE_MAX = 760;
export const OPS_MORE_NARROW_MAX = 560;
/** 飾りの印（字の代わりにしない＝aria-hidden） */
export const OPS_NAV_ICON: Record<OpsNavKey, string> = { home: "⌂", orgs: "▦", inquiries: "✉", more: "☰" };

/** 今のページがどの 4 つに入るか（会社の詳細・追加・代行は「会社」・運営者・LP の相談・自分の設定は「その他」）。知らない道は null（どれも光らせない） */
export function opsNavOf(pathname: string | null | undefined): OpsNavKey | null {
  const p = String(pathname ?? "");
  if (p === "/ops" || p === "/ops/") return "home";
  if (/^\/ops\/orgs(\/|$)/.test(p)) return "orgs";
  if (/^\/ops\/inquiries(\/|$)/.test(p)) return "inquiries";
  if (/^\/ops\/(more|operators|leads|me)(\/|$)/.test(p)) return "more";
  return null;
}

/** ホームの 3 つの数＝未対応の問い合わせ（全社の和）・導入中の会社・管理している会社（どちらもデモと検証用を除く＝一覧の既定と同じ線） */
export function opsHomeStatsOf(rows: readonly Pick<OpsOrgRow, "kind" | "onboarding_state">[], waitingBy: Record<string, number> | null): { waiting: number | null; onboarding: number; managed: number } {
  const real = rows.filter((r) => !OPS_HIDDEN_KINDS.includes(r.kind));
  return {
    waiting: waitingBy ? Object.values(waitingBy).reduce((a, n) => a + n, 0) : null,
    onboarding: real.filter((r) => r.onboarding_state === "onboarding").length,
    managed: real.length,
  };
}

/** ★版 3（相談役 12/10 16:15 の 2）・★版 4（17:05）: 優先して対応＝1 つの会社は 1 行。訳（支払い遅れ・未対応の問い合わせ・お試しの期限）は札にして横に並べる。
 *  行の並びはその会社の一番急ぐ訳で決める（rank 0＝支払い遅れがある・1＝未対応がある・2＝お試しの期限だけ）。同じ段の中は 支払い遅れ＝名前の順・未対応＝多い順・期限＝近い順（切れた物が先）。 */
export type OpsPriority = {
  orgId: string; orgName: string; rank: 0 | 1 | 2;
  /** 支払い遅れ */ pay: boolean;
  /** 未対応の問い合わせの数（無ければ null） */ n: number | null;
  /** お試しの期限までの日（JST の日・負は切れた日数・出さない時は null） */ left: number | null; trialEndsAt: string | null;
};
/** 支払いが遅れている＝org_billing の status（ops_org_list の billing_status）が past_due（unpaid は sync が canceled に寄せるので今は入らない・入っても遅れとして出す） */
export const OPS_PAY_LATE_STATUSES: readonly string[] = ["past_due", "unpaid"];
/** お試しの期限を出す日の数（7 日以内・期限切れも出す） */
export const OPS_TRIAL_SOON_DAYS = 7;
const dayJst9 = (x: Date) => Math.floor((x.getTime() + 9 * 3600_000) / 86_400_000);   // 契約の札（view.ts の opsContractOf）と同じ数え方
/** お試しの期限までの日（出さない会社は null）。今の ops_org_list の値だけで見分ける：
 *  ・kind が trial（status trialing）で trial_ends_at がある＝お試し中。期限まで 7 日以内なら出す（cron の前で期限を過ぎていれば負＝期限切れ）。
 *  ・★版 4: billing_status が inactive で trial_ends_at がある＝お試しの期限切れ（毎日 JST 3:00 の cron expire-trials が trialing のまま期限を過ぎた会社を inactive に変える・trial_ends_at は残す）。
 *    Stripe 由来の inactive（incomplete）は sync が trial_ends_at を null にするので、ここには入らない。期限が未来の inactive は見分けられないので出さない。
 *  ・期限の値が無い会社・ほかの状態（active・past_due・canceled・tester）は出さない。 */
export function opsTrialLeftOf(r: Pick<OpsOrgRow, "kind" | "billing_status" | "trial_ends_at">, now: Date): number | null {
  if (!r.trial_ends_at) return null;
  const left = dayJst9(new Date(r.trial_ends_at)) - dayJst9(now);
  if (r.kind === "trial") return left <= OPS_TRIAL_SOON_DAYS ? left : null;
  if (r.billing_status === "inactive") return left < 0 ? left : null;
  return null;
}
/** 優先して対応（1 社 1 行）。今の ops_org_list が返す値だけで作る（kind・billing_status・trial_ends_at）。デモと検証用は出さない。
 *  waitingBy が null（問い合わせの旗が false か読めなかった）なら未対応の札だけ出さない。 */
export function opsPriorityOf(rows: readonly Pick<OpsOrgRow, "org_id" | "org_name" | "kind" | "billing_status" | "trial_ends_at">[], waitingBy: Record<string, number> | null, now: Date): OpsPriority[] {
  const out: OpsPriority[] = [];
  for (const r of rows) {
    if (OPS_HIDDEN_KINDS.includes(r.kind)) continue;
    const pay = r.billing_status != null && OPS_PAY_LATE_STATUSES.includes(r.billing_status);
    const n = waitingBy && (waitingBy[r.org_id] ?? 0) > 0 ? waitingBy[r.org_id] : null;
    const left = opsTrialLeftOf(r, now);
    if (!pay && n === null && left === null) continue;
    out.push({ orgId: r.org_id, orgName: r.org_name, rank: pay ? 0 : n !== null ? 1 : 2, pay, n, left, trialEndsAt: left === null ? null : r.trial_ends_at });
  }
  const byName = (a: OpsPriority, b: OpsPriority) => a.orgName.localeCompare(b.orgName, "ja");
  return out.sort((a, b) => a.rank - b.rank || (a.rank === 1 ? (b.n ?? 0) - (a.n ?? 0) : a.rank === 2 ? (a.left as number) - (b.left as number) : 0) || byName(a, b));
}

/** 優先して対応の札（その行に横に並べる・順は 支払い遅れ → 未対応 → 期限・警告は全部赤） */
export function opsPriorityTagsOf(x: OpsPriority): string[] {
  return [x.pay ? "支払い遅れ" : null, x.n !== null ? `未対応 ${x.n} 件` : null, x.left !== null ? (x.left < 0 ? "期限切れ" : "期限間近") : null].filter((t): t is string => t !== null);
}
/** 優先して対応の 2 行目の字（訳ごとの字を「・」で並べる） */
export function opsPrioritySubOf(x: OpsPriority): string {
  const d = fmtJst(x.trialEndsAt, false);
  return [
    x.pay ? "支払いが遅れています" : null,
    x.n !== null ? `問い合わせ ${x.n} 件が未対応です` : null,
    x.left === null ? null : x.left < 0 ? `お試しの期限（${d}）が切れています` : x.left === 0 ? `お試しの期限は今日（${d}）です` : `お試しの期限まであと ${x.left} 日（${d}）`,
  ].filter(Boolean).join("・");
}
/** 行の行き先＝一番急ぐ訳で決める（支払い遅れ・期限は会社の詳細の契約・未対応は問い合わせの一覧） */
export const opsPriorityHrefOf = (x: OpsPriority): string => (x.rank === 1 ? "/ops/inquiries" : `/ops/orgs/${x.orgId}`);

/** 会社の一覧の最初の区分（?k= の字）。今の画面の区分（OPS_KIND_FILTERS のキー）だけを通す・ほかは「すべて」 */
export function opsInitialKindOf(raw: unknown, keys: readonly string[]): string {
  return typeof raw === "string" && keys.includes(raw) ? raw : "all";
}
