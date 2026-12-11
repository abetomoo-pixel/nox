/*
 * verify:nox-small-1211 — 小さい画面の直し 2 つ（相談役 12/11 16:20・下書きの CC・門 6・DB 不触・env 不要・chain には入れていない）。
 *   s(1) 465：店舗設定の 2 つの表（週間営業時間・シフトの時間）は .opscenter＝899px 以下のカードでボタンの組を中央（1 行を占める）・「営業時間と同じ」の印は下の行
 *   s(2) 465：中央寄せは .opscenter の表だけ（ほかのカードの表の td.ops は今のまま）・899px 以下の塊の中（PC の表の形には効かない）
 *   s(3) キャストの窓 › アカウント：見出しの列 150px・見出しは折り返せる（nowrap を外した）・480px 以下の縦並びは今のまま
 *   s(4) 状態の字（招待済み／未招待）の判定は触っていない（開発の CC が門 6 で直す）
 */
import fs from "node:fs";

let pass = 0;
const fails: string[] = [];
function check(label: string, ok: boolean, d?: unknown) { if (ok) pass++; else fails.push(`${label}${d !== undefined ? `: ${JSON.stringify(d)}` : ""}`); }
const src = (p: string) => fs.readFileSync(p, "utf8");
const css = src("app/globals.css"), sh = src("components/nox/shift-hours-card.tsx"), bh = src("app/(manage)/master/business-hours-panel.tsx"), cb = src("app/(manage)/casts/casts-board.tsx");

const C1 = ".nox-table.cardrows.opscenter td.ops { display: flex; flex-wrap: wrap; justify-content: center; align-items: center; gap: 6px; }";
const C2 = ".nox-table.cardrows.opscenter td.ops > span:not(.nox-stpill) { flex: 0 0 100%; justify-content: center; }";
const C3 = ".nox-table.cardrows.opscenter td.ops > .nox-stpill { margin-left: 0 !important; }";
check("s(1) 2 つの表は .opscenter・中央の 3 行がある", sh.includes('<table className="nox-table cardrows opscenter">') && bh.includes('<table className="nox-table cardrows opscenter">') && [C1, C2, C3].every((x) => css.includes(x)));
const i1 = css.indexOf(C1), mq = css.lastIndexOf("@media", i1);
check("s(2) 中央寄せは 899px 以下の塊の中だけ・.opscenter の無い td.ops の規則は今のまま", i1 > 0 && css.startsWith("@media screen and (max-width: 899px) {", mq) && css.indexOf("\n}\n", mq) > i1 && (css.match(/opscenter/g) ?? []).length === 4
  && css.includes(".nox-table.cardrows td.ops { flex: 0 0 100%; margin-top: 6px; }") && css.includes(".nox-table.cardrows td { display: block; padding: 0 !important; border: 0 !important; min-width: 0; }"));
check("s(3) アカウントの見出しの列 150px・折り返せる・480px 以下は縦並びのまま", css.includes(".nox-acct .nox-frow { display: grid; grid-template-columns: 150px minmax(0, 1fr); gap: 4px 12px; align-items: start; text-align: left; }")
  && css.includes(".nox-acct .nox-frow .k { white-space: normal; word-break: keep-all; overflow-wrap: anywhere; min-width: 0; }") && !css.includes(".nox-acct .nox-frow .k { white-space: nowrap; }")
  && css.includes("@media (max-width: 480px) { .nox-acct .nox-frow { grid-template-columns: minmax(0, 1fr); } }"));
check("s(4) 状態の字の判定は今のまま", cb.includes('<span className="k">ログイン（マイページ）</span>') && cb.includes('{selCast.user_id ? "招待済み" : "未招待"}'));

if (fails.length) { console.error(`✗ verify:nox-small-1211 失敗 ${fails.length}（成功 ${pass}）`); for (const f of fails) console.error(" - " + f); process.exit(1); }
console.log(`verify:nox-small-1211 OK (${pass} checks)`);
