"use client";
// ★レジの便 5（相談役 12/22・見本 v11）: 前はフロアの下の「会計済みの伝票」の箱＝レジの頭の切り替え「会計履歴」の中身になった。
//   数の札 4 つ（日報と同じ数え方・期間の会計済みを最後まで読んで足す）・日の送りと 6 つの札・絞り込み・会計の一覧。取消・領収書・中身の働きと権限は変えない。
//   ・店長以上だけの「取消済みも出す」（案 A）・今日の営業日の会計済みだけの［取消］（裁定514-2・526・527・食い違い 39）・300 件の上限はそのまま。
//   ・取消（裁定527 の順）＝領収書を先に取り消してから伝票＝lib/nox/register/closed-void.ts。
import { useCallback, useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import * as t from "@/lib/nox/ui/theme";
import Modal from "@/components/ui/modal";
import Loading from "@/components/ui/loading";
import DatePicker from "@/components/ui/date-picker";
import PickList from "@/components/ui/pick-list";
import HelpQ from "@/components/nox/help/help-q";
import { Message } from "@/components/ui/toast";
import { bizDateOf } from "@/lib/nox/biz-date";
import { VOID_REASON_CHIPS, type VoidReasonChip, voidReasonTextOf } from "@/lib/nox/register/void-reason";
import { RECEIPT_VOID_NOTE, closedDayNoticeOf, closedListHintOf, closedVoidPreflightOf, closedVoidTextOf, receiptVoidNoticeOf, runClosedVoid, type ReceiptState } from "@/lib/nox/register/closed-void";
import PastCheckDetail from "./past-check-detail"; // ★過去の伝票: 中身の窓
import { PAST_FILTER_NONE, PAST_LIMIT, filterPastRows, pastFilterActive, pastCastNameOf, pastCutOf, pastFilterOptionsOf, pastMissingCastIdsOf, pastOverTextOf, pastRowDayOf, pastRowOf, pastStatusJa, pastVoidVisibleOf, pastVoidableOf, payMethodJa, type PastFilter, type PastRow } from "@/lib/nox/register/past-checks";
import { HIST_CLOSED_NOTE, HIST_FILTER_NOTE, HIST_PRESETS, HIST_READ_NG, histBoundsOf, histDateLabelOf, histHeadTextOf, histMethodSharesOf, histPresetNowOf, histPresetRangeOf, histRangeLabelOf, histRangeOf, histReadAllOf, histShiftOf, histSumsOf, histTimeOf, type HistRange, type HistSumRow, type HistSums } from "@/lib/nox/register/history";

type Seat = { id: string; name: string };
type Row = PastRow; // ★過去の伝票: 状態・人数・取消の時刻と理由・指名と着席のキャスト・お客様・支払い方法を同じ読みに同乗
type Cast = { id: string; name: string };
const yen = (n: number) => "¥" + n.toLocaleString();
const sama = (n: string) => (/様$/.test(n) ? n : `${n}様`);
const CHUNK = 100; // .in() に渡す id の数（URL の長さ）

export default function ClosedChecksPanel({ storeId, seats, casts = [], isManagerUp, refreshKey = 0, onReceipt, onVoided }: {
  storeId: string; seats: Seat[]; casts?: Cast[]; isManagerUp: boolean;
  onReceipt: (checkId: string, total: number, day?: string) => void; // ★食い違い 39: day＝前の営業日の伝票のときだけ（窓の見出しに出す）
  onVoided: () => void;
  /** 領収書の窓が開いている間は 1・閉じると 0＝閉じた時に一覧（領収書の額と枚数）を読み直す */
  refreshKey?: 0 | 1;
}) {
  const supabase = createClient();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [listNg, setListNg] = useState(false);
  const [sums, setSums] = useState<HistSums | null | "ng">(null); // null＝読み込み中・"ng"＝読めなかった（途中の数は出さない＝B-3）
  const [issued, setIssued] = useState<Record<string, number>>({});
  const [issuedCount, setIssuedCount] = useState<Record<string, number>>({}); // ★裁定527: 発行済み（取消していない）の領収書の枚数＝窓の「領収書 n 枚も取消になります」
  const [closedDays, setClosedDays] = useState<string[]>([]); // 期間のうち日報を締めた営業日
  const [range, setRange] = useState<HistRange | null>(null); // null＝今日の営業日
  const [todayBiz, setTodayBiz] = useState<string>(""); // ★食い違い 39: 今日の営業日（読むたびに数え直す）
  const loadSeq = useRef(0); // ★食い違い 39: 日付を続けて替えたとき、遅れて返った前の読みで上書きしない
  const [target, setTarget] = useState<Row | null>(null);
  const [reason, setReason] = useState("");
  const [chip, setChip] = useState<VoidReasonChip | null>(null); // ★便 E: 選んだ理由の札（送るのは「札：書き足し」）
  const why0 = voidReasonTextOf(chip, reason);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [okMsg, setOkMsg] = useState<string | null>(null);
  const seatName = (id: string | null) => seats.find((s) => s.id === id)?.name ?? "—";
  const [leftCasts, setLeftCasts] = useState<Cast[]>([]); // ★決め 4: レジの名簿（在籍中だけ）に居ない人＝辞めた人の名前（casts の RLS＝店の範囲・is_active を問わない＝0201n:40-44）
  const castName = (id: string | null) => pastCastNameOf(id, casts, leftCasts);
  const [filter, setFilter] = useState<PastFilter>(PAST_FILTER_NONE);
  const [cut, setCut] = useState("06:00");
  const [over, setOver] = useState(false);
  const [detail, setDetail] = useState<Row | null>(null);
  const voidVisible = pastVoidVisibleOf(isManagerUp);
  const [showVoid, setShowVoid] = useState(true); // 見本 v11＝初めから入（出るのは店長以上だけ）
  const span = (r: Row) => { const d = pastRowDayOf(r, cut); return `${histTimeOf(r.started_at, d, cut)}〜${r.closed_at ? histTimeOf(r.closed_at, d, cut) : ""}`; };

  const load = useCallback(async () => {
    const seq = ++loadSeq.current;
    const { data: st } = await supabase.from("stores").select("settings_json").eq("id", storeId).maybeSingle();
    const sj = ((st as { settings_json?: Record<string, unknown> } | null)?.settings_json ?? {}) as Record<string, unknown>;
    const cut = typeof sj.biz_cutoff_hm === "string" && sj.biz_cutoff_hm ? sj.biz_cutoff_hm : "06:00";
    const today = bizDateOf(new Date().toISOString(), cut);
    const cur = range ?? histRangeOf("day", today, today); const r = histBoundsOf(cur, cut);
    if (seq !== loadSeq.current) return;
    setTodayBiz(today); setCut(cut);
    const readSums = async () => { // B-1・B-3: 期間の会計済みを最後まで読んで足す（一覧の 300 件とは別・絞り込みは掛けない）
      const all = await histReadAllOf<HistSumRow>(async (a, b) => {
        const { data, error } = await supabase.from("checks").select("id, payments(method, amount), check_lines(kind, line_total)").eq("store_id", storeId).eq("status", "closed").eq("check_lines.kind", "discount")
          .gte("started_at", r.startIso).lt("started_at", r.endIso).order("started_at").order("id").range(a, b);
        return error ? null : ((data ?? []) as unknown as HistSumRow[]);
      });
      if (seq === loadSeq.current) setSums(all ? histSumsOf(all) : "ng");
    };
    const readList = async () => {
      const statuses = voidVisible && showVoid ? ["closed", "void"] : ["closed"]; // ★過去の伝票（案 A）: 取消済みは店長以上が「取消済みも出す」を入れた時だけ
      const [{ data: cs, error: ce }, { data: dr }] = await Promise.all([
        supabase.from("checks").select("id, seat_id, started_at, closed_at, total, status, people, voided_at, void_reason, check_nominations(cast_id, nom_kind), check_customers(customer_id, position, customers(name)), payments(method)").eq("store_id", storeId).in("status", statuses)
          .gte("started_at", r.startIso).lt("started_at", r.endIso).order("started_at", { ascending: false }).limit(PAST_LIMIT + 1), // ★決め 2: 新しい順（入店の時刻＝営業日の帰属と同じ列・会計の前に取り消した伝票も並ぶ）
        supabase.from("daily_reports").select("biz_date").eq("store_id", storeId).gte("biz_date", cur.from).lte("biz_date", cur.to), // B-10: 締めた日の 1 行
      ]);
      const { list, over: cutOver } = pastCutOf(((cs ?? []) as unknown as Parameters<typeof pastRowOf>[0][]).map(pastRowOf)); // ★決め 2: 300 件で切る（切れたかは 301 件目の有無）＝検査で確かめる（本番では作らない）
      const missing = pastMissingCastIdsOf(list, casts); // ★決め 4: 辞めた人の名前を読み足す（居なければ読まない）
      const { data: lc } = missing.length ? await supabase.from("casts").select("id, name, is_active").in("id", missing) : { data: [] };
      const left = ((lc ?? []) as { id: string; name: string; is_active: boolean }[]);
      const ids = list.map((x) => x.id);
      const chunks = Array.from({ length: Math.ceil(ids.length / CHUNK) }, (_, i) => ids.slice(i * CHUNK, (i + 1) * CHUNK));
      const ri = (await Promise.all(chunks.map((c) => supabase.from("receipt_issues").select("check_id, amount").in("check_id", c).eq("voided", false)))).flatMap((x) => (x.data ?? []) as { check_id: string; amount: number }[]);
      const sum: Record<string, number> = {}; const cnt: Record<string, number> = {};
      for (const x of ri) { sum[x.check_id] = (sum[x.check_id] ?? 0) + x.amount; cnt[x.check_id] = (cnt[x.check_id] ?? 0) + 1; }
      if (seq !== loadSeq.current) return;
      setListNg(!!ce); setRows(list); setIssued(sum); setIssuedCount(cnt); setClosedDays(((dr ?? []) as { biz_date: string }[]).map((x) => x.biz_date)); setOver(cutOver);
      setLeftCasts(left.filter((c) => !c.is_active).map(({ id, name }) => ({ id, name }))); // 在籍中なのに名簿に無い人（他店など）は「（不明）」のまま＝推測：自店の伝票では起きない
    };
    await Promise.all([readSums(), readList()]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storeId, range, showVoid]);
  useEffect(() => { if (!refreshKey) void load(); }, [load, refreshKey]);
  const go = (r: HistRange | null) => { setRows(null); setSums(null); setMsg(null); setOkMsg(null); setRange(r && r.kind === "day" && r.from === todayBiz ? null : r); };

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
    setOkMsg(res.text); onVoided(); // ★便 5（A-8）: 知らせは会計履歴の中に出す（卓の一覧は裏で読み直す）
    await load();
  }

  const opts = pastFilterOptionsOf(rows ?? [], seats, [...casts, ...leftCasts.map((c) => ({ id: c.id, name: castName(c.id) }))]); // ★決め 4: 辞めた人も「（退店）」つきで選べる // ★過去の伝票: 絞りの選び肢＝読んだ伝票に出てくる物だけ
  const shown = filterPastRows(rows ?? [], filter);
  const filtered = pastFilterActive(filter);
  const cur = range ?? (todayBiz ? histRangeOf("day", todayBiz, todayBiz) : null);
  const oneDay = !!cur && cur.kind === "day"; const isToday = !!cur && oneDay && cur.from === todayBiz;
  const prev = cur ? histShiftOf(cur, -1, todayBiz) : null, next = cur ? histShiftOf(cur, 1, todayBiz) : null;
  const presetNow = cur ? histPresetNowOf(cur, todayBiz) : null;
  const s = sums && sums !== "ng" ? sums : null; const shares = s ? histMethodSharesOf(s) : [];
  const num = (v: React.ReactNode) => (sums === "ng" ? <span className="ng" data-hist-sums-ng="1">{HIST_READ_NG}</span> : s ? v : <span className="wait">…</span>);

  return (
    <section className="nox-hist" data-closed-checks="1">
      <div className="nox-hist-cards" data-hist-sums={sums === "ng" ? "ng" : s ? "ok" : "wait"}>
        <div className="c"><span className="l">{cur ? histRangeLabelOf(cur) : ""}の売上（取消を除く）</span>{num(<b className="num" data-hist-sales={s?.sales}>{yen(s?.sales ?? 0)}</b>)}</div>
        <div className="c"><span className="l">会計の件数</span>{num(<span><b className="num" data-hist-count={s?.count}>{(s?.count ?? 0).toLocaleString()}</b><small> 件</small></span>)}</div>
        <div className="c pay"><span className="l">支払い方法</span>{num(shares.length === 0 ? <span className="none">入金はありません</span> : (
          <>
            <span className="bar" aria-hidden="true">{shares.map((m) => <i key={m.key} className={m.key} style={{ flexGrow: m.amount }} />)}</span>
            {shares.map((m) => <span key={m.key} className="m" data-hist-method={m.key}><i className={m.key} aria-hidden="true" /><span className="n">{m.label}</span><span className="num">{yen(m.amount)}</span><span className="num p">{m.pct}%</span></span>)}
          </>
        ))}</div>
        <div className="c"><span className="l">割引・無料</span>{num(<span><b className="num" data-hist-discount={s?.discount}>{s && s.discount > 0 ? "−" : ""}{yen(s?.discount ?? 0)}</b><small> {s?.discountCount ?? 0} 件</small></span>)}</div>
      </div>
      {filtered && <p className="nox-hist-note" data-hist-filter-note="1">{HIST_FILTER_NOTE}</p>}
      <div className="nox-hist-bar">
        <div className="day">
          <button type="button" className="b" aria-label="前へ" disabled={!prev} data-hist-prev="1" onClick={() => prev && go(prev)}>‹</button>
          <span data-hist-day="1" className={oneDay ? "d" : "d long"}>{/* D-7: 日付の字を押すとカレンダー（前の日の領収書を出す時に使う） */}
            <DatePicker value={cur?.to ?? ""} max={todayBiz || null} todayYmd={todayBiz || null} ariaLabel="営業日" testId="closed-checks-day" labelText={cur ? histRangeLabelOf(cur) : undefined} onChange={(v) => go(histRangeOf("day", v, todayBiz))} />
          </span>
          <button type="button" className="b" aria-label="次へ" disabled={!next} data-hist-next="1" onClick={() => next && go(next)}>›</button>
        </div>
        <div className="presets" role="group" aria-label="期間">
          {HIST_PRESETS.map((p) => <button key={p.key} type="button" className={presetNow === p.key ? "b on" : "b"} aria-pressed={presetNow === p.key} data-hist-preset={p.key} disabled={!todayBiz} onClick={() => go(histPresetRangeOf(p.key, todayBiz))}>{p.label}</button>)}
        </div>
        <div className="picks" data-past-filters="1">
          <PickList label="卓" value={filter.seatId} options={opts.seats} dataName="past-seat" onChange={(id) => setFilter((f) => ({ ...f, seatId: id }))} />
          <PickList label="キャスト" value={filter.castId} options={opts.casts} dataName="past-cast" onChange={(id) => setFilter((f) => ({ ...f, castId: id }))} />
          <PickList label="お客様" value={filter.customerId} options={opts.customers} dataName="past-customer" disabled={opts.customers.length === 0 && !filter.customerId} onChange={(id) => setFilter((f) => ({ ...f, customerId: id }))} />
          {voidVisible && <label className="v"><input type="checkbox" checked={showVoid} onChange={(e) => { setRows(null); setShowVoid(e.target.checked); }} data-past-void="1" />取消済みも出す</label>}
          {filtered && <button type="button" className="b" onClick={() => setFilter(PAST_FILTER_NONE)}>絞りを外す</button>}
        </div>
      </div>
      <div className="nox-hist-head">
        <h3>会計の一覧</h3>
        {cur && rows !== null && !listNg && <span data-past-note="1">{histHeadTextOf({ range: cur, shown, filtered, voidShown: voidVisible && showVoid, over })}</span>}
        <span data-closed-hint="1"><HelpQ word="説明">{closedListHintOf(!!cur && cur.to === todayBiz, isManagerUp)}</HelpQ></span>
      </div>
      {opts.hiddenCustomers && <p className="nox-hist-note">お客様の名前は、顧客の権限のある人にだけ出ます。</p>}
      {okMsg && <Message kind="success" style={{ margin: "0 0 6px" }}><span data-hist-voided="1">{okMsg}</span></Message>}
      {over && rows !== null && rows.length > 0 && <Message kind="error" style={{ margin: "0 0 6px" }}><span data-past-over="1">{pastOverTextOf(rows[rows.length - 1], cut)}</span></Message>}{/* ★決め 2: 切れている事が分かる字・★14:07 の 1: 警告は赤（Message の error・部品の色は変えない） */}
      {closedDays.length > 0 && <p className="nox-hist-note" data-hist-closed-note="1">{HIST_CLOSED_NOTE}</p>}
      {isToday && closedDays.includes(todayBiz) && <Message kind="warn" style={{ margin: "0 0 6px" }}>{closedDayNoticeOf(todayBiz, isManagerUp)}</Message>}
      {listNg ? <Message kind="error">会計の一覧を読めませんでした。もう一度開いてください。</Message>
        : rows === null ? <Loading />
        : rows.length === 0 ? <p className="nox-hist-none">この期間の会計済みの伝票はありません。</p>
        : shown.length === 0 ? <p className="nox-hist-none" data-past-none="1">絞りに合う伝票はありません。</p>
        : (
          <div className="nox-hist-tb">
            <div className="r hd" aria-hidden="true"><span>時刻</span><span>卓</span><span>人数</span><span>お客様・指名</span><span>支払い</span><span>状態</span><span className="tot">合計</span><span /></div>
            {shown.map((r) => {
              const rd = pastRowDayOf(r, cut); const isVoid = r.status === "void"; // ★過去の伝票: 行の営業日（期間を広げた時の日付・領収書の窓の見出し・取消の可否）
              const cs = r.custs.flatMap((c) => (c.name ? [sama(c.name)] : [])).join("・");
              const nom = r.noms.filter((n) => n.nominated).map((n) => castName(n.id)).join("・"), free = r.noms.filter((n) => !n.nominated).map((n) => castName(n.id)).join("・");
              const who = [cs, nom ? `指名 ${nom}` : "", free ? `着席 ${free}` : ""].filter(Boolean).join("／");
              return (
                <div key={r.id} className={isVoid ? "r void" : "r"} data-closed-check={r.id} data-past-row-status={r.status}>
                  <span className="tm num">{!oneDay && <small>{histDateLabelOf(rd)}</small>}{span(r)}</span>
                  <b className="st">{seatName(r.seat_id)}</b>
                  <span className="pp">{r.people ? `${r.people} 名` : "—"}</span>
                  <span className="who" data-past-who="1">{who || (isVoid ? "" : "—")}{isVoid && <span className="why">取消の理由：{r.void_reason || "—"}</span>}</span>
                  <span className="pay">{r.methods.map((m) => payMethodJa(m)).join("・") || "—"}</span>
                  <span className="ss"><em className={isVoid ? "bad" : "ok"}>{pastStatusJa(r.status)}</em></span>
                  <span className="tot"><b className="num">{yen(r.total)}</b>{!isVoid && (issued[r.id] ?? 0) > 0 && <small>領収書 {yen(issued[r.id])}</small>}</span>
                  <span className="bt" data-past-btns="1">
                    <button type="button" className="b" onClick={() => setDetail(r)} data-past-open={r.id}>中身</button>
                    {!isVoid && <button type="button" className="b" disabled={(issued[r.id] ?? 0) >= r.total} data-hist-receipt={r.id} onClick={() => onReceipt(r.id, r.total, rd === todayBiz ? undefined : rd)}>領収書</button>}
                    {pastVoidableOf(r, isManagerUp, todayBiz, cut) && <button type="button" className="b bad" data-hist-void-open={r.id} onClick={() => { setTarget(r); setReason(""); setChip(null); setMsg(null); setOkMsg(null); }}>取消</button>}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      {msg && !target && <Message kind="error">{msg}</Message>}
      {detail && (
        <PastCheckDetail row={detail} bizDay={pastRowDayOf(detail, cut)} cutoffHm={cut} seatName={seatName(detail.seat_id)} castName={castName} isManagerUp={isManagerUp}
          onClose={() => setDetail(null)}
          onReceipt={detail.status === "closed" && (issued[detail.id] ?? 0) < detail.total ? () => { const d0 = detail; const rd = pastRowDayOf(d0, cut); setDetail(null); onReceipt(d0.id, d0.total, rd === todayBiz ? undefined : rd); } : null} />
      )}
      {target && (
        <Modal onClose={() => { if (!busy) setTarget(null); }}>
          <h3 style={{ ...t.cardTitle, margin: "0 0 8px" }}>会計済みの伝票を取り消す</h3>
          <p style={{ fontSize: 14, margin: "0 0 8px", lineHeight: 1.7 }}>
            {seatName(target.seat_id)}・{span(target)}・<b className="num">{yen(target.total)}</b><br />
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
