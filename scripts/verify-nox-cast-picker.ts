/*
 * verify:nox-cast-picker — 便 GV-B W-14（2026-10-15）裁定384（GV-37）キャスト選択の既定＝担当中→出勤中→すべて・担当中 1 人なら選択済み（DB 不触・env 不要）。
 *   npm run verify:nox-cast-picker。
 *   (1) pickerDefaultChipOf: seated＞0→"seated"／working＞0→"working"／どちらも 0→""（すべて）
 *   (2) CastPicker: defaultChip prop で初期チップ（未指定は従来＝grouped&&chips なら出勤中）
 *   (3) register の配線＝ドリンク帰属（担当中 1 人なら selectedIds＋「{名前} に追加」主 56）・分配率カードの CastPicker も defaultChip
 */
import fs from "node:fs";
import { pickerDefaultChipOf } from "../components/nox/cast-picker";
import { castPickerEmptyTextOf, CAST_PICK_NONE, offOnlyHintOf } from "../lib/nox/register/cast-picker-order";
import { PEOPLE_PAID_NOTE, peoplePaidNoteShownOf } from "../lib/nox/register/people-note";
let pass = 0; const fails: string[] = [];
function check(label: string, ok: boolean, detail?: string) { if (ok) pass++; else fails.push(`${label}${detail ? `: ${detail}` : ""}`); }
const src = (p: string) => fs.readFileSync(p, "utf8");

check("cp(1) pickerDefaultChipOf＝担当中→出勤中→すべて", pickerDefaultChipOf({ seated: 2, working: 5 }) === "seated" && pickerDefaultChipOf({ seated: 1, working: 0 }) === "seated" && pickerDefaultChipOf({ seated: 0, working: 3 }) === "working" && pickerDefaultChipOf({ seated: 0, working: 0 }) === "");
const cp = src("components/nox/cast-picker.tsx");
check("cp(2) CastPicker: defaultChip prop＝初期チップ（useState の初期値・未指定は従来）", cp.includes('defaultChip?: "" | "working" | "seated";') && cp.includes('useState<"" | "attend" | "seated" | "working">(defaultChip ?? (grouped && chips ? "working" : ""))'));
const rb = src("app/(manage)/register/register-board.tsx");
check("cp(3) register: ドリンク帰属の CastPicker に defaultChip＝pickerDefaultChipOf({seated, working})・分配率側は S-6 の 出勤中（既定）／全員の固定チップ・担当中 1 人なら selectedIds＋「に追加」主 56（data-pick-single）",
  (rb.match(/defaultChip=\{pickerDefaultChipOf\(\{ seated: seatedIds\.size, working: attendIds\.size \+ todayIds\.size \}\)\}/g) || []).length === 1 /* ★便 S（S-6 ①）: 分配率側は chipSet two */ && rb.includes('chips chipSet="two" defaultChip="working"') && rb.includes("selectedIds={seatedIds.size === 1 ? seatedIds : undefined}") && rb.includes("data-pick-single") && rb.includes('import CastPicker, { pickerDefaultChipOf, nomKindBadgesOf } from "@/components/nox/cast-picker";') /* ★便 X13-G W-4 */);

// (4) ★門 8（相談役 12/12 19:20 の 2・3）: 札が見えない時の字
const E = (o: Partial<Parameters<typeof castPickerEmptyTextOf>[0]>) => castPickerEmptyTextOf({ grouped: true, chip: "", allLabel: "全員", workingCount: 0, offCount: 0, offVisible: false, needle: "", ...o });
check("cp(4-1) 出勤中のチップ・出勤中 0 人＝チップの名前にそろえた字", E({ chip: "working", offCount: 5 }) === "出勤中のキャストがいません（「全員」で未出勤も選べます）", String(E({ chip: "working", offCount: 5 })));
check("cp(4-2) 全員・未出勤が折りたたみの中だけ＝「該当するキャストがいません」を出さず折りたたみへ案内", E({ offCount: 5 }) === "未出勤の人は下の「未出勤を表示（5 人）」から選べます" && E({ offCount: 5 }) === offOnlyHintOf(5), String(E({ offCount: 5 })));
check("cp(4-3) 検索で本当に 0 人＝「該当するキャストがいません」", E({ needle: "ぞ" }) === CAST_PICK_NONE && E({ chip: "working", needle: "ぞ" }) === CAST_PICK_NONE);
check("cp(4-4) 見える札がある・折りたたみを開いている＝字なし", E({ workingCount: 1, offCount: 5 }) === null && E({ offCount: 5, offVisible: true }) === null);
check("cp(4-5) すべての名のチップの面は「すべて」の字", E({ chip: "working", offCount: 2, allLabel: "すべて" }) === "出勤中のキャストがいません（「すべて」で未出勤も選べます）");
check("cp(4-6) 配線＝字は castPickerEmptyTextOf だけ（全員のチップの名を渡す）・古い「「すべて」で未出勤も選べます」の決め打ちは無い",
  cp.includes("castPickerEmptyTextOf({ grouped: !!grouped, chip, allLabel, workingCount: working.length, offCount: offDuty.length, offVisible, needle })") && cp.includes("{emptyText}") && !cp.includes("（「すべて」で未出勤も選べます）"));
// (5) ★門 8（相談役 12/12 19:20 の 1）: 入金の後の人数の訳
check("cp(5-1) 訳の字＝サーバの has payments の断りと同じ言い回し", PEOPLE_PAID_NOTE === "入金後は人数を変えられません（訂正は取消から）" && rb.includes(`m.includes("has payments") ? PEOPLE_PAID_NOTE`) && !rb.includes("入金後は人数を変更できません"));
check("cp(5-2) 押せない時（会計 A に入金）だけ出す・押せる時と注文だけの人には出さない",
  peoplePaidNoteShownOf({ open: true, orderOnly: false, aGate: true }) && !peoplePaidNoteShownOf({ open: true, orderOnly: false, aGate: false }) && !peoplePaidNoteShownOf({ open: true, orderOnly: true, aGate: true }) && !peoplePaidNoteShownOf({ open: false, orderOnly: false, aGate: true }));
check("cp(5-3) 配線＝「＋」「−」の押せない条件と同じ aGate・訳は data-people-paid-note",
  rb.includes("{peoplePaidNoteShownOf({ open: check.status === \"open\", orderOnly, aGate }) && (") && rb.includes("data-people-paid-note=\"1\"") && rb.includes("disabled={peopleBusy || aGate || (check.people ?? 0) <= 1}") && rb.includes("disabled={peopleBusy || aGate}"));

if (fails.length) { console.error(`✗ verify:nox-cast-picker 失敗 ${fails.length}（成功 ${pass}）`); for (const f of fails) console.error(" - " + f); process.exit(1); }
console.log(`verify:nox-cast-picker OK (${pass} checks)`);
