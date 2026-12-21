/*
 * verify:nox-legal-notice — ★W（Agoora 12/18 16:07 の字・相談役 12/18 16:07）: 注意書きの 1 行 4 つ（a 勤務時間の切り捨て／b 雇用の方の減給／c 委託の方の報酬からの控除／d 雇用か委託か）
 *  (1) 字は lib/nox/legal/notice-lines.ts の 1 か所だけ・Agoora の字のまま（1 字も変えない）
 *  (2) 見た目：赤い字（--bad）・14px 以上・横に［？］（HelpQ の nx）・ⓘ（InfoTip）や details に入れない
 *  (3) 4 つの画面の全部の置き場に「いつも」出ている（条件つきの枝の中に入れていない）・区分の分かる画面は当たる方だけ
 *  (4) 帳票と /ops には出さない
 *  これから先の字の便で「ⓘ」に入れきらない物として守る pin。使い方: npm run verify:nox-legal-notice
 */
import fs from "node:fs";
import path from "node:path";
import { LEGAL_NOTICE_NX, LEGAL_NOTICE_TEXT, legalPayCutKeysOf } from "../lib/nox/legal/notice-lines";

const root = path.join(__dirname, "..");
const src = (p: string) => fs.readFileSync(path.join(root, p), "utf8");
let pass = 0; const fails: string[] = [];
const check = (name: string, ok: boolean, detail?: unknown) => { if (ok) pass++; else fails.push(`${name}${detail === undefined ? "" : ` :: ${JSON.stringify(detail)}`}`); };

// (1) 字（Agoora 12/18 16:07 の字のまま）
check("ln(1-1) a の字", LEGAL_NOTICE_TEXT.a === "1 日ごとに勤務時間を切り捨てると、賃金の未払い（労働基準法違反）になるおそれがあります。");
check("ln(1-2) b の字", LEGAL_NOTICE_TEXT.b === "雇用の方の減給には、法律の上限があります（労働基準法 91 条）。");
check("ln(1-3) c の字", LEGAL_NOTICE_TEXT.c === "業務委託の方の報酬は、本人に落ち度が無いのに減らすと、本人の同意があっても違反になる事があります（フリーランス法）。");
check("ln(1-4) d の字", LEGAL_NOTICE_TEXT.d === "雇用か委託かは、契約の名前ではなく、働き方の実態で判断されます。");
const dirs = ["app", "components", "lib"];
const walk = (d: string): string[] => fs.readdirSync(path.join(root, d), { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(path.join(d, e.name)) : /\.(tsx?|mts)$/.test(e.name) ? [path.join(d, e.name)] : []);
const all = dirs.flatMap(walk).map((p) => p.replace(/\\/g, "/"));
const heads = ["1 日ごとに勤務時間を切り捨てると", "雇用の方の減給には、法律の上限", "本人に落ち度が無いのに減らすと", "契約の名前ではなく、働き方の実態"];
const dup = all.filter((p) => p !== "lib/nox/legal/notice-lines.ts" && heads.some((h) => src(p).includes(h)));
check("ln(1-5) 字はほかのファイルに写していない（1 か所だけ）", dup.length === 0, dup);

// (2) 見た目
const comp = src("components/nox/legal-notice.tsx");
check("ln(2-1) 赤い字・14px・太字・横に［？］", comp.includes('fontSize: 14, fontWeight: 700') && comp.includes('color: "var(--bad)"') && comp.includes("<HelpQ nx={nx} />") && comp.includes("LEGAL_NOTICE_TEXT[k]"));
check("ln(2-2) ⓘ や details に入れない（InfoTip・details・title を使わない）", !/InfoTip|<details|title=/.test(comp));
check("ln(2-3) ［？］の先は公開した 4 本（★相談役 12/21 午後＝表 U 版 2: a 0658・b 0659・c 0660・d 0661）", LEGAL_NOTICE_NX.a === "NX-0658" && LEGAL_NOTICE_NX.b === "NX-0659" && LEGAL_NOTICE_NX.c === "NX-0660" && LEGAL_NOTICE_NX.d === "NX-0661");
check("ln(2-4) 区分が分かれば当たる方だけ・分からなければ両方", JSON.stringify(legalPayCutKeysOf("雇用")) === '["b"]' && JSON.stringify(legalPayCutKeysOf("委託")) === '["c"]' && JSON.stringify(legalPayCutKeysOf(null)) === '["b","c"]');

// (3) 置き場（いつも出す＝条件つきの枝 `&& (` / `? (` の直後に置かない）
const at: [string, string, string][] = [
  ["a 打刻の丸めの設定", "app/(manage)/master/punch-round-panel.tsx", '<h3>勤務時間の丸め</h3>\n      <LegalNotice k="a" />'],
  ["a 初期設定の丸め", "app/(manage)/setup/setup-wizard.tsx", '<LegalNotice k="a" style={{ margin: "8px 0 0" }} />\n          <div style={{ marginTop: 8 }}><span style={t.fieldLabel}>勤務時間の丸め</span>'],
  ["b 懲戒減給の窓（雇用）", "components/nox/sanction-modal.tsx", '<LegalNotice k="b" />'],
  ["b ノルマ未達の提案（雇用）", "components/nox/norm-proposals.tsx", '<LegalNotice k="b" />'],
  ["c ノルマ未達の提案（委託）", "components/nox/norm-proposals.tsx", '<LegalNotice k="c" />'],
  ["b・c ノルマ設定（店）", "app/(manage)/master/cast-comp/norma/page.tsx", "<LegalPayCutNotice />"],
  ["b・c 初期設定のノルマ", "app/(manage)/setup/setup-wizard.tsx", "<LegalPayCutNotice />"],
  ["c 遅刻・当欠の罰金の窓（委託）", "components/nox/penalty-dialog.tsx", '<LegalNotice k="c" />'],
  ["c 精算調整を登録の窓（委託）", "components/nox/settlement-modal.tsx", '<LegalNotice k="c" />'],
  ["c 精算調整のひな形（委託）", "components/nox/settlement-presets-editor.tsx", '<LegalNotice k="c" />'],
  ["b・c 控除・送りの頁", "app/(manage)/master/cast-comp/deduction/deduction-board.tsx", "<LegalPayCutNotice />"],
  ["b・c 控除の登録（種別）", "app/(manage)/master/cast-comp/comp-sections.tsx", "<LegalPayCutNotice />種別"],
  ["b・c 前借り（貸付）の天引き", "app/(manage)/master/cast-comp/plan/plan-editor.tsx", '{mig0198On() && <LegalPayCutNotice style={{ flexBasis: "100%" }} />}'],
  ["b／c 給与の手入力の調整（区分で）", "app/(manage)/payroll/payroll-board.tsx", "<LegalPayCutNotice employment={(rows ?? []).find((x) => x.castId === detailCast)?.taxMode ?? null}"],
  ["d キャストの契約区分", "app/(manage)/casts/casts-board.tsx", '<LegalNotice k="d" style={{ margin: "6px 0 0" }} />'],
  ["d 機密・税務の雇用区分", "app/(manage)/master/sensitive-tax-panel.tsx", '<LegalNotice k="d" />'],
  ["d 給与の税区分（報酬／給与）", "app/(manage)/payroll/invoice-panel.tsx", '<LegalNotice k="d" />'],
  ["d 初期設定のキャストの契約区分", "app/(manage)/setup/setup-wizard.tsx", '<LegalNotice k="d" /><span style={t.fieldLabel}>契約区分</span>'],
];
for (const [name, f, s] of at) {
  const t = src(f);
  const i = t.indexOf(s);
  const before = i < 0 ? "" : t.slice(Math.max(0, i - 40), i);
  check(`ln(3) ${name}`, i >= 0 && !/(&&|\?)\s*\(?\s*$/.test(before.trimEnd()), { f, found: i >= 0 });
}
check("ln(3-x) 前借りの節は旗 0198 の節そのものの中（前借りの印と同じ条件）", src("app/(manage)/master/cast-comp/plan/plan-editor.tsx").includes("{mig0198On() && <LegalPayCutNotice"));
// 今ある条件つきの注意は消していない
check("ln(3-y) 今ある条件つきの注意は残す（丸めの同意・制裁の二層ガード）", src("app/(manage)/master/punch-round-panel.tsx").includes("{PUNCH_ROUND_CONSENT_TEXT}") && src("app/(manage)/master/cast-comp/comp-sections.tsx").includes("制裁（懲戒減給）の二層ガード"));

// (4) 帳票と /ops には出さない
const users = all.filter((p) => /legal-notice"/.test(src(p)));
check("ln(4-1) 帳票（print・receipt・pdf）と /ops では使わない", users.every((p) => !/(^app\/ops\/|\/ops\/|print|receipt|pdf)/.test(p)), users);

if (fails.length) { console.error(`✗ verify:nox-legal-notice 失敗 ${fails.length}（成功 ${pass}）`); for (const f of fails) console.error(" - " + f); process.exit(1); }
console.log(`verify:nox-legal-notice OK (${pass} checks)`);
