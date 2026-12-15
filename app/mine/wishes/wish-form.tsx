"use client";

// ★便 AX（裁定290・2026-09-24）: 希望シフトの提出＝月グリッドのカレンダー形式（旧 input type=date の単発フォームは撤去）。
//   活性日＝今日（営業日）〜来月の末日 ∧ 定休日でない ∧ 提出済み（pending／accepted）でない（★裁定589-d・0277・R2b: 期間の柵＝shift_open_periods_mine は外した）。
//   休みの希望（off_only）は、締切（店の設定 wish_off_deadline_days／_hm・無い時 3 日前 21:00・lib/nox/mine/wish-deadline）を過ぎた日と確定のある日も押せない（理由の字）。
//   定休日＝cast が呼べる shift_is_closed_day（boolean のみ）をタップ時に確認（月全日を先に問い合わせない＝仮決め）。
//   営業時間＝cast は store_business_hours を読めない（RLS パターン2）ため一括既定 20:00〜26:00（従来と同値）＋日別の上書き。
//   提出＝選択日を昇順に既存 shift_wish_submit を逐次（新 RPC なし・非原子）。失敗は rpcErrJa で和文・赤で残し再提出可（裁定281 の型）。
//   取り下げ＝既存 shift_wish_withdraw（WithdrawButton）のまま。1 日 1 枠は DB の部分 unique が守る。
import { bizDateOf } from "@/lib/nox/biz-date"; // ★0277（R2b）: 今日＝営業日（DB の biz_date_of と同じ・締めの時刻をまたいだ夜中は前の日）
import HelpQ from "@/components/nox/help/help-q"; // ★字の便 3（相談役 12/15）
import TimeInput from "@/components/ui/time-input"; // ★便 M5b M-51: 時刻欄の共通部品（時計アイコン・時と分を選ぶ・翌の表示）
import { useCallback, useEffect, useState } from "react";
import { hmLabelOf, hmRangeErrorOf } from "@/lib/nox/time/hhmm"; // ★裁定318（便 X-9-2）: 時刻入力の共通部品（blur で HH:MM に正規化）
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import * as t from "@/lib/nox/ui/theme";
import { Message, type MessageKind } from "@/components/ui/toast"; // ★裁定281（便 U）: メッセージ表示の共通部品
import { rpcErrJa } from "@/lib/nox/ui/rpc-err";
import { mdDowOf } from "@/lib/nox/shift/staff-place";
import {
  DEFAULT_END, DEFAULT_START, activeDaysOf, composeSubmissions, isLiveWish, monthAfterOf, monthCellsOf, selectionAfterSubmit, setOverride,
  summarizeResults, timesValid, toggleDay, wishMarkOf, type Selection, type SubmitResult, type WishLike,
} from "@/lib/nox/mine/wish-calendar";
// ★裁定589-d・e（0277・R2b）: 受付の式（今日〜来月の末日・休みの締切・確定の日）＝DB の shift_wish_submit と同じ形の純関数
import { OFF_BLOCK_TEXT, offBlockedDaysOf, outOfRangeNoteOf, wishLastDayOf } from "@/lib/nox/mine/wish-deadline";
import { WISH_OFF_DEADLINE_DEFAULT, wishOffDeadlineLabelOf, type WishOffDeadline } from "@/lib/nox/store/mine-settings";
import WithdrawButton, { WISHES_CHANGED_EVENT, WITHDRAW_OFF_DONE } from "./withdraw-button";
import MonthNav, { useYmQuery } from "@/components/nox/month-nav"; // ★裁定306-4／306-6: 年月見出し＋前月／翌月／今月＝確定タブと同じ部品・?ym 同期
// ★裁定326-7／追補2-4（0160・便 M4-1）: 店設定 shift_request_mode。'off_only'＝休み希望（kind 'off'・時刻なし＝時間欄を出さない）。'shift'＝従来（kind 'work'）
import { wishNeedsTimes, wishPageTextOf, wishRowLabelOf, wishSubmitArgsOf, type WishMode } from "@/lib/nox/mine/wish-mode";
import { DAY_STATE_ORDER, HOLIDAY_MARK, dayStateLabelOf, dayStateOf, type DayShift } from "@/lib/nox/mine/day-state";
import { closedDaysOfMonth, probeDaysOf } from "@/lib/nox/mine/closed-days"; // ★M-188 // ★便 GV-C C-14（GV-60・裁定403）: 日の状態 7 種
import { rules0175On } from "@/lib/nox/rules-0175/flag"; // ★便 P175-prep P-4
import { availFormOf, fixedOffConflictOf, wishDefaultOf, type AvailForm, type AvailRow, type AvailTerms } from "@/lib/nox/rules-0175/availability"; // ★便 P175-prep P-4（裁定397＋413）

const DOW = ["日", "月", "火", "水", "木", "金", "土"];
const btnLight: React.CSSProperties = { ...t.btnGhost, ...t.btnSm };

export default function WishForm({ mode = "shift", cutoff = "06:00", offDeadline = WISH_OFF_DEADLINE_DEFAULT }: { mode?: WishMode; cutoff?: string; offDeadline?: WishOffDeadline }) {
  const needsTimes = wishNeedsTimes(mode);
  const router = useRouter();
  const nowMs = Date.now();
  const today = bizDateOf(new Date(nowMs).toISOString(), cutoff); // ★0277: 営業日の今日
  const lastDay = wishLastDayOf(today); // ★0277（590-Q4）: 来月の末日まで
  const [month, setMonth] = useState(today.slice(0, 7));
  useYmQuery(month, setMonth); // ★306-1／306-4: ?ym と同期
  const [wishes, setWishes] = useState<WishLike[]>([]);
  const [monthShifts, setMonthShifts] = useState<Map<string, NonNullable<DayShift>>>(new Map()); // ★GV-60: 表示月の自分のシフト（過去月も＝確定実績）
  const [sel, setSel] = useState<Selection>({});
  const [defStart, setDefStart] = useState(DEFAULT_START);
  const [defEnd, setDefEnd] = useState(DEFAULT_END);
  const [msg, setMsg] = useState<{ kind: MessageKind; text: string } | null>(null);
  const [failed, setFailed] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [storeId, setStoreId] = useState<string | null>(null);
  const [closedDates, setClosedDates] = useState<Set<string>>(new Set());
  const [holidayDates, setHolidayDates] = useState<Set<string>>(new Set()); // ★2026-11-22（相談役 19:40 の 1-a）: 臨時休業の日（札「休業」）
  const [checkedDates, setCheckedDates] = useState<Set<string>>(new Set());
  const [focus, setFocus] = useState<string | null>(null); // 提出済みの日をタップ＝取り下げ導線
  // ★便 P175-prep P-4（裁定397＋413・0175 v2 ★9）: 基本の働き方（本人）＝曜日ごとの既定時間と固定休。フラグ false＝読まない（null）＝既定値は従来 20:00〜26:00
  const [avail, setAvail] = useState<AvailForm | null>(null);
  useEffect(() => {
    if (!rules0175On()) return;
    let alive = true; const sb = createClient();
    void (async () => {
      const { data: mid } = await sb.rpc("auth_membership_id"); // ★M-87（2026-11-05）: 本人は memberships を読めない（RLS）＝RPC で解く
      const m = typeof mid === "string" ? { id: mid } : null;
      if (!m?.id) return;
      const [{ data: rows }, { data: terms }] = await Promise.all([
        sb.from("availability").select("dow, avail, from_min, to_min, memo").eq("membership_id", m.id as string),
        sb.from("availability_terms").select("week_days_target, fixed_off_dows, effective_from, memo").eq("membership_id", m.id as string).maybeSingle(),
      ]);
      if (alive) setAvail(availFormOf((rows ?? []) as Partial<AvailRow>[], (terms ?? null) as Partial<AvailTerms> | null));
    })();
    return () => { alive = false; };
  }, []);
  const availConflicts = avail ? [...new Set(Object.keys(sel).map((ymd) => fixedOffConflictOf(avail, ymd)).filter((x): x is string => !!x))] : [];

  // ★0277（R2b）: 期間の読み（shift_open_periods_mine）は外した＝最初に開く月は今日の月（?ym があればそれ＝useYmQuery）
  // 自分の cast 行から店を解決（cast はパターン1＝自分の行のみ返る）
  useEffect(() => {
    const supabase = createClient();
    void supabase.from("casts").select("store_id").limit(1)
      .then(({ data }) => setStoreId((data?.[0]?.store_id as string | undefined) ?? null));
  }, []);
  // 表示月の自分の希望（RLS＝自分の行のみ）＝提出済みの印と活性日の判定
  const loadWishes = useCallback(async () => {
    const supabase = createClient();
    const [{ data }, { data: sh }] = await Promise.all([
      supabase.from("shift_wishes").select("id, date, start_hm, end_hm, status, kind")
        .gte("date", `${month}-01`).lt("date", `${monthAfterOf(month, 1)}-01`).order("date"),
      supabase.from("shifts").select("date, start_hm, end_hm, status") // ★GV-60: 自分の行（RLS）
        .gte("date", `${month}-01`).lt("date", `${monthAfterOf(month, 1)}-01`),
    ]);
    setWishes((data ?? []) as WishLike[]);
    const m = new Map<string, NonNullable<DayShift>>();
    for (const r of ((sh ?? []) as { date: string; start_hm: string; end_hm: string; status: string }[])) { const cur = m.get(r.date); if (!cur || r.status === "confirmed") m.set(r.date, r); }
    setMonthShifts(m);
  }, [month]);
  useEffect(() => { void loadWishes(); }, [loadWishes]);
  // ★M-188（2026-11-12 Agoora）: 月を開いたときにその月の定休日を先に出す（マスに「定休」）＝曜日ごとに 1 日ずつ shift_is_closed_day＋特別日を重ねる（lib/nox/mine/closed-days.ts）
  useEffect(() => {
    if (!storeId) return;
    let alive = true;
    void (async () => {
      const supabase = createClient();
      const { data: sp } = await supabase.from("store_special_days").select("day, kind").eq("store_id", storeId)
        .gte("day", `${month}-01`).lt("day", `${monthAfterOf(month, 1)}-01`);
      const specials = ((sp ?? []) as { day: string; kind: string }[]);
      const probes = [...probeDaysOf(month, specials.map((s) => s.day)).entries()];
      const res = await Promise.all(probes.map(([, d]) => supabase.rpc("shift_is_closed_day", { p_store_id: storeId, p_date: d })));
      const dows = new Set<number>(probes.filter((_, i) => res[i].data === true).map(([w]) => w));
      if (alive) { setClosedDates(closedDaysOfMonth(month, dows, specials)); setHolidayDates(new Set(specials.filter((x) => x.kind === "closed").map((x) => x.day))); } // ★2026-11-22（相談役 19:40 の 1-a）: 臨時休業の日は札「休業」
    })();
    return () => { alive = false; };
  }, [month, storeId]);
  // ★M-162（2026-11-11）: 取り下げ（WithdrawButton）の成功で読み直す＝一覧・日付の詳細・カレンダーが再読込なしで一致・取り下げた後は「もう一度提出できます」
  useEffect(() => {
    const on = (e: Event) => { void loadWishes(); const k = (e as CustomEvent<{ kind?: string | null }>).detail?.kind; setMsg({ kind: "success", text: k === "off" ? WITHDRAW_OFF_DONE : "希望を取り下げました。もう一度提出できます" }); }; // ★r3 327: 休みの希望は締切の後は出し直せない
    window.addEventListener(WISHES_CHANGED_EVENT, on);
    return () => window.removeEventListener(WISHES_CHANGED_EVENT, on);
  }, [loadWishes]);

  const cells = monthCellsOf(month);
  // ★0277（589-e・590-Q2・Q5）: 休みの希望だけ＝締切を過ぎた日と確定のある日は押せない（理由は OFF_BLOCK_TEXT）。出勤の希望は締切なし
  const confirmedDates = new Set([...monthShifts.entries()].filter(([, s]) => s.status === "confirmed").map(([d]) => d));
  const offBlocked = needsTimes ? new Map<string, keyof typeof OFF_BLOCK_TEXT>() : offBlockedDaysOf({ cells, today, lastDay, deadline: offDeadline, nowMs, confirmedDates });
  const active = activeDaysOf({ cells, wishes, closedDates, today, lastDay, blocked: offBlocked });
  const wishOn = (ymd: string) => wishes.find((w) => w.date === ymd && isLiveWish(w.status)) ?? wishes.find((w) => w.date === ymd) ?? null;
  const selDates = Object.keys(sel).sort();

  // タップ＝選択／解除。定休日はタップ時に 1 回だけ問い合わせて非活性にする（boolean のみ・失敗時は選べる＝二層目は RPC 'closed day'）
  async function tap(ymd: string) {
    if (busy) return;
    const w = wishOn(ymd);
    if (w && isLiveWish(w.status)) { setFocus(focus === ymd ? null : ymd); return; }
    setFocus(null);
    if (!active.has(ymd)) return;
    if (storeId && !checkedDates.has(ymd)) {
      const supabase = createClient();
      const { data } = await supabase.rpc("shift_is_closed_day", { p_store_id: storeId, p_date: ymd });
      setCheckedDates((s) => new Set(s).add(ymd));
      if (data === true) { setClosedDates((s) => new Set(s).add(ymd)); setMsg({ kind: "warn", text: `${mdDowOf(ymd)} は${holidayDates.has(ymd) ? "臨時休業" : "定休日"}です（提出できません）` }); return; }
    }
    setMsg(null);
    setFailed((f) => { const n = { ...f }; delete n[ymd]; return n; });
    setSel((s) => toggleDay(s, ymd, active)); // ★便 AY2（裁定290-1）: 提出済み（pending／accepted）等の非活性日は純関数側でも選択しない
  }

  // ★290-3: 選択日ごとに既存 shift_wish_submit を昇順に逐次（非原子）。失敗は和文で残し再提出可
  // ★裁定318 追補（便 X-10-3）: 範囲外（開始は 23 時まで・終了は 47 時まで・分は 59 まで）が 1 つでもあれば提出できない
  const hmBad = needsTimes && (hmRangeErrorOf(defStart, 23) !== null || hmRangeErrorOf(defEnd) !== null
    || selDates.some((ymd) => { const o = sel[ymd] as { start?: string; end?: string } | null | undefined; return !!o && (hmRangeErrorOf(o.start ?? "", 23) !== null || hmRangeErrorOf(o.end ?? "") !== null); }));
  async function submitAll() {
    if (busy || selDates.length === 0) return;
    if (needsTimes && !timesValid({ start: defStart, end: defEnd })) { setMsg({ kind: "error", text: "一括の時間は 開始 00:00〜23:59・終了 00:00〜47:59 で入力してください" }); return; }
    const rows0 = composeSubmissions(sel, { start: defStart, end: defEnd });
    // ★便 P175-prep P-4: 日別の上書きが無い日は、その曜日の基本の時間帯を既定に（avail が null＝従来どおり一括既定）
    const rows = avail ? rows0.map((r) => { const o = sel[r.date]; if (o && (o.start || o.end)) return r; const dft = wishDefaultOf(avail, new Date(`${r.date}T00:00:00Z`).getUTCDay(), { start: defStart, end: defEnd }); return dft ? { ...r, start_hm: dft.start, end_hm: dft.end } : r; }) : rows0;
    const bad = needsTimes ? rows.find((r) => !timesValid({ start: r.start_hm, end: r.end_hm })) : undefined;
    if (bad) { setMsg({ kind: "error", text: `${mdDowOf(bad.date)} の時間が正しくありません（開始 00:00〜23:59・終了 00:00〜47:59）` }); return; }
    setBusy(true); setMsg(null);
    const supabase = createClient();
    const results: SubmitResult[] = [];
    for (const r of rows) {
      // ★M4-1: 'off_only' は時刻 null＋kind 'off'・'shift' は時刻＋kind 'work'（0160 の 4 引数）
      const { error } = await supabase.rpc("shift_wish_submit", wishSubmitArgsOf(r, mode));
      if (error) {
        const text = error.message.includes("closed day") ? (holidayDates.has(r.date) ? "臨時休業です（希望を提出できません）" : "定休日です（希望を提出できません）")
          : error.message.includes("bad time") ? "時刻の形式が不正です（例 2000・20:00／開始 00:00〜23:59・終了 00:00〜47:59）"
          : rpcErrJa(error.message);
        results.push({ date: r.date, ok: false, err: text });
      } else results.push({ date: r.date, ok: true });
    }
    const sum = summarizeResults(results);
    setSel((s) => selectionAfterSubmit(s, results));
    setFailed(Object.fromEntries(sum.failed.map((f) => [f.date, f.err])));
    setMsg({ kind: sum.kind, text: sum.text });
    setBusy(false);
    await loadWishes();
    router.refresh();
  }

  // ★M-180（2026-11-12・Agoora 撮影 PC 1879）: 時刻欄は中身（時計＋「翌02:00」）の幅に合わせる＝固定 76／72px だと「翌02:00」が右へはみ出して注記に重なっていた
  const timeBox: React.CSSProperties = { width: "auto" };
  const focusWish = focus ? wishOn(focus) : null;

  return (
    <>
      {/* ★0277（R2b・589-e）: 期間の案内（募集中: …）は外した。休みの希望だけ締切の字（SPEC 3「休みの希望の締切：出勤日の N 日前 HH:MM」） */}
      {!needsTimes && (
        <Message kind="info" style={{ margin: "0 0 10px" }} className="nox-wish-off-deadline">{wishOffDeadlineLabelOf(offDeadline)}<HelpQ spot="mine.wish_deadline" /></Message>
      )}
      {/* ★306-4／306-6: 年月見出し＋前月／翌月／今月＝共用部品。出せる範囲（今日〜来月の末日）の外へも移動できる（注記＝outOfRangeNoteOf） */}
      <MonthNav ym={month} today={today} heading="b" disabled={busy} onChange={(m) => { setMonth(m); setFocus(null); }}
        note={outOfRangeNoteOf(active.size, month, today, lastDay)}
        right={<span style={{ fontSize: 10.5, color: "var(--v2-muted)" }}>出せる日をタップで選択・もう一度で解除</span>} />
      {/* ★290-1／AU3: 月グリッド＝button.nox-cald・≤899 は 7 列を収める（.nox-calgrid--fit） */}
      <div className="nox-calgrid nox-calgrid--fit">
        {DOW.map((d) => <div key={d} className="nox-calh">{d}</div>)}
        {cells.map((ymd, i) => {
          if (!ymd) return <div key={`w${i}`} />;
          const w = ymd < today ? undefined : wishOn(ymd); // ★字の便 3（Agoora 12/15 の決め）: 過ぎた日の希望はどの状態でも出さない（シフトの印は今のまま）
          const mark = wishMarkOf(w?.status);
          const on = ymd in sel;
          const isActive = active.has(ymd);
          const err = failed[ymd];
          const disabled = !isActive && !(w && isLiveWish(w.status));
          const blk = offBlocked.get(ymd); // ★0277: 休みの締切を過ぎた日・確定のある日（休みの希望だけ）
          const ds = dayStateOf({ wish: w as { status: string; kind?: string | null; start_hm?: string | null; end_hm?: string | null } | null, shift: monthShifts.get(ymd), open: isActive, closed: closedDates.has(ymd), holiday: holidayDates.has(ymd) }); // ★GV-60 ★2026-11-22: 臨時休業は「休業」
          const cls = ["nox-cald", on ? "sel" : "", ymd < today ? "past" : "", ymd === today ? "today" : "", err ? "ng" : "", w && isLiveWish(w.status) ? "ok" : ""].filter(Boolean).join(" ");
          return (
            <button key={ymd} type="button" className={cls} data-day-state={ds.key} data-off-blocked={blk} disabled={disabled || busy} onClick={() => void tap(ymd)}
              style={{ minHeight: 56, ...(err ? { outline: "2px solid var(--bad)", outlineOffset: -2 } : {}), ...(focus === ymd ? { outline: "2px solid var(--gold)", outlineOffset: -2 } : {}) }}
              title={err ? `${mdDowOf(ymd)}: ${err}` : blk && !(w && isLiveWish(w.status)) ? `${mdDowOf(ymd)}: ${OFF_BLOCK_TEXT[blk]}` : `${mdDowOf(ymd)}: ${ds.mark === HOLIDAY_MARK ? "臨時休業" : dayStateLabelOf(ds.key, mode)}${ds.mark && ds.mark !== HOLIDAY_MARK ? `（${ds.mark}）` : ""}${mark ? `・${mark}` : ""}`}>
              <span className="nox-cald-n num">{Number(ymd.slice(8))}</span>
              {!on && ds.mark && <span className="nox-dstext num">{ds.mark}</span>}{/* ★GV-60: 確定／確認待ち＝時刻・審査中＝「希望」・休み希望＝「休み」・見送り */}
              {!on && !ds.mark && blk === "deadline" && <span className="nox-dstext">締切</span>}{/* ★0277: 締切を過ぎた日（理由は下の注と title） */}
              {on && <span className="num" style={{ fontSize: 8.5, color: "var(--champ)" }}>{needsTimes && sel[ymd] ? `${sel[ymd]!.start}-` : needsTimes ? "選択" : "休み"}</span>}
              {err && <span style={{ fontSize: 8.5, color: "var(--bad)" }}>失敗</span>}
            </button>
          );
        })}
      </div>
      {/* ★便 GV-C C-14（GV-60・裁定403）: 凡例＝345 の語（/shift 月表示と同じ色規則） */}
      <div className="nox-dslegend" data-day-legend="1">
        {DAY_STATE_ORDER.map((k) => (
          <span key={k} className="it"><span className="sw" data-day-state={k} />{dayStateLabelOf(k, mode)}</span>
        ))}
      </div>
      <p style={{ fontSize: 10.5, color: "var(--v2-muted)", margin: "6px 0 0" }} data-wish-marks-q="1"><HelpQ spot="mine.wish_marks" /></p>{/* ★字の便 3（12/15）: 印の説明は消して［？］（NX-0243） */}
      {/* ★0277（589-e・590-Q2・Q5）: 表示の月に押せない休みの日があれば理由を 1 行ずつ（締切＝店に連絡・確定＝欠勤の連絡） */}
      {(["deadline", "confirmed"] as const).filter((r) => [...offBlocked.values()].includes(r)).map((r) => (
        <p key={r} data-off-blocked-note={r} style={{ fontSize: 11, color: "var(--bad)", margin: "4px 0 0" }}>{r === "deadline" ? "「締切」の日：" : "確定のある日："}{OFF_BLOCK_TEXT[r]}</p>
      ))}

      {/* 提出済みの日をタップ＝既存の取り下げ（pending のみ） */}
      {focusWish && (
        <div className="nox-inset" style={{ padding: "8px 12px", marginTop: 8, display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
          <span className="num" style={{ fontSize: 12.5 }}>{mdDowOf(focusWish.date)} {wishRowLabelOf({ kind: (focusWish as { kind?: string | null }).kind, start_hm: focusWish.start_hm, end_hm: focusWish.end_hm })}</span>
          <span style={{ fontSize: 12, color: "var(--sub)" }}>{wishMarkOf(focusWish.status)}</span>
          {focusWish.status === "pending" && <WithdrawButton wishId={focusWish.id} kind={(focusWish as { kind?: string | null }).kind ?? null} />}
        </div>
      )}

      {/* ★290-2: 時間 一括（既定 20:00〜26:00）＋選択日の一覧（日別上書き） */}
      <div className="nox-inset" style={{ padding: "10px 12px", marginTop: 10 }}>
        {needsTimes ? (
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <b style={{ fontSize: 12.5 }}>時間（一括）</b>
          <TimeInput value={defStart} onChange={setDefStart} maxHour={23} placeholder="20:00" ariaLabel="開始（一括）" style={timeBox} disabled={busy} />
          <span style={{ fontSize: 13, color: "var(--sub)" }}>〜</span>
          <TimeInput value={defEnd} onChange={setDefEnd} placeholder={hmLabelOf("26:00")} ariaLabel="終了（一括）" style={timeBox} disabled={busy} />{/* ★便 D M-106: 表示は「翌02:00」（26:00 は出さない） */}
          <span style={{ fontSize: 10.5, color: "var(--v2-muted)", flexBasis: "100%" }} data-wish-bulk-note="1">日ごとに変えるときは下で上書き</span>{/* ★M-180: 注記は次の行（入力と重ならない） */}
        </div>
        ) : (
        <b style={{ fontSize: 12.5 }}>休みたい日（時間は入力しません）</b>
        )}{/* ★M4-1（326-7）: 'off_only' は時間欄を出さない */}
        {selDates.length === 0 ? (
          <p style={{ fontSize: 12, color: "var(--sub)", margin: "8px 0 0" }}>カレンダーで日を選んでください。</p>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 4, marginTop: 8 }}>
            {selDates.map((ymd) => {
              const o = sel[ymd];
              return (
                <div key={ymd} style={{ display: "grid", gap: 4, fontSize: 12.5, padding: "4px 0", borderBottom: "1px solid var(--line2)" }} data-wish-day-row={ymd}>{/* ★便 D M-106（2026-11-05・Agoora 実機）: 375 幅ではみ出さない＝日付 1 行目・時刻 2 つと「外す」2 行目 */}
                  <span className="num" style={{ color: failed[ymd] ? "var(--bad)" : "var(--ink)", fontWeight: 700 }}>{mdDowOf(ymd)}{!needsTimes && <span style={{ color: "var(--sub)", fontWeight: 400, marginLeft: 8 }}>休み</span>}</span>
                  <span style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap", minWidth: 0 }}>
                  {needsTimes && (<>
                  <TimeInput value={o?.start ?? ""} maxHour={23} placeholder={hmLabelOf(defStart)} ariaLabel={`${mdDowOf(ymd)} 開始`} style={timeBox} disabled={busy}
                    onChange={(v) => setSel((s) => setOverride(s, ymd, { start: v, end: o?.end ?? "" }))} />
                  <span style={{ color: "var(--sub)" }}>〜</span>
                  <TimeInput value={o?.end ?? ""} placeholder={hmLabelOf(defEnd)} ariaLabel={`${mdDowOf(ymd)} 終了`} style={timeBox} disabled={busy}
                    onChange={(v) => setSel((s) => setOverride(s, ymd, { start: o?.start ?? "", end: v }))} />{/* ★M-106: 終了の表示は一括と同じ「翌02:00」（TimeInput の表示規則） */}
                  {o && (o.start || o.end) && <button type="button" style={{ ...btnLight, padding: "2px 8px" }} disabled={busy} onClick={() => setSel((s) => setOverride(s, ymd, null))}>一括に戻す</button>}
                  </>)}
                  <button type="button" style={{ ...btnLight, padding: "2px 8px", marginLeft: "auto" }} disabled={busy} onClick={() => { setSel((s) => toggleDay(s, ymd)); setFailed((f) => { const n = { ...f }; delete n[ymd]; return n; }); }}>外す</button>
                  </span>
                  {failed[ymd] && <span style={{ fontSize: 11, color: "var(--bad)" }}>{failed[ymd]}</span>}
                </div>
              );
            })}
          </div>
        )}
        {availConflicts.length > 0 && <p data-avail-conflict="1" style={{ fontSize: 12, color: "var(--champ)", margin: "8px 0 0" }}>注意: {availConflicts.join("・")}（提出はできます）</p>}{/* ★便 P175-prep P-4: 固定休と矛盾する希望の印 */}
        <div className="nox-actions" style={{ marginTop: 10 }}>
          {/* ★318 追補: 一括・日別のどれかが範囲外なら提出を非活性 */}
          <button type="button" disabled={busy || selDates.length === 0 || hmBad} onClick={() => void submitAll()}
            style={{ ...t.btnGold, padding: "8px 16px", opacity: busy || selDates.length === 0 || hmBad ? 0.7 : 1 }}>
            {busy ? "提出中…" : `${selDates.length} 日を提出`}
          </button>
        </div>
        {msg && <Message kind={msg.kind} onDismiss={() => setMsg(null)}>{msg.text}</Message>}
      </div>
    </>
  );
}
