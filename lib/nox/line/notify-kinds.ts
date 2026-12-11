// ★M-114（2026-11-06・便 F・裁定459）: LINE 通知の種類ごとの ON／OFF（純関数・DB を知らない・ブラウザでも使う）。
//   既定＝お知らせの「LINE で送る」だけ ON・シフト系（公開・追加／外し・時間変更・送り返し・基本の働き方の変更・催促）は既定 OFF。
//   設定の置き場＝stores.settings_json.line_notify（{ shift_published, shift_changed, remind, notice }＝boolean）。
//   ★キーが set_store_profile の白名単に無い間（0198 候補）は保存できない＝client は「既定値で OFF」として動く（既存 org＝CLUB NOX・デモ 6 店も OFF）。
export const LINE_NOTIFY_KINDS = ["notice", "shift_published", "shift_changed", "remind"] as const;
export type LineNotifyKind = (typeof LINE_NOTIFY_KINDS)[number];
export const LINE_NOTIFY_LABEL: Record<LineNotifyKind, string> = {
  notice: "お知らせ", // ★下書き 12/8（食い違い 116 案 A・相談役 12/8＝括弧を 1 つに）: 前「お知らせ（「LINE で送る」にチェックしたとき）」。1 通ごとの既定の説明は LINE_NOTIFY_NOTE へ分けた（店の種類の「（既定 ON）」と括弧が 2 つ並ばないように）
  shift_published: "シフトの確定", // ★裁定590 Q10（12/7 夜・R2a）: 鍵の名前と値はそのまま・字だけ「シフトの公開（期間の確定）」→「シフトの確定」（確定の時の知らせ＝人ごとに 1 通）
  shift_changed: "シフトの変更（追加／外し／時間変更・送り返し・基本の働き方の変更）",
  remind: "シフト希望の催促",
};
/** ★下書き 12/8（食い違い 116 案 A・相談役 12/8）: 種類の名の下に出す 1 行の注＝お知らせ 1 通ごとの「LINE で送る」の初めの値（裁定486・487 追補）。店の種類の ON／OFF（既定 ON／OFF）とは別の物 */
export const LINE_NOTIFY_NOTE: Partial<Record<LineNotifyKind, string>> = {
  notice: "出欠を取るお知らせは、作るときに「LINE で送る」が最初から付きます（ほかのお知らせは付けたときだけ）",
};
export const LINE_NOTIFY_DEFAULT: Record<LineNotifyKind, boolean> = { notice: true, shift_published: false, shift_changed: false, remind: false };
/** ★裁定590 Q14・R2a-4（12/7 夜）: 店舗設定の画面に出す種類＝催促（remind）は送る所が 0 になったので出さない（鍵と値は DB に残す・保存は 4 鍵を今のまま明示） */
export const LINE_NOTIFY_KINDS_SHOWN: readonly LineNotifyKind[] = LINE_NOTIFY_KINDS.filter((k) => k !== "remind");
/** ★下書き 12/8（食い違い 116 案 A）: お知らせ 1 通ごとの「LINE通知を送る」の初めの値＝出欠を取るお知らせだけ付ける（ほかは外す＝今と同じ）。
 *  店の種類の ON／OFF（LINE_NOTIFY_DEFAULT.notice＝店がお知らせを LINE で送ってよいか）とは別の物＝LINE_NOTIFY_DEFAULT は変えない */
export const noticeLineDefaultOf = (rsvp: boolean): boolean => rsvp === true;
export const LINE_NOTIFY_KEY = "line_notify";
export const LINE_NOTIFY_COUNT_NOTE = "1 回の送信＝友だち（連携している人）の数ぶん数えられます。無料枠は月 200 通。";
export const LINE_PLAN_UPGRADE_NOTE = "無料枠を超えて送る店は、LINE 側でライトプラン（5,000 通／月・5,000 円＋税）へ。";
export const LINE_NOTIFY_SAVE_PENDING_NOTE = "種類ごとの保存は DB 更新（0199）の後に使えます。それまでは既定（お知らせだけ ON）で動きます。"; // ★0199 のフラグが false の間だけ出す
export const LINE_NOTIFY_OWNER_NOTE = "通知の種類の変更は管理者（オーナー）が行います。"; // ★0199（M-114）: set_store_profile は owner 限定＝manager は表示だけ
export const LINE_NOTIFY_SAVED_MSG = "LINE で送る通知の種類を保存しました";

/** ★0199（M-114・2026-11-10）: 保存の patch＝set_store_profile の白名単 line_notify に 4 鍵を常に明示（原則7＝欠けた鍵は置換で消える・RPC は知らない鍵／boolean 以外を 'bad line_notify'） */
export function lineNotifyPatchOf(n: Partial<Record<LineNotifyKind, boolean>>): { line_notify: Record<LineNotifyKind, boolean> } {
  const out = { ...LINE_NOTIFY_DEFAULT };
  for (const k of LINE_NOTIFY_KINDS) out[k] = n[k] === true;
  return { line_notify: out };
}

/** 店の設定から種類ごとの ON／OFF（キーが無い・型が違う＝既定） */
export function lineNotifyOf(settings: Record<string, unknown> | null | undefined): Record<LineNotifyKind, boolean> {
  const raw = settings && typeof settings === "object" ? (settings as Record<string, unknown>)[LINE_NOTIFY_KEY] : null;
  const o = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const out = { ...LINE_NOTIFY_DEFAULT };
  for (const k of LINE_NOTIFY_KINDS) if (typeof o[k] === "boolean") out[k] = o[k] as boolean;
  return out;
}
export const lineNotifyOnOf = (settings: Record<string, unknown> | null | undefined, kind: LineNotifyKind): boolean => lineNotifyOf(settings)[kind];

/** 通知の kind（cast_notifications の kind・LINE 台帳の kind）→ 設定の種類。確定＝shift_published（呼ぶ側が lineKind で渡す）・shift_* ＝shift_changed・催促（other＋remind の印）＝remind・それ以外＝notice */
export function lineNotifyKindOfNotif(kind: string, opts?: { remind?: boolean }): LineNotifyKind {
  if (opts?.remind) return "remind";
  if (kind === "shift_published") return "shift_published";
  if (kind.startsWith("shift_") || kind === "availability_changed") return "shift_changed";
  return "notice";
}

/** お知らせの「LINE で送る」の確認文＝○人に送ります・今月の残り ○通。不足なら送らない（null＝送れる） */
/** ★下書き 12/10（食い違い 376・相談役 12/10 12:25 の決め (A)）: お知らせの LINE の入口（route）が店の ON／OFF で断る時の字＝画面（notices-board）の「この店は LINE のお知らせ通知が OFF です（掲載だけ）」の前の部分と同じ字（案・決めの字ではない） */
export const NOTICE_LINE_OFF_TEXT = "この店は LINE のお知らせ通知が OFF です";
export function noticeLineConfirmOf(input: { recipients: number; sent: number; limit: number }): { text: string; blocked: boolean } {
  const remain = Math.max(0, input.limit - input.sent);
  const blocked = input.recipients > remain;
  const text = blocked
    ? `LINE の今月の残りは ${remain.toLocaleString()} 通で、${input.recipients.toLocaleString()} 人には足りません。LINE では送らずに掲載だけします。`
    : `${input.recipients.toLocaleString()} 人に LINE で送ります（今月の残り ${remain.toLocaleString()} 通・送信後 ${(remain - input.recipients).toLocaleString()} 通）。`;
  return { text, blocked };
}
