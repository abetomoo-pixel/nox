"use client";
// ★裁定514-2（#63／#39・2026-11-27 03:25 確定＝取消の関数 check_void は今のまま・0240 は当てない・レジに入口だけ足す）: 今日の営業日の「会計済みの伝票」の一覧＝レジのフロアの下。
//   ・領収書：会計完了の窓を閉じた後でも、同じ窓をその伝票で開き直して出す（onReceipt＝register-board の reopenReceipt・発行は receipt_issue）。
//   ・取消：店長以上だけ（isManagerUp）。理由は必須（check_void の 'bad reason'）。関数（check_void／receipt_issue_void）は今のまま。
//     ★裁定526（決め 1・相談役 2026-11-28 11:50）: 締めた日でも画面では止めない＝その営業日の日報の行があれば文で知らせるだけ。
//       関数が 'day closed' を返したとき（締め解除の流れを使う店・解除していない）は「日報の締めを解除してから取り消してください。」。
//     ★裁定527（決め 2・同・形 2）: その伝票の発行済みの領収書を先に 1 枚ずつ取り消し（receipt_issue_void・理由＝「伝票の取消のため」）、全部済んでから伝票を取り消す。
//       押すたびに領収書の今の状態を読み直す＝取消済みの行は飛ばして続きから。1 枚でも失敗したら伝票は取り消さず、どこまで済んだかを文で出す。
//       順番と文は lib/nox/register/closed-void.ts（DB を知らない）。役は 2 つの関数で同じ（オーナー・自店の店長＝0190:3267-3270／0099:191-194）。
//   読むのは checks（RLS＝店のスコープ）と receipt_issues（RLS＝オーナー・自店の店長）と daily_reports の有無だけ。書込は RPC だけ。
// ★食い違い 39（相談役 2026-11-28 21:45）: 営業日を選べる（共通の日付ピッカー・今日の営業日より後は選べない）＝前の営業日の会計済みの伝票にも領収書を出せる。
//   見られる人・「領収書」を押せる人は今と同じ（この部品を出す条件も checks の RLS も変えない＝RLS に日付の絞りは無い）。領収書の取引日は関数の既定（伝票の会計の時刻の営業日）のまま。
//   伝票の取消は今日の営業日だけ（前の営業日は領収書だけ＝取消のボタン・締めの注記・日報の読みを出さない）。日付の決めと文は lib/nox/register/closed-void.ts。
// ★過去の伝票を見る（相談役 12/3 13:44・Agoora の承認・束 N1 の次）: 期間（この日だけ／7日／31日）・卓／キャスト／お客様で絞る・「中身」で明細・入金・指名・領収書の窓（past-check-detail.tsx）。
//   取り消した伝票は店長以上に「取消済み」で出す（案 A・pastVoidVisibleOf）。読みは今の RLS のまま（mig なし）＝絞りと字は lib/nox/register/past-checks.ts。
//   伝票の取消のボタンは今のまま「今日の営業日の会計済みの伝票」だけ（期間を広げても前の日の行には出さない＝pastVoidableOf）。
import HelpQ from "@/components/nox/help/help-q"; // ★見やすさ 1 の後半: 長い説明は「ⓘ 説明」（番号なしの HelpQ＝店の画面で InfoTip を直に使わない e(7c)）
import { useCallback, useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import * as t from "@/lib/nox/ui/theme";
import Modal from "@/components/ui/modal";
import Loading from "@/components/ui/loading";
import { Message } from "@/components/ui/toast";
import DatePicker from "@/components/ui/date-picker"; // ★食い違い 39: 営業日を選ぶ（教訓133＝日付は共通のピッカー）
import { bizDateOf, bizDateRange } from "@/lib/nox/biz-date";
import { RECEIPT_VOID_NOTE, closedDayNoticeOf, closedListDayOf, closedListEmptyOf, closedListHintOf, closedListTitleOf, closedVoidPreflightOf, closedVoidTextOf, mdJa, receiptVoidNoticeOf, runClosedVoid, type ReceiptState } from "@/lib/nox/register/closed-void";
import { VOID_REASON_CHIPS, type VoidReasonChip, voidReasonTextOf } from "@/lib/nox/register/void-reason"; // ★便 E（相談役 12/22 1 時台の 4）: 会計済みの伝票の取消にも同じ理由の札（理由は必須のまま）
import PastCheckDetail from "./past-check-detail"; // ★過去の伝票: 中身の窓
import { PAST_FILTER_NONE, PAST_LIMIT, PAST_RANGE_DAYS, filterPastRows, pastFilterActive, pastCastNameOf, pastCutOf, pastFilterOptionsOf, pastListNoteOf, pastMissingCastIdsOf, pastOverTextOf, pastRangeLabel, pastRangeOf, pastRowDayOf, pastRowOf, pastStatusJa, pastVoidVisibleOf, pastVoidableOf, type PastFilter, type PastRangeDays, type PastRow } from "@/lib/nox/register/past-checks";

type Seat = { id: string; name: string };
type Row = PastRow; // ★過去の伝票: 状態・人数・取消の時刻と理由・指名と着席のキャスト・お客様を同じ読みに同乗
type Cast = { id: string; name: string };
const yen = (n: number) => "¥" + n.toLocaleString();
const hm = (iso: string | null) => (iso ? new Date(iso).toLocaleTimeString("ja-JP", { timeZone: "Asia/Tokyo", hour: "2-digit", minute: "2-digit" }) : "—");

export default function ClosedChecksPanel({ storeId, seats, casts = [], isManagerUp, onReceipt, onVoided }: {
  storeId: string; seats: Seat[]; casts?: Cast[]; isManagerUp: boolean;
  onReceipt: (checkId: string, total: number, day?: string) => void; // ★食い違い 39: day＝前の営業日の伝票のときだけ（窓の見出しに出す）
  onVoided: (text: string) => void;
}) {
  const supabase = createClient();
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [issued, setIssued] = useState<Record<string, number>>({});
  const [issuedCount, setIssuedCount] = useState<Record<string, number>>({}); // ★裁定527: 発行済み（取消していない）の領収書の枚数＝窓の「領収書 n 枚も取消になります」
  const [dayClosed, setDayClosed] = useState(false);
  const [bizDate, setBizDate] = useState<string>("");
  const [pick, setPick] = useState<string>(""); // ★食い違い 39: 選んだ営業日（空＝今日の営業日）
  const [todayBiz, setTodayBiz] = useState<string>(""); // ★食い違い 39: 今日の営業日（読むたびに数え直す）
  const loadSeq = useRef(0); // ★食い違い 39: 日付を続けて替えたとき、遅れて返った前の読みで上書きしない
  const isToday = !bizDate || bizDate === todayBiz;
  const [target, setTarget] = useState<Row | null>(null);
  const [reason, setReason] = useState("");
  const [chip, setChip] = useState<VoidReasonChip | null>(null); // ★便 E: 選んだ理由の札（送るのは「札：書き足し」）
  const why0 = voidReasonTextOf(chip, reason);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const seatName = (id: string | null) => seats.find((s) => s.id === id)?.name ?? "—";
  const [leftCasts, setLeftCasts] = useState<Cast[]>([]); // ★決め 4: レジの名簿（在籍中だけ）に居ない人＝辞めた人の名前（casts の RLS＝店の範囲・is_active を問わない＝0201n:40-44）
  const castName = (id: string | null) => pastCastNameOf(id, casts, leftCasts);
  const [days, setDays] = useState<PastRangeDays>(1); // ★過去の伝票: 期間（1＝この日だけ＝今までの形）
  const [filter, setFilter] = useState<PastFilter>(PAST_FILTER_NONE);
  const [cut, setCut] = useState("06:00");
  const [over, setOver] = useState(false);
  const [detail, setDetail] = useState<Row | null>(null);
  const voidVisible = pastVoidVisibleOf(isManagerUp);
  const [showVoid, setShowVoid] = useState(false);

  const load = useCallback(async () => {
    const seq = ++loadSeq.current;
    const { data: st } = await supabase.from("stores").select("settings_json").eq("id", storeId).maybeSingle();
    const sj = ((st as { settings_json?: Record<string, unknown> } | null)?.settings_json ?? {}) as Record<string, unknown>;
    const cut = typeof sj.biz_cutoff_hm === "string" && sj.biz_cutoff_hm ? sj.biz_cutoff_hm : "06:00";
    const today = bizDateOf(new Date().toISOString(), cut);
    const d = closedListDayOf(pick, today); const r = days === 1 ? bizDateRange(d, cut) : pastRangeOf(d, days, cut); // ★食い違い 39: 選んだ営業日（今日より後・形が違う＝今日）・★過去の伝票: 期間
    const statuses = voidVisible && showVoid ? ["closed", "void"] : ["closed"]; // ★過去の伝票（案 A）: 取消済みは店長以上が「取消済みも出す」を入れた時だけ
    const [{ data: cs }, { data: dr }] = await Promise.all([
      supabase.from("checks").select("id, seat_id, started_at, closed_at, total, status, people, voided_at, void_reason, check_nominations(cast_id), check_customers(customer_id, position, customers(name))").eq("store_id", storeId).in("status", statuses)
        .gte("started_at", r.startIso).lt("started_at", r.endIso).order("started_at", { ascending: false }).limit(PAST_LIMIT + 1), // ★決め 2: 新しい順（入店の時刻＝営業日の帰属と同じ列・会計の前に取り消した伝票も並ぶ）
      // ★食い違い 39: 締めの注記は取消の入口がある今日の営業日だけ（前の営業日は領収書だけ＝日報の行を読まない）
      d === today ? supabase.from("daily_reports").select("id").eq("store_id", storeId).eq("biz_date", d).maybeSingle() : Promise.resolve({ data: null }),
    ]);
    const { list, over: cutOver } = pastCutOf(((cs ?? []) as unknown as Parameters<typeof pastRowOf>[0][]).map(pastRowOf)); // ★決め 2: 300 件で切る（切れたかは 301 件目の有無）＝検査で確かめる（本番では作らない）
    const missing = pastMissingCastIdsOf(list, casts); // ★決め 4: 辞めた人の名前を読み足す（居なければ読まない）
    const { data: lc } = missing.length ? await supabase.from("casts").select("id, name, is_active").in("id", missing) : { data: [] };
    const left = ((lc ?? []) as { id: string; name: string; is_active: boolean }[]);
    const ids = list.map((x) => x.id);
    const { data: ri } = ids.length ? await supabase.from("receipt_issues").select("check_id, amount").in("check_id", ids).eq("voided", false) : { data: [] };
    const sum: Record<string, number> = {}; const cnt: Record<string, number> = {};
    for (const x of (ri ?? []) as { check_id: string; amount: number }[]) { sum[x.check_id] = (sum[x.check_id] ?? 0) + x.amount; cnt[x.check_id] = (cnt[x.check_id] ?? 0) + 1; }
    if (seq !== loadSeq.current) return;
    setTodayBiz(today); setBizDate(d); setRows(list); setIssued(sum); setIssuedCount(cnt); setDayClosed(!!dr); setCut(cut); setOver(cutOver);
    setLeftCasts(left.filter((c) => !c.is_active).map(({ id, name }) => ({ id, name }))); // 在籍中なのに名簿に無い人（他店など）は「（不明）」のまま＝推測：自店の伝票では起きない
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storeId, pick, days, showVoid]);
  useEffect(() => { if (open) void load(); }, [open, load]);

  async function doVoid() {
    if (!target || busy || !why0 || !pastVoidableOf(target, isManagerUp, todayBiz, cut)) return; // ★食い違い 39: 取消は今日の営業日だけ（★過去の伝票: 期間を広げても行の営業日で見る）
    setBusy(true); setMsg(null);
    const checkId = target.id, why = why0;
    // ★裁定527（形 2）: 領収書が先・伝票が後。押すたびに領収書の今の状態を読み直す（取消済みは飛ばす）＝順番は runClosedVoid。
    const outcome = await runClosedVoid({
      readReceipts: async () => {
        const { data, error } = await supabase.from("receipt_issues").select("id, serial, voided").eq("check_id", checkId).order("serial");
        return error ? { error: error.message } : { rows: (data ?? []) as ReceiptState[] };
      },
      voidReceipt: async (id) => (await supabase.rpc("receipt_issue_void", { p_issue_id: id, p_note: RECEIPT_VOID_NOTE })).error?.message ?? null,
      voidCheck: async () => (await supabase.rpc("check_void", { p_check_id: checkId, p_reason: why })).error?.message ?? null,
      // ★選べる形（先読み）: 取り消す領収書があるときだけ。伝票の取消が必ず断られる（締め済みで解除していない・売掛を回収済み）と読めたら、領収書に手を付けずに同じ文を出す。
      //   読めなかったとき（エラー）は何も止めない＝関数に任せる。読むのは flag_enabled・daily_reports・receivables（どれも今ある読み・店長以上は読める）。
      preflight: async () => {
        const [fl, dr, rc] = await Promise.all([
          supabase.rpc("flag_enabled", { p_key: "reopen_flow", p_store_id: storeId }),
          supabase.from("daily_reports").select("reopened_at, reclosed_at").eq("store_id", storeId).eq("biz_date", todayBiz).maybeSingle(), // ★過去の伝票: 取消は今日の営業日の行だけ＝今日の日報（期間の最後の日 bizDate と同じ・念のため今日で読む）
          supabase.from("receivables").select("status, deducted_amount, collected_amount").eq("check_id", checkId),
        ]);
        return closedVoidPreflightOf({
          flowOn: fl.data === true,
          report: (dr.data as { reopened_at: string | null; reclosed_at: string | null } | null) ?? null,
          receivables: (rc.data ?? []) as { status: string; deducted_amount: number; collected_amount: number }[],
        });
      },
    });
    const res = closedVoidTextOf(outcome);
    setBusy(false);
    if (!res.ok) { setMsg(res.text); await load(); return; } // 途中で止まった＝窓に残す（一覧の領収書の額と枚数は読み直す）
    setTarget(null); setReason(""); setChip(null);
    onVoided(res.text);
    await load();
  }

  const opts = pastFilterOptionsOf(rows ?? [], seats, [...casts, ...leftCasts.map((c) => ({ id: c.id, name: castName(c.id) }))]); // ★決め 4: 辞めた人も「（退店）」つきで選べる // ★過去の伝票: 絞りの選び肢＝読んだ伝票に出てくる物だけ
  const shown = filterPastRows(rows ?? [], filter);

  return (
    <section className="nox-cardtop" style={{ ...t.card, width: "100%", overflow: "visible" }} data-closed-checks="1">{/* ★食い違い 39: 日付の小窓がカードの外へ出られるように（t.card は overflow hidden） */}
      <div className="nox-sechead-row" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "nowrap" }}>{/* ★見やすさ 1 の後半（相談役 12/18 10:32）: 題は左・［開く］［閉じる］は右上（同じ行・CSS） */}
        <h3 style={{ ...t.cardTitle, margin: 0 }}>{closedListTitleOf(bizDate, todayBiz)}</h3>
        <button type="button" style={{ ...t.btnGhost, ...t.btnSm }} onClick={() => setOpen((v) => !v)} aria-expanded={open}>{open ? "閉じる" : "開く"}</button>
      </div>
      {open && (
        <div style={{ marginTop: 8 }}>
          {/* ★食い違い 39: 営業日を選ぶ（今日の営業日より後は選べない）。前の営業日は領収書だけ */}
          <div className="nox-fullrow" style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", margin: "0 0 6px" }} data-closed-day="1">{/* ★10:32: 390 では営業日の欄を幅いっぱいに */}
            <span style={{ fontSize: 14, color: "var(--sub)", whiteSpace: "nowrap" }}>営業日</span>
            <DatePicker value={bizDate} max={todayBiz || null} todayYmd={todayBiz || null} width={176} ariaLabel="営業日" testId="closed-checks-day"
              onChange={(v) => { setRows(null); setMsg(null); setPick(v); }} />
            {!isToday && <button type="button" style={{ ...t.btnGhost, ...t.btnSm }} data-closed-day-today="1" onClick={() => { setRows(null); setMsg(null); setPick(""); }}>今日の営業日に戻す</button>}
          </div>
          {/* ★10:32: 薄い文は「ⓘ 説明」の中へ（字はそのまま） */}
          <p style={{ margin: "0 0 6px" }} data-closed-hint="1"><HelpQ word="説明">{closedListHintOf(isToday, isManagerUp)}</HelpQ></p>
          {/* ★過去の伝票: 期間・卓・キャスト・お客様で絞る（読んだ伝票の中で絞る）・取消済みも出す（店長以上＝案 A） */}
          <div className="nox-eqgrid2" style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap", margin: "0 0 6px" }} data-past-filters="1">{/* ★10:32: 390 では絞り込みの 4 つを 2 列 × 2 段の同じ幅に */}
            <select value={days} onChange={(e) => { setRows(null); setDays(Number(e.target.value) as PastRangeDays); }} style={{ ...t.input, width: "auto", minWidth: 0 }} aria-label="期間" data-past-range="1">
              {PAST_RANGE_DAYS.map((n) => <option key={n} value={n}>{pastRangeLabel(n)}</option>)}
            </select>
            <select value={filter.seatId} onChange={(e) => setFilter((f) => ({ ...f, seatId: e.target.value }))} style={{ ...t.input, width: "auto", minWidth: 0, maxWidth: 160 }} aria-label="卓で絞る" data-past-seat="1">
              <option value="">卓：すべて</option>{opts.seats.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
            <select value={filter.castId} onChange={(e) => setFilter((f) => ({ ...f, castId: e.target.value }))} style={{ ...t.input, width: "auto", minWidth: 0, maxWidth: 160 }} aria-label="キャストで絞る" data-past-cast="1">
              <option value="">キャスト：すべて</option>{opts.casts.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <select value={filter.customerId} onChange={(e) => setFilter((f) => ({ ...f, customerId: e.target.value }))} style={{ ...t.input, width: "auto", minWidth: 0, maxWidth: 160 }} aria-label="お客様で絞る" data-past-customer="1" disabled={opts.customers.length === 0}>
              <option value="">お客様：すべて</option>{opts.customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            {pastFilterActive(filter) && <button type="button" className="full" style={{ ...t.btnGhost, ...t.btnSm }} onClick={() => setFilter(PAST_FILTER_NONE)}>絞りを外す</button>}
            {voidVisible && <label className="full nox-check44" style={{ fontSize: 14, display: "inline-flex", gap: 4, alignItems: "center", whiteSpace: "nowrap" }}><input type="checkbox" checked={showVoid} onChange={(e) => { setRows(null); setShowVoid(e.target.checked); }} data-past-void="1" />取消済みも出す</label>}
          </div>
          {rows !== null && rows.length > 0 && <p style={{ fontSize: 14, color: "var(--sub)", margin: "0 0 6px", lineHeight: 1.6 }} data-past-note="1">
            {pastListNoteOf({ days, fromDay: pastRangeOf(bizDate, days, cut).fromDay, day: bizDate, shown: shown.length, read: rows.length, over, filtered: pastFilterActive(filter), hiddenCustomers: opts.hiddenCustomers, voidVisible: voidVisible && showVoid })}
          </p>}
          {over && rows !== null && rows.length > 0 && <Message kind="error" style={{ margin: "0 0 6px" }}><span data-past-over="1">{pastOverTextOf(rows[rows.length - 1], cut)}</span></Message>}{/* ★決め 2: 切れている事が分かる字・★14:07 の 1: 警告は赤（Message の error・部品の色は変えない） */}
          {dayClosed && <Message kind="warn" style={{ margin: "0 0 6px" }}>{closedDayNoticeOf(bizDate, isManagerUp)}</Message>}
          {rows === null ? <Loading />
            : rows.length === 0 ? <p style={{ fontSize: 14, color: "var(--sub)", margin: 0 }}>{closedListEmptyOf(bizDate, todayBiz)}</p>
            : shown.length === 0 ? <p style={{ fontSize: 14, color: "var(--sub)", margin: 0 }} data-past-none="1">絞りに合う伝票はありません。</p>
            : (
              <div style={{ display: "grid", gap: 4 }}>
                {shown.map((r) => {
                  const rd = pastRowDayOf(r, cut); const isVoid = r.status === "void"; // ★過去の伝票: 行の営業日（期間を広げた時の日付・領収書の窓の見出し・取消の可否）
                  const who = [...r.custs.flatMap((c) => (c.name ? [c.name] : [])), ...r.castIds.map(castName)];
                  return (
                  <div key={r.id} data-closed-check={r.id} data-past-row-status={r.status} style={{ display: "grid", gap: 4, fontSize: 14, borderBottom: "1px solid var(--line)", padding: "4px 0", opacity: isVoid ? 0.75 : 1 }}>
                    {/* ★14:07 の 2: 1 行目＝日付・卓・時刻・合計・名前（折り返してよい）／2 行目＝ボタン（中身・領収書・取消）を右にそろえて 1 行・字は折らない */}
                    <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", minWidth: 0 }} data-past-info="1">
                    {days > 1 && <span className="num" style={{ color: "var(--sub)", fontSize: 14, minWidth: 44 }}>{mdJa(rd)}</span>}
                    <span style={{ fontWeight: 700, minWidth: 64 }}>{seatName(r.seat_id)}</span>
                    <span className="num" style={{ color: "var(--sub)" }}>{hm(r.started_at)}〜{hm(r.closed_at)}</span>
                    <span className="num" style={{ fontWeight: 800, textDecoration: isVoid ? "line-through" : undefined }}>{yen(r.total)}</span>
                    {isVoid && <span style={{ fontSize: 14, fontWeight: 800, color: "var(--bad)" }}>{pastStatusJa(r.status)}</span>}
                    {who.length > 0 && <span style={{ fontSize: 14, color: "var(--sub)", minWidth: 0, overflowWrap: "anywhere" }} data-past-who="1">{who.slice(0, 3).join("・")}{who.length > 3 ? "…" : ""}</span>}
                    {!isVoid && (issued[r.id] ?? 0) > 0 && <span style={{ fontSize: 14, color: "var(--sub)" }}>領収書 {yen(issued[r.id])}</span>}
                    </div>
                    <div style={{ display: "flex", gap: 6, justifyContent: "flex-end", flexWrap: "nowrap" }} data-past-btns="1">
                    <button type="button" style={{ ...t.btnGhost, ...t.btnSm, whiteSpace: "nowrap" }} onClick={() => setDetail(r)} data-past-open={r.id}>中身</button>
                    {!isVoid && <button type="button" style={{ ...t.btnGhost, ...t.btnSm, whiteSpace: "nowrap" }} disabled={(issued[r.id] ?? 0) >= r.total} onClick={() => onReceipt(r.id, r.total, rd === todayBiz ? undefined : rd)}>領収書</button>}
                    {pastVoidableOf(r, isManagerUp, todayBiz, cut) && <button type="button" style={{ ...t.btnGhost, ...t.btnSm, whiteSpace: "nowrap", color: "var(--bad)" }} onClick={() => { setTarget(r); setReason(""); setChip(null); setMsg(null); }}>取消</button>}
                    </div>
                  </div>
                  );
                })}
              </div>
            )}
          {msg && !target && <Message kind="error">{msg}</Message>}
        </div>
      )}
      {detail && (
        <PastCheckDetail row={detail} dayLabel={`${mdJa(pastRowDayOf(detail, cut))}の営業日`} seatName={seatName(detail.seat_id)} castName={castName} isManagerUp={isManagerUp}
          onClose={() => setDetail(null)}
          onReceipt={detail.status === "closed" && (issued[detail.id] ?? 0) < detail.total ? () => { const d0 = detail; const rd = pastRowDayOf(d0, cut); setDetail(null); onReceipt(d0.id, d0.total, rd === todayBiz ? undefined : rd); } : null} />
      )}
      {target && (
        <Modal onClose={() => { if (!busy) setTarget(null); }}>
          <h3 style={{ ...t.cardTitle, margin: "0 0 8px" }}>会計済みの伝票を取り消す</h3>
          <p style={{ fontSize: 14, margin: "0 0 8px", lineHeight: 1.7 }}>
            {seatName(target.seat_id)}・{hm(target.started_at)}〜{hm(target.closed_at)}・<b className="num">{yen(target.total)}</b><br />
            売上・入金・キャストのバックから外れます（日報の数からも外れます）。{(issuedCount[target.id] ?? 0) > 0 ? <b data-void-receipts={issuedCount[target.id]}>{receiptVoidNoticeOf(issuedCount[target.id])}。</b> : null}お客様へのお金の返し方はお店で決めてください。
          </p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 8 }} data-void-chips="closed" role="group" aria-label="取消の理由">
            {VOID_REASON_CHIPS.map((c) => (
              <button key={c} type="button" aria-pressed={chip === c} data-void-chip={c}
                style={chip === c ? { ...t.btnGold, minHeight: 44, fontSize: 16, padding: "0 14px" } : { ...t.btnGhost, ...t.btnSm, minHeight: 44, fontSize: 16, padding: "0 14px" }}
                onClick={() => setChip(chip === c ? null : c)}>{c}</button>
            ))}
          </div>
          <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder={chip ? "書き足す（任意）" : "取消の理由（必須）"} maxLength={200} style={{ ...t.input, width: "100%" }} aria-label="取消の理由" />
          {msg && <Message kind="error">{msg}</Message>}
          <div className="nox-actions" style={{ marginTop: 10 }}>{/* ★裁定240: 窓の やめる／取り消す は中央（右寄せの上書きを外した・相談役 11/28 18:35） */}
            <button type="button" style={t.btnGhost} disabled={busy} onClick={() => setTarget(null)}>やめる</button>
            <button type="button" style={{ ...t.btnGold, background: "var(--bad)", borderColor: "var(--bad)" }} disabled={busy || !why0} onClick={() => void doVoid()}>取り消す</button>
          </div>
        </Modal>
      )}
    </section>
  );
}
