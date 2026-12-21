/*
 * verify:nox-today-layout — 便 GV-A（2026-10-14）裁定358（GV-6）今日タブの右カラムは ≥1280 だけ横並びの係留（DB 不触・env 不要・逐語 pin）。
 *   npm run verify:nox-today-layout。
 */
import fs from "node:fs";
let pass = 0; const fails: string[] = [];
function check(label: string, ok: boolean, detail?: string) { if (ok) pass++; else fails.push(`${label}${detail ? `: ${detail}` : ""}`); }
const src = (p: string) => fs.readFileSync(p, "utf8");

const sb = src("app/(manage)/shift/shift-board.tsx"); const css = src("app/globals.css");
check("tl(1) shift-board: 今日タブの 2 列＝.nox-2col.nox-2col--today（右カラム＝時間帯別の充足＋出勤ボーナス）", sb.includes('<div className="nox-2col nox-2col--today">') && sb.includes("{/* 右カラム（モック .stack）＝時間帯別の充足 ＋ 出勤ボーナス */}"));
check("tl(2) CSS: --today は 1 列が既定・≥1280 で 1fr 380px（900〜1279 は表の下）", css.includes(".nox-2col.nox-2col--today { grid-template-columns: 1fr; }") && css.includes("@media (min-width: 1280px) { .nox-2col.nox-2col--today { grid-template-columns: 1fr 380px; } }"));
check("tl(3) 表の確定時間は 1 行（c-conf・nowrap 列）・操作ボタンは .nox-rowops（折り返し可）", sb.includes('<td className="num c-conf" data-label="確定">') && sb.includes('<span className="nox-rowops">'));

check("tl(4) ★今日のシフトの詰め（相談役 12/21 11:54）: 題と日付と「？ 説明」を 1 行目（薄い説明は字を変えずに説明の中へ）・箱は 1 つ（660px 以上で 1 人 1 行・狭い箱は 2 段）・［詳細 ⌄］／［閉じる］でその人のすぐ下に操作の 1 行（複数可）",
  sb.includes("<HelpQ word=\"説明\">申請時間・確定時間・出勤記録をこの表で確認します。シフトに無い飛び入り出勤は「＋ 当日追加配置」から先にシフトを足してください。<br />") && sb.split("申請時間・確定時間・出勤記録をこの表で確認します").length === 2
  && sb.includes("const [openOps, setOpenOps] = useState<Set<string>>(() => new Set());") && sb.includes("{opsOpen ? \"閉じる\" : \"詳細 ⌄\"}") && sb.includes("{isManagerUp && opsOpen && (")
  && css.includes(".nox-today2 { container-type: inline-size;") && css.includes("@container (min-width: 660px) {") && css.includes("grid-template-areas: \"name state conf att\"; }") && css.includes("grid-template-areas: \"name conf state\" \"att att att\"; }"));

check("tl(5) ★相談役 12/21 午後の 3・5・6・7: 押した後の［出勤］は緑の「✓ 出勤」（金を使わない）・名前は切らない（入らない時は状態の札を時刻の下の行へ・それでも入らなければ名前を 2 行）・［＋ 当日追加配置］は青の枠（字 16）・数の 5 つは添え書き 14・数 18 太",
  sb.includes("{on ? \"✓ 出勤\" : \"出勤\"}</button>") && css.includes(".nox-today2 .nox-attpre-main.on { background: var(--success-soft); color: var(--ok); border: 1.5px solid var(--ok); }")
  && css.includes(".nox-today2 .nox-today2-nm { overflow: visible; text-overflow: clip; white-space: normal; overflow-wrap: anywhere; }") && css.includes(".nox-today2 .nox-today2-t td.c-state { order: 3; flex: 0 0 auto; margin-left: auto; }")
  && css.includes(".nox-today2-head > .nox-addc { border: 1.5px solid var(--primary); color: var(--primary-hover); background: transparent; font-size: 16px;")
  && sb.includes("<span style={{ color: \"var(--sub)\", fontSize: 14, display: \"block\", lineHeight: 1.3, wordBreak: \"keep-all\" }}>{l.length === 4 ? <>{l.slice(0, 2)}<wbr />{l.slice(2)}</> : l}</span>") && sb.includes("<b className=\"num\" style={{ fontSize: 18, fontWeight: 800, color: color ?? \"var(--ink)\" }}>"));

check("tl(6) ★相談役 12/21 午後の色: 遅刻は金をやめて赤（押した後の［遅刻］の塗り・打刻の後の遅刻の札）・休みと当欠は赤のまま",
  sb.includes("<span className={`nox-stpill ${chip.late ? \"ng\" : \"ok\"}`} data-att-chip={mode}>") && css.includes(".nox-today2 .nox-attpre-sub > button.on { background: var(--danger-soft); border-color: var(--bad); color: var(--bad); }")
  && sb.includes("<span className=\"nox-stpill ng\" data-att-chip=\"absent\">"));

if (fails.length) { console.error(`✗ verify:nox-today-layout 失敗 ${fails.length}（成功 ${pass}）`); for (const f of fails) console.error(" - " + f); process.exit(1); }
console.log(`verify:nox-today-layout OK (${pass} checks)`);
