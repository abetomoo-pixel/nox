import * as t from "@/lib/nox/ui/theme";
import BrandLogo from "@/components/ui/brand-logo"; // ★便 SH-UI-a A-2: ロゴ（Concept 2 改）
import { daysInMonthOf } from "@/lib/nox/month"; // ★M-132 追補: 対象期間の末日
import { readFrozenAdjustments } from "@/lib/nox/payroll/adjust"; // 裁定264-2: 調整控除の並び（before＝源泉の直前・after＝直後・同群は入力順）
import { breakdownLinesOf, type BreakdownPayLike, type PriorMonthLine } from "@/lib/nox/payroll/breakdown-lines"; // ★裁定303: 支給／控除の行は給与右パネルと同じ単一関数 ★0239: 前の月の分

// D2 報酬明細：確定スリップ1件の描画（/mine と manage 給与で共用・presentation-only）。
// ★数値ロジックは一切持たない＝表示の移設のみ。データ源は既存 payslips.breakdown_json
//   （= { pay: PayResult, extras: Extra[] } ＋ finalize が足す ar/adv/okuri）。
//   合算は D3 CSV（lib/nox/payroll/csv.ts）と同一 breakdown_json 源＝CSV の「合算列」と
//   ここの「行内訳」は同じ数値（back の生値は出さず指名/商品でグループ表示＝現行踏襲）。
// クラス（nox-payslip / ps-hd / ps-foot）は globals.css の @media print が白地反転・改ページに使う。

const yen = (n: number) => "¥" + n.toLocaleString();

type DeductEntry = { action?: string; amount?: number };
type SlipPay = {
  wage?: number; wHours?: number; timePay?: number;
  honBack?: number; jonaiBack?: number; dohanBack?: number;
  drinkBack?: number; champBack?: number; bottleBack?: number; salesBack?: number; customTotal?: number;
  gross?: number; fixedDed?: number; fine?: number; withholding?: number; normPenalty?: number;
  // ★U-1（裁定99-⑤）: 凍結済みの追加キー（旧 payslip には無い＝optional・無ければ従来表示と一字一致）
  guaranteeAdd?: number; achievementBonus?: number;
  taxMode?: string; // 裁定28 で凍結（'委託'|'雇用'）
  sanction?: { original?: number; applied?: number } | null; // 裁定98（行が無い期は null/欠落）
};
type SlipExtra = { kind: string; amount: number; label?: string };

export type PayslipRow = { period: string; net: number; breakdown_json: unknown };

const payOf = (bj: unknown): SlipPay => (bj as { pay?: SlipPay } | null)?.pay ?? {};
const extrasOf = (bj: unknown): SlipExtra[] => (bj as { extras?: SlipExtra[] } | null)?.extras ?? [];
// ar/adv/okuri（各要素 {action:'deducted'|'carried', amount}）から今期天引き合計（deducted 分）。
const deductTotal = (bj: unknown, key: "ar" | "adv" | "okuri"): number => {
  const arr = (bj as Record<string, DeductEntry[]> | null)?.[key] ?? [];
  return arr.reduce((s, e) => s + (e.action === "deducted" ? e.amount ?? 0 : 0), 0);
};

// castName を渡すと見出しに併記（manage 全員分で誰の明細か明示）。/mine は period のみ（従来と一字一致）。
// ★裁定326-1（便 M2-4・2026-10-01）: compact＝payslip_visibility 'net_only'（手取りと期のみ）。期ヘッダー（期・区分バッジ）＋手取り 1 行だけ・支給／控除／総支給の行は描かない。
//   印刷（PDF）は同じ DOM を @media print が白地反転するだけ＝簡易版 PDF も同じ部品（新しい印刷 CSS は書かない）。
export type SlipStore = { name: string; legalName?: string | null; address?: string | null };
/** ★M-132 追補（2026-11-10）: 対象期間（2026/10/1〜10/31）＝月次の期（YYYY-MM）の 1 日〜末日。半月などの期は渡された文字列をそのまま。 */
export function slipPeriodRangeOf(period: string): string {
  const m = /^(\d{4})-(\d{2})$/.exec(period); if (!m) return period;
  const y = Number(m[1]), mo = Number(m[2]); const last = daysInMonthOf(period); // 月の末日は lib/nox/month に寄せる（x13h）
  return `${y}/${mo}/1〜${mo}/${last}`;
}
/** ★257（Agoora 2026-11-29 の決め 4）: 確定前の明細（給与の画面の 1 人分の「PDF で保存」とその画面の明細）の見出しに出す印の字。確定済みの明細・全員分の印刷・マイページの明細には出さない */
export const SLIP_PROVISIONAL_MARK = "見込み";
const slipProvisionalMark = { fontSize: 13, fontWeight: 900, lineHeight: 1.3, color: "var(--ink)", border: "2px solid var(--ink)", borderRadius: 4, padding: "1px 10px", whiteSpace: "nowrap" } as const; // 印刷は @media print が --ink を #000 に上書き＝白地に黒の枠と字
export default function PayslipSlip({ slip, castName, compact = false, systems = null, okuriModes, store = null, issuedOn = null, provisional = false }: { slip: PayslipRow; castName?: string; compact?: boolean; /** ★257: 確定前（見込み）の明細＝見出しに「見込み」の印を出し、発行日を出さない。渡さなければ今までと 1 字も同じ */ provisional?: boolean; /** ★M-132 追補: 店舗名（大）・会社名と住所（あれば）＝渡したときだけ新しい見出し（NOX のロゴを外す） */ store?: SlipStore | null; issuedOn?: string | null; /** ★裁定414（S-4 ④）: transport_id → mode（分かるときだけ＝「送り立替」「送り（定額）」に分ける） */ okuriModes?: Record<string, string>; /** ★便 GV-C C-10（GV-53）: 店の sys_*（OFF の制度の行を省く・0 以外は印） */ systems?: Record<string, unknown> | null }) {
  const pay = payOf(slip.breakdown_json);
  const extras = extrasOf(slip.breakdown_json);
  const ar = deductTotal(slip.breakdown_json, "ar");
  const adv = deductTotal(slip.breakdown_json, "adv");
  const okuri = deductTotal(slip.breakdown_json, "okuri");
  // ★裁定303-1: 行は breakdownLinesOf（給与右パネルと同じ関数）。旧 payslip は pay に arDeduct 等が無いので breakdown の ar／adv／okuri（deducted）を渡す
  const adj = readFrozenAdjustments(slip.breakdown_json);
  // ★裁定414（S-4 ④）: 凍結 breakdown.okuri の各 transport の方式で「送り立替」（actual）と「送り（定額）」（flat）に分ける（mode が渡されないときは従来の「送り」1 行）
  const okuriSplit = okuriModes ? ((slip.breakdown_json as { okuri?: (DeductEntry & { transport_id?: string })[] } | null)?.okuri ?? []).reduce((acc, e) => {
    if (e.action !== "deducted") return acc; const m = (e.transport_id && okuriModes[e.transport_id]) || "actual";
    if (m === "flat") acc.flat += e.amount ?? 0; else acc.actual += e.amount ?? 0; return acc;
  }, { actual: 0, flat: 0 }) : undefined;
  const priorMonths = (slip.breakdown_json as { prior_months?: PriorMonthLine[] } | null)?.prior_months ?? null; // ★0239（裁定511-8a）: 前の月の分（凍結・ある cast だけ）
  const bd = breakdownLinesOf({ frozen: true, /* ★便 SH-UI-c2 C2-9 ④: 明細＝確定済み */ pay: pay as BreakdownPayLike, extras, adjustments: { before: adj.before, after: adj.after }, deducted: { ar, adv, okuri }, systems, okuriModes: okuriSplit, priorMonths,
    period: slip.period, splitAtD: ((pay as { slideBasis?: { apply?: string } }).slideBasis?.apply === "half") ? [16] : undefined }); // ★便 PR-1 R-2（裁定416）: 区間行＝右パネルと同じ関数・同じ引数
  const taxMode = pay.taxMode === "委託" || pay.taxMode === "雇用" ? pay.taxMode : null;
  const hasDed = bd.ded.length > 0;
  if (compact) {
    return (
      <div className="nox-payslip nox-payslip-compact" style={{ marginBottom: 24 }}>
        <div className="ps-hd" style={t.slipHd}>{/* ★裁定366（GV-14・便 GV-A）: 名前 22px 左・月と契約区分チップ 右 */}
        <span style={{ display: "inline-flex", alignItems: "center", gap: 10, minWidth: 0 }}><BrandLogo height={22} print /><span className="ps-name" style={t.slipName}>{castName ?? slip.period}</span></span>{/* ★便 SH-UI-a A-2: 明細 PDF にロゴ（画面 dark・印刷 light） */}
        <span className="ps-meta" style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 12.5, color: "var(--sub)" }}>
          {castName ? <span className="num">{slip.period}</span> : null}
          {taxMode && (<span className="ps-tax" style={{ fontSize: 10.5, fontWeight: 800, borderRadius: 999, padding: "2px 9px", border: "1px solid var(--line2)", color: "var(--champ)" }}>{taxMode}</span>)}
        </span>
      </div>
        <div className="ps-foot" style={t.slipFoot}><span>手取り</span><b style={t.slipFootVal}>{yen(slip.net)}</b></div>
      </div>
    );
  }
  const earn = (label: string, v: number, key: string, muted = false, extra?: { label2?: string; amountText?: string }) => (
    <div key={key} className={extra?.label2 ? "nox-bd-row has-l2" : undefined} data-sales-basis={key === "sales-basis" ? "subtotal" : undefined} style={{ ...t.slipRow, opacity: muted ? 0.75 : 1, ...(key === "sales-basis" ? { fontSize: 11, color: "var(--sub)", paddingTop: 0 } : {}) }}><span>{label}{extra?.label2 && <span className="nox-bd-l2" data-bd-l2="1">{extra.label2}</span>}</span><span style={t.num}>{extra?.amountText ?? yen(v)}</span></div>
  ); // ★便 SH-UI-c2 C2-9: スライド行＝見出し＋結果（390px は 2 行）・段なしは「—」
  const ded = (label: string, v: number, key: string) =>
    <div key={key} style={t.slipRow}><span>{label}</span><span style={{ ...t.num, color: "var(--bad)" }}>−{yen(v)}</span></div>;
  if (store) {
    return (
      <div className="nox-payslip" style={{ marginBottom: 24 }} data-slip-store="1">
        <div className="ps-hd" style={{ ...t.slipHd, alignItems: "flex-start", flexWrap: "wrap" }}>
          <span style={{ display: "grid", gap: 2, minWidth: 0 }}>
            <span style={{ fontSize: 22, fontWeight: 900 }} data-slip-store-name="1">{store.name}</span>
            {(store.legalName || store.address) && <span style={{ fontSize: 11, fontWeight: 400, color: "var(--sub)" }} data-slip-company="1">{[store.legalName, store.address].filter(Boolean).join("　")}</span>}
            <span className="ps-name" style={{ fontSize: 16, fontWeight: 800 }}>{castName ? `${castName} 様` : slip.period}</span>
          </span>
          <span className="ps-meta" style={{ display: "grid", justifyItems: "end", gap: 4, fontSize: 12, color: "var(--sub)" }}>
            {provisional && <span data-slip-provisional="1" style={slipProvisionalMark}>{SLIP_PROVISIONAL_MARK}</span>}{/* ★257: 確定前の印（紙の右上） */}
            <span className="num" data-slip-period-range="1">対象期間 {slipPeriodRangeOf(slip.period)}</span>
            {issuedOn && !provisional && <span className="num" data-slip-issued="1">発行日 {issuedOn.replace(/-/g, "/")}</span>}{/* ★257: 確定前は発行日を出さない */}
            {taxMode && (<span className="ps-tax" style={{ fontSize: 10.5, fontWeight: 800, borderRadius: 999, padding: "2px 9px", border: "1px solid var(--line2)", color: "var(--champ)" }}>{taxMode}</span>)}
          </span>
        </div>
        <div style={t.slipSec}>支給</div>
        {bd.earn.map((ln) => earn(ln.label, ln.amount, ln.key, !!(ln.sub || ln.info), { label2: ln.label2, amountText: ln.amountText }))}
        {(pay.gross ?? 0) > 0 && (<div style={t.slipRowB}><span>総支給（賞与等含む）</span><span style={t.num}>{yen(pay.gross ?? 0)}</span></div>)}
        {hasDed && <div style={t.slipSec}>控除</div>}
        {bd.ded.map((ln) => ded(ln.label, ln.amount, ln.key))}
        {bd.payTwiceNote && <div style={{ fontSize: 10.5, color: "var(--sub)", lineHeight: 1.6, padding: "4px 0" }} data-pay-twice-note="1">{bd.payTwiceNote}</div>}{/* ★裁定571-3 */}
        <div className="ps-foot" style={t.slipFoot}><span>手取り</span><b style={t.slipFootVal}>{yen(slip.net)}</b></div>
      </div>
    );
  }
  return (
    <div className="nox-payslip" style={{ marginBottom: 24 }}>{/* ★裁定366: 1 人 1 カード（外周 1px 枠＝globals.css .nox-payslip・カード間 24px・印刷は 1 人 1 ページ＝.nox-print-page） */}
      <div className="ps-hd" style={t.slipHd}>{/* ★裁定366（GV-14・便 GV-A）: 名前 22px 左・月と契約区分チップ 右 */}
        <span style={{ display: "inline-flex", alignItems: "center", gap: 10, minWidth: 0 }}><BrandLogo height={22} print /><span className="ps-name" style={t.slipName}>{castName ?? slip.period}</span></span>{/* ★便 SH-UI-a A-2: 明細 PDF にロゴ（画面 dark・印刷 light） */}
        <span className="ps-meta" style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 12.5, color: "var(--sub)" }}>
          {provisional && <span data-slip-provisional="1" style={slipProvisionalMark}>{SLIP_PROVISIONAL_MARK}</span>}{/* ★257: 店の見出しが読めていないときの形でも印を出す（この形に発行日は無い） */}
          {castName ? <span className="num">{slip.period}</span> : null}
          {taxMode && (<span className="ps-tax" style={{ fontSize: 10.5, fontWeight: 800, borderRadius: 999, padding: "2px 9px", border: "1px solid var(--line2)", color: "var(--champ)" }}>{taxMode}</span>)}
        </span>
      </div>

      <div style={t.slipSec}>支給</div>
      {bd.earn.map((ln) => earn(ln.label, ln.amount, ln.key, !!(ln.sub || ln.info), { label2: ln.label2, amountText: ln.amountText }))}{/* ★303-1／303-2: 右パネルと同じ行・同じ順・時間行は 0 でも出る */}
      {(pay.gross ?? 0) > 0 && (
        <div style={t.slipRowB}><span>総支給（賞与等含む）</span><span style={t.num}>{yen(pay.gross ?? 0)}</span></div>
      )}

      {hasDed && <div style={t.slipSec}>控除</div>}
      {bd.ded.map((ln) => ded(ln.label, ln.amount, ln.key))}{/* 264-2: 理由行は before＝源泉の直前・after＝直後（関数が並べる）・非表示分は「明細非表示」行＝控除計と一致 */}
      {bd.payTwiceNote && <div style={{ fontSize: 10.5, color: "var(--sub)", lineHeight: 1.6, padding: "4px 0" }} data-pay-twice-note="1">{bd.payTwiceNote}</div>}{/* ★裁定571-3: 前半分の支払いがある人だけ（説明・赤にしない） */}

      <div className="ps-foot" style={t.slipFoot}><span>手取り</span><b style={t.slipFootVal}>{yen(slip.net)}</b></div>
    </div>
  );
}
