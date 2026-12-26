"use client";

// 顧客一覧ボード（F3b-A 塊1＋B-3 休眠込み）。一覧＝customer_list_summary RPC（可視スコープ・churn 判定とも
// RPC 内確定＝アプリ側で再判定しない）。絞り込み（churn/検索）はクライアント側・店絞りは owner のみ p_store_id 再取得。
// 行タップ＝顧客詳細（塊2）への遷移構造。書込ボタンなし（登録/編集/担当割当は塊2）。
// B-3（mig0030）: 「休眠客を含む」トグル＝p_include_dormant を常に明示 boolean で送る（規約7 同列）。
// 既定 OFF=従来・状態は画面ローカル（永続化しない）。休眠行は詳細ヘッダと同型の休眠 pill。
// 掘り起こし＝休眠込み時のみ「来店が古い順」ソート（クライアント側 sort・RPC の既定順は触らない。
// 来店なし（last_visit null）は掘り起こし対象外に近いため末尾に置く）。可視スコープは RPC CTE が担保＝
// cast は RPC 側で true でも休眠不可視（段23-3 実測）・UI でもトグルを出さない（canDormant 一次ガード）。
import HelpQ from "@/components/nox/help/help-q"; // ★見やすさ 1 の後半: 長い説明は「ⓘ 説明」（番号なしの HelpQ＝店の画面で InfoTip を直に使わない e(7c)）
import { jstToday, jstThisMonth, jstTodayPlus } from "@/lib/nox/jst-today"; // ★起票145: JST の今日・今月（UTC だと 0:00〜9:00 が JST の昨日）
import { LoadMoreBar, useLoadMore } from "@/components/ui/load-more"; // ★便 M5b M-60
import Loading from "@/components/ui/loading"; // ★M-135: 読み込み中の表示の共通部品
import { useRowFlash } from "@/lib/nox/ui/use-row-flash"; // ★M-135: 保存した行を一瞬強調
import AddButton from "@/components/ui/add-button"; // ★便 M5b M-55
import { useCallback, useEffect, useMemo, useState } from "react";
import PageHead from "@/components/ui/page-head";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import DatePicker from "@/components/ui/date-picker"; // ★日付の欄の便（12/26）
import * as t from "@/lib/nox/ui/theme";
import { TelLink } from "@/components/ui/responsive-kit"; // ★裁定381（GV-B W-10）
import CastAvatar from "@/components/ui/cast-avatar";
import Modal from "@/components/ui/modal";
import Picker from "@/components/nox/picker";
import { rules0175On, totalSpendLabelOf } from "@/lib/nox/rules-0175/flag"; // ★連続便 3 追補 P-9
import { KEEP_EMPTY_NOTE, keepStatusLabelOf, keepUpdateErrJa, type KeepEditLevel } from "@/lib/nox/rules-0175/keeps"; // ★便 5
import KeepList from "@/components/nox/keep-list"; // ★連続便 3 追補 P-9（裁定419 候補）

import { rpcErrJa as rpcErrJaCommon } from "@/lib/nox/ui/rpc-err"; // ★N2-2（2026-09-18）: 生の RPC 語の日本語化（写像に無い語は「処理できませんでした（コード: …）」）
import Toast, { Message } from "@/components/ui/toast"; // ★裁定281（便 U）: メッセージ表示の共通部品
import { CUST_PERIODS, custPeriodFromSearch, custPeriodShortOf, custPeriodSort, custStatLabelsOf, type CustPeriod } from "@/lib/nox/customers/period"; // ★便 11 紙 B（12/17）: 期間の切り替え
import { errJa } from "@/lib/nox/errors"; // ★裁定467（M-126）: 利用者向けの文言は辞書 1 本
type Store = { id: string; name: string };
type Cast = { id: string; name: string; store_id: string; is_active: boolean };
type Row = {
  customer_id: string; name: string; furigana: string | null; cast_id: string | null;
  is_active: boolean; visits: number; last_visit: string | null; total_spend: number;
  active_bottles: number; open_receivable: number; days_since: number | null;
  churn_tier: "none" | "mid" | "high";
  period_visits: number; period_spend: number; // ★便 11 紙 B（mig 0354）: 選んだ期間の回数と金額（全期間の列は上のまま）
};
// 段U2: セグメントに「新規/リピート」を追加。churn は RPC 側の判定（churn_tier）をそのまま使い、
//   new/repeat は既存 visits の閾値だけで出し分ける（★新しい離反判定は作らない・相談役メモ①の「新規 visits≤1」）。
type Tier = "all" | "risk" | "new" | "repeat";
// 段U2: 詳細ペインで使う既存 RPC の返り（席・指名は customer_visit_history に元から含まれる＝実測済み）
type Visit = {
  check_id: string; visited_at: string; total: number;
  seat_name: string | null; nom_casts: string[] | null; status: string;
};
// E8-3 #7（mig0094）: 残量%・保管期限・棚番号（表示＋bottle_keep_update モーダル）
type Bottle = {
  id: string; product_id: string | null; status: string; opened_at: string | null; note: string | null;
  remaining_pct: number | null; expires_on: string | null; shelf_no: string | null;
  bottle_name: string | null; // ★起票180: 手で入れたボトル名（この窓では出さない・変えない＝保存のときに今の値をそのまま送るためだけに読む）
};
// E8-3 #5/#6/#2: 右ペインのプロフィール材料（tel/prefs/grade を追加取得・表示専用）
//   E8-6（mig0096）: store_id を追加取得＝来店傾向 RPC（store_hourly_aggregate）の p_store_id 解決用
type CustRow = {
  id: string; name: string; furigana: string | null; birthday: string | null; memo: string | null;
  tel: string | null; prefs: string | null; grade: string | null; store_id: string;
  anonymized_at: string | null; // ★0155（裁定309-4）: 非 null＝匿名化済み（メモ追加不可・「削除済み顧客」表示）
};
// ★0155（裁定309-4・便 S-4）: 保持期限到来の候補（customer_anonymize_candidates＝owner のみ）
type AnonCand = { customer_id: string; store_id: string; name: string; last_visit_at: string | null; retention_until: string; is_active: boolean };
// E8-3 #8（mig0094）: 顧客メモ履歴（customer_notes・is_removed 除外で取得）
type Note = { id: string; body: string; author_user_id: string | null; created_at: string };

const yen = (n: number) => "¥" + n.toLocaleString();
// 段0R 第2陣: 見出しは nox-panel > h3（白）と nox-hero h1 に寄せたので t.cardTitle 由来の secTitle は撤去。
const input: React.CSSProperties = { ...t.input, padding: "8px 10px", fontSize: 14 };
const segBtn = (on: boolean): React.CSSProperties => ({
  ...t.btnGhost, ...t.btnSm,
  ...(on ? { background: "var(--primary-soft)", color: "var(--primary-hover)", border: "1px solid var(--primary)", fontWeight: 800 } : {}), // ★夜間レーン裁定③: 選択=青soft（旧: 金グラデ）
});
// 段U2: churn pill / 休眠 pill の inline style は .nox-risk（mid=金・hi=赤・off=neutral）へ移した
//   ＝色の意味（high=赤 / mid=金 / 休眠=neutral）は現行と同一・判定は引き続き RPC の churn_tier のみ。

function fmtBirthday(d: string): string {
  const [, m, day] = d.split("-");
  return `${Number(m)}/${Number(day)}`;
}

function fmtLastVisit(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString("ja-JP", { timeZone: "Asia/Tokyo", month: "numeric", day: "numeric" });
}

export default function CustomersBoard({
  isOwner, isManagerUp, stores, casts, myStoreId, canDormant, keepEdit,
}: {
  isOwner: boolean; isManagerUp: boolean; stores: Store[]; casts: Cast[]; myStoreId: string; canDormant: boolean; keepEdit: KeepEditLevel;
}) {
  const [rows, setRows] = useState<Row[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [view, setView] = useState<"list" | "keeps">("list"); // ★連続便 3 追補 P-9（裁定419 候補）: 上段タブ（顧客一覧｜キープボトル）＝フラグ true のときだけ出る
  const [storeSel, setStoreSel] = useState(""); // owner のみ・'' = 全店（p_store_id null）
  const [tier, setTier] = useState<Tier>("all");
  const [q, setQ] = useState("");
  const [incDormant, setIncDormant] = useState(false);  // B-3: 休眠込み（既定 OFF=従来・画面ローカル）
  const [sortOldest, setSortOldest] = useState(false);  // B-3: 掘り起こし順（休眠込み時のみ有効）
  // ★便 11 紙 B（決め 5）: 頁を開いた時は直近 3 か月・同じ頁の中では URL の ?period= で持つ
  const [period, setPeriodRaw] = useState<CustPeriod>(() => (typeof window === "undefined" ? "3m" : custPeriodFromSearch(window.location.search)));
  const setPeriod = (p: CustPeriod) => { setPeriodRaw(p); const u = new URL(window.location.href); u.searchParams.set("period", p); window.history.replaceState(window.history.state, "", u.pathname + u.search + u.hash); };
  const [anonOpen, setAnonOpen] = useState(false); // ★見やすさ 1 の後半（10:38 の I）: 帯を押すと一覧が開く
  const [anonCands, setAnonCands] = useState<AnonCand[] | null>(null); // ★0155（裁定309-4）: 保持期限到来（owner のみ取得・null＝未取得）
  // ── 段U2: 右詳細ペイン（正本 nox-customers-redesign-mock-v1.html）──
  //   ★編集・担当割当は現行どおり /customers/[id] のまま＝ここは読取と導線だけ（機能/RPC 不変）。
  const [sel, setSel] = useState<string | null>(null);
  const [dCust, setDCust] = useState<CustRow | null>(null);
  const [dVisits, setDVisits] = useState<Visit[]>([]);
  const [dBottles, setDBottles] = useState<Bottle[]>([]);
  const [prodName, setProdName] = useState<Record<string, string>>({});
  // E8-3 #3: 右詳細の4タブ（モック detail-tabs 準拠＝概要/来店/ボトル/メモ）
  const [dtab, setDtab] = useState<"info" | "visits" | "bottle" | "note">("info");
  // E8-3 #2: 一覧バッジ用の grade map（customers 直 select 1本・表示専用）
  const [gradeOf, setGradeOf] = useState<Record<string, string>>({});
  // E8-3 #8: メモ履歴（customer_notes）＋記入者名＋追記フォーム
  const [dNotes, setDNotes] = useState<Note[]>([]);
  // E8-6 customers#5: 来店傾向の要約文（owner/manager のみ取得・staff は null=「—」）
  const [dTrend, setDTrend] = useState<string | null>(null);
  const [authorNames, setAuthorNames] = useState<Record<string, string>>({});
  const [noteBody, setNoteBody] = useState("");
  // E8-3 #7: ボトル編集モーダル（bottle_keep_update・owner/manager）
  const [btlPick, setBtlPick] = useState<Bottle | null>(null);
  const [btlForm, setBtlForm] = useState({ remaining: "", expires: "", shelf: "", status: "active", note: "" });

  // 客追加フォーム（customer_register）。担当 cast は owner/manager のみ表示
  // （staff は RPC 側で p_cast_id が null 化される既存仕様＝出さない）。
  const [addOpen, setAddOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const { flashId, flash } = useRowFlash("crow-"); // ★M-135
  const [aName, setAName] = useState("");
  const [aFuri, setAFuri] = useState("");
  const [aTel, setATel] = useState("");
  const [aPrefs, setAPrefs] = useState("");
  const [aMemo, setAMemo] = useState("");
  const [aStore, setAStore] = useState(myStoreId || stores[0]?.id || "");
  const [aCast, setACast] = useState("");
  // E8-5 customers#10: 誕生日（列は既存・p_birthday null 固定の実質バグ是正＝入力欄を新設）
  const [aBirthday, setABirthday] = useState("");
  // E8-5 customers#1（T2）: 担当キャスト絞り込み（client のみ・""=全担当／"free"=フリー客）
  const [castFilter, setCastFilter] = useState("");

  const castName = useMemo(() => {
    const m = new Map(casts.map((c) => [c.id, c.name]));
    return (id: string | null) => (id ? m.get(id) ?? "—" : "フリー");
  }, [casts]);

  const load = useCallback(async () => {
    const supabase = createClient();
    setErr(null);
    // p_include_dormant は常に明示 boolean（規約7 同列・省略に頼らない）
    // ★便 M5b M-60: API の 1 回の上限（既定 1,000 行）で黙って切れないよう 1,000 行ずつ読み足す（RPC は不変＝range）。表示は 50 件ずつ（useLoadMore）
    const all: Row[] = []; let error: { message: string } | null = null;
    for (let from = 0; ; from += 1000) {
      const r = await supabase.rpc("customer_list_summary", { p_store_id: storeSel || null, p_include_dormant: incDormant, p_period: period }).range(from, from + 999);
      if (r.error) { error = r.error; break; }
      const chunk = (r.data ?? []) as Row[]; all.push(...chunk);
      if (chunk.length < 1000) break;
    }
    const data = all;
    if (error) { setErr(`読み込みに失敗: ${errJa(error.message)}`); setRows([]); return; }
    setRows((data ?? []) as Row[]);
    // E8-3 #2: 一覧バッジ用 grade（customers 直 select・RLS スコープ内・表示専用）
    const { data: gs } = await supabase.from("customers").select("id, grade").not("grade", "is", null);
    setGradeOf(Object.fromEntries(((gs ?? []) as { id: string; grade: string }[]).map((g) => [g.id, g.grade])));
    // ★0155（裁定309-4・便 S-4）: 保持期限到来の候補（owner のみ・+1・店絞りは一覧と同じ p_store_id）
    if (isOwner) {
      const { data: ac } = await supabase.rpc("customer_anonymize_candidates", { p_store_id: storeSel || null });
      setAnonCands((ac ?? []) as AnonCand[]);
    }
  }, [storeSel, incDormant, isOwner, period]);

  useEffect(() => { void load(); }, [load]);

  // 段U2: 選択顧客の詳細（既存 RPC＋既存テーブルの素の SELECT・新規 RPC ゼロ）。
  //   来店履歴＝customer_visit_history（★席 seat_name と指名 nom_casts は元から返る＝現物実測で確認済み・
  //     現行の詳細ページでも既に描画している＝新情報ではない）。
  //   ボトルキープ＝bottle_keeps の直 SELECT（bottle-keep-panel と同じ経路）。★裁定543-5: RLS＝オーナー・店長・顧客の権限のあるスタッフは自店の全部
  //     （前は can_register 軸＝can_crm だけの staff は 0行だった）。読めなかったときは明細を出さず件数（RPC 集計 active_bottles）だけが残る。
  const loadDetail = useCallback(async (id: string) => {
    const supabase = createClient();
    setDTrend(null);
    const [cRes, vRes, bRes, nRes] = await Promise.all([
      supabase.from("customers").select("id, name, furigana, birthday, memo, tel, prefs, grade, store_id, anonymized_at").eq("id", id).maybeSingle(),
      supabase.rpc("customer_visit_history", { p_customer_id: id }),
      supabase.from("bottle_keeps").select("id, product_id, status, opened_at, note, remaining_pct, expires_on, shelf_no, bottle_name").eq("customer_id", id).order("created_at", { ascending: false }),
      // E8-3 #8: メモ履歴（is_removed 除外・新しい順。RLS で cast は 0行＝段51(14) 実測済み）
      supabase.from("customer_notes").select("id, body, author_user_id, created_at")
        .eq("customer_id", id).eq("is_removed", false).order("created_at", { ascending: false }),
    ]);
    setDCust((cRes.data ?? null) as CustRow | null);
    setDVisits(((vRes.data ?? []) as Visit[]).slice(0, 5));
    const bs = (bRes.data ?? []) as Bottle[];
    setDBottles(bs);
    const notes = (nRes.data ?? []) as Note[];
    setDNotes(notes);
    const pids = [...new Set(bs.map((b) => b.product_id).filter(Boolean) as string[])];
    if (pids.length) {
      const { data: ps } = await supabase.from("products").select("id, name").in("id", pids);
      const m: Record<string, string> = {};
      for (const x of (ps ?? []) as { id: string; name: string }[]) m[x.id] = x.name;
      setProdName(m);
    }
    // E8-3 #8: 記入者名（users 1クエリ・表示専用）
    const uids = [...new Set(notes.map((n) => n.author_user_id).filter(Boolean) as string[])];
    if (uids.length) {
      const { data: us } = await supabase.from("users").select("id, name").in("id", uids);
      setAuthorNames(Object.fromEntries(((us ?? []) as { id: string; name: string }[]).map((u) => [u.id, u.name])));
    }
    // E8-6 customers#5（mig0096 結線）: 来店傾向＝store_hourly_aggregate の p_customer_id 絞込（直近92日）。
    //   RPC は owner/manager のみ＝staff（can_crm）は呼ばない（呼べば forbidden＝表示は「—」のまま）。
    const cRow = cRes.data as (CustRow & { store_id?: string }) | null;
    if (isManagerUp && cRow?.store_id) {
      const pad = (n: number) => String(n).padStart(2, "0");
      const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
      const to = new Date();
      const from = new Date(to.getTime() - 91 * 86_400_000); // RPC の 92日ガード内
      const { data: hr } = await supabase.rpc("store_hourly_aggregate", {
        p_store_id: cRow.store_id, p_from: ymd(from), p_to: ymd(to), p_customer_id: id,
      });
      const rows = (hr ?? []) as { dow: number; hour: number; check_count: number; stay_min_sum: number; stay_count: number }[];
      const n = rows.reduce((a, r) => a + r.check_count, 0);
      if (n === 0) setDTrend("直近3ヶ月の来店はありません");
      else {
        const DOWJ = ["日", "月", "火", "水", "木", "金", "土"];
        const byCell = new Map<string, number>();
        for (const r of rows) byCell.set(`${r.dow}-${r.hour}`, (byCell.get(`${r.dow}-${r.hour}`) ?? 0) + r.check_count);
        const top = [...byCell.entries()].sort((a, b) => b[1] - a[1])[0];
        const [d, h] = top[0].split("-").map(Number);
        const staySum = rows.reduce((a, r) => a + Number(r.stay_min_sum), 0);
        const stayCnt = rows.reduce((a, r) => a + r.stay_count, 0);
        const stay = stayCnt > 0 ? `・平均滞在 ${Math.round(staySum / stayCnt)}分` : "";
        setDTrend(`${DOWJ[d]}曜 ${h}時台が最多（直近3ヶ月 ${n}回中${top[1]}回）${stay}`);
      }
    }
  }, [isManagerUp]);
  useEffect(() => {
    if (!sel) { setDCust(null); setDVisits([]); setDBottles([]); setDNotes([]); return; }
    setDtab("info"); setNoteBody("");
    void loadDetail(sel);
  }, [sel, loadDetail]);

  // ── E8-3 書込アクション（mig0094 の RPC 結線・すべて owner/manager UI ガード＋RPC 二重防御）──
  async function setGrade(g: string | null) {
    if (!sel) return;
    setMsg(null);
    const supabase = createClient();
    const { error } = await supabase.rpc("customer_set_grade", { p_id: sel, p_grade: g });
    if (!error) { await loadDetail(sel); await load(); } // ★M-135: 一覧を先に更新してから文言と強調
    setMsg(error
      ? (error.message.includes("bad grade") ? "ランクは VIP / VVIP のみです"
        : error.message.includes("forbidden") ? "権限がありません" : error.message)
      : g ? `ランクを ${g.toUpperCase()} にしました` : "ランクを解除しました");
    if (!error) flash(sel); // ★M-135
  }
  async function noteAdd() {
    if (!sel || !noteBody.trim()) return;
    setMsg(null);
    const supabase = createClient();
    const { error } = await supabase.rpc("customer_note_add", { p_customer_id: sel, p_body: noteBody });
    setMsg(error
      ? (error.message.includes("bad body") ? "メモは1〜2000文字で入力してください" : error.message)
      : "メモを追記しました");
    if (!error) setNoteBody("");
    await loadDetail(sel);
  }
  async function noteRemove(id: string) {
    if (!sel) return;
    if (!confirm("このメモを削除しますか？（履歴からは非表示になります）")) return;
    setMsg(null);
    const supabase = createClient();
    const { error } = await supabase.rpc("customer_note_remove", { p_note_id: id });
    setMsg(error ? rpcErrJaCommon(error.message) : "メモを削除しました");
    await loadDetail(sel);
  }
  function openBtl(b: Bottle) {
    setBtlPick(b);
    setBtlForm({
      remaining: b.remaining_pct != null ? String(b.remaining_pct) : "",
      expires: b.expires_on ?? "", shelf: b.shelf_no ?? "", status: b.status, note: b.note ?? "",
    });
  }
  async function btlSave() {
    if (!btlPick || !sel) return;
    setMsg(null);
    const supabase = createClient();
    // 規約7: 素通し送信（全値明示＝空欄は null）。RPC 側が bad remaining / bad status を権威判定。
    const { error } = await supabase.rpc("bottle_keep_update", {
      p_id: btlPick.id,
      p_remaining_pct: btlForm.status === "empty" || btlForm.remaining === "" ? null : Number(btlForm.remaining),
      p_expires_on: btlForm.expires || null,
      p_shelf_no: btlForm.shelf.trim() || null,
      p_status: btlForm.status,
      p_note: btlForm.note.trim() || null,
      // ★起票180: ボトル名は今の値をそのまま送る（送らないと関数が null で上書きする＝手で入れたボトル名が消える）。この窓に入力欄は無い＝値は変えない。
      //   タグ名（p_tag_label）は送らない＝関数は null を据え置きにする（0175 v2 ★22）。
      p_bottle_name: btlPick.bottle_name ?? null,
    });
    setMsg(error
      ? keepUpdateErrJa(error.message) ?? rpcErrJaCommon(error.message) // ★便 5（F-11）: 断りの字は keeps.ts の 1 か所
      : "ボトル情報を更新しました");
    if (!error) setBtlPick(null);
    await loadDetail(sel);
  }

  const filtered = useMemo(() => {
    const needle = q.trim();
    return rows.filter((r) => {
      // ★churn の判定は RPC が返す churn_tier をそのまま使う（アプリ側で再判定しない＝現行方針）。
      const okTier =
        tier === "all" ? true
        : tier === "risk" ? (r.churn_tier === "high" || r.churn_tier === "mid")
        : tier === "new" ? r.visits <= 1
        : r.visits > 1;
      // E8-5 customers#1（T2）: 担当キャストの AND 合成（"free"=担当なし）
      const okCast =
        castFilter === "" ? true
        : castFilter === "free" ? r.cast_id === null
        : r.cast_id === castFilter;
      return okTier && okCast && (needle === "" || r.name.includes(needle) || (r.furigana ?? "").includes(needle));
    });
  }, [rows, tier, q, castFilter]);

  // 掘り起こし順（休眠込み時のみ）: 最終来店が古い順・来店なし（null）は末尾＝掘り起こし対象外に近い扱い。
  // OFF 時は RPC の既定順（last_visit desc nulls last）をそのまま維持＝再ソートしない。
  const display = useMemo(() => {
    if (!(incDormant && sortOldest)) return custPeriodSort(filtered); // ★便 11 紙 B（決め 1）: 期間の金額の多い順・同じ時は最終来店の新しい順
    const visited = filtered.filter((r) => r.last_visit !== null)
      .sort((a, b) => new Date(a.last_visit!).getTime() - new Date(b.last_visit!).getTime());
    return [...visited, ...filtered.filter((r) => r.last_visit === null)];
  }, [filtered, incDormant, sortOldest]);
  const pageCust = useLoadMore(display, 50, `${tier}|${q}|${castFilter}|${incDormant}|${sortOldest}|${storeSel}|${period}`); // ★便 M5b M-60: 絞り込みを変えたら最初の 50 件に戻す

  const highCount = rows.filter((r) => r.churn_tier === "high").length;
  const midCount = rows.filter((r) => r.churn_tier === "mid").length;
  // 段U2 KPI: いずれも rows（customer_list_summary の返り）からの再掲＝新規取得も新規集計もしない。
  const thisMonth = jstThisMonth();
  const monthVisited = rows.filter((r) => r.last_visit && r.last_visit.slice(0, 7) === thisMonth).length;
  const bottleTotal = rows.reduce((a, r) => a + (r.active_bottles ?? 0), 0);
  const selRow = sel ? rows.find((r) => r.customer_id === sel) ?? null : null;

  function openAdd() {
    setAName(""); setAFuri(""); setATel(""); setAPrefs(""); setAMemo(""); setABirthday("");
    setAStore(isOwner ? (storeSel || myStoreId || stores[0]?.id || "") : myStoreId);
    setACast(""); setMsg(null); setAddOpen(true);
  }

  async function submitAdd() {
    setBusy(true); setMsg(null);
    const supabase = createClient();
    const { data: newId, error } = await supabase.rpc("customer_register", {
      p_store_id: aStore,
      p_name: aName.trim(),
      p_furigana: aFuri.trim() || null,
      // E8-5 customers#10: 実質バグ是正＝null 固定をやめ入力値を送る（空欄=null は従来同値）
      p_birthday: aBirthday || null,
      p_tel: aTel.trim() || null,
      p_prefs: aPrefs.trim() || null,
      p_memo: aMemo.trim() || null,
      p_cast_id: isManagerUp ? (aCast || null) : null, // staff は RPC 側でも null 化（二重）
    });
    setBusy(false);
    if (error) { setMsg(`登録に失敗: ${errJa(error.message)}`); return; }
    setAddOpen(false);
    await load(); // ★M-135: 一覧と件数を先に更新してから文言と強調（文言だけ先に出さない）
    setMsg("登録しました");
    flash(typeof newId === "string" ? newId : null);
  }

  const addCastOptions = casts.filter((c) => c.store_id === aStore && c.is_active);

  // ★連続便 3 追補 P-9（裁定419 候補・0175 v2 ★22）: 「キープボトル」タブ＝店の全キープの一覧（タグ名｜顧客｜担当｜ボトル｜残量｜棚｜最終利用日｜状態）。フラグ false＝このタブ自体が無い
  const viewTabs = rules0175On() ? (
    <div className="nox-dtabs" data-cust-view={view} style={{ marginBottom: 12 }}>
      {([["list", "顧客一覧"], ["keeps", "ボトルキープ"]] as const).map(([k, label]) => (
        <button key={k} type="button" className={view === k ? "on" : ""} onClick={() => setView(k)}>{label}</button>
      ))}
    </div>
  ) : null;
  if (rules0175On() && view === "keeps") {
    return (
      <div className="nox-mv1 nox-mv1-m">
        <PageHead helpBtn title="顧客管理" />
        {viewTabs}
        <KeepList storeId={isOwner ? (storeSel || null) : myStoreId} casts={casts} level={keepEdit} customerLink />
      </div>
    );
  }

  return (
    <div className="nox-mv1 nox-mv1-m">
      {/* 段0R 第2陣: モック .head を新シェルの nox-hero へ（/master・/home・/casts と同基準） */}
      <PageHead helpBtn title="顧客管理"
        />
      {viewTabs}{/* ★連続便 3 追補 P-9 */}

      {/* 段U2: KPI 帯＝すべて customer_list_summary の再掲（新規集計ゼロ）。
          顧客数＝取得行数／今月来店＝last_visit が今月の人数／離反リスク高＝churn_tier='high'／
          ボトルキープ中＝active_bottles の合計（RPC の definer 集計値をそのまま足すだけ）。
          段0R 第2陣: S-1 由来の nox-kpirow/nox-kpi2 から aaa 基準の共通骨格 nox-kpis/nox-kpi へ
          載せ替え（lbl/val/sub のモック逐語構造）。★材料も式も4枚の内容も一切変えていない。 */}
      <div className="nox-kpis">
        <div className="nox-kpi">
          <div className="lbl">顧客数</div>
          <div className="val num">{rows.length}<small>人</small></div>
          <div className="sub">{incDormant ? "休眠を含む" : "休眠を除く"}</div>
        </div>
        <div className="nox-kpi">
          <div className="lbl">今月来店</div>
          <div className="val num">{monthVisited}<small>人</small></div>
          <div className="sub">最終来店が今月</div>
        </div>
        {/* モック .kpi.warn＝離反リスク高だけ数値を赤（--bad）。金は選択・主ボタン・バッジの3役のみ。 */}
        <div className="nox-kpi warn">
          <div className="lbl">離反リスク高（60日〜）</div>
          <div className="val num">{highCount}<small>人</small></div>
          <div className="sub">中（30日〜） {midCount}人</div>
        </div>
        <div className="nox-kpi" data-kpi-keeps="1" role={rules0175On() ? "button" : undefined} tabIndex={rules0175On() ? 0 : undefined} style={rules0175On() ? { cursor: "pointer" } : undefined}
          onClick={() => { if (rules0175On()) setView("keeps"); }}>{/* ★連続便 3 追補 P-9: 押すとキープボトルのタブへ（フラグ false＝従来の表示だけ） */}
          <div className="lbl">ボトルキープ中</div>
          <div className="val num">{bottleTotal}<small>本</small></div>
          <div className="sub">保管中の合計</div>
        </div>
      </div>

      {/* ★0155（裁定309-4・便 S-4）: 保持期限到来（owner のみ描画＝S-6）。行の「詳細」→ /customers/[id] の匿名化節へ。自動化なし */}
      {/* ★見やすさ 1 の後半（相談役 12/18 10:38 の I）: 該当 0 人なら箱ごと出さない。1 人以上の時だけ赤い 1 行の帯「⚠ 保持期限到来（匿名化の候補） N 人 ›」（押すと今の一覧）＋「ⓘ 説明」（文は 1 字も変えずに中へ）。出る人の条件・見える役（owner）・読み（今の 1 本）は変えない */}
      {isOwner && anonCands !== null && anonCands.length > 0 && (
        <section className="nox-alertband" style={{ marginBottom: 12 }} data-anon-band={anonCands.length}>
          {/* ★言葉の便: 説明は帯の行の下に（帯のボタンと［説明］は動かさない） */}
          <HelpQ word="説明" row={{ left: (
            <button type="button" className="nox-alertband-btn" aria-expanded={anonOpen} onClick={() => setAnonOpen((v) => !v)} data-anon-open="1">⚠ 保持期限到来（匿名化の候補） <span className="num">{anonCands.length}</span> 人 {anonOpen ? "▾" : "›"}</button>
          ) }}>
              最終来店（来店が無ければ登録）から店設定の保持年数を過ぎた顧客。匿名化は各顧客の詳細で行います（理由必須・元に戻せません）。
            </HelpQ>
          {anonOpen && (
              <div style={{ display: "grid", gap: 6 }}>
                {anonCands.map((c) => (
                  <div key={c.customer_id} style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", fontSize: 14, borderBottom: "1px solid var(--line)", padding: "4px 0" }}>
                    <span style={{ fontWeight: 700 }}>{c.name}</span>
                    <span style={{ fontSize: 14, color: "var(--sub)" }}>{stores.find((s) => s.id === c.store_id)?.name ?? "—"}</span>
                    <span style={{ fontSize: 14, color: "var(--sub)" }}>最終来店 <span className="num">{c.last_visit_at ? fmtLastVisit(c.last_visit_at) : "—"}</span></span>
                    <span style={{ fontSize: 14, color: "var(--bad)" }}>保持期限 <span className="num">{c.retention_until}</span></span>
                    <Link href={`/customers/${c.customer_id}`} className="nox-link" style={{ marginLeft: "auto", fontSize: 14 }}>詳細 ›</Link>
                  </div>
                ))}
              </div>
          )}
        </section>
      )}

      {/* 段0R 第2陣: モック .toolbar＝検索＋セグメント＋右端の顧客登録を1行に（/casts と同じ nox-ctoolbar）。
          ★従来は「顧客一覧」見出し行の追加ボタン／セグメント／検索が縦に散っていたのを並べ替えただけで、
            送る RPC も引数も出し分け条件も1文字も変えていない。 */}
      <div className="nox-ctoolbar">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="名前・ふりがなで検索"
          aria-label="名前・ふりがなで検索"
          style={{ ...input, width: 220 }}
        />
        {/* ★便 11 紙 B（決め 4）: 期間は絞り込みの上の別の行 */}
        <div className="nox-seg" role="group" aria-label="期間" style={{ flexBasis: "100%" }} data-cust-period={period}>
          {CUST_PERIODS.map(([k, label]) => <button key={k} type="button" className={period === k ? "on" : ""} aria-pressed={period === k} onClick={() => setPeriod(k)} data-cust-period-btn={k}>{label}</button>)}
        </div>
        {/* 段U2: すべて/離反リスク/新規/リピート（モック .seg）。
            ★離反の判定は RPC の churn_tier をそのまま使う＝アプリ側で再判定しない（現行方針）。 */}
        <div className="nox-seg">
          {([["all", `すべて（${rows.length}）`], ["risk", `離反リスク（${highCount + midCount}）`],
             ["new", "新規"], ["repeat", "リピート"]] as const).map(([k, label]) => (
            <button key={k} className={tier === k ? "on" : ""} onClick={() => setTier(k)}>{label}</button>
          ))}
        </div>
        {isOwner && stores.length > 1 && (
          <select value={storeSel} onChange={(e) => setStoreSel(e.target.value)} aria-label="店舗" style={{ ...input, width: 150 }}>
            <option value="">全店</option>
            {stores.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        )}
      </div>
      <AddButton testId="customer-add" onClick={openAdd}>＋ 顧客登録</AddButton>{/* ★裁定253 R7: 登録はモーダル＝ボタンは開くだけ・★便 M5b M-55: 一覧の上・中央・主ボタン */}

      {/* E8-5 customers#1（T2）: 担当キャスト絞り込み＝チップ（プルダウン新設禁止の規律・client のみ） */}
      {casts.filter((c) => c.is_active && (!storeSel || c.store_id === storeSel)).length > 0 && (
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", margin: "0 0 12px", alignItems: "center" }}>
          <span style={{ fontSize: 14, color: "var(--sub)" }}>担当</span>
          {[["", "すべて"], ["free", "フリー"] as const,
            ...casts.filter((c) => c.is_active && (!storeSel || c.store_id === storeSel)).map((c) => [c.id, c.name] as const)]
            .map(([v, label]) => (
            <button key={v || "all"} type="button"
              style={{
                ...t.btnGhost, ...t.btnSm, padding: "4px 12px", fontSize: 14,
                ...(castFilter === v ? { border: "1px solid var(--gold)", color: "var(--champ)", background: "var(--goldface)" } : {}), /* ★#80 */
              }}
              onClick={() => setCastFilter(v as string)}>
              {label}
            </button>
          ))}
        </div>
      )}

      {/* B-3: 休眠込み＋掘り起こし順＝モックには無いが現行機能なので残置（cast には出さない＝canDormant） */}
      {canDormant && (
        <div style={{ display: "flex", gap: 12, alignItems: "center", marginBottom: 12, flexWrap: "wrap" }}>
          <label style={{ display: "flex", alignItems: "center", gap: 7, fontSize: 14, cursor: "pointer" }}>
            <input type="checkbox" checked={incDormant} onChange={(e) => setIncDormant(e.target.checked)} />
            休眠客を含む
          </label>
          {incDormant && (
            <div style={{ display: "flex", gap: 7, flexWrap: "wrap" }}>
              <button style={segBtn(!sortOldest)} onClick={() => setSortOldest(false)}>新しい順</button>
              <button style={segBtn(sortOldest)} onClick={() => setSortOldest(true)}>掘り起こし順（来店が古い順）</button>
            </div>
          )}
        </div>
      )}

      {msg && <Toast msg={msg} style={{ margin: "0 0 8px" }} />}

      {/* 登録フォーム。★裁定253 R7（2026-09-14）: インラインの nox-panel をやめ共通 Modal へ（項目・customer_register の引数は不変）。
          閉じる＝×・背景タップ・Esc。脚＝キャンセル左・登録する 右（244）。 */}
      {addOpen && (
        <Modal onClose={() => !busy && setAddOpen(false)} maxWidth={480} scroll>
          <div className="nox-formmodal-head">
            <strong>顧客登録</strong>
            <button type="button" className="nox-formmodal-x" aria-label="閉じる" onClick={() => !busy && setAddOpen(false)}>×</button>
          </div>
          <div style={{ display: "grid", gap: 10 }}>
            {isOwner && stores.length > 1 && (
              <div>
                <label style={t.fieldLabel}>店舗</label>
                <select value={aStore} onChange={(e) => { setAStore(e.target.value); setACast(""); }} style={{ ...input, width: "100%", marginTop: 4 }}>
                  {stores.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </div>
            )}
            <div>
              <label style={t.fieldLabel}>名前（必須）</label>
              <input value={aName} onChange={(e) => setAName(e.target.value)} style={{ ...input, width: "100%", marginTop: 4 }} />
            </div>
            <div>
              <label style={t.fieldLabel}>ふりがな</label>
              <input value={aFuri} onChange={(e) => setAFuri(e.target.value)} style={{ ...input, width: "100%", marginTop: 4 }} />
            </div>
            <div>
              <label style={t.fieldLabel}>電話</label>
              <input value={aTel} onChange={(e) => setATel(e.target.value)} style={{ ...input, width: "100%", marginTop: 4 }} />
            </div>
            {/* E8-5 customers#10: 誕生日入力（列は既存・任意） */}
            <div>
              <label style={t.fieldLabel}>誕生日（任意）</label>
              <div style={{ marginTop: 4 }}><DatePicker value={aBirthday} onChange={setABirthday} width="100%" ariaLabel="誕生日" yearSelect clearable testId="customer-birthday" /></div>
            </div>
            <div>
              <label style={t.fieldLabel}>好み</label>
              <input value={aPrefs} onChange={(e) => setAPrefs(e.target.value)} style={{ ...input, width: "100%", marginTop: 4 }} />
            </div>
            <div>
              <label style={t.fieldLabel}>備考</label>
              <input value={aMemo} onChange={(e) => setAMemo(e.target.value)} style={{ ...input, width: "100%", marginTop: 4 }} />
            </div>
            {isManagerUp && (
              <div>
                <label style={t.fieldLabel}>初期担当キャスト（任意）</label>
                <div style={{ marginTop: 4 }}>{/* ★裁定259／259-a（2026-09-17）: select→Picker。未選択＝「担当なし（フリー客）」は onClear で表現（擬似項目は作らない） */}
                  <Picker dense items={addCastOptions.map((c) => ({ id: c.id, label: c.name }))} value={aCast || null}
                    onPick={setACast} onClear={() => setACast("")} placeholder="担当キャストを検索（未選択＝担当なし・フリー客）" />
                </div>
              </div>
            )}
          </div>
          <div className="nox-formmodal-foot">{/* ★裁定244／253: 脚＝キャンセル左・登録する 右・中央 */}
            <button style={{ ...t.btnGhost, ...t.btnSm }} disabled={busy} onClick={() => setAddOpen(false)}>キャンセル</button>
            <button style={{ ...t.btnGold, opacity: busy || !aName.trim() ? 0.6 : 1 }} disabled={busy || !aName.trim()} onClick={() => void submitAdd()}>
              {busy ? "登録中…" : "登録する"}
            </button>
          </div>
        </Modal>
      )}

      {err && <Message kind="error">{err}</Message>}

      {/* 段U2: リスト＋右詳細の2ペイン（>900）。≤900 は CSS で1カラム＝詳細はリストの下に続けて出る。
          ★行タップは「右詳細を開く」に変わったが、編集・担当割当は従来どおり /customers/[id]（導線を残す）。
          段0R 第2陣: モックどおり .list と .detail をそれぞれ独立カード（nox-panel）にし、
          2ペインを1枚の大カードの中に入れる従来の入れ子をやめた（器だけの変更）。 */}
      <div className="nox-custlist" data-cust-list="1">{/* ★裁定364（GV-12・便 GV-A）: 右パネルと下送りは廃止＝一覧は 1 列・詳細はすべての幅でモーダル */}
        <div className="nox-panel">
            {!err && display.length === 0 && <p style={{ fontSize: 14, color: "var(--v2-muted)", margin: 0 }}>該当する顧客がいません</p>}
            {pageCust.shown.map((r) => (
              <button
                key={r.customer_id} id={`crow-${r.customer_id}`}
                className={`nox-crow2 ${sel === r.customer_id ? "sel" : ""}${flashId === r.customer_id ? " nox-rowflash" : ""}`}
                onClick={() => setSel(sel === r.customer_id ? null : r.customer_id)}
              >
                {/* 段E: 頭文字アバター（既存 name のみ由来・新情報なし・装飾）＝顧客は写真を持たない */}
                <CastAvatar name={r.name} size={38} />
                <div className="cinfo">
                  <div className="nm">
                    {r.name}
                    {/* E8-3 #2: ランクバッジ（VVIP=gold・VIP=gold2・無印は出さない） */}
                    {gradeOf[r.customer_id] && (
                      <span style={{
                        ...t.tag, fontSize: 14, padding: "1px 7px", fontWeight: 800, marginLeft: 4,
                        color: gradeOf[r.customer_id] === "vvip" ? "var(--gold)" : "var(--gold2)",
                        borderColor: gradeOf[r.customer_id] === "vvip" ? "rgba(212,175,55,.5)" : "rgba(201,162,74,.45)",
                      }}>{gradeOf[r.customer_id].toUpperCase()}</span>
                    )}
                    {!r.is_active && <span className="nox-risk off">休眠</span>}
                    {r.churn_tier === "high" && <span className="nox-risk hi">60日〜</span>}
                    {r.churn_tier === "mid" && <span className="nox-risk mid">30日〜</span>}
                    {r.visits <= 1 && r.churn_tier === "none" && <span className="nox-risk new">新規</span>}
                  </div>
                  <div className="sub">
                    担当：{castName(r.cast_id)}{r.furigana ? `・${r.furigana}` : ""}
                    {r.open_receivable > 0 && <span style={{ color: "var(--bad)" }}>・売掛 {yen(r.open_receivable)}</span>}
                  </div>
                </div>
                <div className="stats">
                  {/* 累計金額＝読む情報ゆえ白（金3役の原則・可視性は RPC の返却仕様のまま） */}
                  <div className="spend num" data-cust-spend={period}>{custPeriodShortOf(period)} {yen(r.period_spend)}</div>{/* ★便 11 紙 B: 選んだ期間の金額 */}
                  <div className="visits num">
                    {r.period_visits > 0 ? `来店${r.period_visits}回` : "来店なし"}{r.last_visit ? `・最終 ${fmtLastVisit(r.last_visit)}` : ""}
                  </div>
                </div>
              </button>
            ))}
            <LoadMoreBar {...pageCust} testId="customers" />{/* ★便 M5b M-60: 50 件ずつ・「50 / 230 件」・検索と絞り込みは全件に掛けてから */}
            <p style={{ fontSize: 14, color: "var(--v2-muted)", margin: "8px 0 0" }}>
              {display.length}件{tier !== "all" || q ? `（全${rows.length}件）` : ""}・
              {incDormant ? "休眠客を含めて表示中" : "休眠中の顧客は表示されません"}
            </p>
          </div>

          {/* 右詳細＝3stat／ボトルキープ／来店履歴／メモ（すべて既存データ・編集は [id] へ）。
              段0R 第2陣: 器を inline t.card から共通クラス nox-panel へ（背景だけ card2 を維持）。 */}
          {selRow && (
            <Modal onClose={() => setSel(null)} maxWidth={720} scroll>{/* ★裁定364: 幅 90%（上限 720・globals.css :has）・概要／来店／ボトル／メモのタブはそのまま・× か背景タップで閉じる（一覧の選択行は金枠のまま） */}
            <div className="nox-panel" data-cust-modal="1" style={{ marginBottom: 0, background: "transparent", border: 0, padding: 0 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <CastAvatar name={selRow.name} size={44} />
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 15, fontWeight: 700, color: "var(--v2-text)", display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                    {selRow.name}
                    {dCust?.anonymized_at && <span className="nox-stpill" style={{ color: "var(--bad)" }}>削除済み顧客</span>}{/* ★0155（裁定309-4） */}
                  </div>
                  <div style={{ fontSize: 14, color: "var(--v2-muted)" }}>
                    {[dCust?.furigana, `担当：${castName(selRow.cast_id)}`,
                      dCust?.birthday ? `誕生日 ${fmtBirthday(dCust.birthday)}` : null]
                      .filter(Boolean).join(" / ")}
                  </div>
                </div>
                <button style={{ ...t.btnGhost, ...t.btnSm, marginLeft: "auto" }} onClick={() => setSel(null)}>閉じる</button>
              </div>

              {/* E8-3 #3: 詳細4タブ（モック detail-tabs 準拠＝概要/来店/ボトル/メモ・情報種別は現行と同一の再配置） */}
              <div className="nox-dtabs" style={{ marginTop: 10 }}>
                {/* ★食い違い 208（12/8 下書き）: ボトルの数は会計前（pending）も数える（裁定392＝詳細の「キープ / 売掛」と同じ）。会計前は明細を読めた時だけ数える＝読めなければ今の active_bottles のまま */}
                {([["info", "概要"], ["visits", "来店"], ["bottle", `ボトル（${selRow.active_bottles + dBottles.filter((b) => b.status === "pending").length}）`], ["note", "メモ"]] as const).map(([k, label]) => (
                  <button key={k} type="button" className={dtab === k ? "on" : ""} onClick={() => setDtab(k)}>{label}</button>
                ))}
              </div>

              {dtab === "info" && (<>
              <div className="nox-dstats">
                {/* ★便 11 紙 B: 窓の 3 つの数は選んだ期間（見出しに期間）・累計の時は今の字 */}
                <div className="nox-dstat"><div className="l">{custStatLabelsOf(period, totalSpendLabelOf()).visits}</div><div className="v num">{selRow.period_visits}回</div></div>
                <div className="nox-dstat"><div className="l">{custStatLabelsOf(period, totalSpendLabelOf()).spend}</div><div className="v num">{yen(selRow.period_spend)}</div></div>{/* ★下書き 12/8（食い違い 227 案 B）: 前「累計」＝数え方（伝票の最初の 1 人に全額）を札に出す */}
                {/* E8-3 #9: 平均会計＝total_spend / visits（RPC 集計値の再形のみ） */}
                <div className="nox-dstat">
                  <div className="l">{custStatLabelsOf(period, totalSpendLabelOf()).avg}</div>
                  <div className="v num">{selRow.period_visits > 0 ? yen(Math.round(selRow.period_spend / selRow.period_visits)) : "—"}</div>
                </div>
              </div>
              {/* E8-3 #5: PROFILE グリッド（電話・誕生日・担当・来店傾向）。来店傾向は T4 従属＝E8-6 で実装 */}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "6px 12px", marginTop: 10, fontSize: 14 }}>
                {([
                  ["電話", <TelLink key="tel" tel={dCust?.tel} />], // ★裁定381: tel: リンク
                  ["誕生日", dCust?.birthday ? fmtBirthday(dCust.birthday) : "—"],
                  ["担当", castName(selRow.cast_id)],
                  ["最終来店", selRow.last_visit ? fmtLastVisit(selRow.last_visit) : "—"],
                ] as const).map(([l, v]) => (
                  <span key={l}>
                    <span style={{ color: "var(--v2-muted)", fontSize: 14 }}>{l}</span><br />
                    <span style={{ color: "var(--v2-text)", fontWeight: 700 }}>{v}</span>
                  </span>
                ))}
                {/* E8-6 customers#5（mig0096 結線）: 直近92日の来店傾向（最多の曜日×時間帯＋平均滞在） */}
                <span style={{ gridColumn: "1 / -1" }}>
                  <span style={{ color: "var(--v2-muted)", fontSize: 14 }}>来店傾向（直近3ヶ月）</span><br />
                  <span style={{ color: dTrend ? "var(--v2-text)" : "var(--v2-muted)", fontWeight: dTrend ? 700 : 400 }}>
                    {dTrend ?? "—"}
                  </span>
                </span>
              </div>
              {/* E8-3 #6: 好み・接客チップ（prefs の表示形＝読点/カンマ/空白区切り。書込は現行どおり customer_update） */}
              {dCust?.prefs && (
                <div style={{ display: "flex", gap: 5, flexWrap: "wrap", marginTop: 10 }}>
                  {dCust.prefs.split(/[、,\s]+/).filter(Boolean).map((p, i) => (
                    <span key={i} style={{ ...t.tag, fontSize: 14, padding: "2px 9px", color: "var(--gold2)" }}>{p}</span>
                  ))}
                </div>
              )}
              {/* E8-3 #2: ランク設定（owner/manager のみ・customer_set_grade 結線） */}
              {isManagerUp && (
                <div style={{ display: "flex", gap: 6, alignItems: "center", marginTop: 12 }}>
                  <span style={{ fontSize: 14, color: "var(--v2-muted)" }}>ランク</span>
                  {([[null, "無印"], ["vip", "VIP"], ["vvip", "VVIP"]] as const).map(([v, label]) => (
                    <button key={label} type="button"
                      style={{
                        ...t.btnGhost, ...t.btnSm, padding: "3px 12px", fontSize: 14,
                        ...((dCust?.grade ?? null) === v ? { border: "1px solid var(--gold)", color: "var(--champ)", background: "var(--goldface2)" } : {}), /* ★#80 */
                      }}
                      onClick={() => void setGrade(v)}>{label}</button>
                  ))}
                </div>
              )}
              </>)}

              {dtab === "visits" && (<>
              <div className="nox-sect">来店履歴（直近5件）</div>
              {dVisits.length === 0
                ? <p style={{ fontSize: 14, color: "var(--v2-muted)", margin: 0 }}>来店履歴なし</p>
                : dVisits.map((v) => (
                    <div key={v.check_id} className="nox-visit">
                      <span className="d num">{fmtLastVisit(v.visited_at)}</span>
                      {/* ★席・指名は customer_visit_history が元から返す列（現行の詳細ページでも描画済み） */}
                      <span style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {[v.seat_name, v.nom_casts?.length ? v.nom_casts.join("、") : null].filter(Boolean).join("・") || "—"}
                      </span>
                      <span className="a num">{yen(v.total)}</span>
                    </div>
                  ))}
              </>)}

              {dtab === "bottle" && (<>
              <div className="nox-sect">ボトルキープ（{selRow.active_bottles + dBottles.filter((b) => b.status === "pending").length}本{dBottles.some((b) => b.status === "pending") ? `・うち会計前 ${dBottles.filter((b) => b.status === "pending").length}` : ""}）</div>{/* ★食い違い 208 */}
              {dBottles.length === 0
                ? <p style={{ fontSize: 14, color: "var(--v2-muted)", margin: 0 }}>
                    {selRow.active_bottles > 0 ? "明細は表示できません（権限の範囲外）" : "キープなし"}
                  </p>
                : dBottles.map((b) => {
                    // E8-3 #7: 期限接近ハイライト（超過=bad・14日以内=gold2）
                    const today = jstToday();
                    const soon = jstTodayPlus(14);
                    const expTone = b.expires_on
                      ? (b.expires_on < today ? "var(--bad)" : b.expires_on <= soon ? "var(--gold2)" : "var(--v2-muted)")
                      : null;
                    return (
                    <div key={b.id} className="nox-btl" style={{ flexWrap: "wrap", gap: 6 }}>
                      <span>
                        {(b.product_id && prodName[b.product_id]) || b.note || "（銘柄不明）"}
                        {b.remaining_pct != null && (
                          <span className="num" style={{ marginLeft: 6, fontSize: 14, color: b.remaining_pct <= 20 ? "var(--bad)" : "var(--v2-muted)" }}>
                            残{b.remaining_pct}%
                          </span>
                        )}
                        {b.shelf_no && <span style={{ marginLeft: 6, fontSize: 14, color: "var(--v2-muted)" }}>棚 {b.shelf_no}</span>}
                        {b.expires_on && (
                          <span className="num" style={{ marginLeft: 6, fontSize: 14, color: expTone ?? undefined, fontWeight: b.expires_on < today ? 800 : 400 }}>
                            期限 {b.expires_on}{b.expires_on < today ? "（超過）" : ""}
                          </span>
                        )}
                      </span>
                      <span style={{ display: "inline-flex", gap: 6, alignItems: "center" }}>
                        <span className={`st ${b.status === "active" ? "act" : "emp"}`}>
                          {keepStatusLabelOf(b.status)}{/* ★食い違い 208: 会計前を「返却」と出さない・★食い違い 228: 札の字は lib の表（keeps.ts の KEEP_STATUS_LABEL）にそろえた */}
                          {b.opened_at ? `（${fmtLastVisit(b.opened_at)}）` : ""}
                        </span>
                        {isManagerUp && b.status === "pending" && (
                          <span style={{ fontSize: 14, color: "var(--v2-muted)", whiteSpace: "nowrap" }}>会計で保管中になります</span>
                        )}{/* ★食い違い 208: 会計前の行は編集の窓を開かない（保存すると関数が 'bad status' で断る） */}
                        {isManagerUp && b.status !== "pending" && (
                          <button type="button" style={{ ...t.btnGhost, ...t.btnSm, padding: "2px 10px", fontSize: 14 }}
                            onClick={() => openBtl(b)}>編集</button>
                        )}
                      </span>
                    </div>
                    );
                  })}
              </>)}

              {dtab === "note" && (<>
              {/* E8-3 #8: メモ履歴（customer_notes・新しい順・記入者名）。旧 memo は読み取り専用で残置＝移行しない */}
              <div className="nox-sect">メモ履歴（{dNotes.length}件）</div>
              {isManagerUp || dNotes.length > 0 ? null : (
                <p style={{ fontSize: 14, color: "var(--v2-muted)", margin: 0 }}>メモはありません</p>
              )}
              {/* ★0155（裁定309-4）: 匿名化済みはメモ追加不可（入力欄を描画しない） */}
              {dCust?.anonymized_at ? (
                <Message kind="info" style={{ marginBottom: 8 }}>削除済み顧客のためメモは追記できません。</Message>
              ) : (
              <div style={{ display: "flex", gap: 6, marginBottom: 8 }}>
                <input value={noteBody} onChange={(e) => setNoteBody(e.target.value)} maxLength={2000}
                  placeholder="メモを追記（記入者・日時が残ります）" style={{ ...input, flex: 1 }} />
                <button type="button" style={{ ...t.btnGold, ...t.btnSm }} disabled={!noteBody.trim()}
                  onClick={() => void noteAdd()}>追記</button>
              </div>
              )}
              {dNotes.map((n) => (
                <div key={n.id} style={{ borderBottom: "1px solid var(--v2-line)", padding: "6px 0", fontSize: 14 }}>
                  <div style={{ display: "flex", gap: 8, alignItems: "baseline" }}>
                    <span className="num" style={{ fontSize: 14, color: "var(--v2-muted)" }}>
                      {new Date(n.created_at).toLocaleDateString("ja-JP", { timeZone: "Asia/Tokyo", month: "numeric", day: "numeric" })}
                    </span>
                    <span style={{ fontSize: 14, color: "var(--v2-muted)" }}>
                      {n.author_user_id ? authorNames[n.author_user_id] ?? "—" : "—"}
                    </span>
                    {isManagerUp && (
                      <button type="button" style={{ ...t.btnGhost, ...t.btnSm, padding: "1px 8px", fontSize: 14, marginLeft: "auto", color: "var(--bad)" }}
                        onClick={() => void noteRemove(n.id)}>削除</button>
                    )}
                  </div>
                  <div style={{ color: "var(--v2-text)", whiteSpace: "pre-wrap" }}>{n.body}</div>
                </div>
              ))}
              {dCust?.memo && (
                <div style={{ marginTop: 10 }}>
                  <span style={{ fontSize: 14, color: "var(--v2-muted)" }}>備考（「編集」の備考から書き換えられます）</span>
                  <div className="nox-memo">{dCust.memo}</div>
                </div>
              )}
              </>)}

              <div className="nox-actions" data-cust-open="1" style={{ display: "flex", justifyContent: "center", marginTop: 14 }}>{/* ★便 X13-H H-6: テキストリンク→枠ボタン・下部中央（44px 以上・390px でも中央） */}
                <Link href={`/customers/${selRow.customer_id}`} style={{ ...t.btnSecondary48, display: "inline-flex", alignItems: "center", justifyContent: "center", textDecoration: "none", minWidth: 200 }}>
                  詳細・編集を開く
                </Link>
              </div>
            </div>
            </Modal>
          )}

          {/* E8-3 #7: ボトル編集モーダル（bottle_keep_update・素通し5値） */}
          {btlPick && (
            <Modal onClose={() => setBtlPick(null)}>
              <h3 style={{ ...t.cardTitle, margin: "0 0 8px" }}>ボトル情報の編集</h3>
              <p style={{ fontSize: 14, color: "var(--sub)", margin: "0 0 10px" }}>
                {(btlPick.product_id && prodName[btlPick.product_id]) || "（銘柄不明）"}
              </p>
              <div style={{ display: "grid", gap: 8 }}>
                <label style={{ ...t.fieldLabel, fontSize: 14 }}>残量（%・空欄可）{" "}
                  <input type="number" min={0} max={100} value={btlForm.status === "empty" ? "" : btlForm.remaining} disabled={btlForm.status === "empty"}
                    onChange={(e) => setBtlForm((f) => ({ ...f, remaining: e.target.value }))} style={{ ...input, width: 90 }} />
                </label>
                {btlForm.status === "empty" && <p style={{ fontSize: 14, color: "var(--sub)", margin: 0 }}>{KEEP_EMPTY_NOTE}</p>}{/* ★便 5（F-14） */}
                <label style={{ ...t.fieldLabel, fontSize: 14 }}>保管期限（空欄可）{" "}
                  <DatePicker value={btlForm.expires} onChange={(v) => setBtlForm((f) => ({ ...f, expires: v }))} ariaLabel="保管期限" clearable width={164} testId="keep-expires" />
                </label>
                <label style={{ ...t.fieldLabel, fontSize: 14 }}>棚番号（空欄可）{" "}
                  <input value={btlForm.shelf} maxLength={20}
                    onChange={(e) => setBtlForm((f) => ({ ...f, shelf: e.target.value }))} style={{ ...input, width: 120 }} />
                </label>
                <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                  <span style={{ fontSize: 14, color: "var(--sub)" }}>状態</span>
                  {([["active", "保管中"], ["empty", "飲み切り"], ["removed", "処分"]] as const).map(([v, label]) => (
                    <button key={v} type="button"
                      style={{
                        ...t.btnGhost, ...t.btnSm, padding: "3px 12px", fontSize: 14,
                        ...(btlForm.status === v ? { border: "1px solid var(--gold)", color: "var(--champ)", background: "var(--goldface2)" } : {}), /* ★#80 */
                      }}
                      onClick={() => setBtlForm((f) => ({ ...f, status: v, remaining: v === "empty" || f.status === "empty" ? (v === f.status ? f.remaining : "") : f.remaining }))}>{label}</button>
                  ))}
                </div>
                <label style={{ ...t.fieldLabel, fontSize: 14 }}>メモ{" "}
                  <input value={btlForm.note} maxLength={200}
                    onChange={(e) => setBtlForm((f) => ({ ...f, note: e.target.value }))} style={{ ...input, width: 240 }} />
                </label>
              </div>
              <div className="nox-actions" style={{ display: "flex", gap: 8, marginTop: 12 }}>
                <button style={{ ...t.btnGhost, ...t.btnSm }} onClick={() => setBtlPick(null)}>キャンセル</button>
                <button style={{ ...t.btnGold, ...t.btnSm }} onClick={() => void btlSave()}>保存する</button>
              </div>
            </Modal>
          )}
      </div>
    </div>
  );
}
