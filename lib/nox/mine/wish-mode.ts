// ★裁定326-7／追補1-3／追補2-1・2-4（0160 shift_wishes.kind・shift_wish_submit 4 引数・便 M4-1・2026-10-01）: シフト希望の方式（店設定 shift_request_mode）の純関数（DB を知らない）。
//   'shift'（既定・現行）＝出たい日と時間を提出（kind 'work'）／'off_only'＝「休み希望」＝休みたい日だけ提出（kind 'off'・時刻なし）・提出のない日は出勤可として店の確定案に載る。
//   'shift' の店から off を出す経路は無い（RPC 側も shift_wish_decide／shift_auto_apply が 'off wish' で拒否＝和文は rpc-err）。
import { fmtWin } from "../shift-time";

export type WishMode = "shift" | "off_only";

// ★M-187（2026-11-12 Agoora）: ナビの名前は方式に関係なく「シフト」（旧＝シフト希望／休み希望）
export const wishNavLabelOf = (_mode: WishMode): string => "シフト";

export const OFF_MODE_NOTE = "休みたい日だけ提出します。提出のない日は出勤できる日として扱われ、店がシフトを入れることがあります";
// ★M-167（2026-11-11 夜・外部レビュー 3）: 説明を手順（lib/nox/shift/flow.ts）と同じ言葉に＝審査中 → 採用・確認待ち（本人の確認が要る店）→ 採用・確定 → 店が公開すると確定シフトとしてマイページに出る
// ★裁定589-a・b（0277・R2b・2026-12-07）: 公開の段が無くなった＝「店が公開すると」を外す（確定はいつでも本人に見える）
export const SHIFT_MODE_NOTE = "出たい日と時間を提出します。希望は「審査中」→ 店が採用すると「採用・確認待ち」（本人の確認が要る店）または「採用・確定」になり、確定するとマイページの出勤予定に出ます";

/** ページの文言（見出し・副題・提出節・説明）。★裁定589-d（0277・R2b）: 期間の語を外し、出せる範囲（今日〜来月の末日）と休みの締切の語に */
export function wishPageTextOf(mode: WishMode): { title: string; sub: string; submitHeading: string; note: string; markNote: string } {
  return mode === "off_only"
    ? { title: "シフト", sub: "休みたい日を提出・審査状況を確認", submitHeading: "休みたい日を提出", note: OFF_MODE_NOTE, markNote: "無印の日は出られる日として扱われます。出せるのは今日から来月の末日まで。休みの希望の締切を過ぎた日・シフトが確定している日・定休日は選べません。提出済みの日は押すと詳細が出ます（採用の前なら取り下げられます）。時間は入力しません（休みの日だけを選びます）" }
    : { title: "シフト", sub: "希望を提出・審査状況を確認", submitHeading: "希望を提出", note: SHIFT_MODE_NOTE, markNote: "出せるのは今日から来月の末日まで（当日も出せます）。定休日は選べません。提出済みの日は押すと詳細が出ます（採用の前なら取り下げられます）。前の月に戻ると確定した実績が見られます。" };
}

export type WishSubmitArgs = { p_date: string; p_start_hm: string | null; p_end_hm: string | null; p_kind: "work" | "off" };

/** 1 日分の提出引数（0160 の 4 引数）。'off_only' は時刻 null＋kind 'off'・'shift' は時刻＋kind 'work' */
export function wishSubmitArgsOf(row: { date: string; start_hm: string; end_hm: string }, mode: WishMode): WishSubmitArgs {
  return mode === "off_only"
    ? { p_date: row.date, p_start_hm: null, p_end_hm: null, p_kind: "off" }
    : { p_date: row.date, p_start_hm: row.start_hm, p_end_hm: row.end_hm, p_kind: "work" };
}

/** 一覧・フォーカス行の時間表示（off＝「休み」・work＝fmtWin） */
export function wishRowLabelOf(w: { kind?: string | null; start_hm: string | null; end_hm: string | null }): string {
  if (w.kind === "off" || !w.start_hm || !w.end_hm) return "休み";
  return fmtWin(w.start_hm, w.end_hm);
}

/** 'off_only' では時刻の検証を飛ばす（時刻を送らない） */
export const wishNeedsTimes = (mode: WishMode): boolean => mode !== "off_only";

/** ★0191 ★4: 店設定 'store'（店が決める）でキャスト個別の方式が無いとき＝希望は集めない（/mine は案内だけ・提出フォームを出さない） */
export const storeDecidesOf = (castMode: string | null | undefined, storeMode: string): boolean => storeMode === "store" && !(castMode === "off_only" || castMode === "shift");
export const STORE_DECIDES_NOTE = "この店ではシフトを店が決めます。希望の提出はありません。確定したシフトは「シフト」で確認できます（休みの相談は店へ）。";
/** ★裁定337（0167・便 X-13d-2b）: キャスト個別の方式（casts.shift_request_mode・null＝店の既定に従う）→店の既定で解決。/mine と自動配置の候補はこの解決値を使う */
export function resolveWishMode(castMode: string | null | undefined, storeMode: WishMode | "store"): WishMode {
  // ★0191 ★4（2026-10-30・着手）: 店設定 'store'（店が決める＝希望は集めない）は /mine では「休み希望のみ」と同じ入口に倒す（休みたい日だけ提出・提出のない日は出勤可）。専用の案内は便 ③ の本体で
  const sm: WishMode = storeMode === "store" ? "off_only" : storeMode;
  return castMode === "off_only" || castMode === "shift" ? castMode : sm;
}
