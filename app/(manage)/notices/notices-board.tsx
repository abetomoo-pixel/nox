"use client";
import { mig0203On } from "@/lib/nox/rules-0175/flag"; // ★0203

// お知らせ・連絡ボード（F3e・mig0034）。RLS が可視範囲を物理保証（store_id=auth_store_id()・
// cast は all/cast のみ）＝client 側フィルタ不要。投稿/編集/削除は owner/manager のみ（notice_* RPC が
// 真の防御・UI でも isManagerUp で出し分け）。期限切れ（until<営業日）は削除も raise もせず「期限切れ」
// バッジのみ（0034 設計ロック＝DB は保持・表示側判定）。編集は全フィールド明示送信（規約7）。
import { useCallback, useEffect, useState } from "react";
import PageHead from "@/components/ui/page-head";
import { createClient } from "@/lib/supabase/client";
import { bizDateOf, addDays } from "@/lib/nox/biz-date";
import * as t from "@/lib/nox/ui/theme";
import Toast from "@/components/ui/toast";
import Modal from "@/components/ui/modal";
import Link from "next/link";
import { noticeLineResultOf } from "@/lib/nox/line/notice-line"; // ★便 W-10 #21
import { jstMonthOf, type LineMonthRow } from "@/lib/nox/line/push-forecast"; // ★M-114（裁定459）: 送る前の確認（今月の残り）
import { lineNotifyOnOf, noticeLineConfirmOf, noticeLineDefaultOf } from "@/lib/nox/line/notify-kinds"; // ★M-114（裁定459） ★下書き 12/8（食い違い 116）: noticeLineDefaultOf
import LineQuotaCard from "@/components/nox/line-quota-card"; // ★便 D M-101
import { mig0200On, mig0201iOn } from "@/lib/nox/rules-0175/flag"; // ★0201i（裁定486）: 確認と出欠
import NoticeRespond, { NoticeRsvpInfo } from "@/components/nox/notice-respond";
import { noticeUntilLabelOf, rsvpTemplateBodyOf } from "@/lib/nox/notices/response"; // ★2026-11-18 夜（相談役 ⑥ C-1）
import { NOTICE_LINE_RSVP_TAIL } from "@/lib/nox/line/notice-line"; // ★C-1: LINE プレビュー＝送る本文と同じ並びと文
import { RSVP_CREATE_LABEL, RSVP_DUE_LABEL, ackLineOf, jstLocalToIso, noticeAudienceHasOf, noticeRespErrJa, personStateOf, responseSummaryOf, rsvpCountLineOf, rsvpFormErrOf, rsvpLinesOf, type MyResponse, type ResponseStatusRow, type RsvpAnswer } from "@/lib/nox/notices/response"; // ★M-129（裁定470・0200）
import { NOTICE_TARGETS_LABEL, NOTICE_TARGETS_MAX, emptyTargetSel, noticeAudLabelOf, noticeConfirmLineOf, noticeRecipientsOf, noticeTargetsArgsOf, setTargetsAll, targetCountOf, targetPeopleFilterOf, targetSelOfGroup, toggleTarget, type NoticeAudience, type TargetPerson, type TargetSel } from "@/lib/nox/notices/targets"; // ★M-129

type Notice = {
  id: string; title: string; body: string; audience: string;
  pinned: boolean; until: string | null; created_at: string;
  cast_ids?: string[] | null; staff_ids?: string[] | null; // ★M-129（0200）: 個別の宛先
  rsvp?: boolean | null; rsvp_at?: string | null; rsvp_place?: string | null; rsvp_due?: string | null; // ★0201i: 出欠
};

const AUD_LABEL: Record<string, string> = { all: "全員", cast: "キャスト", staff: "スタッフ", targets: NOTICE_TARGETS_LABEL, owners: "オーナーあて" }; // ★r3 321（12/8 の決め）: 自動のお知らせ（管理者の変更・退店）の宛先 'owners' は英字のまま出ていた＝札を日本語に（店長に見せないのは今のまま）
const AUD_OPTIONS: Array<[string, string]> = [["all", "全員"], ["cast", "キャスト"], ["staff", "スタッフ"]];
// 掲載期限セグメント（モックの日数セグメント 0/1/3/7 に対応・0=期限なし）
// ★相談役 11/26 夜便 N の N6 d（#33）: 期限＝営業日の今日＋N 日（その日まで掲載・untilFromSeg）＝「当日」は翌日の日付になっていた＝語を実際に合わせる（値は不変）
const UNTIL_SEG: Array<[number, string]> = [[0, "期限なし"], [1, "翌日まで"], [3, "3日後まで"], [7, "7日後まで"]];

// ★DP3 P1（2026-08-21・裁定 DP3-①）: 入力欄の上限（RPC 側の 'bad title' / 'bad body' と同値）。
//   モックの本文カウンタは 1000 だが、**NOX の実装上限 4000 を正**とする（RPC が 4000 で弾く）。
const TITLE_MAX = 80;
const BODY_MAX = 4000;

// ★DP3 P1: 定型文（モック `templateSelect` の3種に対応）。
//   ★**定数のみ**＝DB に列を足さない（E8 `notices#3` の注記「テンプレートは定数で足りるが、
//     カテゴリ保持には列追加が要る」に従い、**カテゴリとは分離**してテンプレートだけ入れる）。
//   ★選ぶと件名・本文を**フォームに流し込むだけ**＝送る RPC も引数も変わらない。
const TEMPLATES: Array<{ key: string; label: string; title: string; body: string }> = [
  {
    key: "shift", label: "シフト提出のお願い",
    title: "シフト提出のお願い",
    body: "来月のシフト希望の提出をお願いします。\n締切までにマイページの「希望」から入力してください。\n締切後の変更は個別にご相談ください。",
  },
  // ★裁定168（v2.1 N32・夜間 O2）: モックの5種へ（仮シフト公開／シフト確定を追加・ラベルはモック逐語）。
  //   定数のみ＝DB・RPC 不変。本文はマイページの既存導線（希望／シフト確認）だけを案内する。
  {
    key: "shift_proposed", label: "配置の公開",
    title: "シフトの配置を公開しました",
    body: "来期のシフトの配置を公開しました。\nマイページの「シフト」からご自身の予定を確認し、問題なければ確認ボタンを押してください。\n変更の希望がある場合は店長までご連絡ください。",
  },
  {
    key: "shift_confirmed", label: "シフト確定",
    title: "シフトが確定しました",
    body: "対象期間のシフトが確定しました。\nマイページの「シフト」から確定内容をご確認ください。\n確定後の変更は個別にご相談ください。",
  },
  {
    key: "meeting", label: "全体ミーティング",
    title: "全体ミーティングのご案内",
    body: "全体ミーティングを行います。\n日時：\n場所：\n議題：\n出勤前の時間に実施しますので、遅れないようお願いします。",
  },
  {
    key: "payroll", label: "給与明細公開",
    title: "給与明細を公開しました",
    body: "今月分の給与明細を公開しました。\nマイページからご確認ください。\n内容についてご不明な点があれば店長までお願いします。",
  },
];

// ★DP-R 第2弾（教訓26 の構造照合・相談役裁定「器を全構築・LINE 実送信のみ無効化・
//   データ源なき数値は — か 準備中」）。モック nox-announcement-management の構造へ追随する。
//
// ★実体の境界（notices は mig0034 の1テーブル＝id/org_id/store_id/title/body/audience/pinned/until/
//   created_by/created_at のみ。status も category も配信ログも既読も無い）:
//     - 実データで動く: 件名・本文・公開範囲(audience)・ピン(pinned)・掲載期限(until)・定型文(client 定数)
//     - **器だけ置いて操作させない**（列が無い＝押しても保存されないため disabled＋「準備中」）:
//       カテゴリ／通知方法（LINE・メール）／配信タイミング（今すぐ・予約・下書き）／確認回答を求める
//     - **数値は「—」**（データ源が無い）: LINE連携・平均既読率・未連携・既読・確認済み
//   ★この扱いは教訓25（実体のない段を描かない）と矛盾しない: 段（状態遷移）は作らず、
//     器（置き場）だけをモックの位置に置き、**準備中と明記して押せなくする**＝
//     「押しても何も起きない」を作らない。実装が入ったら disabled を外す1箇所で開通する。
// モックのカテゴリ5種（notices に category 列が無い＝表示のみ・選ばせない）
const CATEGORIES = ["店舗連絡", "シフト", "給与", "緊急", "システム"];

// RPC エラーの日本語化（notices 系）
function rpcErrJa(msg: string | undefined): string {
  if (!msg) return "不明なエラー";
  if (msg.includes("bad title")) return "件名を入力してください（80字以内）";
  if (msg.includes("bad body")) return "本文を入力してください（4000字以内）";
  if (msg.includes("bad audience")) return "公開範囲の指定が不正です";
  if (msg.includes("bad pinned")) return "ピン設定が不正です";
  if (msg.includes("forbidden")) return "権限がありません";
  return msg;
}

// 段0R 第3陣: 器は共通クラス nox-panel・見出しは nox-panel > h3（白）へ統一＝card/secTitle は撤去。
const input: React.CSSProperties = { ...t.input, fontSize: 13 };
const btnDark: React.CSSProperties = { ...t.btnGold, ...t.btnSm };
const btnLight: React.CSSProperties = { ...t.btnGhost, ...t.btnSm };
const chkLabel: React.CSSProperties = { ...t.fieldLabel, display: "flex", alignItems: "center", gap: 5, cursor: "pointer" };

// ★DP3 P1補（裁定 DP3-⑤）: 宛先の人数（server で件数だけ取得＝page.tsx）。
//   null は「数えられなかった」＝画面では「—」に落とす（嘘の 0 を出さない）。
export type AudienceCounts = { cast: number | null; staff: number | null };

export default function NoticesBoard({ isManagerUp, audienceCounts, storeName, cutoff, storeId = null }: { /** ★便 D M-101: 送信数カードの店 */ storeId?: string | null;
  isManagerUp: boolean;
  audienceCounts: AudienceCounts;
  storeName?: string | null;
  cutoff: string;  // ★mig0106（起票#14）: 営業日切替時刻（店設定・既定 06:00）
}) {
  const supabase = createClient();
  const bizToday = bizDateOf(new Date().toISOString(), cutoff);
  const [rows, setRows] = useState<Notice[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // ★DP-R: 掲載前の確認モーダル（モック publishConfirm）。送る RPC・引数は不変＝一段挟むだけ。
  const [confirmOpen, setConfirmOpen] = useState(false);
  // ★DP-R: 一覧の公開範囲フィルタ（""=すべて）。取得済み rows の client 絞り込みのみ。
  const [audFilter, setAudFilter] = useState("");
  // 投稿フォーム
  const [fTitle, setFTitle] = useState("");
  const [fBody, setFBody] = useState("");
  const [fAud, setFAud] = useState("all");
  const [fPinned, setFPinned] = useState(false);
  const [fUntilSeg, setFUntilSeg] = useState(0);
  const [fLine, setFLine] = useState(false); // ★便 W-10 #21: 掲載と同時に LINE で送る（連携している人だけ）
  const [lineLinked, setLineLinked] = useState<number | null>(null); // ★便 W-10 #21: LINE 連携の人数（line_links・店長以上の RLS）
  useEffect(() => { void (async () => { const { count } = await createClient().from("line_links").select("id", { count: "exact", head: true }); setLineLinked(count ?? 0); })(); }, []);
  // 編集（inline・until は date 入力で任意値を保持）
  // ★DP3 P1（裁定 DP3-①・E8 notices#8）: 一覧の検索。**client フィルタのみ**＝取得は不変。
  const [q, setQ] = useState("");
  const [editId, setEditId] = useState<string | null>(null);
  const [eTitle, setETitle] = useState("");
  const [eBody, setEBody] = useState("");
  const [eAud, setEAud] = useState("all");
  const [ePinned, setEPinned] = useState(false);
  // ★M-129（裁定470・MIG_0200 配下）: 個別に選ぶ＝宛先の一覧（キャスト／スタッフ・LINE 連携済みの印）・選択・名前検索
  const targetsOn = mig0200On() && isManagerUp;
  const [people, setPeople] = useState<TargetPerson[]>([]);
  const [sel, setSel] = useState<TargetSel>(emptyTargetSel());
  const [tq, setTq] = useState("");
  const [lineMonth, setLineMonth] = useState<{ sent: number; limit: number } | null>(null);
  useEffect(() => { if (!targetsOn) return; void (async () => {
    const sb = createClient();
    const [cs, ms, ll] = await Promise.all([
      sb.from("casts").select("id, name, store_id").eq("is_active", true).order("name"),
      sb.from("memberships").select("id, user_id, role, store_id").eq("is_active", true).in("role", ["manager", "staff"]),
      sb.from("line_links").select("subject_kind, subject_id, store_id, blocked_at"),
    ]);
    const inStore = (x: { store_id?: string | null }) => !storeId || x.store_id === storeId;
    const memRows = ((ms.data ?? []) as { id: string; user_id: string; store_id: string }[]).filter(inStore);
    const { data: us } = memRows.length ? await sb.from("users").select("id, name").in("id", memRows.map((m) => m.user_id)) : { data: [] as { id: string; name: string | null }[] };
    const uname = new Map(((us ?? []) as { id: string; name: string | null }[]).map((u) => [u.id, u.name ?? "（名前なし）"]));
    const linked = new Set(((ll.data ?? []) as { subject_kind: string; subject_id: string; store_id: string; blocked_at: string | null }[]).filter((l) => inStore(l) && !l.blocked_at).map((l) => l.subject_kind + ":" + l.subject_id));
    setPeople([
      ...((cs.data ?? []) as { id: string; name: string; store_id: string }[]).filter(inStore).map((c) => ({ kind: "cast" as const, id: c.id, name: c.name, linked: linked.has("cast:" + c.id) })),
      ...memRows.map((m) => ({ kind: "staff" as const, id: m.id, name: uname.get(m.user_id) ?? "（名前なし）", linked: linked.has("membership:" + m.id) })),
    ]);
  })(); }, [targetsOn, storeId]);
  const [eUntil, setEUntil] = useState("");
  // ★0201i（裁定486）: 作る側の「出欠を取る」・受け取る側（スタッフ・宛先の店長）の確認と出欠・作る側の確認／出欠の一覧
  const [fRsvp, setFRsvp] = useState(false);
  const [fRsvpAt, setFRsvpAt] = useState("");
  const [fRsvpPlace, setFRsvpPlace] = useState("");
  const [fRsvpDue, setFRsvpDue] = useState("");
  const [me, setMe] = useState<{ role: string; mid: string } | null>(null);
  const [myResp, setMyResp] = useState<Map<string, MyResponse>>(new Map());
  const [statusOf, setStatusOf] = useState<Map<string, ResponseStatusRow[]>>(new Map());
  const [openStatus, setOpenStatus] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data } = await supabase
      .from("notices")
      .select((mig0203On() ? "store_id, " : "") + (mig0201iOn() ? "id, title, body, audience, pinned, until, created_at, cast_ids, staff_ids, rsvp, rsvp_at, rsvp_place, rsvp_due" : mig0200On() ? "id, title, body, audience, pinned, until, created_at, cast_ids, staff_ids" : "id, title, body, audience, pinned, until, created_at")) // ★M-129: 個別の宛先（0200 の列）★0203: 旗 true は store_id も（今見ている店で絞る）
      .order("pinned", { ascending: false })
      .order("created_at", { ascending: false });
    setRows(((data ?? []) as unknown as Notice[]).filter((n) => !(mig0203On() && storeId) || (n as { store_id?: string | null }).store_id === storeId)); // ★M-129: select の列はフラグで切り替わる（型は Notice に寄せる）★0203（■2-e）: 今見ている店の分だけ
    if (mig0201iOn()) {
      const [{ data: role }, { data: mid }] = await Promise.all([supabase.rpc("auth_role"), supabase.rpc("auth_membership_id")]);
      const m = { role: String(role ?? ""), mid: String(mid ?? "") }; setMe(m);
      if (m.mid) {
        const { data: rr } = await supabase.from("notice_responses").select("notice_id, acked_at, rsvp").eq("subject_kind", "membership").eq("subject_id", m.mid);
        setMyResp(new Map(((rr ?? []) as { notice_id: string; acked_at: string | null; rsvp: RsvpAnswer | null }[]).map((r) => [r.notice_id, { acked_at: r.acked_at, rsvp: r.rsvp }])));
      }
      if (isManagerUp) { // 作る側の一覧＝確認 n／m・参加／不参加／未回答（新しい 40 件まで・1 件ずつの読取）
        const list = ((data ?? []) as unknown as Notice[]).filter((n) => n.audience !== "owners").slice(0, 40);
        const res = await Promise.all(list.map((n) => supabase.rpc("notice_response_status", { p_notice_id: n.id })));
        setStatusOf(new Map(list.map((n, i) => [n.id, ((res[i].data ?? []) as ResponseStatusRow[])])));
      }
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { void load(); }, [load]);

  const untilFromSeg = (seg: number): string | null => (seg === 0 ? null : addDays(bizToday, seg));

  async function post() {
    setMsg(null); setBusy(true);
    // ★M-129（裁定470）: 個別に選ぶ＝notice_create_targets（6 引数＝0200）＝作成時点の宛先で固定。区分は従来どおり notice_create
    const targetArgs = fAud === "targets" ? noticeTargetsArgsOf(sel) : null;
    if (fAud === "targets" && !targetArgs) { setBusy(false); setMsg("宛先を 1〜" + NOTICE_TARGETS_MAX + " 人選んでください"); return; }
    const { data: newId, error } = targetArgs
      ? (mig0203On() && storeId ? await supabase.rpc("notice_create_targets_at", { p_store_id: storeId, p_title: fTitle, p_body: fBody, ...targetArgs, p_pinned: fPinned === true, p_until: untilFromSeg(fUntilSeg) }) /* ★0203（■2-e）: 出す店＝今見ている店 */ : await supabase.rpc("notice_create_targets", { p_title: fTitle, p_body: fBody, ...targetArgs, p_pinned: fPinned === true, p_until: untilFromSeg(fUntilSeg) }))
      : (mig0203On() && storeId ? await supabase.rpc("notice_create_at", { p_store_id: storeId, p_title: fTitle, p_body: fBody, p_audience: fAud, p_pinned: fPinned, p_until: untilFromSeg(fUntilSeg) }) : await supabase.rpc("notice_create", { p_title: fTitle, p_body: fBody, p_audience: fAud, p_pinned: fPinned, p_until: untilFromSeg(fUntilSeg) }));
    if (error) { setBusy(false); setMsg(`投稿に失敗: ${rpcErrJa(error.message)}`); return; }
    let lineMsg = "";
    if (mig0201iOn() && fRsvp && typeof newId === "string") { // ★0201i: 作成の後に出欠の設定（notice_create の署名は変えない）
      const { error: eR } = await supabase.rpc("notice_set_rsvp", { p_notice_id: newId, p_on: true, p_at: jstLocalToIso(fRsvpAt), p_place: fRsvpPlace.trim() || null, p_due: fRsvpDue ? jstLocalToIso(fRsvpDue) : null });
      if (eR) lineMsg += `・出欠の設定に失敗（${noticeRespErrJa(eR.message) || rpcErrJa(eR.message)}）`;
    }
    let sendLine = fLine;
    if (fLine && typeof newId === "string" && storeId) { // ★M-114（裁定459）: 送る前に確認＝○人に送ります・今月の残り ○通・不足なら送らない（お知らせは掲載済み）
      const [{ data: st }, { data: m }] = await Promise.all([
        supabase.from("stores").select("line_monthly_limit, settings_json").eq("id", storeId).maybeSingle(),
        supabase.rpc("line_push_month_summary", { p_month: jstMonthOf(Date.now()).month }),
      ]);
      const row = (((m ?? []) as LineMonthRow[]).find((r) => r.store_id === storeId)) ?? null;
      const cf = noticeLineConfirmOf({ recipients: targetsOn && people.length ? noticeRecipientsOf(people, fAud as NoticeAudience, sel).line : (lineLinked ?? 0), /* ★M-129: 宛先の連携済みだけ（店と区分で絞る） */ sent: row?.sent ?? 0, limit: row?.monthly_limit ?? Number(st?.line_monthly_limit ?? 200) });
      if (cf.blocked || !lineNotifyOnOf((st?.settings_json ?? null) as Record<string, unknown> | null, "notice")) { sendLine = false; lineMsg = `・${cf.blocked ? cf.text : "この店は LINE のお知らせ通知が OFF です（掲載だけ）"}`; }
      else if (!window.confirm(cf.text)) { sendLine = false; lineMsg = "・LINE では送りませんでした（掲載だけ）"; }
    }
    if (sendLine && typeof newId === "string") { // ★便 W-10 #21: 掲載の後に LINE（失敗しても掲載は残る）
      const res = await fetch("/api/line/notice", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ noticeId: newId }) });
      const j = (await res.json().catch(() => ({}))) as { recipients?: number; sent?: number; failed?: number; skipped?: number; demo?: boolean; error?: string };
      lineMsg = res.ok ? `・${noticeLineResultOf({ recipients: j.recipients ?? 0, sent: j.sent ?? 0, failed: j.failed ?? 0, skipped: j.skipped ?? 0, demo: j.demo })}` : `・LINE は送れませんでした（${j.error ?? res.status}）`;
    }
    setBusy(false);
    setMsg(`お知らせを投稿しました${lineMsg}`);
    setFTitle(""); setFBody(""); setFAud("all"); setFPinned(false); setFUntilSeg(0); setFLine(false); setSel(emptyTargetSel()); setTq("");
    setFRsvp(false); setFRsvpAt(""); setFRsvpPlace(""); setFRsvpDue("");
    await load();
  }

  function startEdit(n: Notice) {
    setEditId(n.id); setETitle(n.title); setEBody(n.body); setEAud(n.audience);
    setEPinned(n.pinned); setEUntil(n.until ?? ""); setMsg(null);
  }

  async function saveEdit() {
    if (!editId) return;
    setMsg(null); setBusy(true);
    // 規約7: 全フィールド明示送信（pinned は明示 boolean・until は空=null）
    const { error } = await supabase.rpc("notice_update", {
      p_notice_id: editId, p_title: eTitle, p_body: eBody, p_audience: eAud,
      p_pinned: ePinned, p_until: eUntil || null,
    });
    setBusy(false);
    if (error) { setMsg(`変更に失敗: ${rpcErrJa(error.message)}`); return; }
    setMsg("お知らせを変更しました");
    setEditId(null);
    await load();
  }

  async function del(n: Notice) {
    if (!window.confirm(`「${n.title}」を削除しますか？`)) return;
    setMsg(null); setBusy(true);
    const { error } = await supabase.rpc("notice_delete", { p_notice_id: n.id });
    setBusy(false);
    if (error) { setMsg(`削除に失敗: ${rpcErrJa(error.message)}`); return; }
    setMsg("削除しました");
    await load();
  }

  const when = (iso: string) =>
    new Date(iso).toLocaleDateString("ja-JP", { timeZone: "Asia/Tokyo", month: "numeric", day: "numeric" });
  const isExpired = (n: Notice) => !!n.until && n.until < bizToday;

  // ★DP3 P1: 検索（件名・本文の部分一致・大文字小文字を無視）。**取得済み rows の絞り込みだけ**。
  const needle = q.trim().toLowerCase();
  const shown = rows
    .filter((n) => audFilter === "" || n.audience === audFilter)
    .filter((n) => needle === "" || n.title.toLowerCase().includes(needle) || n.body.toLowerCase().includes(needle));

  // ★DP3 P1（E8 notices#1 の LINE 非依存な1枚だけ）: 「今月の配信」KPI。
  //   ★**新規取得ゼロ**＝取得済み rows の created_at を JST の年月で数え直すだけ。
  //   ★NOX の「配信」は掲示＝投稿のこと（LINE 送信の実績は持たない＝T3）。文言もそう書く。
  //   ★モックの他3枚（LINE連携／平均既読率／未連携）は**出さない**＝実績データが無い（発明しない原則）。
  const ymOf = (iso: string) => new Date(iso).toLocaleDateString("sv-SE", { timeZone: "Asia/Tokyo" }).slice(0, 7);
  const thisYm = new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Tokyo" }).slice(0, 7);
  const prevYm = (() => {
    const [y, m] = thisYm.split("-").map(Number);
    return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
  })();
  const postedThis = rows.filter((n) => ymOf(n.created_at) === thisYm).length;
  const postedPrev = rows.filter((n) => ymOf(n.created_at) === prevYm).length;

  // ★DP3 P1補（裁定 DP3-⑤）: 宛先ごとの人数（モックの配信対象カードに対応）。
  //   ★`all` は cast＋スタッフの和＝「この店に在籍している人」。どちらかが数えられなければ和も出さない。
  //   ★数の意味は **宛先**であって「見える人」ではない。notices の RLS は
  //     `auth_role() <> 'cast' or audience in ('all','cast')`＝**オーナー・店長は宛先に関わらず全件見える**。
  //     その但し書きは画面にも出す（数だけ見せて誤解させない）。
  const cntCast = audienceCounts.cast;
  const cntStaff = audienceCounts.staff;
  const cntAll = cntCast != null && cntStaff != null ? cntCast + cntStaff : null;
  const audCount: Record<string, number | null> = { all: cntAll, cast: cntCast, staff: cntStaff };
  const nOr = (v: number | null) => (v == null ? "—" : String(v));
  // ★食い違い 301（12/8 下書き）: KPI の「LINE連携」「未連携」は、宛先の一覧（people＝今の店・在籍・ブロックしていない連携）が読めた時はそこから数える
  //   （line_links の行数そのままだとブロック中・退店・在籍の解除・ほかの店の行も数える）。読めない時（フラグ false など）は今までどおり
  const kpiPeople = targetsOn && people.length > 0;
  const kpiLinked: number | null = kpiPeople ? people.filter((p) => p.linked).length : lineLinked;
  const kpiUnlinked: number | null = kpiPeople ? people.length - people.filter((p) => p.linked).length : (lineLinked !== null && typeof cntAll === "number" ? Math.max(0, cntAll - lineLinked) : null);

  return (
    // ★R3 第1弾: タイポ・余白のモック実値写し（.nox-mv1）。お知らせは announcement 実測が
    //   一回り小さい設計のため .nox-mv1-sm を併用する。
    <div className="nox-mv1 nox-mv1-sm">
      {/* 段0R 第3陣: ヘッダを新シェルの nox-hero へ（他画面と同基準・表示のみ） */}
      <PageHead eyebrow="ANNOUNCEMENTS" title="お知らせ・通知"
        desc="店舗の連絡をスタッフ・キャストのマイページに掲載します。" />
      <Toast msg={msg} />
      {isManagerUp && <LineQuotaCard storeId={storeId} compact />}{/* ★便 D M-101: 一覧の上に LINE の送信数 */}

      {/* ★DP-R: モック冒頭の案内帯（LINE を基本に配信・連携管理への導線）。★便 W-10 #21: LINE 連携は店舗設定の LINE 連携タブ（0176）＝導線を結ぶ */}
      <div className="nox-alert" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
        <span>
          お知らせはこの画面に掲載され、スタッフ・キャストのマイページに表示されます。
          LINE を連携している人には「LINE 通知を送る」で掲載と同時に送れます。
        </span>
        <Link href="/master/store-profile?tab=line" style={{ ...btnLight, textDecoration: "none" }}>LINE連携を管理</Link>
      </div>

      {/* ★DP-R: KPI 帯＝LINE連携／今月の配信／未連携。★便 W-10 #21: 連携と未連携は line_links から（平均既読率は既読の記録が無い＝出さない） */}
      <div className="nox-kpirow">
        <div className="nox-kpi2">
          <div className="nox-kpi2-l">LINE連携</div>
          <div className="nox-kpi2-v num">{kpiLinked ?? "—"}<small>人</small></div>
          <div className="nox-kpi2-s">店舗設定 › LINE 連携</div>
        </div>
        <div className="nox-kpi2">
          <div className="nox-kpi2-l">今月の配信</div>
          <div className="nox-kpi2-v num">{postedThis}<small>件</small></div>
          <div className="nox-kpi2-s">前月 {postedPrev}件</div>
        </div>
        <div className="nox-kpi2">
          <div className="nox-kpi2-l">未連携</div>
          <div className="nox-kpi2-v num">{kpiUnlinked ?? "—"}<small>人</small></div>
          <div className="nox-kpi2-s">在籍のキャスト・スタッフのうち</div>
        </div>
      </div>

      {/* ★DP-R: モック .workspace ＝ 左「お知らせを作成」／右「LINEプレビュー＋よく使うテンプレート」の
          2カラム（minmax(620px,1.35fr) minmax(310px,.65fr) ≒ 既存 .nox-2col。新クラスは作らない）。 */}
      {isManagerUp && (
      <div className="nox-2col">
        <section className="nox-panel">
          <h3>お知らせを作成</h3>
          <p style={{ fontSize: 11.5, color: "var(--v2-muted)", margin: "-4px 0 10px" }}>
            配信前に対象とプレビューを確認できます。
          </p>
          {/* ★便 W-10: カテゴリ（notices に列が無い）は出さない */}
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {/* ★DP3 P1: 定型文（定数のみ・選ぶと件名/本文を流し込むだけ＝RPC も引数も不変） */}
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
              <span style={t.fieldLabel}>定型文</span>
              <select
                value=""
                onChange={(e) => {
                  const tpl = TEMPLATES.find((x) => x.key === e.target.value);
                  if (tpl && (fTitle.trim() || fBody.trim()) && !window.confirm("書きかけの件名・本文を定型文で置き換えます。よろしいですか？")) return; /* ★食い違い 302（12/8 下書き）: 書きかけがある時は確かめてから置き換える */
                  if (tpl) { setFTitle(tpl.title); setFBody(fRsvp ? rsvpTemplateBodyOf(tpl.body) : tpl.body); } /* ★C-1: 出欠を取るときは空の「日時：」「場所：」を外す */
                }}
                style={{ ...input, width: "auto" }}
              >
                <option value="">使用しない</option>
                {TEMPLATES.map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}
              </select>
              <span style={{ fontSize: 11, color: "var(--v2-muted)" }}>選ぶと件名・本文に下書きが入ります（そのまま編集できます）</span>
            </div>
            {/* ★DP3 P1（E8 notices#9）: 文字数カウンタ。maxLength は従来どおり残す＝上限で切る挙動は不変 */}
            <label style={{ ...t.fieldLabel, display: "flex", justifyContent: "space-between" }}>
              <span>件名</span>
              <span className="num" style={{ color: fTitle.length >= TITLE_MAX ? "var(--bad)" : "var(--v2-muted)" }}>
                {fTitle.length} / {TITLE_MAX}
              </span>
            </label>
            <input value={fTitle} onChange={(e) => setFTitle(e.target.value)} placeholder="件名（80字まで）" maxLength={TITLE_MAX} style={input} />
            <label style={{ ...t.fieldLabel, display: "flex", justifyContent: "space-between" }}>
              <span>本文</span>
              <span className="num" style={{ color: fBody.length >= BODY_MAX ? "var(--bad)" : "var(--v2-muted)" }}>
                {fBody.length} / {BODY_MAX}
              </span>
            </label>
            <textarea value={fBody} onChange={(e) => setFBody(e.target.value)} placeholder="本文（4000字まで）" maxLength={BODY_MAX} rows={3}
              style={{ ...input, resize: "vertical", fontFamily: "inherit" }} />
            {/* ★DP3 P1補（裁定 DP3-⑤）: 公開範囲を**モック準拠のカード**へ（人数つき）。
                ★select → ボタン3枚に変えただけで、持つ値（all/cast/staff）も state も送る引数も不変。
                ★人数は server が数えた件数（page.tsx・is_active のみ）。数えられなければ「—」。 */}
            <div>
              <span style={t.fieldLabel}>公開範囲</span>
              <div style={{ display: "grid", gridTemplateColumns: targetsOn ? "repeat(auto-fit, minmax(130px, 1fr))" : "repeat(3, minmax(0, 1fr))", gap: 8, marginTop: 6 }}>
                {[...AUD_OPTIONS, ...(targetsOn ? [["targets", NOTICE_TARGETS_LABEL] as [string, string]] : [])].map(([v, l]) => {
                  const on = fAud === v;
                  return (
                    <button
                      key={v} type="button" aria-pressed={on} onClick={() => setFAud(v)}
                      style={{
                        display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 2,
                        padding: "9px 11px", borderRadius: 7, cursor: "pointer", fontFamily: "inherit",
                        textAlign: "left",
                        background: on ? "var(--goldface2)" : "var(--card2)",
                        border: on ? "1px solid var(--gold)" : "1px solid var(--line)",
                        color: on ? "var(--champ)" : "var(--ink)",
                      }}
                    >
                      <span className="num" style={{ fontSize: 17, fontWeight: 800 }}>
                        {v === "targets" ? targetCountOf(sel) : nOr(audCount[v] ?? null)}<small style={{ fontSize: 11, fontWeight: 400, marginLeft: 2 }}>名</small>
                      </span>
                      <span style={{ fontSize: 12.5, fontWeight: 700 }}>{l}</span>
                      <span style={{ fontSize: 10.5, color: "var(--v2-muted)" }}>
                        {v === "all" ? `キャスト${nOr(cntCast)}・スタッフ${nOr(cntStaff)}`
                          : v === "cast" ? "在籍キャスト"
                          : v === "targets" ? "選んだ人だけ（後から入った人には出ません）"
                          : "キャストには表示されません"}
                      </span>
                    </button>
                  );
                })}
              </div>
              <p style={{ fontSize: 10.5, color: "var(--v2-muted)", margin: "6px 0 0", lineHeight: 1.7 }}>
                人数は在籍している人の数です（退店済み・無効の担当は数えません）。
                管理者・店長は公開範囲にかかわらずすべてのお知らせを閲覧できます。
              </p>
              {targetsOn && fAud === "targets" && (() => { /* ★M-129（裁定470）: 区分を押すとその区分の全員にチェック → 個別に外す／足す・キャスト／スタッフの見出し・名前検索・全選択／全解除・LINE 連携済みの印（375 幅で折り返す） */
                const shown = targetPeopleFilterOf(people, tq);
                const group = (k: "cast" | "staff", title: string) => {
                  const xs = shown.filter((p) => p.kind === k);
                  return (
                    <div data-notice-target-group={k} style={{ display: "grid", gap: 4 }}>
                      <span style={{ fontSize: 11.5, fontWeight: 800, color: "var(--champ)" }}>{title}（{xs.filter((p) => sel[k].has(p.id)).length}／{xs.length}）</span>
                      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(140px, 1fr))", gap: 4 }}>
                        {xs.map((p) => (
                          <label key={p.id} style={{ ...chkLabel, minWidth: 0, minHeight: 32, overflow: "hidden" }} data-notice-target={p.kind + ":" + p.id} data-notice-target-on={sel[k].has(p.id) ? "1" : "0"}>
                            <input type="checkbox" checked={sel[k].has(p.id)} onChange={() => setSel((s0) => toggleTarget(s0, p))} />
                            <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", minWidth: 0 }}>{p.name}</span>
                            {p.linked && <span style={{ fontSize: 10, color: "var(--ok)", flex: "0 0 auto" }} title="LINE 連携済み" data-notice-target-linked="1">LINE</span>}
                          </label>
                        ))}
                        {xs.length === 0 && <span style={{ fontSize: 11.5, color: "var(--v2-muted)" }}>（該当なし）</span>}
                      </div>
                    </div>
                  );
                };
                return (
                  <div className="nox-inset" style={{ marginTop: 8, padding: "10px 12px", display: "grid", gap: 8, maxWidth: "100%" }} data-notice-targets="1">
                    <div className="nox-actions" style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                      <button type="button" style={btnLight} onClick={() => setSel(targetSelOfGroup(people, "all"))}>全員を選ぶ</button>
                      <button type="button" style={btnLight} onClick={() => setSel(targetSelOfGroup(people, "cast"))}>キャスト全員</button>
                      <button type="button" style={btnLight} onClick={() => setSel(targetSelOfGroup(people, "staff"))}>スタッフ全員</button>
                    </div>
                    <div className="nox-actions" style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
                      <input value={tq} onChange={(e) => setTq(e.target.value)} placeholder="名前で検索" aria-label="宛先を名前で検索" style={{ ...input, flex: "1 1 160px", minWidth: 0 }} />
                      <button type="button" style={btnLight} onClick={() => setSel((s0) => setTargetsAll(s0, shown, true))}>全選択</button>
                      <button type="button" style={btnLight} onClick={() => setSel((s0) => setTargetsAll(s0, shown, false))}>全解除</button>
                    </div>
                    {group("cast", "キャスト")}
                    {group("staff", "スタッフ")}
                    <p style={{ fontSize: 10.5, color: "var(--v2-muted)", margin: 0, lineHeight: 1.7 }}>選んだ {targetCountOf(sel)} 人（最大 {NOTICE_TARGETS_MAX} 人）だけのマイページに出ます。後から入った人には出ません。「LINE」は連携済みの印です。</p>
                  </div>
                );
              })()}
            </div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
              <label style={chkLabel}>
                <input type="checkbox" checked={fPinned} onChange={(e) => setFPinned(e.target.checked)} />ピン留め
              </label>
            </div>
            {mig0201iOn() && (/* ★0201i（裁定486）: 出欠を取る＝日時は必須・作るときは未来の日時だけ／場所は任意／回答の締切は任意 */
              <div style={{ display: "grid", gap: 6 }} data-notice-rsvp-form="1">
                <label style={chkLabel}><input type="checkbox" checked={fRsvp} onChange={(e) => { setFRsvp(e.target.checked); setFLine(noticeLineDefaultOf(e.target.checked)); if (e.target.checked) setFBody((v) => rsvpTemplateBodyOf(v)); }} data-notice-rsvp-on="1" />{/* ★下書き 12/8（食い違い 116 案 A＝裁定486・487 追補）: 出欠を取る ON で「LINE通知を送る」を既定で付ける・OFF に戻したら既定（外す）に戻す（どちらも後から手で変えられる） */}{/* ★C-1: ON にしたら本文の空の「日時：」「場所：」を外す（「議題：」は残す） */}{RSVP_CREATE_LABEL}</label>
                {fRsvp && (
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "flex-end" }}>
                    <label style={t.fieldLabel}>日時（必須）<br /><input type="datetime-local" value={fRsvpAt} onChange={(e) => setFRsvpAt(e.target.value)} style={{ ...t.input, maxWidth: 220 }} aria-label="出欠の日時" data-notice-rsvp-at="1" /></label>
                    <label style={t.fieldLabel}>場所（任意）<br /><input value={fRsvpPlace} onChange={(e) => setFRsvpPlace(e.target.value)} maxLength={120} placeholder="例: 店内" style={{ ...t.input, maxWidth: 200 }} aria-label="場所" /></label>
                    <label style={t.fieldLabel}>{RSVP_DUE_LABEL}（任意）<br /><input type="datetime-local" value={fRsvpDue} onChange={(e) => setFRsvpDue(e.target.value)} style={{ ...t.input, maxWidth: 220 }} aria-label={RSVP_DUE_LABEL} /></label>
                  </div>
                )}
              </div>
            )}
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
              <span style={t.fieldLabel}>掲載期限</span>
              {UNTIL_SEG.map(([v, l]) => (
                <button key={v} style={v === fUntilSeg ? btnDark : btnLight} onClick={() => setFUntilSeg(v)}>{l}</button>
              ))}
              <span style={{ fontSize: 10.5, color: "var(--v2-muted)", flexBasis: "100%" }}>期限を過ぎても一覧からは消えず、「期限切れ」の印が付きます。</span>{/* ★N6 d（#33） */}
            </div>
            {/* ★便 W-10 #21: 通知方法＝LINE（連携している人だけ・掲載と同時）。メール・確認回答・予約掲載・下書きは器が無い＝出さない */}
            <div>
              <span style={t.fieldLabel}>通知方法</span>
              <div style={{ display: "grid", gap: 6, marginTop: 6 }}>
                <label style={chkLabel}>
                  <input type="checkbox" checked={fLine} onChange={(e) => setFLine(e.target.checked)} data-notice-line="1" />
                  LINE通知を送る<span style={{ fontSize: 10.5, color: "var(--v2-muted)", marginLeft: 6 }}>（連携 {lineLinked ?? "—"} 人・掲載と同時）</span>
                </label>
              </div>
            </div>
            <div className="nox-actions" style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
              {/* ★裁定244: 補助 左・実行 右（入力をクリア→内容を確認して掲載の順へ入替）・行は中央 */}
              <button style={btnLight} onClick={() => { setFTitle(""); setFBody(""); }}>入力をクリア</button>
              {/* ★投稿は**確認モーダルを挟む**（モック `publishConfirm`）＝送る RPC・引数は不変 */}
              <button style={{ ...btnDark, opacity: busy ? 0.6 : 1 }} disabled={busy}
                onClick={() => { if (!fTitle.trim() || !fBody.trim()) { setMsg("件名と本文を入力してください"); return; } if (mig0201iOn() && fRsvp) { const er = rsvpFormErrOf({ at: jstLocalToIso(fRsvpAt), due: fRsvpDue ? jstLocalToIso(fRsvpDue) : "", place: fRsvpPlace }, Date.now()); if (er) { setMsg(er); return; } } if (fAud === "targets" && !noticeTargetsArgsOf(sel)) { setMsg("宛先を 1〜" + NOTICE_TARGETS_MAX + " 人選んでください"); return; }
                  if (targetsOn && storeId) void (async () => { const sb = createClient(); const [{ data: st }, { data: m }] = await Promise.all([sb.from("stores").select("line_monthly_limit").eq("id", storeId).maybeSingle(), sb.rpc("line_push_month_summary", { p_month: jstMonthOf(Date.now()).month })]); const row = (((m ?? []) as LineMonthRow[]).find((r) => r.store_id === storeId)) ?? null; setLineMonth({ sent: row?.sent ?? 0, limit: row?.monthly_limit ?? Number(st?.line_monthly_limit ?? 200) }); })();
                  setConfirmOpen(true); }}>
                内容を確認して掲載
              </button>
            </div>
          </div>
        </section>

        {/* 右カラム＝LINEプレビュー＋よく使うテンプレート（モック .workspace の右） */}
        <div style={{ display: "grid", gap: 14 }}>
          <section className="nox-panel">
            <h3>LINEプレビュー</h3>
            <p style={{ fontSize: 11.5, color: "var(--v2-muted)", margin: "-4px 0 10px" }}>
              受信者に表示されるイメージです。「LINE通知を送る」にすると、掲載と同時に連携している人へ送ります。
            </p>
            {/* モック .bubble（白背景の吹き出し）＝配色は固定値でよい＝LINE 画面の再現だから */}
            <div style={{ background: "#0d0d0c", border: "1px solid var(--line)", borderRadius: 10, padding: 12 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 7, marginBottom: 8 }}>
                <span style={{ width: 22, height: 22, borderRadius: "50%", background: "var(--goldface2)",
                  color: "var(--champ)", display: "grid", placeItems: "center", fontSize: 10, fontWeight: 800 }}>N</span>
                <b style={{ fontSize: 11.5 }}>{storeName ?? "店舗"}</b>
              </div>
              <div style={{ background: "#fff", color: "#242424", borderRadius: "4px 12px 12px 12px",
                padding: 11, fontSize: 11.5, lineHeight: 1.75, whiteSpace: "pre-wrap", wordBreak: "break-word" }}>
                {/* ★2026-11-18 夜（相談役 ⑥ C-1）: 送る本文と同じ並び（件名 → 日時・場所 → 本文 → 参加／不参加の案内）＝noticeLineTextOf */}
                <b>【{storeName || "お店"}】{fTitle.trim() || "お知らせの件名"}</b>{/* ★食い違い 302（12/8 下書き）: 送る本文の先頭「【店名】件名」（noticeLineTextOf）と同じ並び */}
                {fRsvp && fRsvpAt && <><br /><b data-notice-preview-rsvp="1">{rsvpLinesOf({ rsvp: true, rsvp_at: jstLocalToIso(fRsvpAt), rsvp_place: fRsvpPlace.trim() || null, rsvp_due: fRsvpDue ? jstLocalToIso(fRsvpDue) : null }).map((l) => <span key={l} style={{ display: "block" }}>{l}</span>)}</b></>}
                <br />
                {fBody.trim() || "本文を入力すると、ここに通知の見え方が表示されます。"}
                {fRsvp && <><br /><span style={{ color: "#555" }}>{NOTICE_LINE_RSVP_TAIL}</span></>}
              </div>
              <p style={{ fontSize: 10, color: "var(--v2-muted)", margin: "8px 0 0", lineHeight: 1.7 }}>
                公開範囲「{AUD_LABEL[fAud] ?? fAud}」に掲載されます。
                {fAud === "staff" ? "キャストには表示されません。" : ""}
              </p>
            </div>
          </section>

          <section className="nox-panel">
            <h3>よく使うテンプレート</h3>
            <p style={{ fontSize: 11.5, color: "var(--v2-muted)", margin: "-4px 0 8px" }}>押すと件名・本文に下書きが入ります。</p>
            {TEMPLATES.map((x) => (
              <button key={x.key} type="button" className="nox-listrow"
                style={{ width: "100%", textAlign: "left", cursor: "pointer", background: "transparent",
                  border: 0, borderBottom: "1px solid var(--line)", fontFamily: "inherit", color: "var(--ink)" }}
                onClick={() => { setFTitle(x.title); setFBody(fRsvp ? rsvpTemplateBodyOf(x.body) : x.body); }}>
                <span style={{ flex: 1, minWidth: 0 }}>
                  <b style={{ fontSize: 12.5 }}>{x.label}</b>
                  <span style={{ display: "block", fontSize: 10.5, color: "var(--v2-muted)" }}>{x.title}</span>
                </span>
              </button>
            ))}
          </section>
        </div>
      </div>
      )}

      <section className="nox-panel">
        <h3>お知らせ一覧</h3>
        <p style={{ fontSize: 11.5, color: "var(--v2-muted)", margin: "-4px 0 10px" }}>
          掲載中のお知らせ。
        </p>
        {/* ★DP3 P1（E8 notices#8）: 検索＝取得済み rows の client フィルタのみ（取得も RLS も不変）。
            ★DP-R: モックのフィルタは「すべて／配信済み／予約／下書き」だが notices に status が無い＝
              **同じ位置に実体のある軸（公開範囲）を置く**（教訓25＝無い状態を UI で作らない）。 */}
        <div className="nox-ctoolbar" style={{ marginBottom: 10 }}>
          <div className="nox-seg">
            {([["", "すべて"], ...AUD_OPTIONS, ...(targetsOn ? [["targets", NOTICE_TARGETS_LABEL] as [string, string]] : [])] as Array<[string, string]>).map(([v, l]) => (
              <button key={v || "all-f"} className={audFilter === v ? "on" : ""} onClick={() => setAudFilter(v)}>{l}</button>
            ))}
          </div>
          <input
            value={q} onChange={(e) => setQ(e.target.value)}
            placeholder="件名・本文で検索" aria-label="お知らせを検索"
            style={{ ...input, width: 220 }}
          />
          {(needle !== "" || audFilter !== "") && (
            <span style={{ fontSize: 12, color: "var(--v2-muted)" }}>
              <span className="num">{shown.length}</span> / {rows.length} 件
            </span>
          )}
        </div>
        {rows.length === 0 && <p style={{ fontSize: 13, color: "var(--v2-muted)" }}>お知らせはありません。</p>}
        {rows.length > 0 && shown.length === 0 && (
          <p style={{ fontSize: 13, color: "var(--v2-muted)" }}>「{q.trim()}」に一致するお知らせはありません。</p>
        )}
        {shown.map((n) => editId === n.id ? (
          <div key={n.id} style={{ padding: "10px 0", borderBottom: "1px solid var(--line)", display: "flex", flexDirection: "column", gap: 8 }}>
            {/* ★DP3 P1: 編集側にも同じカウンタ（投稿と同じ規約で見せる） */}
            <label style={{ ...t.fieldLabel, display: "flex", justifyContent: "space-between" }}>
              <span>件名</span>
              <span className="num" style={{ color: eTitle.length >= TITLE_MAX ? "var(--bad)" : "var(--v2-muted)" }}>
                {eTitle.length} / {TITLE_MAX}
              </span>
            </label>
            <input value={eTitle} onChange={(e) => setETitle(e.target.value)} maxLength={TITLE_MAX} style={input} />
            <label style={{ ...t.fieldLabel, display: "flex", justifyContent: "space-between" }}>
              <span>本文</span>
              <span className="num" style={{ color: eBody.length >= BODY_MAX ? "var(--bad)" : "var(--v2-muted)" }}>
                {eBody.length} / {BODY_MAX}
              </span>
            </label>
            <textarea value={eBody} onChange={(e) => setEBody(e.target.value)} maxLength={BODY_MAX} rows={3}
              style={{ ...input, resize: "vertical", fontFamily: "inherit" }} />
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
              {eAud === "targets" ? <span className="nox-aud" title="個別の宛先は作成時点で固定（変更できません）">{NOTICE_TARGETS_LABEL}（宛先は変更できません）</span> : (/* ★M-129: 個別の行は宛先を変えない（notice_update も 'targets' のまま） */
              <select value={eAud} onChange={(e) => setEAud(e.target.value)} style={{ ...input, width: "auto" }}>
                {AUD_OPTIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>)}
              <label style={chkLabel}>
                <input type="checkbox" checked={ePinned} onChange={(e) => setEPinned(e.target.checked)} />ピン留め
              </label>
              <span style={t.fieldLabel}>掲載期限</span>
              <input type="date" value={eUntil} onChange={(e) => setEUntil(e.target.value)} style={{ ...input, width: "auto" }} />
            </div>
            <div className="nox-actions" style={{ display: "flex", gap: 6 }}>
              {/* ★裁定244: キャンセル 左・保存 右へ入替・行は中央 */}
              <button style={btnLight} onClick={() => setEditId(null)}>キャンセル</button>
              <button style={{ ...btnDark, opacity: busy ? 0.6 : 1 }} disabled={busy} onClick={saveEdit}>保存</button>
            </div>
          </div>
        ) : (
          /* 段L2: 一覧行のリッチ化（モック .nrow/.nhead/.aud/.nbody）。
             ★出す情報は現行と完全に同一（ピン・件名・公開範囲・期限切れ・投稿日時・本文・掲載期限・編集/削除）。
             audience の出し分けは RLS と RPC が担い、ここは表示だけ＝機能不変。 */
          <div key={n.id} className="nox-nrow">
            <div className="nox-nhead">
              {n.pinned && <span className="nox-aud" style={{ borderColor: "var(--gold)", color: "var(--gold)", fontWeight: 700 }}>ピン</span>}
              <span className="t">{n.title}</span>
              <span className="nox-aud" data-notice-aud={n.audience}>{noticeAudLabelOf(n, AUD_LABEL)}</span>
              {isExpired(n) && <span style={{ fontSize: 11.5, fontWeight: 700, color: "var(--bad)" }}>期限切れ</span>}
              <span className="when num">{when(n.created_at)}</span>
            </div>
            {mig0201iOn() && <NoticeRsvpInfo n={n} />}{/* ★2026-11-18 夜（相談役 ⑥ C-1）: 件名 → 日時・場所（太字）→ 本文 → 参加／不参加 */}
            <p className="nox-nbody">{n.body}</p>
            {n.until && <p className="num" style={{ fontSize: 11, color: "var(--v2-muted)", margin: "3px 0 0" }}>{noticeUntilLabelOf(n.until)}</p>}
            {mig0201iOn() && me && me.mid && noticeAudienceHasOf(n, { kind: "membership", role: me.role, membershipId: me.mid }) && (/* ★0201i: 受け取る側（スタッフ・宛先の店長） */
              <NoticeRespond noticeId={n.id} n={n} mine={myResp.get(n.id) ?? null} nowMs={Date.now()} onDone={load} hideInfo />
            )}
            {mig0201iOn() && isManagerUp && statusOf.has(n.id) && (() => { const rows = statusOf.get(n.id)!; const s = responseSummaryOf(rows); return (/* ★0201i: 作る側＝確認 n／m・参加 a・不参加 b・未回答 c・人ごとの一覧 */
              <div style={{ marginTop: 6, fontSize: 12.5 }} data-notice-status={n.id}>
                <span className="num" data-notice-ack-count="1">{ackLineOf(s)}</span>
                {n.rsvp && <span className="num" style={{ marginLeft: 10 }} data-notice-rsvp-count="1">{rsvpCountLineOf(s)}</span>}
                <button type="button" className="nox-link" style={{ background: "none", border: 0, fontSize: 12, cursor: "pointer", marginLeft: 10 }} onClick={() => setOpenStatus(openStatus === n.id ? null : n.id)} data-notice-status-open="1">{openStatus === n.id ? "閉じる" : "人ごと"}</button>
                {openStatus === n.id && (
                  <ul style={{ listStyle: "none", padding: 0, margin: "6px 0 0", display: "grid", gap: 2 }}>
                    {rows.map((r) => <li key={r.subject_kind + r.subject_id} style={{ display: "flex", gap: 8 }} data-notice-person={r.subject_kind}><span style={{ flex: 1 }}>{r.name ?? "（名前なし）"}{r.is_active ? "" : "（退店）"}</span><span>{personStateOf(r, !!n.rsvp)}</span></li>)}
                    {rows.length === 0 && <li style={{ color: "var(--sub)" }}>宛先の人がいません</li>}
                  </ul>
                )}
              </div>
            ); })()}
            {isManagerUp && (
              <div style={{ display: "flex", gap: 6, marginTop: 6 }}>
                <button style={btnLight} onClick={() => startEdit(n)}>編集</button>
                <button style={btnLight} onClick={() => void del(n)}>削除</button>
              </div>
            )}
          </div>
        ))}
      </section>

      {/* ★DP-R: 掲載の確認（モック publishConfirm）。ここで初めて notice_create を呼ぶ＝
          送る RPC・引数・バリデーションは DP3 のまま1文字も変えていない（一段挟むだけ）。 */}
      {confirmOpen && (
        <Modal onClose={() => setConfirmOpen(false)}>
          <div className="nox-modalhead">
            <h3 id="notice-confirm-h" style={{ margin: 0, fontSize: 16 }}>お知らせの掲載確認</h3>
          </div>
          <div className="nox-modalbody">
            <div style={{ border: "1px solid var(--line2)", borderRadius: 8, padding: "8px 10px", marginBottom: 8 }} data-notice-confirm-preview="1">{/* ★2026-11-18 夜（相談役 ⑥ C-1）: 件名 → 日時・場所（太字）→ 本文 */}
              <b style={{ fontSize: 13.5 }}>{fTitle.trim()}</b>
              {fRsvp && fRsvpAt && <NoticeRsvpInfo n={{ rsvp: true, rsvp_at: jstLocalToIso(fRsvpAt), rsvp_place: fRsvpPlace.trim() || null, rsvp_due: fRsvpDue ? jstLocalToIso(fRsvpDue) : null }} />}
              <p style={{ fontSize: 12.5, color: "var(--sub)", margin: "4px 0 0", whiteSpace: "pre-wrap", maxHeight: 160, overflow: "auto" }}>{fBody.trim()}</p>
            </div>
            <div className="nox-listrow"><span style={{ flex: 1 }}>公開範囲</span>
              <b>{AUD_LABEL[fAud] ?? fAud}<span className="num" style={{ marginLeft: 6 }}>{fAud === "targets" ? targetCountOf(sel) : nOr(audCount[fAud] ?? null)}名</span></b></div>
            {targetsOn && people.length > 0 && (/* ★M-129（裁定470）: 宛先 ○人・LINE ○通・残り ○通（裁定459 の確認と同じ数え方） */
              <div className="nox-listrow" data-notice-confirm-count="1"><span style={{ flex: 1 }}>宛先</span>
                <b className="num">{noticeConfirmLineOf({ ...noticeRecipientsOf(people, fAud as NoticeAudience, sel), sendLine: fLine, sent: lineMonth?.sent ?? 0, limit: lineMonth?.limit ?? 200 })}</b></div>
            )}
            <div className="nox-listrow"><span style={{ flex: 1 }}>掲載タイミング</span><b>今すぐ</b></div>
            <div className="nox-listrow"><span style={{ flex: 1 }}>掲載期限</span>
              <b className="num">{fUntilSeg === 0 ? "期限なし" : noticeUntilLabelOf(addDays(bizToday, fUntilSeg)).replace("掲載期限 ", "")}</b></div>
            <div className="nox-listrow"><span style={{ flex: 1 }}>ピン留め</span><b>{fPinned ? "する" : "しない"}</b></div>
            {mig0201iOn() && <div className="nox-listrow" data-notice-confirm-rsvp="1"><span style={{ flex: 1 }}>{RSVP_CREATE_LABEL}</span><b className="num">{fRsvp ? rsvpLinesOf({ rsvp: true, rsvp_at: jstLocalToIso(fRsvpAt), rsvp_place: fRsvpPlace.trim() || null, rsvp_due: fRsvpDue ? jstLocalToIso(fRsvpDue) : null }).join("・") : "取らない"}</b></div>}
            <div className="nox-listrow"><span style={{ flex: 1 }}>LINE通知</span><b>{fLine ? `送る（連携 ${lineLinked ?? "—"} 人）` : "送らない"}</b></div>
            <p style={{ fontSize: 11, color: "var(--v2-muted)", margin: "8px 0 0", lineHeight: 1.7 }}>
              掲載すると、対象のマイページとこの一覧に表示されます。管理者・店長は公開範囲にかかわらず閲覧できます。
            </p>
          </div>
          <div className="nox-modalfoot nox-actions">
            <button style={btnLight} onClick={() => setConfirmOpen(false)}>戻る</button>
            <button style={{ ...btnDark, opacity: busy ? 0.6 : 1 }} disabled={busy}
              onClick={async () => { setConfirmOpen(false); await post(); }}>この内容で掲載</button>
          </div>
        </Modal>
      )}
    </div>
  );
}
