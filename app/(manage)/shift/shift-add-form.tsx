"use client";

// シフト作成モーダル（SC-1・裁定42 → ★0125 裁定112 で v6 へ拡張）。
// 構造正本＝mock/pages-2026-09/nox-shift-v6.html（2ペイン: 左=キャスト選択／右=月カレンダー）。
// 挙動正本＝本体 RPC（mig0125 意味論・本体が正・モックが従）。
//
// ★裁定112 の写像:
//  - 左ペイン＝CastPicker 維持（裁定108・select 禁止）。キャスト切替で選択はリセット。
//  - セル状態: 登録済み（時間付き・クリック=編集モード＝既存 shift_set update 経路）／
//    希望（時間表示・選択で希望時間を初期値へ）／不可（cast_unavailable_list・原則クリック不可＋
//    「それでも登録」=理由入力→override_reason）／定休日（休バッジ・操作不可）／
//    競合（選択中×既存あり×非編集＝防御表示・残存中は保存不可。通常は既存クリック=編集で到達しない）
//  - 保存（★上の段の便 C・相談役 12/23）: 下書き＝新規も希望の日も shift_bulk_set_daily 1発（希望は確定するまで「審査中」のまま・skipped はトースト表示）・
//    新規×planned 以外＝shift_set 個別（今日タブの confirmed 直登録＝裁定42 を維持）・
//    希望日×planned 以外（確定）＝shift_wish_decide(accept)→shift_set の2段（裁定112-G'・
//    2段目失敗は「希望時刻のまま登録済み」を明示）・編集＝shift_set update。
//  - LAST（裁定112-D）: 希望 end_hm＝その曜日の閉店時刻なら「〜LAST」表示（表示写像のみ・器は hm）。
//  - 日跨ぎは「翌02:00」表示（器は 26:00 型のまま＝表示写像のみ）。
//  - 不可の登録 UI（★モック不在＝申告済みの配置判断）: 日詳細バーに「出勤不可にする／解除」
//    （cast_unavailable_set / remove・owner/manager）。
import { hmLabelOf } from "@/lib/nox/time/hhmm"; // ★便 M5b M-51 追補: 日をまたぐ時刻は「翌02:00」
import TimeInput from "@/components/ui/time-input"; // ★便 M5b M-51: 時刻欄の共通部品（時計アイコン・時と分を選ぶ・翌の表示）
import { notifyCast, notifyConfirmed } from "@/lib/nox/people/notify"; // ★便 M-13: 追加・変更は本人へ通知 ★裁定589-c・590 Q7（R2a）: 確定は 1 回の保存で 1 通（日を並べる）
import { shiftChangedBody, shiftProposedBody } from "@/lib/nox/people/notify-text";
import { useCallback, useEffect, useState } from "react";
import { hmRangeErrorOf } from "@/lib/nox/time/hhmm"; // ★裁定318（便 X-9-2）: 時刻入力の共通部品（blur で HH:MM に正規化）
import { createClient } from "@/lib/supabase/client";
import { clearCutMarks } from "./plan-ops"; // ★日の窓の便: 外した日に入れ直したら「外した」の印を消す
import * as t from "@/lib/nox/ui/theme";
import Modal from "@/components/ui/modal";
import ReasonModal from "@/components/nox/reason-modal"; // ★裁定443 18-⑦: 出勤不可の理由は Modal（キャストと日付を見せる・window.prompt は使わない）
import SegSelect from "@/components/ui/seg-select";
import CastPicker from "@/components/nox/cast-picker";
import { type BusinessHourRow } from "@/lib/nox/business-hours";
// ★裁定245-6: 日セルの「不足 n」＝純関数 gapOf（required−assigned・選択中は −1・0 は充足）
import { gapOf } from "@/lib/nox/shift/gap";
import { dayCastStateOf, availHmOf, availTimeCellOf } from "@/lib/nox/shift/half-hour"; // ★便 A M-65 (c): 割当ピッカーと同じ 1 本の判定（希望＞基本の働き方）
import type { Avail } from "@/lib/nox/rules-0175/availability";

import Toast from "@/components/ui/toast"; // ★裁定281（便 U）: メッセージ表示の共通部品
import { daysInMonthOf, monthLastDayOf } from "@/lib/nox/month"; // ★便 X13-H H-9: 暦月の日付は 1 か所で（「-31」固定・翌月 0 日を撤去）
type Cast = { id: string; name: string };
type ExistRow = { id: string; date: string; start_hm: string; end_hm: string; status: string };
type WishRow = { id: string; date: string; start_hm: string | null; end_hm: string | null; kind?: string | null }; // ★R2W-2（12/8）: 休みの希望は時刻が空（kind 'off'）
type SelEntry = {
  start: string; end: string;
  src: "new" | "wish" | "edit";
  wishId?: string; shiftId?: string; origStatus?: string;
  wishStart?: string; wishEnd?: string;
  override?: string; // 不可日を押し切る理由（override_reason）
};

const input: React.CSSProperties = { ...t.input, width: "auto", padding: "8px 10px", fontSize: 13 };
// ★シフトの便 3（相談役 12/21 夜の 5 の b）: 本人の確認待ち（proposed）の口は画面から外す（コードは消さない・DB と RPC と cron は前のまま・本人の頁の［確認する］［辞退］は残す）・新規日の状態に「キャスト確認」を出さない（今 proposed の時だけは出す＝今の値を消さない）
const SHOW_PROPOSE = false;
const btnDark: React.CSSProperties = { ...t.btnGold, ...t.btnSm };
const btnLight: React.CSSProperties = { ...t.btnGhost, ...t.btnSm };
const secTitle: React.CSSProperties = t.cardTitle;
const DOW = ["日", "月", "火", "水", "木", "金", "土"];

// 既定の勤務時間（営業時間が引けないときのフォールバック＝従来のハードコード値）
const FALLBACK_START = "20:00";
const FALLBACK_END = "26:00";

/** その日付の曜日の営業時間を [start, end] で返す。引けなければ null。 */
function hoursOf(date: string, bhRows: BusinessHourRow[]): [string, string] | null {
  if (!date) return null;
  const [y, m, d] = date.split("-").map(Number);
  if (!y || !m || !d) return null;
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  const row = bhRows.find((r) => r.dow === dow);
  if (!row || row.is_closed || !row.open_hm || !row.close_hm) return null;
  return [row.open_hm, row.close_hm];
}

/** ★2026-11-20 午後（相談役 ⑤）: 開始・終了の時刻の欄の幅＝時計＋「翌01:00」が欄の中に収まる幅（日をまたがない時刻でも同じ幅＝並びが崩れない） */
const SHIFT_TIME_W = 120;
/** 日跨ぎ hm の表示（★言葉の便: 26:00 の形のまま）。 */
function fmtNext(hm: string): string {
  return hmLabelOf(hm);
}

// RPC エラーの日本語化（shift_set / bulk_daily / unavailable 系）
function rpcErrJa(msg: string | undefined): string {
  if (!msg) return "不明なエラー";
  if (msg.includes("closed day")) return "選択された日は定休日です";
  if (msg.includes("unavailable")) return "出勤不可の日です（登録するには理由が必要です）";
  if (msg.includes("bad time")) return "時刻の形式が不正です（例 2000・20:00／開始 00:00〜23:59・終了 00:00〜47:59）";
  if (msg.includes("bad status")) return "状態の指定が不正です";
  if (msg.includes("dup date")) return "同じ日付が2回含まれています";
  if (msg.includes("too many dates")) return "一度に登録できるのは62日までです";
  if (msg.includes("duplicate")) return "この日にはすでにシフトがあります（1日1枠）";
  if (msg.includes("already decided")) return "この希望はすでに処理済みです";
  if (msg.includes("past wish")) return "過ぎた日の希望は採用できません（見送りはできます）"; // ★r3 195（12/9 夜）: 断りの語（mig の前は来ない＝害なし）
  if (msg.includes("inactive cast")) return "このキャストは退店済みです";
  if (msg.includes("not found")) return "対象が見つかりません";
  if (msg.includes("bad range")) return "取得範囲が不正です";
  if (msg.includes("billing locked")) return "ご契約の状態により、この操作は現在できません" /* ★下書き 12/8（食い違い 172 案 A）: 前「現在このお店では操作できません（責任者にご確認ください）」＝辞書 lib/nox/errors の字へ */;
  if (msg.includes("forbidden")) return "権限がありません";
  return msg;
}
/** ★r3 195（12/9 夜・相談役）: まとめて追加で選んだ日のうち、過ぎた日（今日の営業日より前）の希望は採用に回さない＝その件数の 1 行（窓の脚と保存の後の明細） */
const pastWishSkipJa = (n: number): string => `過ぎた日の希望 ${n} 件は採用に回しません（希望の一覧で見送ってください）`;
/** ★相談役 12/23 朝の 3: 選んだ状態で何が起きるか（選びの下の 1 行と、保存のボタンの上の字）。下書き＝知らせを送らない・確定＝notifyConfirmed で本人に 1 通（save の中） */
const ADD_STATUS_NOTE: Readonly<Record<string, string>> = {
  planned: "下書きで入ります。本人に知らせは行きません。「確定」を選んで保存すると、本人に知らせが行きます。本人が希望を出している日は、確定するまで本人の画面で「審査中」のままです。",
  confirmed: "確定で入ります。保存すると、本人に知らせが行きます。本人が希望を出している日は「採用」になります。",
};
const ADD_STATUS_FOOT: Readonly<Record<string, string>> = { planned: "下書きで入ります（本人に知らせません）", confirmed: "確定で入ります（本人に知らせます）" };
/** 下書きで入れる日と一緒に、確定の日の時刻も直す時（その日は本人に知らせが行く） */
const ADD_STATUS_FOOT_MIX = "新しい日は下書きで入ります。確定の日の時刻の変更は、本人に知らせます。";
const SKIP_JA: Record<string, string> = { closed: "定休日", duplicate: "既に登録あり", unavailable: "出勤不可（理由未入力）" };

export default function ShiftAddForm({
  casts, photoUrls, initialCast, bhRows, initialDate, initialStatus, open, onClose, onSaved, needs = [], assignedByDate = {}, availByCast = {}, availTimeByCast = {}, rankTimeByCast = {}, bizToday, noPast = false,
}: {
  /** ★上の段の便（決め 12・相談役 12/23 午後）: 過ぎた日（bizToday より前）を選べない＝シフト作成から開いた時だけ true。確定シフト・今日・勤怠からは今のまま */
  noPast?: boolean;
  /** ★r3 195（12/9 夜・相談役）: 今日の営業日（親の bizDateOf＝承認待ちのタブと同じ判定）。これより前の日の希望は採用に回さない。渡されない時は今のまま */
  bizToday?: string;
  // ★裁定589（12/7 夜・R2a）: 知らせの柵 notifyOkOf（本人に見える日か）は外した＝確定はいつの分でも本人に見える
  /** 左ペイン CastPicker の母集団（裁定108: select 禁止＝Picker 維持） */
  casts: Cast[];
  /** ★#51: 署名 URL の Map（casts-board と同一の解決＝親が発行・CastAvatar が onError で頭文字へ） */
  photoUrls?: Map<string, string>;
  /** 開いたときに選択済みにするキャスト（今日タブの行「＋」直開き等・null=左ペインで選ぶ） */
  initialCast: Cast | null;
  bhRows: BusinessHourRow[];
  /** ★裁定245-6: 本体の staffing_needs（曜日×時間帯・required）と日別配置数（全 status）。無ければバッジを出さない */
  needs?: { dow: number; required: number }[];
  assignedByDate?: Record<string, number>;
  /** 開いたときの表示月の基準日（今日タブ＝営業日の今日／カレンダー＝選択日） */
  initialDate: string;
  /** 新規日の状態既定。今日タブ＝confirmed（当日その場で足すのは「もう入る人」・裁定42） */
  initialStatus: string;
  /** ★便 A M-65 (b): 基本の働き方（cast_id → 曜日 → 可／不可／相談）＝日セルの「不可」「相談」 */
  availByCast?: Record<string, Partial<Record<number, Avail>>>;
  /** ★M-91: cast_id → 曜日 → 時刻の制限 */
  availTimeByCast?: Record<string, Partial<Record<number, { from: number; to: number }>>>;
  /** ★0208: cast_id → ランクの既定の出勤の時刻（旗の後ろ） */ rankTimeByCast?: Record<string, { from: number; to: number }>;
  open: boolean;
  onClose: () => void;
  /** 登録が成功したときだけ呼ばれる（親が load() を回す） */
  onSaved: () => void; // ★裁定589（R2a）: 確定で足した日の受け渡し（束 H の聞く窓）は外した
}) {
  const supabase = createClient();
  const [selCast, setSelCast] = useState<Cast | null>(initialCast);
  const [monthStr, setMonthStr] = useState(initialDate.slice(0, 7)); // 'YYYY-MM'
  const [fStatus, setFStatus] = useState(initialStatus);
  const [sel, setSel] = useState<Record<string, SelEntry>>({});
  const [focusDay, setFocusDay] = useState<string>("");
  const [ovReason, setOvReason] = useState("");
  const [bulkStart, setBulkStart] = useState(FALLBACK_START);
  const [bulkEnd, setBulkEnd] = useState(FALLBACK_END);
  const [msg, setMsg] = useState<string | null>(null);
  const [toast, setToast] = useState<string[]>([]); // skipped / 2段目結果の明細
  const [busy, setBusy] = useState(false);
  // キャスト×月のデータ（クリックのたびに読まない＝開閉・切替・保存後に一括取得）
  const [existing, setExisting] = useState<ExistRow[]>([]);
  const [wishes, setWishes] = useState<WishRow[]>([]);
  const [unavail, setUnavail] = useState<Map<string, string | null>>(new Map());

  const monthDays = (() => {
    const last = daysInMonthOf(monthStr);
    return Array.from({ length: last }, (_, i) => `${monthStr}-${String(i + 1).padStart(2, "0")}`);
  })();
  const firstDow = new Date(Date.UTC(Number(monthStr.slice(0, 4)), Number(monthStr.slice(5, 7)) - 1, 1)).getUTCDay();
  const dowOf = (ymd: string) => new Date(`${ymd}T00:00:00Z`).getUTCDay();
  const isClosed = (ymd: string) => bhRows.find((r) => r.dow === dowOf(ymd))?.is_closed === true;
  const shut = (ymd: string) => noPast && !!bizToday && ymd < bizToday; // ★決め 12
  const existOf = (ymd: string) => existing.find((e) => e.date === ymd);
  // ★裁定245-6: 日の不足＝本体の必要人数（その曜日のピーク required）− 本体の配置数（全 status）。
  //   このキャストを選択中（新規）の日は −1・0 は「充足」・required 未設定／充足済みは null（バッジなし）。色は本体カレンダーと同じ var(--bad)／var(--ok)。
  const requiredOf = (ymd: string) => needs.filter((n) => n.dow === dowOf(ymd)).reduce((m, n) => Math.max(m, n.required), 0);
  const gapLabelOf = (ymd: string): string | null => {
    const e = sel[ymd];
    const g = gapOf(requiredOf(ymd), assignedByDate[ymd] ?? 0, !!e && e.src === "new" && !existOf(ymd));
    return g === null ? null : g === 0 ? "OK" : `不足 ${g}`;
  };
  const wishOf = (ymd: string) => wishes.find((w) => w.date === ymd);
  // ★便 A M-65 (b)(c): その日の 4 段（希望＞基本の働き方）＝不可（休み希望・曜日が不可）／相談／希望／なし。cast_unavailable_list（RPC の不可）は従来どおり unavail で見る
  const judgeOf = (ymd: string) => { const w = wishOf(ymd); return dayCastStateOf(w ? [{ start_hm: w.start_hm ?? "", end_hm: w.end_hm ?? "", kind: w.kind ?? "work" }] : [], selCast ? availByCast[selCast.id]?.[dowOf(ymd)] ?? null : null); };
  const availNgOf = (ymd: string) => judgeOf(ymd).why === "avail_ng";
  const consultOf = (ymd: string) => judgeOf(ymd).state === "consult";
  // ★食い違い 199（12/8 夜の決め）: 休みの希望（kind 'off' か時刻なし＝札「休み希望」）の日は、出勤不可と同じく押しても選ばない＝下の帯で理由を求める
  const offWishOf = (ymd: string) => { const w = wishOf(ymd); return !!w && ((w.kind ?? "work") === "off" || !w.start_hm || !w.end_hm); };

  // ★裁定112-D: 希望の表示写像＝end が閉店時刻と一致なら「〜LAST」（器に LAST は無い）
  const wishLabel = (w: WishRow) => {
    if ((w.kind ?? "work") === "off" || !w.start_hm || !w.end_hm) return "休み希望"; // ★R2W-2: 休みの希望（時刻なし）で落ちない
    const row = bhRows.find((r) => r.dow === dowOf(w.date));
    return row && !row.is_closed && row.close_hm === w.end_hm
      ? `${hmLabelOf(w.start_hm)}〜LAST` : `${hmLabelOf(w.start_hm)}〜${fmtNext(w.end_hm)}`;
  };

  const loadCastMonth = useCallback(async (castId: string, m: string) => {
    const from = `${m}-01`;
    const to = monthLastDayOf(m);
    const [sRes, wRes, uRes] = await Promise.all([
      supabase.from("shifts").select("id, date, start_hm, end_hm, status")
        .eq("cast_id", castId).gte("date", from).lte("date", to).order("date"),
      supabase.from("shift_wishes").select("id, date, start_hm, end_hm, kind")
        .eq("cast_id", castId).eq("status", "pending").gte("date", from).lte("date", to).order("date"),
      supabase.rpc("cast_unavailable_list", { p_cast_id: castId, p_from: from, p_to: to }),
    ]);
    setExisting((sRes.data ?? []) as ExistRow[]);
    setWishes((wRes.data ?? []) as WishRow[]);
    const um = new Map<string, string | null>();
    for (const r of ((uRes.data ?? []) as { date: string; reason: string | null }[])) um.set(r.date, r.reason);
    setUnavail(um);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 開いた瞬間＝初期化（キャスト・月・状態・選択リセット）
  useEffect(() => {
    if (!open) return;
    setSelCast(initialCast);
    setMonthStr(initialDate.slice(0, 7));
    setFStatus(initialStatus);
    setSel({}); setFocusDay(""); setOvReason(""); setMsg(null); setToast([]);
    const h = hoursOf(initialDate, bhRows);
    setBulkStart(h ? h[0] : FALLBACK_START);
    setBulkEnd(h ? h[1] : FALLBACK_END);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialCast, initialDate, initialStatus]);

  // キャスト・月が決まるたびにデータ取得
  useEffect(() => {
    if (!open || !selCast) return;
    void loadCastMonth(selCast.id, monthStr);
  }, [open, selCast, monthStr, loadCastMonth]);

  const moveMonth = (d: number) => {
    const [y, m] = monthStr.split("-").map(Number);
    const nd = new Date(Date.UTC(y, m - 1 + d, 1));
    setMonthStr(`${nd.getUTCFullYear()}-${String(nd.getUTCMonth() + 1).padStart(2, "0")}`);
    setSel({}); setFocusDay(""); // 月替え＝選択リセット（別月の混在保存を作らない）
  };

  /** 1日ぶんの選択エントリを作る（既存=編集モード・希望=希望時間・他=営業時間既定） */
  const entryFor = (ymd: string, override?: string): SelEntry => {
    const ex = existOf(ymd);
    if (ex) return { start: ex.start_hm, end: ex.end_hm, src: "edit", shiftId: ex.id, origStatus: ex.status };
    const w = wishOf(ymd);
    if (w && (w.kind ?? "work") !== "off" && w.start_hm && w.end_hm) return { start: w.start_hm, end: w.end_hm, src: "wish", wishId: w.id, wishStart: w.start_hm, wishEnd: w.end_hm, override }; // ★R2W-2: 休みの希望（時刻なし）は希望の時刻に使わない（下の既定へ）
    const at = selCast ? availTimeByCast[selCast.id]?.[dowOf(ymd)] ?? null : null; // ★M-91: 希望 → 基本の働き方の時刻 → 営業時間
    if (at) return { start: availHmOf(at.from), end: availHmOf(at.to), src: "new", override };
    const rt = selCast ? rankTimeByCast[selCast.id] ?? null : null; // ★0208: 人の基本の働き方が無い曜日はランクの時刻
    if (rt) return { start: availHmOf(rt.from), end: availHmOf(rt.to), src: "new", override };
    const h = hoursOf(ymd, bhRows);
    return { start: h ? h[0] : FALLBACK_START, end: h ? h[1] : FALLBACK_END, src: "new", override };
  };

  const clickDay = (ymd: string) => {
    if (shut(ymd)) return;
    setFocusDay(ymd); setOvReason("");
    if (isClosed(ymd)) return; // 定休日=操作不可（詳細バーには出す）
    if (sel[ymd]) { setSel((p) => { const n = { ...p }; delete n[ymd]; return n; }); return; }
    // ★不可日は原則クリック不可＝「それでも登録」（詳細バーの理由入力）だけが入口
    if (unavail.has(ymd) && !existOf(ymd)) return;
    if (offWishOf(ymd) && !existOf(ymd)) return; // ★199: 休みの希望の日も「それでも登録」（理由）だけが入口
    setSel((p) => ({ ...p, [ymd]: entryFor(ymd) }));
  };

  /** 一括選択（毎週◯・不可以外全選択）。既存日は編集モードで拾う（モック addDay と同型）。 */
  const selectBulk = (dows: number[] | null) => {
    setSel((p) => {
      const n = { ...p };
      for (const ymd of monthDays) {
        if (n[ymd]) continue;
        if (isClosed(ymd) || shut(ymd)) continue;
        if (unavail.has(ymd) && !existOf(ymd)) continue; // 不可は一括では拾わない（個別に理由）
        if (offWishOf(ymd) && !existOf(ymd)) continue; // ★199: 休みの希望の日も一括では拾わない（個別に理由）
        if (availNgOf(ymd) && !existOf(ymd)) continue; // ★便 A M-65 (b): 基本の働き方が不可の曜日も飛ばす
        if (dows && !dows.includes(dowOf(ymd))) continue;
        n[ymd] = entryFor(ymd);
      }
      return n;
    });
  };

  // ★裁定245-6: 「不足日を全部選択」＝不足 n>0 の日（定休日・出勤不可・登録済みの日は除く）
  const selectShortDays = () => {
    setSel((p) => {
      const n = { ...p };
      for (const ymd of monthDays) {
        if (n[ymd]) continue;
        if (isClosed(ymd) || shut(ymd)) continue;
        if (unavail.has(ymd)) continue;
        if (offWishOf(ymd)) continue; // ★199: 休みの希望の日は不足日の一括でも拾わない
        if (availNgOf(ymd)) continue; // ★便 A M-65 (b): 不足日の一括も不可の曜日は飛ばす
        if (existOf(ymd)) continue;
        const g = gapOf(requiredOf(ymd), assignedByDate[ymd] ?? 0, false);
        if (g === null || g <= 0) continue;
        n[ymd] = entryFor(ymd);
      }
      return n;
    });
  };

  const setDayTime = (ymd: string, k: "start" | "end", v: string) =>
    setSel((p) => (p[ymd] ? { ...p, [ymd]: { ...p[ymd], [k]: v } } : p));
  const applyAll = () =>
    setSel((p) => Object.fromEntries(Object.entries(p).map(([d, e]) => [d, { ...e, start: bulkStart, end: bulkEnd }])));

  // 防御: 選択中×既存あり×非編集＝競合（通常到達しない・保存不可）
  const conflicts = Object.keys(sel).filter((d) => sel[d].src === "new" && !!existOf(d));
  const selCount = Object.keys(sel).length;
  // ★r3 195（12/9 夜）: 選んだ日のうち、過ぎた日の希望（採用に回さない日）。bizToday が渡されない時は 0（今のまま）
  const pastWishDays = bizToday ? Object.entries(sel).filter(([d, e]) => e.src === "wish" && d < bizToday).map(([d]) => d) : [];

  // ★裁定318 追補（便 X-10-3）: 一括・日別のどれかが範囲外なら保存できない
  const hmBad = hmRangeErrorOf(bulkStart, 23) !== null || hmRangeErrorOf(bulkEnd) !== null
    || Object.values(sel).some((e) => hmRangeErrorOf(e.start, 23) !== null || hmRangeErrorOf(e.end) !== null);
  async function save(next: boolean) {
    if (!selCast || busy || selCount === 0 || conflicts.length > 0 || hmBad) return;
    setBusy(true); setMsg(null); setToast([]);
    const notes: string[] = [];
    let okCount = 0;
    let hardErr: string | null = null;

    const entries = Object.entries(sel).sort(([a], [b]) => (a < b ? -1 : 1));
    const newDays = entries.filter(([, e]) => e.src === "new");
    const wishDays = entries.filter(([d, e]) => e.src === "wish" && !(bizToday && d < bizToday)); // ★r3 195（12/9 夜）: 過ぎた日の希望は採用に回さない（shift_wish_decide を呼ばない＝その日は保存しない）
    if (pastWishDays.length > 0) notes.push(pastWishSkipJa(pastWishDays.length));
    const editDays = entries.filter(([, e]) => e.src === "edit");
    // ★裁定589-c（12/7 夜・R2a）: 新規・希望取り込みで状態（fStatus）どおりに保存できた日だけ知らせる（旧＝時刻／状態の変更に失敗した希望日も確定として知らせていた）
    const savedDays: { id: string | null; date: string; start: string; end: string }[] = [];

    // ① 新規: planned は bulk_daily 1発（裁定112-C）・planned 以外は shift_set 個別（裁定42 の confirmed 直登録維持）
    //    ★上の段の便 C（相談役 12/23・Agoora「そろえる」）: 下書きは希望の日も一緒に入れる＝希望は確定（shift_plan_confirm）まで「審査中」のまま
    const asDraft = fStatus === "planned";
    const putDays = asDraft ? entries.filter(([, e]) => e.src !== "edit").filter(([d, e]) => e.src === "new" || !(bizToday && d < bizToday)) : newDays;
    if (putDays.length > 0 && asDraft) {
      const { data, error } = await supabase.rpc("shift_bulk_set_daily", {
        p_cast_id: selCast.id,
        p_items: putDays.map(([d, e]) => ({
          date: d, start_hm: e.start, end_hm: e.end,
          ...(e.override ? { override_reason: e.override } : {}),
        })),
      });
      if (error) { hardErr = `一括登録に失敗: ${rpcErrJa(error.message)}`; }
      else {
        const r = data as { inserted: number; skipped: { date: string; reason: string }[] };
        okCount += r.inserted;
        for (const s of r.skipped) notes.push(`${s.date}: ${SKIP_JA[s.reason] ?? s.reason}のため登録しませんでした`);
      }
    } else {
      for (const [d, e] of newDays) {
        const { data: nid, error } = await supabase.rpc("shift_set", {
          p_id: null, p_cast_id: selCast.id, p_date: d, p_start_hm: e.start, p_end_hm: e.end,
          p_status: fStatus, p_override_reason: e.override ?? null,
        });
        if (error) notes.push(`${d}: ${rpcErrJa(error.message)}`);
        else { okCount += 1; savedDays.push({ id: typeof nid === "string" ? nid : null, date: d, start: e.start, end: e.end }); }
      }
    }

    if (putDays.length > 0 && !hardErr) await clearCutMarks(supabase, selCast.id, putDays.map(([d]) => d).filter((d) => !notes.some((n) => n.startsWith(`${d}: `)))); // ★日の窓の便: 外した日に入れ直したら「外した」の印を消す（入らなかった日はそのまま）

    // ② 希望日（下書きのほか＝確定）: accept → shift_set 更新の2段（裁定112-G'）
    for (const [d, e] of asDraft ? [] : wishDays) {
      const { data: sid, error } = await supabase.rpc("shift_wish_decide", { p_wish_id: e.wishId, p_accept: true });
      if (error) { notes.push(`${d}: 希望の採用に失敗（${rpcErrJa(error.message)}）`); continue; } // ★裁定345: 語＝採用
      okCount += 1;
      // ★便 M-11（Agoora 10/26）: 希望から取り込む日も「新規日の状態」に従う（時刻が変わる／状態が planned 以外のときは shift_set で時刻と状態を 1 回で）
      if (e.start !== e.wishStart || e.end !== e.wishEnd || fStatus !== "planned") {
        const { error: e2 } = await supabase.rpc("shift_set", {
          p_id: sid, p_cast_id: selCast.id, p_date: d, p_start_hm: e.start, p_end_hm: e.end, p_status: fStatus, ...(e.override ? { p_override_reason: e.override } : {}),
        });
        if (e2) notes.push(`${d}: 時刻／状態の変更に失敗＝希望時刻（${e.wishStart}〜${fmtNext(e.wishEnd ?? "")}）・採用（管理者確認）のまま登録済みです`);
        else savedDays.push({ id: typeof sid === "string" ? sid : null, date: d, start: e.start, end: e.end });
      }
    }

    // ③ 編集: 時刻が変わった既存だけ update（status 据え置き）
    for (const [d, e] of editDays) {
      const ex = existOf(d);
      if (!ex || (ex.start_hm === e.start && ex.end_hm === e.end)) continue;
      const { error } = await supabase.rpc("shift_set", {
        p_id: e.shiftId, p_cast_id: selCast.id, p_date: d, p_start_hm: e.start, p_end_hm: e.end,
        p_status: e.origStatus ?? "planned",
      });
      if (error) notes.push(`${d}: 変更に失敗（${rpcErrJa(error.message)}）`);
      else okCount += 1;
    }

    // ★便 M-13／M-11（Agoora 10/26）: 新規・希望取り込みが採用・確定／確認待ち（キャスト確認）なら本人へ通知（cast_notifications＋LINE）。時刻だけの編集は shift_changed
    // ★裁定589-c・590 Q6／Q7（12/7 夜・R2a）: 確定＝この保存で確定した日を 1 通にまとめる（日を並べる・LINE は「シフトの確定」）・確認待ちは今のまま日ごと・確定の行の時刻の変更はいつも
    if (selCast && savedDays.length > 0 && fStatus === "confirmed") await notifyConfirmed(supabase, savedDays.map((x) => ({ id: x.id, cast_id: selCast.id, date: x.date, start_hm: x.start, end_hm: x.end })));
    if (selCast && fStatus === "proposed") for (const x of savedDays) await notifyCast(supabase, { castId: selCast.id, kind: "shift_proposed", body: shiftProposedBody(x.date, x.start, x.end) });
    if (selCast) for (const [d, e] of editDays) { const ex = existOf(d); if (ex && ex.status === "confirmed" && (ex.start_hm !== e.start || ex.end_hm !== e.end)) await notifyCast(supabase, { castId: selCast.id, kind: "shift_changed", body: shiftChangedBody(d, { start: ex.start_hm, end: ex.end_hm }, { start: e.start, end: e.end }) }); }
    setBusy(false);
    setToast(notes);
    if (hardErr) { setMsg(hardErr); return; }
    if (okCount > 0) onSaved();
    setMsg(okCount > 0 ? `${okCount}件を保存しました${notes.length ? "（一部は下記のとおり）" : ""}` : notes.length ? "保存できた日がありません（下記）" : null);
    setSel({}); setFocusDay("");
    if (selCast) await loadCastMonth(selCast.id, monthStr);
    if (!next && okCount > 0 && notes.length === 0) onClose();
    // next=true は選択リセットのみ＝左ペインで次のキャストを選ぶ（裁定112-H）
  }

  // 不可の登録/解除（★配置はモック不在＝日詳細バーに置く申告済み判断・owner/manager）
  // ★裁定443 18-⑦（2026-11-04）: 理由は ReasonModal（任意・対象＝キャストと日付を見せる）
  const [unavailTarget, setUnavailTarget] = useState<string | null>(null);
  async function setUnavailable(ymd: string, reason: string) {
    if (!selCast) return;
    const { error } = await supabase.rpc("cast_unavailable_set", {
      p_cast_id: selCast.id, p_date: ymd, p_reason: reason.trim() === "" ? null : reason.trim(),
    });
    setUnavailTarget(null);
    setMsg(error ? `出勤不可の登録に失敗: ${rpcErrJa(error.message)}` : `${ymd} を出勤不可にしました`);
    await loadCastMonth(selCast.id, monthStr);
  }
  async function removeUnavailable(ymd: string) {
    if (!selCast) return;
    const { error } = await supabase.rpc("cast_unavailable_remove", { p_cast_id: selCast.id, p_date: ymd });
    setMsg(error ? `解除に失敗: ${rpcErrJa(error.message)}` : `${ymd} の出勤不可を解除しました`);
    await loadCastMonth(selCast.id, monthStr);
  }

  if (!open) return null;
  const [my, mm] = [monthStr.slice(0, 4), monthStr.slice(5, 7)];
  const focusEx = focusDay ? existOf(focusDay) : undefined;
  const focusWish = focusDay ? wishOf(focusDay) : undefined;
  const focusUnavail = focusDay ? unavail.has(focusDay) : false;
  const focusOffWish = focusDay ? offWishOf(focusDay) : false; // ★199

  return (
    <Modal onClose={onClose} maxWidth={980} scroll>
      {unavailTarget && selCast && (/* ★裁定443 18-⑦: 出勤不可の理由（任意）＝入れ子の Modal（Modal は入れ子でも body の overflow を元へ戻す） */
        <ReasonModal title="出勤不可にする" testId="cast-unavailable" required={false} submitLabel="出勤不可にする"
          lines={[["キャスト", selCast.name], ["日付", unavailTarget]]} placeholder="例: 家庭の事情"
          onCancel={() => setUnavailTarget(null)} onSubmit={(reason) => setUnavailable(unavailTarget, reason)} />
      )}
      <div data-bulk-add="1" />{/* ★便 M-5: 390px の目印（.nox-modal-card:has([data-bulk-add])＝フルスクリーン） */}
      <div className="nox-modalhead nox-formmodal-head" style={{ marginBottom: 0 }} data-bulk-add-head="1">{/* ★便 D M-97（2026-11-05・Agoora 実機）: 題名と × はスクロールしても見える（M-81 の共通クラス＝sticky） */}
        <h3 style={{ ...secTitle, margin: 0 }}>シフトを追加</h3>
        <button type="button" style={{ ...btnLight, padding: "2px 10px" }} onClick={onClose}>×</button>
      </div>
      <div className="nox-modalbody">
        {/* ★M5（裁定247・2026-09-18）: 2 ペインを inline grid（230px＋1fr・@media なし）から .nox-2col の修飾子へ＝≤899 は 1 列に積む（900+ は従来の 230px＋1fr・gap 12 のまま）。中身・経路は不変。 */}
        <div className="nox-2col nox-2col--side">
          {/* ── 左ペイン: キャスト選択（CastPicker 維持＝裁定108）── */}
          <div className="nox-inset" style={{ padding: 10, alignSelf: "start" }}>
            <b style={{ fontSize: 12 }}>1. キャスト</b>
            <p style={{ fontSize: 10.5, color: "var(--v2-muted)", margin: "3px 0 8px" }}>
              シフトを作るキャストを選択（切替で選択中の日はリセット）
            </p>
            <CastPicker
              casts={casts} photoUrls={photoUrls} dense
              selectedIds={new Set(selCast ? [selCast.id] : [])}
              onPick={(id) => {
                const c = casts.find((x) => x.id === id);
                if (!c) return;
                setSelCast(c); setSel({}); setFocusDay(""); setToast([]); setMsg(null);
              }}
            />
          </div>

          {/* ── 右ペイン: 月カレンダー＋日別時間 ── */}
          <div>
            {!selCast && <p style={{ fontSize: 13, color: "var(--sub)" }}>キャストを選択してください。</p>}
            {selCast && (
              <>
                <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                  <b style={{ fontSize: 13 }}>2. <span style={{ color: "var(--champ)" }}>{selCast.name}</span> の出勤日</b>
                  <span style={{ marginLeft: "auto", display: "inline-flex", gap: 6, alignItems: "center" }}>
                    <button style={btnLight} onClick={() => moveMonth(-1)}>‹</button>
                    <b className="num" style={{ fontSize: 13 }}>{my}年{mm}月</b>
                    <button style={btnLight} onClick={() => moveMonth(1)}>›</button>
                  </span>
                </div>
                {/* 繰り返し選択ツール（v6 repeat-tools） */}
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap", margin: "8px 0" }}>
                  <button style={btnLight} onClick={() => selectBulk(null)}>出勤不可以外を全部選択</button>
                  <button style={btnLight} onClick={() => selectBulk([5])}>毎週 金を選択</button>
                  <button style={btnLight} onClick={() => selectBulk([6])}>毎週 土を選択</button>
                  <button style={btnLight} onClick={() => selectBulk([5, 6])}>毎週 金・土を選択</button>
                  <button style={btnLight} onClick={() => { setSel({}); setFocusDay(""); }}>選択をすべて解除</button>
                  <button style={btnLight} onClick={selectShortDays} title="必要人数に足りない日（定休日・出勤不可・登録済みを除く）をまとめて選択します">不足日を全部選択</button>
                </div>
                <div className="nox-calgrid">
                  {DOW.map((d) => <div key={d} className="nox-calh">{d}</div>)}
                  {Array.from({ length: firstDow }, (_, i) => <div key={`pad${i}`} />)}
                  {monthDays.map((ymd) => {
                    const e = sel[ymd];
                    const ex = existOf(ymd);
                    const w = wishOf(ymd);
                    const closed = isClosed(ymd);
                    const un = unavail.has(ymd);
                    const ng = !closed && !un && availNgOf(ymd); // ★便 A M-65 (b): 基本の働き方の曜日が不可（RPC の不可とは別）
                    const ask = !closed && !un && !ng && consultOf(ymd);
                    const atCell = !closed && !un && !ng && selCast ? availTimeCellOf(availTimeByCast[selCast.id]?.[dowOf(ymd)] ?? null) : null; // ★M-91: 時刻の制限＝「23:00〜01:00」
                    const conflict = e?.src === "new" && !!ex;
                    const style: React.CSSProperties = {
                      ...(closed ? { background: "var(--line)", opacity: 0.75, cursor: "not-allowed" } : {}), // ★M-139
                      ...(un && !closed ? { background: "rgba(216,108,100,.07)", borderColor: "rgba(216,108,100,.35)" } : {}),
                      ...(ng && !ex ? { background: "rgba(216,108,100,.07)", borderColor: "rgba(216,108,100,.35)" } : {}),
                      ...(ask && !ex ? { background: "rgba(201,162,74,.08)", borderColor: "rgba(201,162,74,.4)" } : {}),
                      ...(e ? { outline: "2px solid var(--blue)", outlineOffset: -2 } : {}),
                      ...(conflict ? { outline: "2px solid var(--bad)", outlineOffset: -2 } : {}),
                    };
                    return (
                      <button key={ymd} type="button"
                        className={["nox-cald", ymd === focusDay ? "sel" : ""].filter(Boolean).join(" ")}
                        style={shut(ymd) ? { ...style, opacity: 0.45, cursor: "not-allowed" } : style} disabled={shut(ymd)} onClick={() => clickDay(ymd)}
                        title={shut(ymd) ? "過ぎた日" : closed ? "定休日" : un ? `出勤不可${unavail.get(ymd) ? `（${unavail.get(ymd)}）` : ""}` : ng ? "基本の働き方で不可の曜日" : ask ? "基本の働き方で相談の曜日" : undefined}
                        data-day-avail={ng ? "ng" : ask ? "ask" : undefined}>
                        <span className="nox-cald-n num">{Number(ymd.slice(8))}</span>
                        {closed && <span style={{ fontSize: 8.5, color: "var(--sub)" }}>休</span>}
                        {!ex && atCell && <span className="num" style={{ fontSize: 8.5, color: "var(--sub)" }} data-day-avail-time="1">{atCell}</span>}{/* ★M-91 */}
                        {!closed && ex && (
                          <span className="num" style={{ fontSize: 8.5, color: e?.src === "edit" ? "var(--gold2)" : "var(--ok)" }}>
                            {hmLabelOf(ex.start_hm)}〜{fmtNext(ex.end_hm)}
                          </span>
                        )}
                        {!closed && !ex && w && (
                          <span className="num" style={{ fontSize: 8.5, color: (w.kind ?? "work") === "off" ? "var(--bad)" : "var(--blue)" }}>希 {wishLabel(w)}</span>
                        )}
                        {!closed && un && !ex && <span style={{ fontSize: 8.5, color: "var(--bad)" }}>不可</span>}
                        {ng && !ex && <span style={{ fontSize: 8.5, color: "var(--bad)" }} data-day-avail-mark="ng">不可{(() => { const g = gapLabelOf(ymd); return g && g !== "OK" ? `・${g}` : ""; })()}</span>}{/* ★便 A M-65 (b): 不可＋不足数 */}
                        {ask && !ex && <span style={{ fontSize: 8.5, color: "var(--gold2)" }} data-day-avail-mark="ask">相談</span>}
                        {ng && ex && <span style={{ fontSize: 7.5, color: "var(--sub)" }} data-day-avail-mark="ng-has">不可の曜日</span>}{/* 登録済みは緑のまま小さく */}
                        {!closed && !(ng && !ex) && (() => { const g = gapLabelOf(ymd); return g ? <span className="num" style={{ fontSize: 8.5, color: g === "OK" ? "var(--ok)" : "var(--bad)" }}>{g}</span> : null; })()}
                      </button>
                    );
                  })}
                </div>
                <p style={{ fontSize: 10, color: "var(--v2-muted)", margin: "6px 0 0", lineHeight: 1.7 }}>
                  <span style={{ color: "var(--blue)" }}>■ 今回選択</span>・
                  <span style={{ color: "var(--ok)" }}>● 登録済み（クリックで時刻編集）</span>・
                  <span style={{ color: "var(--blue)" }}>● 出勤希望（選択で希望時間から）</span>・
                  <span style={{ color: "var(--bad)" }}>● 出勤不可（「それでも登録」で理由必須）</span>・
                  <span style={{ color: "var(--bad)" }}>● 休み希望（「それでも登録」で理由必須）</span>・
                  <span style={{ color: "var(--bad)" }}>● 不可（基本の働き方の曜日）</span>・<span style={{ color: "var(--gold2)" }}>● 相談（基本の働き方）</span>・
                  ■ 定休日（操作不可）・<span style={{ color: "var(--bad)" }}>枠=時間競合（残っていると保存できません）</span>
                </p>

                {/* 日詳細バー（v6 detailbar）＋不可 override／不可の登録・解除 */}
                {focusDay && (
                  <div className="nox-inset" style={{ padding: "9px 12px", marginTop: 8 }}>
                    <div style={{ display: "flex", gap: 14, flexWrap: "wrap", fontSize: 11.5, alignItems: "center" }}>
                      <b className="num">{focusDay}（{DOW[dowOf(focusDay)]}）</b>
                      <span>希望: <b className="num">{focusWish ? wishLabel(focusWish) : "—"}</b></span>
                      <span>登録済み: <b className="num">{focusEx ? `${hmLabelOf(focusEx.start_hm)}〜${fmtNext(focusEx.end_hm)}` : "—"}</b></span>
                      {isClosed(focusDay) && <span style={{ color: "var(--sub)", fontWeight: 700 }}>定休日（操作不可）</span>}
                      {focusUnavail && (
                        <span style={{ color: "var(--bad)", fontWeight: 700 }}>
                          出勤不可{unavail.get(focusDay) ? `（${unavail.get(focusDay)}）` : ""}
                        </span>
                      )}
                      {/* ★不可の登録/解除（モック不在＝申告済みの最小 UI・owner/manager） */}
                      {!isClosed(focusDay) && !focusUnavail && !focusEx && (
                        <span className="nox-actions" style={{ width: "100%" }}>{/* ★便 A M-66: 右端ではなく中央（教訓133） */}<button style={btnLight} onClick={() => setUnavailTarget(focusDay)} data-cast-unavailable-open={focusDay}>出勤不可にする</button></span>
                      )}
                      {focusUnavail && (
                        <span className="nox-actions" style={{ width: "100%" }}><button style={btnLight} onClick={() => void removeUnavailable(focusDay)}>不可を解除</button></span>
                      )}
                    </div>
                    {/* 不可日の「それでも登録」＝理由必須→override_reason（裁定112-F） */}
                    {focusUnavail && !sel[focusDay] && !focusEx && !isClosed(focusDay) && (
                      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginTop: 8,
                        border: "1px solid rgba(216,108,100,.3)", borderRadius: 7, padding: 8 }}>
                        <span style={{ fontSize: 10.5, color: "var(--bad)" }}>
                          この日は「出勤不可」です。登録する場合は理由を残してください。
                        </span>
                        <input value={ovReason} onChange={(e) => setOvReason(e.target.value)}
                          placeholder="理由（本人了承済み 等・必須）" style={{ ...input, width: 220 }} />
                        <button style={{ ...btnLight, opacity: ovReason.trim() ? 1 : 0.45 }} disabled={!ovReason.trim()}
                          onClick={() => {
                            setSel((p) => ({ ...p, [focusDay]: entryFor(focusDay, ovReason.trim()) }));
                            setOvReason("");
                          }}>それでも登録</button>
                      </div>
                    )}
                    {/* ★食い違い 199（12/8 夜の決め）: 休みの希望の日の「それでも登録」＝理由必須→override_reason（0296 が休みの希望の日にも残す）。出勤不可の日は上の塊だけ */}
                    {focusOffWish && !focusUnavail && !sel[focusDay] && !focusEx && !isClosed(focusDay) && (
                      <div data-offwish-override={focusDay} style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginTop: 8,
                        border: "1px solid rgba(216,108,100,.3)", borderRadius: 7, padding: 8 }}>
                        <span style={{ fontSize: 10.5, color: "var(--bad)" }}>
                          この日は「休み希望」です。登録する場合は理由を残してください。
                        </span>
                        <input value={ovReason} onChange={(e) => setOvReason(e.target.value)} aria-label="休み希望の日に登録する理由"
                          placeholder="理由（本人了承済み 等・必須）" style={{ ...input, width: 220 }} />
                        <button style={{ ...btnLight, opacity: ovReason.trim() ? 1 : 0.45 }} disabled={!ovReason.trim()} data-offwish-override-go="1"
                          onClick={() => {
                            setSel((p) => ({ ...p, [focusDay]: entryFor(focusDay, ovReason.trim()) }));
                            setOvReason("");
                          }}>それでも登録</button>
                      </div>
                    )}
                  </div>
                )}

                {/* 3. 時間設定（選択日一覧＝日別＋一括適用） */}
                {selCount === 0 ? (
                  <p style={{ fontSize: 12, color: "var(--sub)", border: "1px dashed var(--line2)", borderRadius: 8,
                    padding: "16px 12px", textAlign: "center", marginTop: 10 }}>
                    出勤可能な日付を選ぶと、ここに勤務時間が表示されます。
                  </p>
                ) : (
                  <div style={{ marginTop: 10 }}>
                    <div className="nox-inset" style={{ display: "flex", gap: 8, alignItems: "end", flexWrap: "wrap", padding: 9 }}>
                      <div style={{ flex: 1, minWidth: 160 }}>
                        <b style={{ fontSize: 12 }}>3. 選択した日すべてに時間を設定</b>
                        <div style={{ fontSize: 10, color: "var(--v2-muted)" }}>必要な日だけ下で個別変更できます</div>
                      </div>
                      <label style={{ fontSize: 11 }}>開始<br />
                        <TimeInput value={bulkStart} onChange={setBulkStart} maxHour={23} ariaLabel="開始（一括）" style={{ ...input, width: SHIFT_TIME_W }} /></label>
                      <label style={{ fontSize: 11 }}>終了<br />
                        <TimeInput value={bulkEnd} onChange={setBulkEnd} ariaLabel="終了（一括）" style={{ ...input, width: SHIFT_TIME_W }} /></label>{/* ★便 M-11 ②: 入力は 26:00 も受け、表示は翌02:00（欄の中＝TimeInput）。★2026-11-20 午後（相談役 ⑤）: 右の「= 翌02:00」の補足は外した（欄の中の表示と二重になる） */}
                      <button style={btnLight} onClick={applyAll}>全日に適用</button>
                    </div>
                    <div style={{ display: "grid", gap: 5, marginTop: 7 }}>
                      {Object.entries(sel).sort(([a], [b]) => (a < b ? -1 : 1)).map(([d, e]) => (
                        <div key={d} style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap",
                          border: "1px solid var(--line)", borderRadius: 8, padding: "6px 9px", fontSize: 12 }}>
                          <b className="num" style={{ width: 96 }}>{Number(mm)}/{Number(d.slice(8))}（{DOW[dowOf(d)]}）</b>
                          <TimeInput value={e.start} onChange={(v) => setDayTime(d, "start", v)} maxHour={23} ariaLabel={`${d} 開始`} style={{ ...input, width: SHIFT_TIME_W }} />
                          <span style={{ color: "var(--sub)" }}>〜</span>
                          <TimeInput value={e.end} onChange={(v) => setDayTime(d, "end", v)} ariaLabel={`${d} 終了`} style={{ ...input, width: SHIFT_TIME_W }} />{/* ★相談役 ⑤: 「翌01:00」が欄からはみ出して右の「= 翌01:00 まで」と重なっていた＝欄を広げ、右の補足は外す（欄の中に翌の表示がある） */}
                          {e.src === "wish" && <span style={{ fontSize: 10, color: "var(--blue)", fontWeight: 700 }}>希望から</span>}
                          {e.src === "edit" && <span style={{ fontSize: 10, color: "var(--gold2)", fontWeight: 700 }}>登録済みの編集</span>}
                          {e.override && <span style={{ fontSize: 10, color: "var(--bad)", fontWeight: 700 }}>不可を押切（{e.override}）</span>}
                          <button type="button" aria-label={`${d} を外す`} style={{ ...btnLight, marginLeft: "auto", padding: "1px 8px" }}
                            onClick={() => setSel((p) => { const n = { ...p }; delete n[d]; return n; })}>×</button>
                        </div>
                      ))}
                    </div>
                    <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", marginTop: 8 }}>
                      <span style={{ fontSize: 14, fontWeight: 700, color: "var(--ink)" }}>入れる状態</span>
                      <SegSelect value={fStatus} onChange={(v) => setFStatus(v)}
                        options={(SHOW_PROPOSE || fStatus === "proposed" ? [["planned", "下書き"], ["proposed", "採用・確認待ち（キャスト確認）"], ["confirmed", "確定"]] as const : [["planned", "下書き"], ["confirmed", "確定"]] as const) as unknown as readonly (readonly [typeof fStatus, string])[]} />{/* ★裁定345: 4 段の語 */}
                      <span style={{ flex: "1 1 100%", fontSize: 14, fontWeight: 600, color: "var(--ink)", lineHeight: 1.6 }} data-add-status-note={fStatus}>
                        {ADD_STATUS_NOTE[fStatus] ?? ""}登録済みの日は、今の状態のまま時刻だけ変わります（確定の日は、本人に知らせが行きます）。{/* ★便 M-11 */}
                      </span>
                    </div>
                  </div>
                )}

                {conflicts.length > 0 && (
                  <p style={{ fontSize: 11.5, color: "var(--bad)", fontWeight: 700, margin: "8px 0 0" }}>
                    時間競合（同日に登録済み）が残っています: {conflicts.join(", ")} ＝解消するまで保存できません
                  </p>
                )}
                {msg && <Toast msg={msg} style={{ margin: "8px 0 0" }} />}
                {toast.length > 0 && (
                  <div className="nox-inset" style={{ padding: "8px 12px", marginTop: 6 }}>
                    {toast.map((s, i) => <p key={i} style={{ fontSize: 11, color: "var(--gold2)", margin: "2px 0" }}>{s}</p>)}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>
      {/* フッター（裁定112-H: 0件時 disabled・「保存して次のキャスト」は成功後に選択のみリセット） */}
      <div className="nox-bulkadd-foot nox-formmodal-foot" style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 9, padding: "12px 16px", borderTop: "1px solid var(--line)" }} data-bulk-add-foot="1">{/* ★便 D M-97: 脚（保存ボタン）は PC 幅でも固定＝M-81 の共通クラス（sticky bottom） */}{/* ★便 A M-65 (c)・教訓133: 下段のボタンは中央寄せ */}
        <small style={{ color: "var(--sub)" }} className="num">{selCast?.name ?? "—"} ／ {selCount}日分</small>
        {Object.values(sel).some((e) => e.src !== "edit") && ADD_STATUS_FOOT[fStatus] && <span style={{ fontSize: 14, fontWeight: 700, color: "var(--ink)" }} data-add-status-foot={fStatus}>{fStatus === "planned" && Object.values(sel).some((e) => e.src === "edit" && e.origStatus === "confirmed") ? ADD_STATUS_FOOT_MIX : ADD_STATUS_FOOT[fStatus]}</span>}{/* ★相談役 12/23 朝の 3: 選びは送った先にあるので、保存のボタンの上にも出す */}
        {pastWishDays.length > 0 && <small data-past-wish-skip={pastWishDays.length} style={{ color: "var(--warn, #e0b341)", fontWeight: 700 }}>{pastWishSkipJa(pastWishDays.length)}</small>}{/* ★r3 195（12/9 夜）: 回さない件数の 1 行 */}
        <span className="nox-bulkadd-btns nox-actions" style={{ display: "inline-flex", gap: 9 }}>
          <button style={t.btnCancel44} className="nox-bulkadd-cancel" onClick={onClose}>キャンセル</button>
          <button style={{ ...btnLight, opacity: selCount === 0 || conflicts.length > 0 || busy || hmBad ? 0.45 : 1 }}
            disabled={selCount === 0 || conflicts.length > 0 || busy || hmBad}
            onClick={() => void save(true)}>保存して次のキャスト</button>
          <button style={{ ...btnDark, opacity: selCount === 0 || conflicts.length > 0 || busy || hmBad ? 0.45 : 1 }}
            disabled={selCount === 0 || conflicts.length > 0 || busy || hmBad}
            onClick={() => void save(false)}>{busy ? "保存中…" : `${selCount}日分を保存して閉じる`}</button>
        </span>
      </div>
    </Modal>
  );
}
