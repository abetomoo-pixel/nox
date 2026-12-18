"use client";

// 予約タブ（F3a-3 §5・canonical の register 予約タブをデコード抽出した文言/構成に確定要件差分を反映）。
//   差分: (a) 客指定=既存客 select＋フリー入力トグル併存（customers 連動） (b) status 4値（no_show 追加）
//   (c) 卓は押さえない=卓希望は備考・卓は来店時に確定 (d)「来店済」= reservation_to_check（伝票を開く）。
// 一覧は RLS（owner=org 全店/manager=自店/staff=can_crm/cast=自分指名のみ）・書込は RPC が二重に守る。
// F3b-B 席予約（mig0029）: (e) 登録=「席を確保する」トグル（ON=卓+滞在時間・OFF=従来の卓なし予約）
//   (f) 卓選択時は当日既存枠を表示（被り回避を促す・登録時は RPC 事前検証+EXCLUDE の二重防御）
//   (g) 一覧=席予約は卓名+時間枠を表示（卓なし予約と混在・reserved_at 昇順は不変）
//   (h) 来店=予約卓を既定選択（使用中卓は候補除外=予約卓が埋まっていれば自然に別卓選択・実来店が勝つ）
//   (i) 編集（新設・booked のみ）=卓/時間変更・トグル OFF=卓クリア（全フィールド明示送信=規約7）。
// B-5 スライスA（mig0032）: (j) 定休日=UI 一次ブロック（保存ボタン無効+明示・二層目は RPC 'closed day'）
//   (k) 営業時間外=黄色警告のみで送信可（RPC は通す=非対称・段25-9）・未設定の曜日は判定なし（後方互換）。
//   判定は lib/nox/business-hours.ts（DB helper と同じ cutoff 変換・深夜帯=前営業日）。
//   編集は予約の店が register の店と一致する場合のみ UI 判定（不一致=owner の他店予約は RPC 二層目が守る）。
import TimeInput from "@/components/ui/time-input"; // ★便 M5b M-51: 時刻欄の共通部品（時計アイコン・時と分を選ぶ・翌の表示）
import DatePicker from "@/components/ui/date-picker"; // ★M-82（裁定452・教訓133）: 日付は共通のピッカー
import { UnitBox } from "@/components/ui/unit-input"; // ★便 M5b M-50
import { useCallback, useEffect, useRef, useState } from "react";
import SegSelect from "@/components/ui/seg-select";
import { createClient } from "@/lib/supabase/client";
import * as t from "@/lib/nox/ui/theme";
import { SegmentTabs } from "@/components/ui/responsive-kit"; // ★裁定378（GV-B W-8）
import CastPicker, { type PickerBadge } from "@/components/nox/cast-picker";
import { useNarrow } from "@/components/ui/bottom-sheet"; // ★便 SH-UI-c2 C2-20 ①: 1,024px の出し分け
import { bizDateOf } from "@/lib/nox/biz-date"; // ★便 M2 M-18: 予約の日付が今日（営業日）か
import { castBadgesOf } from "@/lib/nox/register/reservation-badges"; // ★便 SH-UI-c2 C2-20 ③
import { businessHoursStatus, fmtHoursLabel, shiftDateDow, type BusinessHourRow } from "@/lib/nox/business-hours";
import Picker from "@/components/nox/picker";
import SeatKindTag from "@/components/nox/seat-kind-tag"; // ★v2（Agoora 12/1 19:26）: 来店の卓のボタンにも席種の札
import { isVipSeatOf } from "@/lib/nox/register/seat-tabs"; // ★v2: VIP の席だけ上の縁に金の線

import Toast from "@/components/ui/toast"; // ★裁定281（便 U）: メッセージ表示の共通部品
import { errJa } from "@/lib/nox/errors"; // ★裁定467（M-126）: 利用者向けの文言は辞書 1 本
import { mig0201dOn } from "@/lib/nox/rules-0175/flag"; // ★裁定500-3（2026-11-14）: 予約から来店でも定休日の問い（開卓と同じ）
import { migResvCharge322On } from "@/lib/nox/rules-0175/flag"; // ★322 の 2（Agoora 11/29）: 来店の窓に、付く区分の案内
import { reservationCategoryGuideOf, type OpenCategory } from "@/lib/nox/register/first-visit"; // ★322 の 2: レジの画面が初めに選ぶ式（defaultOpenCategoryOf）と同じ答え
import HelpQ from "@/components/nox/help/help-q"; // ★字の便 2（予約）
import { specialOpenStepOf, DOW_JA, SPECIAL_OPEN_ASK, SPECIAL_OPEN_DOW_ASK, SPECIAL_CLOSED_NOTE } from "@/lib/nox/business-hours-special";
type Seat = { id: string; name: string; kind: string | null; store_id: string };
type Cast = { id: string; name: string };
// E8-1 ⑥: tel＝予約行の電話表示（customers.tel の select 追加のみ・フリー客は列なし＝非表示）
type Customer = { id: string; name: string; tel: string | null };
type Reservation = {
  id: string; store_id: string; customer_id: string | null; cast_id: string | null;
  guest_name: string | null; reserved_at: string; party_size: number | null;
  nom_type: string | null; status: string; memo: string | null; check_id: string | null;
  seat_id: string | null; stay: string | null;
};

const NOM_LABEL: Record<string, string> = { hon: "本指名", jonai: "場内", dohan: "同伴", free: "フリー" };
const STATUS_LABEL: Record<string, string> = { booked: "予約", visited: "来店済", no_show: "不来店", cancelled: "取消", pending: "承認待ち", rejected: "却下" }; // ★0160（裁定326-4・便 M3-3）: cast の申請 2 値
const STATUS_COLOR: Record<string, string> = { booked: "var(--gold)", visited: "var(--ok)", no_show: "var(--sub)", cancelled: "var(--sub)", pending: "var(--champ)", rejected: "var(--sub)" };
const STAY_OPTIONS: Array<[number, string]> = [[60, "1時間"], [90, "1時間30分"], [120, "2時間"], [180, "3時間"]];

// tstzrange 文字列（PostgREST 返却・例 ["2026-07-14 09:00:00+00","2026-07-14 11:00:00+00")）のパース。
// ★オフセットが分なし（+00）だと V8 の Date が Invalid になるため +00:00 へ正規化（実機で発見）。
function parseStay(stay: string | null): { from: Date; to: Date } | null {
  if (!stay) return null;
  const m = stay.match(/^[\[(]"?([^",]+)"?\s*,\s*"?([^")\]]+)"?[)\]]$/);
  if (!m) return null;
  const norm = (s: string) => s.replace(" ", "T").replace(/([+-]\d{2})$/, "$1:00");
  const from = new Date(norm(m[1]));
  const to = new Date(norm(m[2]));
  return Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) ? null : { from, to };
}
const fmtHm = (d: Date) =>
  d.toLocaleTimeString("ja-JP", { timeZone: "Asia/Tokyo", hour: "2-digit", minute: "2-digit", hour12: false });
const fmtStayRange = (stay: string | null): string => {
  const p = parseStay(stay);
  return p ? `${fmtHm(p.from)}-${fmtHm(p.to)}` : "";
};
const stayMinutesOf = (stay: string | null): number | null => {
  const p = parseStay(stay);
  return p ? Math.round((p.to.getTime() - p.from.getTime()) / 60_000) : null;
};
// RPC エラーの日本語化（席予約系）
function rpcErrJa(msg: string | undefined): string {
  if (!msg) return "不明なエラー";
  if (msg.includes("seat time conflict")) return "その卓・時間帯には既に予約があります（枠重複）";
  if (msg.includes("seat occupied")) return "その卓は使用中です（別の卓を選んでください）";
  if (msg.includes("bad stay")) return "滞在時間の指定が不正です";
  if (msg.includes("bad seat")) return "その卓は使用できません";
  if (msg.includes("invalid store")) return "卓の店舗が一致しません";
  if (msg.includes("not editable")) return "この予約は変更できません（確定済み）";
  if (msg.includes("closed day")) return "選択された日は定休日です";
  if (msg.includes("invalid customer")) return "この店のお客様ではありません"; // ★325（12/8）: 前は英字のまま
  // ★0160（裁定326-4／追補1-1・便 M3-3）: 申請の決裁（reservation_decide）
  if (msg.includes("not pending")) return "この申請はすでに決裁済みです";
  if (msg.includes("bad decision")) return "決裁の種別が正しくありません";
  if (msg.includes("bad reason")) return "理由は 200 字以内で入力してください";
  if (msg.includes("anonymized")) return "匿名化済みの顧客には、予約の登録と、呼び名・メモの変更はできません（日時・卓・人数の変更と取消はできます）"; // ★0253: reservation_create／reservation_update の 'anonymized'
  if (msg.includes("billing locked")) return "ご契約の状態により、この操作は現在できません";
  if (msg.includes("forbidden")) return "権限がありません（承認・却下は管理者・店長・顧客権限のあるスタッフ）";
  return msg;
}

const card: React.CSSProperties = t.card;
const input: React.CSSProperties = { ...t.input, width: "auto", padding: "8px 10px", fontSize: 14 };
const btnDark: React.CSSProperties = { ...t.btnGold, ...t.btnSm };
const btnLight: React.CSSProperties = { ...t.btnGhost, ...t.btnSm };
const secTitle: React.CSSProperties = t.cardTitle;
const pill = (status: string): React.CSSProperties => ({
  fontSize: 14, fontWeight: 800, borderRadius: 999, padding: "2px 9px",
  color: STATUS_COLOR[status] ?? "var(--sub)", background: "var(--card2)", border: "1px solid var(--line2)",
  whiteSpace: "nowrap",
});

// E8-1 ⑥: 指名種別＝4ボタンセグメント（select 置換・''=未指定は先頭ボタン）。値と送る引数は不変。
function NomSeg({ value, onChange, emptyLabel }: { value: string; onChange: (v: string) => void; emptyLabel: string }) {
  const opts: Array<[string, string]> = [["", emptyLabel], ["hon", "本指名"], ["jonai", "場内"], ["dohan", "同伴"], ["free", "フリー"]];
  return (
    <span className="nox-seg" style={{ display: "inline-flex", flexWrap: "wrap" }}>
      {opts.map(([v, l]) => (
        <button key={v || "none"} type="button" className={value === v ? "on" : ""}
          style={{ fontWeight: 700, fontSize: 14, padding: "6px 10px" }}
          onClick={() => onChange(v)}>
          {l}
        </button>
      ))}
    </span>
  );
}

/** ★門 16（325）: 予約の「本日」と 7 日のバーは営業日（締めの時刻の前は前の日）。新しい予約の日付の既定（fDate）は暦のまま（calLocal）＝深夜に過去の日時を作らない */
function todayLocal(cut = "06:00"): string {
  return bizDateOf(new Date().toISOString(), cut);
}
function calLocal(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function fmtWhen(iso: string): string {
  const d = new Date(iso);
  return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

export default function ReservationPanel({
  storeId, seats, casts, photoUrls, todayIds, prefillSeatId, onPrefillConsumed, isManagerUp = false, spDows = [], onSpecialOpened,
}: {
  storeId: string; seats: Seat[]; casts: Cast[];
  /** E8-1 ⑥/⑤: CastPicker 用（register-board から受け渡し・無くても頭文字で動く） */
  photoUrls?: Map<string, string>;
  todayIds?: Set<string>;
  /** E8-1 ⑥: 卓起点予約（開卓モーダル→「予約を入れる」）のプリフィル */
  prefillSeatId?: string | null;
  onPrefillConsumed?: () => void;
  /** ★裁定500-3: 定休日の問い（店長以上＝臨時営業にするか→料金の曜日／それ以外＝案内の文）。spDows＝料金の曜日の候補（register-board と同じ） */
  isManagerUp?: boolean; spDows?: number[]; onSpecialOpened?: (dow: number) => void;
}) {
  const supabase = createClient();
  const [rows, setRows] = useState<Reservation[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [openSeats, setOpenSeats] = useState<Record<string, string>>({}); // seat_id → open check_id
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // E8-1 ⑥: 日付スコープ（7日バー・null=全件）＋検索＋状態絞り込み（旧「取消も表示」チェックを置換）
  const [selDate, setSelDate] = useState<string | null>(todayLocal());
  const [q, setQ] = useState("");
  const [statusFilter, setStatusFilter] = useState(""); // ''=取消以外すべて
  // B-5: 営業時間マスタ（register の店）＋cutoff（store settings・既定 06:00）
  const [bhRows, setBhRows] = useState<BusinessHourRow[]>([]);
  // ★78（12/8）: 臨時営業・臨時休業（store_special_days）＝曜日の設定より先に見る（reservation_is_closed_day と同じ順）
  const [spDays, setSpDays] = useState<{ day: string; kind: string; open_hm: string | null; close_hm: string | null }[]>([]);
  // ★便 SH-UI-c2 C2-20 ③: 担当のバッジ＝「打刻」をやめ、その日の予定（出勤予定 HH:MM／休み／着卓中（A3））＝shifts（確定）・attendance（off／absent）・open 伝票の名簿（純関数 castBadgesOf）
  const [castBadges, setCastBadges] = useState<Map<string, PickerBadge>>(new Map());
  const wide = !useNarrow(1024); // ★便 SH-UI-c2 C2-20 ①
  const [cutoffHm, setCutoffHm] = useState("06:00");

  // 新規予約フォーム
  const [fDate, setFDate] = useState(calLocal());
  const [fTime, setFTime] = useState("20:00");
  const [useCustomer, setUseCustomer] = useState(false); // 既存客 select / フリー入力 のトグル
  const [fCustomer, setFCustomer] = useState("");
  const [fGuest, setFGuest] = useState("");
  const [fPeople, setFPeople] = useState(2);
  const [fCast, setFCast] = useState("");
  const [fNom, setFNom] = useState("");   // ''=未指定（null）
  const [fMemo, setFMemo] = useState("");
  // F3b-B 席予約（登録フォーム）: トグル OFF=従来の卓なし予約（seat/stay は null 送信）
  const [fSeatOn, setFSeatOn] = useState(false);
  const [fSeat, setFSeat] = useState("");
  const [fStay, setFStay] = useState(120); // 既定 2時間

  // 来店処理（行ごとの展開）
  const [visitId, setVisitId] = useState<string | null>(null);
  const [vSeat, setVSeat] = useState("");
  const [vNom, setVNom] = useState("");   // ★裁定378（GV-B W-8）: 来店時の指名種別＝4 分割（hon／jonai／dohan／free・「予約どおり」は廃止＝予約の nom_type を初期値に）
  const [vCast, setVCast] = useState(""); // ★裁定378: 来店時のキャスト（予約の担当が初期値・同伴は相手・フリーは非表示）
  // ★322 の 2（Agoora 2026-11-29）: 来店の窓の案内＝予約から開く伝票にサーバ（reservation_to_check）が付ける区分の名前。窓を開いたときに、レジの画面と同じ道（register_open_categories）で予約の店の区分を 1 回読む。
  //   区分の無い店・初回料金の区分しか無い店・読めなかったとき（権限なし・通信）は出さない＝来店の操作は止めない。旗 false の間は読まない・出さない（今のまま）
  const [vCatGuide, setVCatGuide] = useState<{ rid: string; label: string | null } | null>(null);
  const vCatSeq = useRef(0);
  async function loadVisitCatGuide(r: Reservation | null) {
    const seq = ++vCatSeq.current; // 後から開いた窓の読みだけを使う（前の窓の遅い返りを捨てる）
    setVCatGuide(null);
    if (!r || !migResvCharge322On()) return;
    try {
      const { data, error } = await supabase.rpc("register_open_categories", { p_store_id: r.store_id });
      if (error || seq !== vCatSeq.current) return;
      setVCatGuide({ rid: r.id, label: reservationCategoryGuideOf((data ?? []) as OpenCategory[]) });
    } catch { /* 読めなかったら案内を出さないだけ（来店の操作は止めない） */ }
  }

  // 予約編集（F3b-B 新設・booked のみ・行ごとの展開）
  const [editId, setEditId] = useState<string | null>(null);
  const [eDate, setEDate] = useState("");
  const [eTime, setETime] = useState("");
  const [eUseCustomer, setEUseCustomer] = useState(false);
  const [eCustomer, setECustomer] = useState("");
  const [eGuest, setEGuest] = useState("");
  const [ePeople, setEPeople] = useState(0);
  const [eCast, setECast] = useState("");
  const [eNom, setENom] = useState("");
  const [eMemo, setEMemo] = useState("");
  const [eSeatOn, setESeatOn] = useState(false);
  const [eSeat, setESeat] = useState("");
  const [eStay, setEStay] = useState(120);

  const load = useCallback(async () => {
    const { data: rs } = await supabase
      .from("reservations")
      .select("id, store_id, customer_id, cast_id, guest_name, reserved_at, party_size, nom_type, status, memo, check_id, seat_id, stay")
      .eq("store_id", storeId) // ★325（12/8）: 今の店の予約だけ（店長・スタッフは RLS で自店だけ・2 店以上のオーナーに全店分が並んでいた）
      .order("reserved_at", { ascending: true });
    setRows((rs ?? []) as Reservation[]);
    const { data: cs } = await supabase
      .from("customers").select("id, name, tel").eq("store_id", storeId).eq("is_active", true).order("name"); // ★325（12/8）: 選べるお客様も今の店だけ（よその店のお客様は 'invalid customer' で断られる）
    setCustomers((cs ?? []) as Customer[]);
    const { data: oc } = await supabase.from("checks").select("id, seat_id").eq("status", "open");
    const m: Record<string, string> = {};
    for (const r of oc ?? []) m[r.seat_id as string] = r.id as string;
    setOpenSeats(m);
    // B-5: 営業時間（行なし=未設定・判定なし）と cutoff（biz_cutoff_hm 既定 06:00）
    const { data: bh } = await supabase.from("store_business_hours")
      .select("dow, is_closed, open_hm, close_hm").eq("store_id", storeId);
    setBhRows((bh ?? []) as BusinessHourRow[]);
    const { data: sd } = await supabase.from("store_special_days")
      .select("day, kind, open_hm, close_hm").eq("store_id", storeId);
    setSpDays((sd ?? []) as { day: string; kind: string; open_hm: string | null; close_hm: string | null }[]);
    const { data: st } = await supabase.from("stores").select("settings_json").eq("id", storeId).maybeSingle();
    const cut = ((st?.settings_json as Record<string, unknown> | null)?.biz_cutoff_hm as string | undefined) ?? "";
    const cutOk = /^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(cut) ? cut : "06:00";
    setCutoffHm(cutOk);
    setSelDate((x) => (x === todayLocal() ? todayLocal(cutOk) : x)); // ★門 16（325）: 締めの時刻を読んだ後、開いた時の「本日」を店の営業日に合わせる
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { void load(); }, [load]);

  // ★78（12/8）: その時刻の営業日に臨時の日があれば、その曜日の行を差し替えて判定する（臨時休業＝定休・臨時営業＝その日の時刻・時刻の無い臨時営業＝判定なし）
  const hoursAt = (d: Date) => {
    const ymd = bizDateOf(d.toISOString(), cutoffHm);
    const sp = spDays.find((x) => x.day === ymd);
    if (!sp) return businessHoursStatus(d, bhRows, cutoffHm);
    const dow = shiftDateDow(ymd);
    const row: BusinessHourRow | null = sp.kind === "closed" ? { dow, is_closed: true, open_hm: null, close_hm: null }
      : sp.open_hm && sp.close_hm ? { dow, is_closed: false, open_hm: sp.open_hm.slice(0, 5), close_hm: sp.close_hm.slice(0, 5) } : null;
    return businessHoursStatus(d, [...bhRows.filter((r) => r.dow !== dow), ...(row ? [row] : [])], cutoffHm);
  };
  const castName = (id: string | null) => casts.find((c) => c.id === id)?.name ?? null;
  const custName = (id: string | null) => customers.find((c) => c.id === id)?.name ?? null;
  const custTel = (id: string | null) => customers.find((c) => c.id === id)?.tel ?? null;
  const dispName = (r: Reservation) => custName(r.customer_id) ?? r.guest_name ?? "（名前未設定）";
  const seatName = (id: string | null) => seats.find((s) => s.id === id)?.name ?? "卓";
  const overdue = (r: Reservation) => r.status === "booked" && new Date(r.reserved_at).getTime() < Date.now();
  const storeSeats = seats.filter((s) => s.store_id === storeId);

  // E8-1 ⑥: 卓起点予約のプリフィル（開卓モーダル→「予約を入れる」）
  useEffect(() => {
    if (!prefillSeatId) return;
    setFSeatOn(true);
    setFSeat(prefillSeatId);
    setMsg(`卓起点の予約: ${seatName(prefillSeatId)} をプリフィルしました（下の新規予約から登録）`);
    onPrefillConsumed?.();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefillSeatId]);

  // E8-1 ⑥: 日付バー（今日から7日）＋日付スコープ・検索・状態絞り込み
  const jstOf = (iso: string) => bizDateOf(iso, cutoffHm); // ★門 16（325）: 予約を営業日で日に分ける（深夜の予約はその夜の営業日）
  const weekDates = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(`${todayLocal(cutoffHm)}T00:00:00Z`); // ★門 16（325）: 7 日のバーは営業日の今日から
    d.setUTCDate(d.getUTCDate() + i);
    return d.toISOString().slice(0, 10);
  });
  const dowJa = ["日", "月", "火", "水", "木", "金", "土"];
  const visible = rows.filter((r) => {
    if (selDate && jstOf(r.reserved_at) !== selDate) return false;
    // ★326-4（便 M3-3）: 「すべて」は承認済みの予約だけ（cast の申請＝pending／rejected は「承認待ち」「却下」タブ）
    if (statusFilter === "" ? (r.status === "cancelled" || r.status === "pending" || r.status === "rejected") : r.status !== statusFilter) return false;
    if (q.trim() !== "") {
      const needle = q.trim();
      const tel = custTel(r.customer_id) ?? "";
      if (!dispName(r).includes(needle) && !tel.includes(needle)) return false;
    }
    return true;
  });
  // KPI/当日状況のスコープ＝選択日（全件表示中は今日）
  const kpiDate = selDate ?? todayLocal(cutoffHm);
  const kpiRows = rows.filter((r) => jstOf(r.reserved_at) === kpiDate);
  const kpiBooked = kpiRows.filter((r) => r.status === "booked");
  const kpiPeople = kpiBooked.reduce((a, r) => a + (r.party_size ?? 0), 0);
  const kpiVip = kpiBooked.filter((r) => seats.find((s) => s.id === r.seat_id)?.kind === "VIP").length;
  const kpiOverdue = kpiBooked.filter((r) => overdue(r)).length;
  const kpiVisited = kpiRows.filter((r) => r.status === "visited").length;
  // 当日状況: 卓稼働見込み＝現在使用中 ∪ 席予約（booked）の卓。人数キャパの分母は seats.length 代用（E8 裁定）。
  const expectSeats = new Set<string>([
    ...Object.keys(openSeats),
    ...kpiBooked.filter((r) => r.seat_id).map((r) => r.seat_id as string),
  ]);
  const upcoming = kpiBooked
    .filter((r) => new Date(r.reserved_at).getTime() >= Date.now())
    .sort((a, b) => a.reserved_at.localeCompare(b.reserved_at))
    .slice(0, 5);

  // 論点2(b): 選んだ卓の指定日の既存 booked 枠（被り回避を促す表示・自枠は excludeId で除外）。
  // 可視範囲は reservations RLS（owner=org 全店/manager・staff=自店）＝表示も可視分のみ。
  const jstDateOf = (iso: string) => new Date(iso).toLocaleDateString("sv-SE", { timeZone: "Asia/Tokyo" });
  const slotsFor = (seatId: string, date: string, excludeId?: string) =>
    rows.filter((r) =>
      r.seat_id === seatId && r.status === "booked" && r.id !== excludeId && jstDateOf(r.reserved_at) === date);

  async function createReservation() {
    setMsg(null);
    const reservedAt = new Date(`${fDate}T${fTime || "20:00"}:00`);
    if (Number.isNaN(reservedAt.getTime())) { setMsg("日付/時刻が不正です"); return; }
    // B-5: 定休日は送信もしない（ボタン無効の保険・二層目は RPC 'closed day'）
    if (hoursAt(reservedAt).status === "closed") { setMsg("選択された日は定休日です"); return; }
    if (fSeatOn && !fSeat) { setMsg("確保する卓を選択してください"); return; }
    setBusy(true);
    const { error } = await supabase.rpc("reservation_create", {
      p_store_id: storeId,
      p_reserved_at: reservedAt.toISOString(),
      p_customer_id: useCustomer && fCustomer ? fCustomer : null,
      p_cast_id: fCast || null,
      p_guest_name: !useCustomer && fGuest.trim() ? fGuest.trim() : null,
      p_party_size: fPeople > 0 ? fPeople : null,
      p_nom_type: fNom || null,
      p_memo: fMemo.trim() || null,
      p_seat_id: fSeatOn && fSeat ? fSeat : null,
      p_stay_minutes: fSeatOn && fSeat ? fStay : null,
    });
    setBusy(false);
    setMsg(error ? `予約の追加に失敗: ${rpcErrJa(error.message)}` : "予約を追加しました");
    if (!error) { setFGuest(""); setFCustomer(""); setFMemo(""); setFSeatOn(false); setFSeat(""); setFStay(120); }
    await load();
  }

  function openEdit(r: Reservation) {
    const d = new Date(r.reserved_at);
    setEDate(d.toLocaleDateString("sv-SE", { timeZone: "Asia/Tokyo" }));
    setETime(fmtHm(d));
    setEUseCustomer(!!r.customer_id);
    setECustomer(r.customer_id ?? "");
    setEGuest(r.guest_name ?? "");
    setEPeople(r.party_size ?? 0);
    setECast(r.cast_id ?? "");
    setENom(r.nom_type ?? "");
    setEMemo(r.memo ?? "");
    setESeatOn(!!r.seat_id);
    setESeat(r.seat_id ?? "");
    setEStay(stayMinutesOf(r.stay) ?? 120);
    setMsg(null);
    setVisitId(null);
    setEditId(r.id);
  }

  // 規約7: 全フィールド明示送信（seat/stay 含む・トグル OFF=null 明示＝卓なし予約化）
  async function updateReservation(r: Reservation) {
    const reservedAt = new Date(`${eDate}T${eTime || "20:00"}:00`);
    if (Number.isNaN(reservedAt.getTime())) { setMsg("日付/時刻が不正です"); return; }
    // B-5: 定休日は送信もしない（判定は register の店と同店の予約のみ・他店は RPC 二層目が守る）
    if (r.store_id === storeId
        && hoursAt(reservedAt).status === "closed") {
      setMsg("選択された日は定休日です"); return;
    }
    if (eSeatOn && !eSeat) { setMsg("確保する卓を選択してください"); return; }
    setMsg(null); setBusy(true);
    const { error } = await supabase.rpc("reservation_update", {
      p_reservation_id: r.id,
      p_reserved_at: reservedAt.toISOString(),
      p_customer_id: eUseCustomer && eCustomer ? eCustomer : null,
      p_cast_id: eCast || null,
      p_guest_name: !eUseCustomer && eGuest.trim() ? eGuest.trim() : null,
      p_party_size: ePeople > 0 ? ePeople : null,
      p_nom_type: eNom || null,
      p_memo: eMemo.trim() || null,
      p_seat_id: eSeatOn && eSeat ? eSeat : null,
      p_stay_minutes: eSeatOn && eSeat ? eStay : null,
    });
    setBusy(false);
    if (error) { setMsg(`予約の変更に失敗: ${rpcErrJa(error.message)}`); return; }
    setMsg("予約を変更しました");
    setEditId(null);
    await load();
  }

  // ★裁定500-3（2026-11-14）: reservation_to_check も check_open の門（定休日＝needs special open／臨時休業＝closed day）を通る＝開卓のモーダルと同じ問いをこの来店の欄の中で出す
  const [rsvSp, setRsvSp] = useState<{ id: string; closed: boolean; step: "ask" | "dow" } | null>(null);
  async function confirmRsvSpecialOpen(r: Reservation, dow: number) {
    if (busy) return;
    setBusy(true);
    const { error } = await supabase.rpc("register_special_open", { p_store_id: storeId, p_price_dow: dow });
    setBusy(false);
    if (error) { setMsg(errJa(error.message)); return; }
    setRsvSp(null); onSpecialOpened?.(dow);
    await toCheck(r);
  }

  async function toCheck(r: Reservation) {
    if (!vSeat) { setMsg("卓を選択してください"); return; }
    setMsg(null); setBusy(true);
    const { data: checkId, error } = await supabase.rpc("reservation_to_check", {
      p_reservation_id: r.id, p_seat_id: vSeat, p_nom_type: vNom || null,
    });
    if (error && mig0201dOn()) {
      const sp = specialOpenStepOf(error.message, isManagerUp);
      if (sp?.kind === "ask") { setBusy(false); setRsvSp({ id: r.id, closed: sp.closed, step: "ask" }); return; }
      if (sp?.kind === "note") { setBusy(false); setRsvSp(null); setMsg(sp.text); return; }
    }
    if (error) { setBusy(false); setMsg(`来店処理に失敗: ${rpcErrJa(error.message)}`); return; }
    // ★裁定378（GV-B W-8）: 選んだキャストが予約の担当と違う／種別を変えた→開いた伝票の名簿を check_set_nominations で上書き（RPC 不変・1 件）
    // ★裁定511-22（#323・2026-11-26）: 同伴は「フリー＋同伴」で送る＝本指名にするかは店の「同伴の本指名自動付与」（check_set_nominations が stores.dohan_auto_hon を読む）どおり。
    //   前は画面が「本指名＋同伴」で上書きしていた＝選び直したかどうかで指名料と本指名の本数が変わった（予約どおりの来店は reservation_to_check が同じ「フリー＋同伴」で送る）
    if (vCast && vNom && vNom !== "free" && typeof checkId === "string" && (vCast !== r.cast_id || (r.nom_type ?? "free") !== vNom)) {
      const { error: eN } = await supabase.rpc("check_set_nominations", { p_check_id: checkId, p_nominations: [{ cast_id: vCast, weight: 1, nom_kind: vNom === "dohan" ? "free" : vNom, is_dohan: vNom === "dohan", ...(vNom === "dohan" ? { dohan_count: 1 } : {}) }] });
      if (eN) setMsg(`伝票は開きましたが指名の設定に失敗: ${rpcErrJa(eN.message)}`);
    }
    setBusy(false);
    // 指名 cast が退店済み（active casts に不在）なら指名スキップで開店した旨を表示（発見3）
    const skipped = r.cast_id != null && !casts.some((c) => c.id === r.cast_id);
    setMsg(skipped
      ? "伝票を開きました（指名キャストは退店済みのため指名なしで開店しています）"
      : "予約から伝票を開きました（卓席・会計タブで操作できます）");
    setVisitId(null); setVSeat(""); setVNom(""); setVCast("");
    await load();
  }

  async function setStatus(r: Reservation, status: "cancelled" | "no_show") {
    const label = status === "cancelled" ? "取消" : "不来店"; // ★325（12/8）: 英字の（no-show）を外す
    if (!confirm(`${fmtWhen(r.reserved_at)} ${dispName(r)} の予約を${label}にしますか？（元に戻せません）`)) return; // ★325（12/8）: reservation_set_status は予約中からだけ動かす＝戻す道が無い
    setMsg(null); setBusy(true);
    const { error } = await supabase.rpc("reservation_set_status", { p_reservation_id: r.id, p_status: status });
    setBusy(false);
    setMsg(error ? `更新に失敗: ${errJa(error.message)}` : `${label}にしました`);
    await load();
  }

  // ★0160（裁定326-4／追補1-1・便 M3-3）: cast の申請の決裁＝承認→'booked'（通常の予約として一覧へ・担当 cast 付き）／却下→理由必須→'rejected'。
  //   承認者＝このパネルが見える人（owner／manager／staff can_crm＝register/page の showReserve と reservation_decide の判定が同じ）。
  const [decideId, setDecideId] = useState<string | null>(null);
  const [decideReason, setDecideReason] = useState("");
  const pendingCount = rows.filter((r) => r.status === "pending").length;
  async function decide(r: Reservation, decision: "approve" | "reject") {
    const reason = decideReason.trim();
    if (decision === "reject" && reason.length === 0) { setMsg("却下には理由を入力してください"); return; }
    setMsg(null); setBusy(true);
    const { error } = await supabase.rpc("reservation_decide", { p_reservation_id: r.id, p_decision: decision, p_reason: decision === "reject" ? reason : null });
    setBusy(false);
    if (error) { setMsg(`${decision === "approve" ? "承認" : "却下"}に失敗: ${rpcErrJa(error.message)}`); return; }
    setDecideId(null); setDecideReason("");
    setMsg(decision === "approve" ? `${dispName(r)} の申請を承認しました（予約として確定）` : `${dispName(r)} の申請を却下しました`);
    await load();
  }

  // 来店処理の卓候補: 予約と同じ店・空き卓のみ（使用中は seat occupied で拒否される＝UI でも先に絞る）
  const seatOptions = (r: Reservation) => seats.filter((s) => s.store_id === r.store_id && !openSeats[s.id]);
  // ★便 SH-UI-c2 C2-20 ③: フォームの日付（編集中はその予約の日）のシフト・休み・着卓中を読んでバッジに
  const badgeDate = editId ? eDate || fDate : fDate;
  useEffect(() => {
    if (!storeId || !badgeDate) return;
    let alive = true;
    void (async () => {
      // ★便 M2 M-18: 予約の日付が今日（営業日）のときだけ、今の着卓・打刻（待機中・退勤）・遅刻を使う
      const bizToday = bizDateOf(new Date().toISOString(), cutoffHm);
      const isToday = badgeDate === bizToday;
      const [{ data: sh }, { data: at }, { data: nm }, { data: pu }] = await Promise.all([
        supabase.from("shifts").select("cast_id, start_hm").eq("store_id", storeId).eq("date", badgeDate).eq("status", "confirmed"),
        supabase.from("attendance").select("cast_id, status").eq("store_id", storeId).eq("date", badgeDate),
        supabase.from("check_nominations").select("cast_id, ended_at, checks!inner(status, seat_id, store_id)").eq("checks.status", "open").eq("checks.store_id", storeId).is("ended_at", null),
        isToday ? supabase.from("punches").select("cast_id, type, punched_at").gte("punched_at", new Date(Date.now() - 20 * 3600_000).toISOString()).order("punched_at") : Promise.resolve({ data: [] as { cast_id: string; type: string }[] }),
      ]);
      const last = new Map<string, string>(); for (const p of (pu ?? []) as { cast_id: string; type: string }[]) last.set(p.cast_id, p.type);
      const jst = new Date(Date.now() + 9 * 3600_000); const [ch, cm] = (cutoffHm || "06:00").split(":").map(Number);
      let nowMin = jst.getUTCHours() * 60 + jst.getUTCMinutes(); if (nowMin < ch * 60 + cm) nowMin += 1440;
      const today = isToday ? { punchedIn: new Set([...last].filter(([, ty]) => ty === "in").map(([id]) => id)), out: new Set([...last].filter(([, ty]) => ty === "out").map(([id]) => id)), nowMin } : null;
      if (!alive) return;
      const seatNameOf = (id: string | null | undefined) => (id ? seats.find((x) => x.id === id)?.name ?? null : null);
      setCastBadges(castBadgesOf({
        shifts: ((sh ?? []) as { cast_id: string; start_hm: string }[]),
        attendance: ((at ?? []) as { cast_id: string; status: string }[]),
        today,
        seated: ((isToday ? (nm ?? []) : []) as unknown as { cast_id: string; checks: { seat_id: string | null } | { seat_id: string | null }[] | null }[]).map((x) => ({ castId: x.cast_id, seatName: seatNameOf((Array.isArray(x.checks) ? x.checks[0] : x.checks)?.seat_id) })),
      }));
    })();
    return () => { alive = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storeId, badgeDate, rows.length]);

  // B-5: フォーム日時の営業時間判定（date+time のローカル解釈は既存 createReservation と同一）
  const hoursStatusOf = (date: string, time: string) => {
    const d = new Date(`${date}T${time || "20:00"}:00`);
    return Number.isNaN(d.getTime()) ? null : hoursAt(d);
  };
  const fHours = hoursStatusOf(fDate, fTime);
  const fClosedDay = fHours?.status === "closed";
  // 定休日=赤（一次ブロック）／時間外=黄（警告のみ・送信可）／営業時間内・未設定=表示なし
  const hoursNote = (st: ReturnType<typeof hoursStatusOf>) => {
    if (!st) return null;
    if (st.status === "closed") {
      return <span style={{ fontSize: 14, color: "var(--bad)", fontWeight: 700 }}>この日は定休日です（予約できません）</span>;
    }
    if (st.status === "outside" && st.row) {
      return <span style={{ fontSize: 14, color: "var(--gold2)", fontWeight: 700 }}>営業時間外です（営業 {fmtHoursLabel(st.row)}）</span>;
    }
    return null;
  };

  // ★便 SH-UI-c2 C2-20 ①: 予約の編集フォーム（狭い幅＝一覧の行内／1,024px 以上＝右のフォーム）。「やめる」で新規に戻る
  const editBlockOf = (r: Reservation) => (
                <div className="nox-inset" style={{ display: "grid", gap: 8, marginTop: 8, padding: 10 }}>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                    <span style={t.fieldLabel}>日付</span>
                    <DatePicker value={eDate} onChange={setEDate} width={156} ariaLabel="日付" />{/* ★M-82 */}
                    <span style={t.fieldLabel}>時刻</span>
                    <TimeInput value={eTime} onChange={(v) => setETime(v)} maxHour={23} width={112} />
                    <span style={t.fieldLabel}>人数</span>
                    <input type="number" min={0} value={ePeople} onChange={(ev) => setEPeople(Number(ev.target.value))} style={{ ...input, width: 60 }} />
                    {r.store_id === storeId && hoursNote(hoursStatusOf(eDate, eTime))}
                  </div>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                    <span style={t.fieldLabel}>客</span>
                    <label style={{ fontSize: 14, display: "flex", gap: 4, alignItems: "center" }}>
                      <input type="radio" checked={!eUseCustomer} onChange={() => setEUseCustomer(false)} /> フリー入力
                    </label>
                    <label style={{ fontSize: 14, display: "flex", gap: 4, alignItems: "center" }}>
                      <input type="radio" checked={eUseCustomer} onChange={() => setEUseCustomer(true)} /> 既存客から
                    </label>
                    {eUseCustomer ? (
                      <div style={{ flex: "1 1 220px", maxWidth: 320 }}>{/* ★裁定259／259-a（2026-09-17）: 顧客 select→Picker（tel を副表示・未選択は onClear） */}
                        <Picker dense items={customers.map((c) => ({ id: c.id, label: c.name, sublabel: c.tel ?? undefined }))} value={eCustomer || null}
                          onPick={setECustomer} onClear={() => setECustomer("")} placeholder="顧客を検索" />
                      </div>
                    ) : (
                      <input placeholder="名前（空ならフリー）" value={eGuest} onChange={(ev) => setEGuest(ev.target.value)} style={{ ...input, width: 170 }} />
                    )}
                    <span style={t.fieldLabel}>指名種別</span>
                    <NomSeg value={eNom} onChange={setENom} emptyLabel="未指定" />
                    <input placeholder="備考" value={eMemo} onChange={(ev) => setEMemo(ev.target.value)} style={{ ...input, width: 220 }} />
                  </div>
                  {/* E8-1 ⑤/⑥: 担当＝CastPicker（未定＝選択なし・タップで選択/解除） */}
                  <div>
                    <span style={{ ...t.fieldLabel, display: "block", marginBottom: 5 }}>
                      担当（{eCast ? castName(eCast) ?? "" : "未定"}）
                    </span>
                    <CastPicker
                      casts={casts} photoUrls={photoUrls} todayIds={todayIds} badges={castBadges}
                      selectedIds={new Set(eCast ? [eCast] : [])} dense
                      onPick={(id) => setECast((cur) => (cur === id ? "" : id))}
                    />
                  </div>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                    <label style={{ fontSize: 14, display: "flex", gap: 5, alignItems: "center", fontWeight: 700 }}>
                      <input type="checkbox" checked={eSeatOn}
                        onChange={(ev) => { setESeatOn(ev.target.checked); if (!ev.target.checked) setESeat(""); }} />
                      席を確保する
                    </label>
                    {eSeatOn ? (
                      <>
                        <span style={t.fieldLabel}>卓</span>
                        <select value={eSeat} onChange={(ev) => setESeat(ev.target.value)} style={{ ...input, maxWidth: 180 }}>
                          <option value="">卓を選択</option>
                          {storeSeats.filter((s) => s.store_id === r.store_id).map((s) => (
                            <option key={s.id} value={s.id}>{s.name}{s.kind ? `（${s.kind}）` : ""}</option>
                          ))}
                        </select>
                        <span style={t.fieldLabel}>滞在</span>
                        <SegSelect value={String(eStay)} onChange={(v) => setEStay(Number(v))} options={STAY_OPTIONS.map(([v, l]) => [String(v), l] as const)} ariaLabel="滞在時間" />{/* ★M-82 */}
                      </>
                    ) : (
                      r.seat_id && <span><HelpQ spot="rsv.seat_hold" /></span>/* ★字の便 2（予約）: 卓の確保の説明は［？］NX-0463 へ */
                    )}
                  </div>
                  {eSeatOn && eSeat && (
                    <div style={{ fontSize: 14, color: "var(--sub)" }}>
                      {seatName(eSeat)} {eDate} の予約枠:{" "}
                      {slotsFor(eSeat, eDate, r.id).length === 0
                        ? "なし（空き）"
                        : slotsFor(eSeat, eDate, r.id).map((s) => `${fmtStayRange(s.stay)}（${dispName(s)}）`).join("・")}
                      <HelpQ spot="rsv.seat_hold" />
                    </div>
                  )}
                  <div className="nox-actions" style={{ display: "flex", gap: 8 }}>
                    {/* ★裁定244: 補助 左・実行 右（閉じる→保存の順へ入替）・行は中央 */}
                    <button style={btnLight} onClick={() => setEditId(null)}>やめる</button>
                    {(() => {
                      const eClosed = r.store_id === storeId && hoursStatusOf(eDate, eTime)?.status === "closed";
                      return (
                        <button style={{ ...btnDark, opacity: busy || eClosed ? 0.6 : 1 }} disabled={busy || eClosed}
                          onClick={() => void updateReservation(r)}>保存</button>
                      );
                    })()}
                  </div>
                </div>
  );

  const editRow = editId ? rows.find((r) => r.id === editId && r.status === "booked") ?? null : null;
  return (
    <div className={wide ? "nox-rsv-2col" : undefined} style={wide ? undefined : { maxWidth: 720 }} data-rsv-layout={wide ? "2col" : "1col"}>{/* ★便 SH-UI-c2 C2-20 ①: 1,024px 以上＝左 55%（日付タブ・集計・来店見込み・一覧）／右 45%（新規予約フォーム＝sticky） */}
      <div className="nox-rsv-left">
      {/* ── E8-1 ⑥: 日付バー（7日）＋KPI 4枚＋当日の状況 ── */}
      <section className="nox-cardtop" style={card}>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 10 }}>
          <button type="button" className={`nox-cat${selDate === null ? " on" : ""}`} onClick={() => setSelDate(null)}>全件</button>
          {weekDates.map((d) => {
            const dt = new Date(`${d}T00:00:00`);
            return (
              <button key={d} type="button" className={`nox-cat${selDate === d ? " on" : ""}`} onClick={() => setSelDate(d)}>
                {dt.getMonth() + 1}/{dt.getDate()}（{dowJa[dt.getDay()]}）
              </button>
            );
          })}
        </div>
        <div className="nox-repsum">
          <div className="nox-rs"><div className="l">予約（{kpiDate === todayLocal(cutoffHm) ? "本日" : kpiDate.slice(5)}）</div><div className="v num">{kpiBooked.length}件</div></div>
          <div className="nox-rs"><div className="l">予約人数</div><div className="v num">{kpiPeople}名</div></div>
          <div className="nox-rs"><div className="l">VIP希望</div><div className="v num">{kpiVip}件</div></div>
          <div className="nox-rs" style={kpiOverdue > 0 ? undefined : { opacity: 0.75 } /* ★M-139 */} data-rsv-overdue={kpiOverdue}><div className="l">未来店（時刻超過）</div><div className="v num" style={kpiOverdue > 0 ? { color: "var(--bad)" } : undefined}>{kpiOverdue}件</div></div>
        </div>
        {/* 当日の状況（キャパ分母＝seats.length 代用＝E8 裁定 gap#5 の注記どおり） */}
        <div className="nox-inset" style={{ marginTop: 10, padding: 10, fontSize: 14 }}>
          <div style={{ display: "flex", gap: 14, flexWrap: "wrap", alignItems: "center" }}>
            <span>来店見込み <span className="num" style={{ color: "var(--v2-text)", fontWeight: 700 }}>{kpiPeople}</span> 名（卓数 {storeSeats.length}）</span>
            <span>卓稼働見込み <span className="num" style={{ color: "var(--v2-text)", fontWeight: 700 }}>{expectSeats.size}</span> / {storeSeats.length} 卓</span>
            <span style={{ color: "var(--sub)" }}>来店済 {kpiVisited} 件</span>
          </div>
          {upcoming.length > 0 && (
            <p style={{ margin: "6px 0 0", color: "var(--sub)", lineHeight: 1.7 }}>
              次の来店予定: {upcoming.map((r) =>
                `${fmtHm(new Date(r.reserved_at))} ${dispName(r)}${r.party_size ? `（${r.party_size}名）` : ""}`).join("・")}
            </p>
          )}
        </div>
      </section>

      <section className="nox-cardtop" style={card}>
        <h2 style={secTitle}>予約一覧</h2>
        {/* E8-1 ⑥: 検索＋状態絞り込み（旧「取消も表示」チェックを置換・''=取消以外すべて） */}
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginBottom: 8 }}>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="顧客名・電話で検索"
            style={{ ...input, width: 190 }} />
          <SegSelect wrap value={statusFilter} onChange={(v) => setStatusFilter(v)} /* ★見やすさ 2 の直し（相談役 12/18 15:30 の 3）: 7 つは 390 で右が切れた＝折り返す形（900 未満は 2 列） */
            options={[["", "すべて（取消を除く）"], ["pending", pendingCount > 0 ? `承認待ち（${pendingCount}）` : "承認待ち"], ["booked", "予約済み"], ["visited", "来店済"], ["no_show", "不来店"], ["rejected", "却下"], ["cancelled", "取消のみ"]]} />{/* ★326-4: 承認待ち（件数バッジ）・却下 */}
        </div>
        {visible.length === 0 ? (
          <p style={{ ...t.sub, margin: 0 }}>予約はありません。</p>
        ) : (
          visible.map((r) => (
            <div key={r.id} style={{ borderTop: "1px solid var(--line)", padding: "10px 0" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                {/* E8-1 ⑥: 行粒度＝時刻＋来店/同伴ラベル＋顧客＋人数＋電話（既存客のみ）＋席＋状態 */}
                <span style={{ ...t.tag, color: r.nom_type === "dohan" ? "var(--gold2)" : "var(--sub)", borderColor: "var(--line2)" }}>
                  {r.nom_type === "dohan" ? "同伴" : "来店"}
                </span>
                <span style={{ fontWeight: 700, fontSize: 14 }}>
                  {fmtWhen(r.reserved_at)}・{dispName(r)}{r.party_size != null ? `（${r.party_size}名）` : ""}
                </span>
                {custTel(r.customer_id) && (
                  <span className="num" style={{ fontSize: 14, color: "var(--sub)" }}>{custTel(r.customer_id)}</span>
                )}
                {r.seat_id && (
                  <span style={{ ...pill("booked"), color: "var(--champ)" }}>
                    {seatName(r.seat_id)} {fmtStayRange(r.stay)}
                  </span>
                )}
                <span style={pill(r.status)}>{STATUS_LABEL[r.status] ?? r.status}</span>
                <div style={{ display: "flex", gap: 6, marginLeft: "auto" }}>
                  {/* ★326-4（便 M3-3）: 承認待ち＝承認／却下（理由必須は下の inset） */}
                  {r.status === "pending" && (
                    <>
                      <button style={btnDark} disabled={busy} onClick={() => void decide(r, "approve")}>承認</button>
                      <button style={{ ...btnLight, color: "var(--bad)" }} disabled={busy} onClick={() => { setDecideId(decideId === r.id ? null : r.id); setDecideReason(""); }}>却下</button>
                    </>
                  )}
                  {r.status === "booked" && (
                    <button style={{ ...btnDark, minHeight: 48 }} disabled={busy} data-rsv-visit-btn="1"
                      onClick={() => {
                        if (visitId === r.id) { setVisitId(null); setVSeat(""); setVNom(""); setVCast(""); void loadVisitCatGuide(null); return; }
                        setVisitId(r.id); setEditId(null);
                        // 席予約は予約卓を既定選択（使用中なら空＝候補からも除外され自然に別卓選択）
                        setVSeat(r.seat_id && !openSeats[r.seat_id] ? r.seat_id : "");
                        setVNom(r.nom_type ?? "free"); setVCast(r.cast_id ?? ""); // ★裁定378: 予約の種別・担当が初期値
                        void loadVisitCatGuide(r); // ★322 の 2: この予約の店の、付く区分の案内を読む（旗 false は読まない）
                      }}>
                      来店済
                    </button>
                  )}
                  {r.status === "booked" && (
                    <button style={btnLight} disabled={busy}
                      onClick={() => (editId === r.id ? setEditId(null) : openEdit(r))}>編集</button>
                  )}
                  {overdue(r) && (
                    <button style={btnLight} disabled={busy} onClick={() => void setStatus(r, "no_show")} /* ★325（12/8）: 前は英字の no_show */>不来店</button>
                  )}
                  {r.status === "booked" && (
                    <button style={{ ...btnLight, color: "var(--bad)" }} disabled={busy}
                      onClick={() => void setStatus(r, "cancelled")}>取消</button>
                  )}
                </div>
              </div>
              <div style={{ ...t.sub, marginTop: 3 }}>
                担当 {castName(r.cast_id) ?? "未定"}
                {r.nom_type ? `・${NOM_LABEL[r.nom_type]}` : ""}
                {r.status === "pending" && "・キャストからの申請"}
              </div>
              {/* ★326-4（便 M3-3）: 却下は理由必須（RPC は任意＝UI で必須にする） */}
              {decideId === r.id && r.status === "pending" && (
                <div className="nox-inset" style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginTop: 8, padding: 10 }}>
                  <input value={decideReason} onChange={(e) => setDecideReason(e.target.value)} maxLength={200} placeholder="却下の理由（必須・200 字まで）" style={{ ...input, flex: "1 1 220px" }} autoFocus aria-label="却下の理由" />
                  <button style={{ ...btnDark, opacity: busy || decideReason.trim().length === 0 ? 0.6 : 1 }} disabled={busy || decideReason.trim().length === 0} onClick={() => void decide(r, "reject")}>却下する</button>
                  <button style={btnLight} onClick={() => { setDecideId(null); setDecideReason(""); }}>閉じる</button>
                </div>
              )}
              {/* E8-1 ⑥: 申し送り（memo）は独立行で目立たせる（モック resnote） */}
              {r.memo && (
                <div style={{ fontSize: 14, color: "var(--gold2)", marginTop: 3, lineHeight: 1.6 }}>
                  申し送り: {r.memo}
                </div>
              )}
              {/* 来店処理（卓選択 + nom_type 上書き → reservation_to_check・席予約は予約卓を既定選択） */}
              {visitId === r.id && r.status === "booked" && (
                <div className="nox-inset" data-rsv-visit="1" style={{ display: "grid", gap: 10, marginTop: 8, padding: 12 }}>{/* ★裁定378（GV-B W-8）: 卓タイル→指名種別 4 分割（「予約どおり」廃止・予約の担当は初期値）→キャスト選択（同伴は相手・フリーは非表示）→「伝票を開く」主 */}
                  <span style={t.fieldLabel}>卓</span>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(96px, 1fr))", gap: 6 }} data-rsv-seats="1">
                    {seatOptions(r).map((s) => (
                      <button key={s.id} type="button" aria-pressed={vSeat === s.id} onClick={() => setVSeat(s.id)}
                        style={{ ...btnLight, minHeight: 48, justifyContent: "center", gap: 6, ...(isVipSeatOf(s.kind) ? { boxShadow: "inset 0 2px 0 var(--gold)" } : {}), ...(vSeat === s.id ? { background: "var(--gold)", color: "#000", border: "1px solid var(--gold)", fontWeight: 800 } : {}) }}>
                        {/* ★v2（Agoora 12/1 19:26）: 「（席種）」の字 → 床と同じ札（選ばれて金の地の時は字の色に合わせる） */}
                        {s.name}<SeatKindTag kind={s.kind} inherit={vSeat === s.id} />{r.seat_id === s.id ? "・予約卓" : ""}
                      </button>
                    ))}
                  </div>
                  {r.seat_id && openSeats[r.seat_id] && (
                    <span style={{ fontSize: 14, color: "var(--bad)", fontWeight: 700 }}>
                      予約卓（{seatName(r.seat_id)}）は使用中のため別の卓を選択してください
                    </span>
                  )}
                  <span style={t.fieldLabel}>指名種別</span>
                  <SegmentTabs value={(vNom || "free") as "hon" | "jonai" | "dohan" | "free"} onChange={(v) => setVNom(v)} ariaLabel="指名種別"
                    options={[["hon", "本指名"], ["jonai", "場内"], ["dohan", "同伴"], ["free", "フリー"]] as const} />
                  {vNom && vNom !== "free" && (
                    <>
                      <span style={t.fieldLabel}>{vNom === "dohan" ? "同伴の相手" : "キャスト"}</span>
                      {vNom === "dohan" && <span data-rsv-dohan-note="1"><HelpQ spot="rsv.dohan" /></span>}{/* ★字の便 2: 同伴と本指名の説明は［？］NX-0464 へ */}{/* ★裁定511-22 ★裁定558-4: 「店の「同伴の本指名自動付与」の設定どおり」（「店舗設定の」と書かない＝この設定は料金の画面にある） */}
                      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }} data-rsv-casts="1">
                        {casts.map((c) => (
                          <button key={c.id} type="button" aria-pressed={vCast === c.id} onClick={() => setVCast(c.id)}
                            style={{ ...btnLight, minHeight: 40, ...(vCast === c.id ? { border: "1px solid var(--gold)", color: "var(--champ)", background: "var(--goldface2)", fontWeight: 800 } : {}) }}>{c.name}</button>
                        ))}
                      </div>
                    </>
                  )}
                  {vCatGuide && vCatGuide.rid === r.id && vCatGuide.label && (/* ★322 の 2（Agoora 11/29）: 付く区分の案内（段階 1 の開卓の窓の案内と同じ作り＝13px・var(--sub)）。区分の無い店・初回料金の区分しか無い店・読めなかったときは出さない */
                    <p data-rsv-cat-guide="1" style={{ fontSize: 14, color: "var(--sub)", margin: 0 }}>{vCatGuide.label}</p>
                  )}
                  {rsvSp && rsvSp.id === r.id ? (/* ★裁定500-3: 開卓のモーダルと同じ文（相談役の固定）＝臨時営業にするか → 料金の曜日 */
                    <div className="nox-inset" data-rsv-special-open-ask={rsvSp.step} style={{ padding: "12px 14px", fontSize: 14, lineHeight: 1.7 }}>
                      {rsvSp.closed && <div style={{ fontWeight: 700 }}>{SPECIAL_CLOSED_NOTE}</div>}
                      {rsvSp.step === "ask" ? (
                        <>
                          <div style={{ fontWeight: 700, marginBottom: 10 }}>{rsvSp.closed ? "臨時営業にしますか？" : SPECIAL_OPEN_ASK}</div>
                          <div style={{ display: "flex", gap: 10 }}>
                            <button type="button" style={{ ...t.btnGold, flex: 1 }} disabled={busy} onClick={() => setRsvSp({ ...rsvSp, step: "dow" })} data-rsv-special-open-yes="1">臨時営業にする</button>
                            <button type="button" style={{ ...t.btnGhost, flex: 1 }} disabled={busy} onClick={() => setRsvSp(null)}>しない</button>
                          </div>
                        </>
                      ) : (
                        <>
                          <div style={{ fontWeight: 700, marginBottom: 10 }}>{SPECIAL_OPEN_DOW_ASK}</div>
                          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                            {spDows.map((d) => <button key={d} type="button" style={{ ...t.btnGhost, minWidth: 56 }} disabled={busy} onClick={() => void confirmRsvSpecialOpen(r, d)} data-rsv-special-open-dow={d}>{DOW_JA[d]}曜</button>)}
                          </div>
                          {spDows.length === 0 && <div style={{ color: "var(--sub)" }}>営業する曜日がありません（マスタ › 営業時間・定休日 を確かめてください）</div>}
                          <button type="button" className="nox-link" style={{ background: "none", border: 0, fontSize: 14, cursor: "pointer", color: "var(--sub)", marginTop: 8 }} disabled={busy} onClick={() => setRsvSp({ ...rsvSp, step: "ask" })}>もどる</button>
                        </>
                      )}
                    </div>
                  ) : (
                  <button type="button" style={t.btnPrimary56} disabled={busy || !vSeat} onClick={() => void toCheck(r)} data-rsv-open="1">伝票を開く</button>
                  )}
                  <div style={t.btnRow48}><button type="button" style={t.btnSecondary48} onClick={() => { setVisitId(null); setRsvSp(null); }}>閉じる</button></div>
                </div>
              )}
              {/* 予約編集（F3b-B 新設・booked のみ・全フィールド明示送信＝規約7）。★便 SH-UI-c2 C2-20 ①: 1,024px 以上は右のフォームに切り替わる（editBlockOf） */}
              {editId === r.id && r.status === "booked" && !wide && editBlockOf(r)}
            </div>
          ))
        )}
        {msg && <Toast msg={msg} style={{ margin: "8px 0 0" }} />}
      </section>
      </div>

      <div className="nox-rsv-right">
      {wide && editRow && (
        <section className="nox-cardtop" style={card} data-rsv-edit-form={editRow.id}>{/* ★便 SH-UI-c2 C2-20 ①: 一覧の「編集」→右のフォームがその予約の編集に */}
          <h2 style={secTitle}>予約の編集 <span className="num" style={{ fontSize: 14, color: "var(--sub)", fontWeight: 400 }}>{fmtWhen(editRow.reserved_at)}・{dispName(editRow)}</span></h2>
          {editBlockOf(editRow)}
        </section>
      )}
      <section className="nox-cardtop" style={{ ...card, ...(wide && editRow ? { display: "none" } : {}) }} data-rsv-new-form="1">
        <h2 style={secTitle}>新規予約</h2>
        <div className="nox-rsv-dtp" data-rsv-dtp="1" style={{ marginBottom: 8 }}>{/* ★便 M2 M-18（補遺）: 390 は「日付・時刻・人数」を 1 段（3 列・ラベルは上） */}
          <label><span style={t.fieldLabel}>日付</span><DatePicker value={fDate} onChange={setFDate} ariaLabel="日付" /></label>{/* ★M-82 */}
          <label><span style={t.fieldLabel}>時刻</span><TimeInput value={fTime} onChange={(v) => setFTime(v)} maxHour={23} /></label>
          <label><span style={t.fieldLabel}>人数</span><UnitBox post="名" width="100%"><input type="number" min={1} value={fPeople} onChange={(e) => setFPeople(Number(e.target.value))} style={input} /></UnitBox></label>
        </div>
        {hoursNote(fHours) && <div style={{ marginBottom: 8 }}>{hoursNote(fHours)}</div>}
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginBottom: 8 }}>
          <span style={t.fieldLabel}>客</span>
          <label style={{ fontSize: 14, display: "flex", gap: 4, alignItems: "center" }}>
            <input type="radio" checked={!useCustomer} onChange={() => setUseCustomer(false)} /> フリー入力
          </label>
          <label style={{ fontSize: 14, display: "flex", gap: 4, alignItems: "center" }}>
            <input type="radio" checked={useCustomer} onChange={() => setUseCustomer(true)} /> 既存客から
          </label>
          {useCustomer ? (
            <div style={{ flex: "1 1 220px", maxWidth: 320 }}>{/* ★裁定259／259-a（2026-09-17）: 顧客 select→Picker（tel を副表示・未選択は onClear） */}
              <Picker dense items={customers.map((c) => ({ id: c.id, label: c.name, sublabel: c.tel ?? undefined }))} value={fCustomer || null}
                onPick={setFCustomer} onClear={() => setFCustomer("")} placeholder="顧客を検索" />
            </div>
          ) : (
            <input placeholder="名前（空ならフリー）" value={fGuest} onChange={(e) => setFGuest(e.target.value)} style={{ ...input, width: 170 }} />
          )}
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginBottom: 8 }}>
          <label style={{ fontSize: 14, display: "flex", gap: 5, alignItems: "center", fontWeight: 700 }}>
            <input type="checkbox" checked={fSeatOn}
              onChange={(e) => { setFSeatOn(e.target.checked); if (!e.target.checked) setFSeat(""); }} />
            席を確保する
          </label>
          {fSeatOn && (
            <>
              <span style={t.fieldLabel}>卓</span>
              <select value={fSeat} onChange={(e) => setFSeat(e.target.value)} style={{ ...input, maxWidth: 180 }}>
                <option value="">卓を選択</option>
                {storeSeats.map((s) => <option key={s.id} value={s.id}>{s.name}{s.kind ? `（${s.kind}）` : ""}</option>)}
              </select>
              <span style={t.fieldLabel}>滞在</span>
              <SegSelect value={String(fStay)} onChange={(v) => setFStay(Number(v))} options={STAY_OPTIONS.map(([v, l]) => [String(v), l] as const)} ariaLabel="滞在時間" />{/* ★M-82 */}
            </>
          )}
        </div>
        {fSeatOn && fSeat && (
          <div style={{ fontSize: 14, color: "var(--sub)", margin: "0 0 8px" }}>
            {seatName(fSeat)} {fDate} の予約枠:{" "}
            {slotsFor(fSeat, fDate).length === 0
              ? "なし（空き）"
              : slotsFor(fSeat, fDate).map((s) => `${fmtStayRange(s.stay)}（${dispName(s)}）`).join("・")}
            <HelpQ spot="rsv.seat_hold" />
          </div>
        )}
        {/* E8-1 ⑤/⑥: 担当＝CastPicker・指名種別＝4ボタンセグメント（送る引数は不変） */}
        <div style={{ marginBottom: 8 }}>
          <span style={{ ...t.fieldLabel, display: "block", marginBottom: 5 }}>
            担当（{fCast ? castName(fCast) ?? "" : "未定"}）
          </span>
          <CastPicker
            casts={casts} photoUrls={photoUrls} todayIds={todayIds} badges={castBadges}
            selectedIds={new Set(fCast ? [fCast] : [])} dense
            onPick={(id) => setFCast((cur) => (cur === id ? "" : id))}
          />{/* ★便 SH-UI-c2 C2-20 ③: バッジ＝その日の予定（castBadges） */}
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginBottom: 8 }}>
          <span style={t.fieldLabel}>指名種別</span>
          <NomSeg value={fNom} onChange={setFNom} emptyLabel="未指定" />
          <input placeholder="備考（卓希望・接待など）" value={fMemo} onChange={(e) => setFMemo(e.target.value)} style={{ ...input, width: 220 }} />
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>{/* ★12/15: 390 幅でも［？］が「予約を追加」から離れない */}
          <button style={{ ...btnDark, opacity: busy || fClosedDay ? 0.6 : 1 }} disabled={busy || fClosedDay}
            onClick={() => void createReservation()}>予約を追加</button>
          <span data-rsv-today-q="1"><HelpQ spot="rsv.today" /></span></span>{/* ★字の便 2: 当日の予約の使い方は［？］NX-0465 へ・★12/15（マニュアル用 CC の気づき 1）: 「予約を追加」の横に置いた */}
        </div>
      </section>
      </div>
    </div>
  );
}
