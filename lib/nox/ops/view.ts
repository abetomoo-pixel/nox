// ★起票153・154（2026-11-24 夕・相談役の便【4】【5】）: /ops の見やすさと契約の状況＝表示だけの純関数（DB を知らない・DB 変更 0）。
//   一覧＝「次にすること」の 1 行と進み具合（n／5）・既定の絞り込みは「通常とテスター」（デモと検証用は切り替えで出す）・契約の列。
//   詳細＝導入の状況（どの店の話か＝店名）→ 契約 → オーナー → 代行 → 記録。運営の記録は日本語の 1 行（中身は押すと開く）。
//   契約は DB（org_billing・ops_org_list の kind）にある値だけ。月額・直近の請求の結果・支払い方法は Stripe に取りに行く作りが要る＝出さない（案まで）。
import { fmtJst, opsProgressOf, opsNextStepOf, type OpsOrgRow } from "./labels";
import { opsInquiryLogWhatOf } from "../inquiry/labels"; // ★0212

// ── 一覧の絞り込み ──
/** 既定＝通常とテスター（デモと検証用は「デモと検証用も出す」で出す） */
export const OPS_HIDDEN_KINDS: readonly string[] = ["demo", "verify"];
export const opsVisibleOf = (rows: readonly OpsOrgRow[], showAll: boolean): OpsOrgRow[] => (showAll ? [...rows] : rows.filter((r) => !OPS_HIDDEN_KINDS.includes(r.kind)));

// ── 導入の状況の要約（一覧） ──
export function opsProgressSummaryOf(r: OpsOrgRow): { done: number; total: number; next: string } {
  const items = opsProgressOf(r, new Date(0));
  return { done: items.filter((x) => x.state === "done").length, total: items.length, next: opsNextStepOf(items) };
}

// ── 店ごとの初期設定（詳細の導入の状況＝どの店の話か） ──
export type OpsStoreSetup = { id: string; name: string; setupDone: boolean; draftStep: number | null };
export const opsStoreSetupLineOf = (s: OpsStoreSetup): string =>
  `${s.name}：初期設定 ${s.setupDone ? "済み" : s.draftStep != null ? `途中（STEP ${Math.min(9, s.draftStep + 1)}／9）` : "未着手"}`;

// ── 契約（DB にある値だけ） ──
export type OpsBilling = { status: string | null; trial_ends_at: string | null; current_period_end: string | null; quantity: number | null; cancel_at_period_end: boolean | null; has_customer: boolean; has_subscription: boolean };
export type OpsContract = { label: string; tone: "ok" | "warn" | "bad" | "mute"; outOfScope: boolean };
const dayJst = (x: Date) => Math.floor((x.getTime() + 9 * 3600_000) / 86_400_000);
/** 契約の札（一覧の列・詳細のカードの見出し）。デモ・検証用・テスターは「対象外」 */
export function opsContractOf(r: Pick<OpsOrgRow, "kind" | "trial_ends_at">, b: Pick<OpsBilling, "cancel_at_period_end" | "current_period_end"> | null, now: Date): OpsContract {
  if (r.kind === "demo" || r.kind === "verify" || r.kind === "tester") return { label: "対象外", tone: "mute", outOfScope: true };
  if (r.kind === "trial") {
    const left = r.trial_ends_at ? dayJst(new Date(r.trial_ends_at)) - dayJst(now) : null;
    if (left === null) return { label: "お試し中", tone: "ok", outOfScope: false };
    if (left < 0) return { label: "お試しの期限切れ", tone: "bad", outOfScope: false };
    return { label: `お試し中 あと ${left} 日`, tone: left <= 3 ? "warn" : "ok", outOfScope: false };   // 期限間近（3 日以内）は目立たせる
  }
  if (r.kind === "active") return b?.cancel_at_period_end ? { label: `有効（解約の予定 ${fmtJst(b.current_period_end, false)}）`, tone: "warn", outOfScope: false } : { label: "有効", tone: "ok", outOfScope: false };
  if (r.kind === "past_due") return { label: "支払い遅れ", tone: "bad", outOfScope: false };
  if (r.kind === "inactive") return { label: "停止", tone: "bad", outOfScope: false };
  if (r.kind === "canceled") return { label: "解約", tone: "mute", outOfScope: false };
  return { label: "契約なし", tone: "mute", outOfScope: false };
}
/** 詳細の契約のカードの行（DB にある値だけ・無いものは「—」） */
export function opsContractRowsOf(r: Pick<OpsOrgRow, "store_count">, b: OpsBilling | null): [string, string][] {
  return [
    ["契約の店の数", b?.quantity != null ? `${b.quantity} 店${b.quantity !== r.store_count ? `（店は ${r.store_count}・数量の同期は毎日 5:30）` : ""}` : "—"],
    ["お試しの期限", fmtJst(b?.trial_ends_at ?? null, false)],
    ["次の請求日", fmtJst(b?.current_period_end ?? null, false)],
    ["支払いの登録（Stripe）", b ? (b.has_subscription ? "あり（定期の契約あり）" : b.has_customer ? "顧客だけあり（定期の契約なし）" : "なし") : "—"],
  ];
}
// ── ★0311（束 OPSTESTER・12/9）: テスターの印（会社の詳細の「契約」の下）＝関数 ops_org_set_tester と同じ分け方（DB を知らない） ──
export type OpsTesterCtl = { line: string; action: "set" | "unset" | null; blocked: string | null; canEdit: boolean };
/** 今の形の 1 行と、押せる操作（無ければ null と理由）。デモの会社は null（出さない）。canEdit＝運営の管理者（担当には今の形だけ出す） */
export function opsTesterCtlOf(o: { billing: OpsBilling | null; isDemo: boolean; orgName: string; canEdit: boolean }, now: Date): OpsTesterCtl | null {
  if (o.isDemo) return null;
  const b = o.billing;
  if (!b || !b.status) return { line: "テスター：—（契約の行がありません）", action: null, blocked: null, canEdit: o.canEdit };
  const until = fmtJst(b.trial_ends_at, false);
  const expired = !!b.trial_ends_at && new Date(b.trial_ends_at).getTime() <= now.getTime();
  const line = b.has_subscription ? "テスター：いいえ（定期の契約あり）"
    : b.status === "active" ? "テスター：はい（契約なし・お試しの期限なし）"
    : b.status === "trialing" ? `テスター：いいえ（お試し${expired ? "の期限切れ" : ""} 〜${until}）`
    : b.status === "inactive" ? "テスター：いいえ（停止＝お試しの期限切れ）"
    : `テスター：いいえ（${b.status === "past_due" ? "支払い遅れ" : "解約"}）`;
  if (/^NOX-VERIFY/.test(o.orgName)) return { line, action: null, blocked: "検査の会社（NOX-VERIFY）の契約は変えられません", canEdit: o.canEdit };
  if (b.has_subscription) return { line, action: null, blocked: "定期の契約がある会社はテスターにできません", canEdit: o.canEdit };
  if (b.status === "active") return { line, action: "unset", blocked: null, canEdit: o.canEdit };
  if (b.status === "trialing" || b.status === "inactive") return { line, action: "set", blocked: null, canEdit: o.canEdit };
  return { line, action: null, blocked: "支払い遅れ・解約の会社はテスターにできません（契約の状態は Stripe が決めます）", canEdit: o.canEdit };
}
/** 確かめの窓の文（押す前に 1 回） */
export function opsTesterConfirmOf(action: "set" | "unset", orgName: string, now: Date): string {
  if (action === "set") return `${orgName} をテスターにします。お試しの期限が無くなり、契約なしで使い続けられます（停止の会社は今から書けるようになります）。運営の記録に残ります。よろしいですか`;
  const end = fmtJst(new Date(now.getTime() + 30 * 86_400_000).toISOString(), false);
  return `${orgName} のテスターを外し、今日から 1 か月のお試しにします（期限 ${end} ごろ）。期限を過ぎると書けなくなります。運営の記録に残ります。よろしいですか`;
}
export const OPS_TESTER_BTN = { set: "テスターにする", unset: "テスターを外す" } as const;
export const OPS_TESTER_DONE = { set: "テスターにしました", unset: "テスターを外しました（1 か月のお試しにしました）" } as const;
export const OPS_TESTER_ADMIN_ONLY = "テスターの印は運営の管理者だけが変えられます";

/** DB に無いので出していない値（案＝Stripe へ取りに行く作り） */
export const OPS_CONTRACT_NOT_SHOWN = "月額・直近の請求の結果・支払い方法の種類は、Stripe に取りに行く作りが要るので、まだ出していません";

// ── 運営の記録（日本語の 1 行） ──
export type OpsLogLike = { at: string; who: string; action: string; before: unknown; after: unknown; reason: string | null };
const BIZ_JA: Record<string, string> = { cabaret: "キャバクラ", girlsbar: "ガールズバー", snack: "スナック", lounge: "ラウンジ", bar: "バー", host: "ホストクラブ" };
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" ? (v as Record<string, unknown>) : {});
const str = (v: unknown): string => (v == null || v === "" ? "—" : String(v));
/** 何をしたか（日本語）。知らない action は「記録（action の名前）」 */
export function opsLogWhatOf(l: Pick<OpsLogLike, "action" | "before" | "after">): string {
  const a = obj(l.after), b = obj(l.before);
  switch (l.action) {
    case "ops.org.create": return `会社を作った：${str(a.org)}（${BIZ_JA[String(a.biz_type)] ?? str(a.biz_type)}${a.tester ? "・テスター" : ""}）`;
    case "ops.store.add": return `店を追加：${str(a.store)}（${BIZ_JA[String(a.biz_type)] ?? str(a.biz_type)}）`;
    case "ops.agency_code": return a.agency_code ? `経路を代理店（${str(a.agency_code)}）に` : `経路を直販に（前は ${b.agency_code ? `代理店（${str(b.agency_code)}）` : "直販"}）`;
    case "ops.org.reinvite": return `オーナーに招待をもう一度送った（${str(a.owner_email)}）`;
    case "ops.org.tester": return a.tester ? `テスターにした（前は${b.status === "inactive" ? "停止" : "お試し"}）` : `テスターを外した（お試し 〜${fmtJst(typeof a.trial_ends_at === "string" ? a.trial_ends_at : null, false)}）`; // ★0311
    case "ops.onboarding": return a.onboarding_state === "done" ? "導入完了にした" : `導入の状態を「${str(a.onboarding_state)}」に`;
    case "ops.support_request": return `オーナーにサポート許可を頼んだ${a.message ? `（ひとこと：${str(a.message)}）` : ""}`; // ★0207
    case "ops.support_request_withdraw": return "サポート許可の頼みを取り下げた"; // ★0207
    case "ops.operator.seed": return "運営者を登録した";
    case "ops.agency_assist": return "代理店の代行の許可を変えた";
    case "onb.setup_draft": return `代行：初期設定の下書きを保存（STEP ${typeof a.step === "number" ? a.step + 1 : str(a.step)}）`;
    case "onb.line": return "代行：LINE の公開の値を入れた";
    case "onb.line_secret": return `代行：LINE の${a.kind === "access_token" ? "アクセストークン" : "チャネルシークレット"}を入れた`;
    case "onb.line_verify": return `代行：LINE の連携を確かめた（${a.ok ? "通った" : "通らなかった"}）`;
    case "onb.cast_provisional_add": return `代行：キャストを仮に登録（${str(a.name)}）`;
    case "onb.cast_provisional_cancel": return "代行：キャストの仮の登録を取り消した";
    default: return opsInquiryLogWhatOf(l.action, a) ?? `記録（${l.action}）`; // ★0212: 問い合わせの記録
  }
}
/** 1 行＝「11/24 14:31　Agoora　店を追加：2店舗目代行店（キャバクラ）」 */
export const opsLogLineOf = (l: OpsLogLike): string => `${fmtJst(l.at)}　${l.who}　${opsLogWhatOf(l)}${l.reason ? `（理由：${l.reason}）` : ""}`;

// ── 店を追加の押せない理由（ボタンの近くに 1 行） ──
export function addStoreBlockedOf(f: { name: string; biz: string; from: string; parts: number }): string | null {
  if (!f.name.trim()) return "店名を入れてください";
  if (!f.biz) return "業態を選んでください";
  if (f.from && f.parts === 0) return "写すものを 1 つ以上選んでください（写さないなら「写さない」に）";
  return null;
}
/** ★相談役 11/26 の便 M2-3: 足りない欄ごとの文（欄の横に出す・ボタンの近くの 1 行と同じ語） */
export function addStoreFieldErrsOf(f: { name: string; biz: string; from: string; parts: number }): { name: string | null; biz: string | null; parts: string | null } {
  return {
    name: f.name.trim() ? null : "店名を入れてください",
    biz: f.biz ? null : "業態を選んでください",
    parts: f.from && f.parts === 0 ? "写すものを 1 つ以上選んでください（写さないなら「写さない」に）" : null,
  };
}
/** ★M2-3: 業態の初めの値＝依頼の中身があればそれ・無ければ設定を写す元の店の業態（知らない値は空） */
export function addStoreInitialBizOf(o: { requested?: string | null; fromBiz?: string | null }): string {
  const ok = (v: string | null | undefined): v is string => !!v && v in BIZ_JA;
  return ok(o.requested) ? o.requested : ok(o.fromBiz) ? o.fromBiz : "";
}
/** ★相談役 11/26 の便 M2-2: 先へ進めない理由・入力の誤りと不足の文の色（赤＝文字と枠・金は見出しと飾りだけ） */
export const OPS_ERR_TEXT_STYLE = { color: "var(--danger)", fontSize: 12, margin: 0, fontWeight: 700 } as const;
export const OPS_ERR_BORDER = "var(--danger)";
