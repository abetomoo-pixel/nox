/* 営業時間（store_business_hours・mig0032）の UI 側判定の単一ソース（B-5 スライスA）。
 *
 * DB helper reservation_is_closed_day と同じ営業日解決を TS で再現する:
 *  - reserved_at（実時刻）→ JST → cutoff（biz_cutoff_hm・既定 06:00）を引いた日付＝営業日 → その曜日(dow)。
 *  - 深夜帯（cutoff 前）は前営業日に属する（例: 月曜 03:00 は日曜営業日・dow=0）。
 *  - dow は JS getDay = pg extract(dow)（0=日..6=土・段25-8 で DB 側と一致を実測済み）。
 * 時間内判定は shift-time.ts の 24h超表記の意味論に合わせる:
 *  - open_hm は 00:00-23:59・close_hm は 00:00-47:59（30:00 = 翌06:00）。
 *  - 営業日 0:00 起点の分に正規化（深夜帯は +1440）して open <= t < close で判定。
 * 判定の使い分け（RPC との非対称・段25 実測）:
 *  - closed（定休日）= UI 一次ブロック（RPC も 'closed day' で拒否＝二層）。
 *  - outside（時間外）= UI 警告のみ（RPC は通す）。
 *  - unset（行なし）= 判定なし（後方互換・警告もブロックもしない）。 */
import { hm2min, min2hm, spanMinutes } from "@/lib/nox/shift-time";
import { hmLabelOf } from "@/lib/nox/time/hhmm"; // ★言葉の便: 夜中の時刻は 25:00 の形（1 つの関数）

export type BusinessHourRow = {
  dow: number; is_closed: boolean; open_hm: string | null; close_hm: string | null;
  /** ★0293（裁定579）: シフトの時間（null＝営業時間と同じ）。旗 mig0293On の後ろでだけ select する */
  shift_start_hm?: string | null; shift_end_hm?: string | null;
  /** ★0293: shiftWindowRowsOf で open／close をシフトの時間に差し替えた行の印（字を「シフトの時間」にする） */
  by_shift?: boolean;
};
export type HoursStatus = "closed" | "outside" | "inside" | "unset";

export const DOW_LABELS = ["日", "月", "火", "水", "木", "金", "土"] as const;

// reserved_at → 営業日の dow と「営業日 0:00 起点の分」（深夜帯は +1440＝24h超表記と同軸）
export function bizDayParts(reservedAt: Date, cutoffHm = "06:00"): { dow: number; minutes: number } {
  const jst = new Date(reservedAt.getTime() + 9 * 3600_000);
  const minutesOfDay = jst.getUTCHours() * 60 + jst.getUTCMinutes();
  const isLate = minutesOfDay < hm2min(cutoffHm);            // cutoff 前＝前営業日の深夜帯
  const bizDate = new Date(jst.getTime() - (isLate ? 24 * 3600_000 : 0));
  return { dow: bizDate.getUTCDay(), minutes: minutesOfDay + (isLate ? 1440 : 0) };
}

export function businessHoursStatus(
  reservedAt: Date, rows: BusinessHourRow[], cutoffHm = "06:00",
): { status: HoursStatus; row: BusinessHourRow | null; dow: number } {
  const { dow, minutes } = bizDayParts(reservedAt, cutoffHm);
  const row = rows.find((r) => r.dow === dow) ?? null;
  if (!row) return { status: "unset", row: null, dow };
  if (row.is_closed) return { status: "closed", row, dow };
  const open = hm2min(row.open_hm ?? "00:00");
  const closeRaw = hm2min(row.close_hm ?? "00:00");
  // ★便 SH-UI-c2 C2-20 ②: 深夜またぎ＝終了が開始以下（"01:00" のように 24h 表記で保存された店）は翌日扱い（+24h）。25:00 表記はそのまま。終了時刻ちょうど（01:00）は営業内・01:01 で時間外
  const close = closeRaw <= open ? closeRaw + 1440 : closeRaw;
  return { status: open <= minutes && minutes <= close ? "inside" : "outside", row, dow };
}

// 営業時間の表示（★言葉の便: 24 時より後は 26:00 の形・例「20:00-26:00」）
export function fmtHoursLabel(row: BusinessHourRow): string {
  if (row.is_closed || !row.open_hm || !row.close_hm) return "定休日";
  return `${row.open_hm}-${hmLabelOf(row.close_hm)}`;
}

/* ── B-5 スライスB: シフト用判定（date 直・cutoff 変換なし） ──
 * shifts/shift_wishes の date は mig0008 決定3 で「営業日 D」を宣言済み（深夜帯は 24h超 end_hm で表現）＝
 * DB helper shift_is_closed_day（mig0033）と同じく date の曜日をそのまま使う。
 * ★予約用 businessHoursStatus（実時刻→cutoff 変換）をシフトに使うと深夜帯で1日ズレる＝
 *   シフトには必ずこちらを使う（二重変換の禁止・段26 で DB 側の date 直を実測済み）。 */

// 'YYYY-MM-DD' → dow（0=日..6=土・pg extract(dow) と一致・UTC 純日付演算＝TZ 非依存）
export function shiftDateDow(date: string): number {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

// シフト（date＋start/end・24h超表記/跨ぎ表記とも可）の営業時間判定。
// inside＝シフト全体が営業時間内（open <= start かつ end <= close）／
// outside＝一部でもはみ出す（早入り・居残り含む＝警告のみで登録可・RPC は定休日のみ拒否＝非対称）。
// 形式不正の date は unset（判定なし・RPC 側の bad date に委譲）。
export function shiftHoursStatus(
  date: string, startHm: string | null | undefined, endHm: string | null | undefined, rows: BusinessHourRow[],
): { status: HoursStatus; row: BusinessHourRow | null; dow: number } {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { status: "unset", row: null, dow: -1 };
  const dow = shiftDateDow(date);
  const row = rows.find((r) => r.dow === dow) ?? null;
  if (!row) return { status: "unset", row: null, dow };
  if (row.is_closed) return { status: "closed", row, dow };
  // ★2026-11-17（通しの確かめ 13 で発見・A）: 休み希望（kind off）は時刻が null＝時刻を見ずに定休日かどうかだけ（旧＝null の split でシフト作成の画面ごと落ちた）。時刻があるときは不変
  if (!startHm || !endHm) return { status: "inside", row, dow };
  const start = hm2min(startHm);
  const end = start + spanMinutes(startHm, endHm); // 跨ぎ表記（end<start）も 24h超表記も同一正規化
  const open = hm2min(row.open_hm ?? "00:00");
  const closeRaw = hm2min(row.close_hm ?? "00:00");
  const close = closeRaw <= open ? closeRaw + 1440 : closeRaw; // ★M-147: 終了が開始以下は翌日（businessHoursStatus と同じ規則）
  return { status: open <= start && end <= close ? "inside" : "outside", row, dow };
}

/* ── ★0293（束 T・裁定579）: シフトの時間（出勤を組める時間・曜日ごと・null＝営業時間と同じ）──
 * シフトの物差し（新しいシフトの初めの時刻・時間の外の黄の警告・必要人数の時刻の選択肢）は、シフトの時間があればそれ、無ければ営業時間。
 * 定休日の行はシフトの時間を使わない（定休日に組む事は RPC が今のまま断る）。DB の判定（shift_is_closed_day）は定休日だけ＝変えない。 */
export function shiftWindowRowsOf(rows: readonly BusinessHourRow[]): BusinessHourRow[] {
  return rows.map((r) => (!r.is_closed && r.shift_start_hm && r.shift_end_hm ? { ...r, open_hm: r.shift_start_hm, close_hm: r.shift_end_hm, by_shift: true } : r));
}
/** 時間の外の黄の警告の字（シフトの時間で見た行は「シフトの時間の外です」） */
export function hoursOutsideTextOf(row: BusinessHourRow): string {
  return row.by_shift ? `シフトの時間の外です（シフトの時間 ${fmtHoursLabel(row)}）` : `営業時間外です（営業 ${fmtHoursLabel(row)}）`;
}
/** 店舗設定の欄の止め（null＝通る）。両方空＝営業時間と同じ・片方だけは不可・終わり＞始まり・始まりは 23:59 まで・終わりは 47:59 まで */
export function shiftHoursErrOf(start: string, end: string): string | null {
  if (!start && !end) return null;
  if (!start || !end) return "始まりと終わりの両方を入れるか、両方を空にしてください（空＝営業時間と同じ）";
  if (!/^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(start) || !/^([0-3][0-9]|4[0-7]):[0-5][0-9]$/.test(end)) return "時刻の形を確かめてください";
  if (hm2min(end) <= hm2min(start)) return "終わりは始まりより後にしてください（日をまたぐ時は 26:00 の形）";
  return null;
}
export const SHIFT_HOURS_NOTE = "出勤を組める時間です。空のときは営業時間と同じです。新しいシフトの初めの時刻と、時間の外の黄色の注意（保存はできます）に使います。時給の時間帯とは別です（「出勤は 16 時、時給は 20 時から」は、ここを 16:00 にして、時間帯の時給で 16:00〜20:00 を 0 円にします）。";
/** set_store_shift_hours の断りの字 */
export function shiftHoursRpcErrJa(msg: string | undefined): string | null {
  if (!msg) return null;
  if (msg.includes("closed day")) return "定休日の曜日にはシフトの時間を入れられません";
  if (msg.includes("no hours")) return "先にこの曜日の営業時間を保存してください";
  if (msg.includes("bad hours")) return "時刻の指定が正しくありません（終わりは始まりより後）";
  if (msg.includes("forbidden")) return "シフトの時間を変更する権限がありません";
  return null;
}
