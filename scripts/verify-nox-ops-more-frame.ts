/*
 * verify:nox-ops-more-frame — 運営の画面「その他」の PC の枠の幅（相談役 12/11 15:25・下書きの CC・門 6・DB 不触・env 不要・chain には入れていない）。
 *   f(1) 本文の枠の最大幅は lib/nox/ops/nav.ts の OPS_PAGE_MAX 1 か所（760）＝運営者・会社の詳細・その他（801px 以上）が同じ値を使う
 *   f(2) その他は 800px 以下（下に 4 つのボタンの形）では今の 560px のまま（スマホの見た目は変えない）・境の 800px は殻（OPS_SHELL_CSS）と同じ
 *   f(3) その他の行の見出し（15px・太字）と上下の余白（14px）と説明の字（12.5px）は今のまま（会社の一覧の行の見出し 15px・太字と同じ大きさ）
 *   f(4) ページの中身（出す式・柵・戻り先）は今のまま
 */
import fs from "node:fs";
import { OPS_MORE_NARROW_MAX, OPS_PAGE_MAX } from "../lib/nox/ops/nav";

let pass = 0;
const fails: string[] = [];
function check(label: string, ok: boolean, d?: unknown) { if (ok) pass++; else fails.push(`${label}${d !== undefined ? `: ${JSON.stringify(d)}` : ""}`); }
const src = (p: string) => fs.readFileSync(p, "utf8");
const mo = src("app/ops/more/page.tsx"), op = src("app/ops/operators/operators-board.tsx"), od = src("app/ops/orgs/[id]/org-detail.tsx"), sh = src("app/ops/ops-shell.tsx"), ol = src("app/ops/org-list.tsx");

check("f(1) 枠の最大幅は OPS_PAGE_MAX（760）1 か所・運営者と会社の詳細はそれを使う（数の 760 を書かない）", OPS_PAGE_MAX === 760 && op.includes('style={{ maxWidth: OPS_PAGE_MAX, margin: "0 auto" }}') && od.includes('style={{ maxWidth: OPS_PAGE_MAX, margin: "0 auto" }}') && ![mo, op, od].some((s) => /maxWidth: 760\b|max-width: 760px/.test(s)));
check("f(2) その他は 801px 以上で OPS_PAGE_MAX・800px 以下は 560px のまま・境は殻と同じ 800px", OPS_MORE_NARROW_MAX === 560 && mo.includes(".nox-ops-more { max-width: ${OPS_MORE_NARROW_MAX}px; margin: 0 auto; }") && mo.includes("@media (min-width: 801px) { .nox-ops-more { max-width: ${OPS_PAGE_MAX}px; } }")
  && mo.includes('<div className="nox-ops-more" data-ops-more={items.length}>') && mo.includes("<style>{MORE_CSS}</style>") && sh.includes("@media (max-width: 800px) {") && !/maxWidth: 560/.test(mo));
check("f(3) 行の見出し 15px・太字・上下の余白 14px・説明 12.5px は今のまま（会社の一覧の行の見出しも 15px・太字）", mo.includes('padding: "14px 16px"') && mo.includes("<b style={{ fontSize: 15 }}>{x.label}</b><span style={{ ...t.sub, fontSize: 12.5 }}>{x.note}</span>") && ol.includes('style={{ fontWeight: 700, fontSize: 15 }}>{r.org_name}</Link>'));
check("f(4) 出す式・柵・戻り先・帯の数は今のまま", mo.includes('const op = await requireOperatorPage({ next: "/ops/more" });') && mo.includes('mig0209On() && isOpsAdminRole(op.role) ? [{ href: "/ops/operators"') && mo.includes('mig0245On() ? [{ href: "/ops/leads"') && mo.includes('mig0209On() ? [{ href: "/ops/me"')
  && mo.includes("<OpsShell name={op.name} role={op.role} waiting={await opsInquiryWaitingCountOf()}>"));

if (fails.length) { console.error(`✗ verify:nox-ops-more-frame 失敗 ${fails.length}（成功 ${pass}）`); for (const f of fails) console.error(" - " + f); process.exit(1); }
console.log(`verify:nox-ops-more-frame OK (${pass} checks)`);
