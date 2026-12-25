"use client";

// F4a キオスク打刻（mig0043 kiosk_punch/kiosk_cast_list と対・タブレット常設前提）。
// 認証は通常ログインと同じ Supabase auth（kiosk アカウント＝kiosk_devices 方式・users/memberships 非連動）。
// 画面ガードは利便のみ＝kiosk_cast_list が 0行なら「キオスク端末ではない」を表示するだけで、
// 真の防御は RPC（kiosk_punch は kiosk_devices 行必須・他は auth_org_id() null で全遮断＝mine/layout と同思想）。
// フロー: name-select（源氏名グリッド・PIN 未設定はグレーアウト）→ PIN pad（4桁マスク）→
//   出勤/退勤 大ボタン → 結果表示（ok=名前+時刻／wrong_pin=残回数非表示でシンプル／locked=解除時刻）→
//   数秒で name-select へ自動復帰。
import { SELF_ONLY_KIOSK_TEXT } from "@/lib/nox/punch/self-only"; // ★0367
import { kioskBreakButtonsOf, BREAK_ACTION_LABEL, BREAK_DONE_LABEL, type KioskPersonState } from "@/lib/nox/shift/punch-state"; // ★起票158 の 1 ★0214（休憩）
import { mig0214On } from "@/lib/nox/rules-0175/flag"; // ★0214: 旗 false＝今のまま（状態を読まない・休憩のボタンを出さない）
import { useCallback, useEffect, useRef, useState } from "react";
import Loading from "@/components/ui/loading"; // ★M-135: 読み込み中の表示の共通部品
import { createClient } from "@/lib/supabase/client";
import * as t from "@/lib/nox/ui/theme";

import { Message } from "@/components/ui/toast"; // ★裁定281（便 U）: メッセージ表示の共通部品
// ★裁定319／319 追補1（0158・便 AB-4）: 退勤の前に kiosk_punch_state を読み、送りの方式が実費（actual）の店だけ「送り あり／なし」を聞く。
//   あり＝kiosk_punch(p_okuri=true)→kiosk_transport_issue(punch_id)（金額はサーバが店の基本額で決める）。基本額が未設定の店は発行せず注記のみ。一律（flat）の店は口を出さない。
import { okuriSelfPlanOf, OKURI_PENDING_NOTE, OKURI_ZERO_NOTE, type OkuriSelfPlan } from "@/lib/nox/shift/okuri-self";
import { BILLING_LOCKED_MSG_KIOSK, isBillingLocked } from "@/lib/billing/messages"; // ★下書き 12/8（食い違い 172・相談役 12/8）: 端末の画面の契約で止まった時の字＝端末向けの定数（責任者に）
import { rpcErrJa } from "@/lib/nox/ui/rpc-err"; // ★裁定327（0161・便 M1-4）: 順序検査の拒否 3 語は端末にも同じ和文
import { mig0190On, mig0196On, mig0198On, mig0201On, okuriTiersOn, rules0175On, mig0368On } from "@/lib/nox/rules-0175/flag"; // ★0236 追補（11/27）: okuriTiersOn
import { DAY_DED_PICK_HEAD, dayDedPickLabelOf, dayDedPickRowsOf, dayDedAppliedTextOf, type DayDedPickRule, type DayDedApplied } from "@/lib/nox/payroll/day-ded-pick"; // ★便 D M-103 ★0198（裁定461 ②） // ★追補 2 同乗 R-7 ★0190: mig0190On
import KioskDeviceSignout from "@/components/nox/kiosk-device-signout"; // ★0368: この端末からログアウト（店長か経営者の PIN の時だけ）
import { bindErrJa, browserDeviceFp, KIOSK_LOGOUT_ALL_NOTE, KIOSK_UNBIND_PATH } from "@/lib/nox/kiosk/device-fp"; // ★0190（裁定436 ①b）: 端末の束縛＝ログイン直後に kiosk_device_bind
import { KIOSK_FEATURE_READY, kioskTilesShownOf } from "@/lib/nox/rules-0175/kiosk"; // ★裁定468（M-127） // ★0190（裁定435）: 5 タイル（シフト・在庫・日報は案内画面）
import CastAvatar from "@/components/ui/cast-avatar"; // ★便 M5 M-42: 写真＝本体画面と同じ部品（url は /api/kiosk/photos の署名 URL）
import { KIOSK_FEATURE_HREF, KIOSK_FEATURE_LABEL, type KioskFeature } from "@/lib/nox/rules-0175/kiosk"; // ★追補 2 同乗 R-7（裁定423 候補）
import { KIOSK_PERSON_LINK } from "@/lib/nox/kiosk/person-login"; // ★便 M5 M-49: 本人でログイン（店長以上）
import { KIOSK_PERSON_DENY, kioskPersonDeniedOf } from "@/lib/nox/kiosk/person-session"; // ★#51（12/8）: /kiosk?person=deny の訳
import { leaveKioskPersonLogin, startKioskPersonLogin } from "@/lib/nox/kiosk/person-login-client"; // ★0273（食い違い 114）: leaveKioskPersonLogin
import PinPad from "@/components/nox/pin-pad"; // ★M-154: PIN 入力の共通部品
import { useIsDemo } from "@/lib/nox/demo/context"; // ★夜便レーン 1（2026-11-11）: デモの端末だけ名前の下に PIN
import { demoPinOf } from "@/lib/nox/demo/pin";
import HelpQ from "@/components/nox/help/help-q"; // ★字の便 3（相談役 12/15）: 消した字の所に［？］
import KioskPersonEntry from "@/components/nox/kiosk-person-entry"; // ★便 E（0196 用）: スタッフでログイン（PIN） // ★便 M5 M-49: 端末のセッションを控えて /login?kiosk=1
type KRow = { cast_id: string; cast_name: string; has_pin: boolean; staff?: boolean; /** ★起票158 の 1: スタッフ＝今日の最後の打刻（kiosk_staff_list の last_kind）・キャストは無い（状態を持たない＝両方出す） */ lastKind?: string | null; /** ★0214: 名前を押した時に読んだ状態（kiosk_break_state・旗 true だけ）。null＝読めていない＝今の出し分け */ kstate?: { state: KioskPersonState; breakEnabled: boolean } | null }; // ★便 P174 T-6（355）: staff＝true は cast_id に membership_id（スタッフ群）
type SRow = { membership_id: string; user_name: string; role: string; has_pin: boolean; last_kind: string | null; last_at: string | null }; // ★便 P174 T-6: kiosk_staff_list（0174 ★5）
type Phase = "loading" | "login" | "denied" | "select" | "pin" | "okuri" | "dayded" | "result"; // ★便 D M-103: dayded＝出勤時の「今日の控除」（0196 まで出ない）
type PunchResult =
  | { kind: "ok"; name: string; type: "in" | "out" | "break_start" | "break_end"; time: string; note?: string }
  | { kind: "ng"; message: string };

const RESULT_MS = 4000; // 結果表示 → name-select 自動復帰
/** ★0191 ★3: PIN 4〜6 桁（フラグ false は 4 桁固定） */
// ★M-154（2026-11-11）: 出退勤の側も 0201 の適用後は 4〜6 桁（kiosk_login と同じ）＝PinPad の max と同じ式
const pinMax = (): number => (mig0201On() ? 6 : 4);
const pinOk = (p: string): boolean => (pinMax() === 6 ? p.length >= 4 && p.length <= 6 : p.length === 4);

const bigBtn: React.CSSProperties = {
  border: "1px solid var(--line2)", borderRadius: 14, background: "linear-gradient(180deg,var(--card2),var(--card))",
  color: "var(--ink)", fontSize: 20, fontWeight: 800, padding: "22px 10px", cursor: "pointer",
  fontFamily: "inherit",
};
// ★下書き 12/10（分け方の決まり_1210・食い違い 348 版 2）: 決めの字は 1 本の定数のまま、描く所だけで「。」「、」と名指しの切れ目の後に分ける（狭い幅で言葉の途中で折れない）
function NoteParts({ text, cuts = [] }: { text: string; cuts?: readonly string[] }) {
  const parts: string[] = []; let cur = "";
  for (const ch of text) { cur += ch; if (ch === "。" || ch === "、" || cuts.some((c) => cur.endsWith(c))) { parts.push(cur); cur = ""; } }
  if (cur) parts.push(cur);
  return <span data-note-parts="1">{parts.map((x, i) => <span key={i} style={{ display: "inline-block" }}>{x}</span>)}</span>;
}
// ★下書き 12/10（食い違い 348 版 2）: 字の中の 1 かたまり（keep）は外の inline-block で包む＝途中で折れない。幅が足りない時だけ中の「 › 」の空白で折れる（「›」までを 1 つの折れない塊にし、空白は塊の外に字のまま置く＝空白が描く時に落ちない）。前後の空白も包みの外に字のまま置く（字は 1 字も変えない）
function NoteKeep({ text, keep, cuts = [] }: { text: string; keep: string; cuts?: readonly string[] }) {
  const i = text.indexOf(keep);
  if (i < 0) return <NoteParts text={text} cuts={cuts} />;
  const head = text.slice(0, i), tail = text.slice(i + keep.length);
  const hs = head.match(/\s*$/)?.[0] ?? "", ts = tail.match(/^\s*/)?.[0] ?? "";
  return <><NoteParts text={head.slice(0, head.length - hs.length)} cuts={cuts} />{hs}<span data-note-keep="1" style={{ display: "inline-block" }}>{keep.split(" › ").map((x, j, a) => <span key={j}><span style={{ whiteSpace: "nowrap" }}>{j < a.length - 1 ? `${x} ›` : x}</span>{j < a.length - 1 ? " " : null}</span>)}</span>{ts}<NoteParts text={tail.slice(ts.length)} cuts={cuts} /></>;
}

// ★字の便 3（相談役 12/15）: 消した字の代わりの状態（濃く・短く）と、送りの字（店が締めで確定・0 円）＝結果の札の横に［？］
const KIOSK_STATE: React.CSSProperties = { fontWeight: 700, color: "var(--v2-text)" };
const KIOSK_OKURI_NOTES: readonly string[] = [OKURI_PENDING_NOTE, OKURI_ZERO_NOTE];

export default function KioskPage() {
  const supabase = createClient();
  const isDemo = useIsDemo();
  const demoPinLine = (name: string) => (isDemo ? <div className="num" style={{ fontSize: 11.5, color: "var(--gold2, var(--gold))", fontWeight: 700, marginTop: 3 }} data-demo-pin-of={name}>デモの PIN {demoPinOf(name)}</div> : null);
  const [phase, setPhase] = useState<Phase>("loading");
  const [casts, setCasts] = useState<KRow[]>([]);
  const [staffs, setStaffs] = useState<SRow[]>([]); // ★便 P174 T-6（355）: 打刻端末のスタッフ群（manager／staff・オーナーは対象外）
  const [group, setGroup] = useState<"cast" | "staff">("cast");
  const [target, setTarget] = useState<KRow | null>(null);
  const [pin, setPin] = useState("");
  const [kioskTiles, setKioskTiles] = useState<KioskFeature[]>([]); // ★追補 2 同乗 R-7（裁定423 候補）: ホームのタイル（フラグ true のときだけ API が返す）
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<PunchResult | null>(null);
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPw, setLoginPw] = useState("");
  const [loginErr, setLoginErr] = useState<string | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [okuriPlan, setOkuriPlan] = useState<OkuriSelfPlan | null>(null);
  const [dayDed, setDayDed] = useState<DayDedPickRule[]>([]); // ★便 D M-103: その店の pick ルール（kiosk_punch_state の day_rules＝0196）
  const [dayDedOn, setDayDedOn] = useState<Record<string, boolean>>({});
  const [castPunchOff, setCastPunchOff] = useState(false);
  const [tileDest, setTileDest] = useState<string | null>(null); // ★裁定469（M-128）: タイルで選んだ行き先＝PIN の後に本店のページへ
  const [selfOnly, setSelfOnly] = useState(false); // ★0367: 本人のスマホだけの店＝字を替える
  const [kioskPunchOff, setKioskPunchOff] = useState(false); // ★裁定468（M-127）: 打刻方法「店の端末で押す」OFF＝この端末では出退勤を出さない（名前タイルも出さない）
  const [storePunchOff, setStorePunchOff] = useState(false); // ★便 E（0197 用＝裁定455）: punch_mode='store'＝キャストもスタッフも打刻しない（店が勤怠を付ける） // ★便 X13-G W-23 ①: キャストの打刻を使わない店＝キャスト群を出さない（スタッフ群は今のまま）
  const [personDeny, setPersonDeny] = useState(false); // ★#51（12/8）: /kiosk?person=deny（本人として入れない役で戻された）
  const [bindMsg, setBindMsg] = useState<string | null>(null); // ★0190: 端末の束縛（'device bound'＝別の端末に固定済み→denied）
  const [photoUrls, setPhotoUrls] = useState<{ casts: Record<string, string>; operators: Record<string, string> }>({ casts: {}, operators: {} }); // ★便 M5 M-42: 端末は署名できない（auth_org_id null）＝route が admin で署名

  // ★0190（裁定436 ①b）: 端末ログインの直後に端末自身が kiosk_device_bind(fp, ua) を呼ぶ＝未束縛なら束縛・同じ fp なら last_seen・別の fp は 'device bound'（この端末では使えない）
  const bindDevice = useCallback(async (): Promise<boolean> => {
    if (!mig0190On()) return true;
    const fp = browserDeviceFp();
    if (!fp) { setBindMsg("ブラウザの保存領域が使えないため、端末の固定ができません（プライベートモードを解除してください）"); return true; }
    const { error } = await supabase.rpc("kiosk_device_bind", { p_device_fp: fp, p_ua: typeof navigator === "undefined" ? null : navigator.userAgent.slice(0, 200) });
    if (error) { setBindMsg(bindErrJa(error.message)); return !error.message.includes("device bound"); }
    setBindMsg(null);
    return true;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // kiosk_cast_list が唯一の読み口: 1行以上=キオスク端末（他ロール/非端末は 0行＝fail-closed）
  const loadList = useCallback(async (): Promise<boolean> => {
    const { data, error } = await supabase.rpc("kiosk_cast_list");
    const rows = (data ?? []) as KRow[];
    if (error || rows.length === 0) return false;
    setCasts(rows);
    // ★便 P174 T-6（355）: スタッフ群（打刻端末だけ・読めなければ空＝キャスト群のみ）
    const { data: sd, error: se } = await supabase.rpc("kiosk_staff_list");
    setStaffs(se ? [] : ((sd ?? []) as SRow[]));
    void fetch("/api/kiosk/photos").then((r) => (r.ok ? r.json() : null)).then((j) => { if (j && j.casts) setPhotoUrls({ casts: j.casts ?? {}, operators: j.operators ?? {} }); }).catch(() => undefined); // ★便 M5 M-42: 失敗は頭文字のまま
    void fetch("/api/kiosk/punch-methods").then((r) => (r.ok ? r.json() : null)).then((j) => { setSelfOnly(!!j && j.selfOnly === true); /* ★0367 */ if (j && j.castPunchOff === true) { setCastPunchOff(true); setGroup("staff"); } if (j && j.punchMode === "store") setStorePunchOff(true); if (j && j.kiosk === false) { setKioskPunchOff(true); setStorePunchOff(true); } /* ★裁定468（M-127）: 店の端末で押す OFF＝名前タイルを出さない（storePunchOff と同じ出し分け） */ /* ★便 E（0197） */ if (rules0175On() && j && Array.isArray(j.tiles)) setKioskTiles(j.tiles as KioskFeature[]); }).catch(() => {}); // ★追補 2 同乗 R-7: タイル（フラグ true）
    return true;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    (async () => {
      if (kioskPersonDeniedOf(window.location.search)) setPersonDeny(true); // ★#51（12/8）: (manage)/layout から戻された＝訳を 1 行出す
      const { data: { user } } = await supabase.auth.getUser();
      if (!user && new URLSearchParams(window.location.search).get("person_end") === "1") { await leaveKioskPersonLogin(supabase); return; } // ★0273（食い違い 114）: 本人のセッションが消えた端末＝控えた端末のセッションへ戻す（無ければ /login）
      if (!user) { setPhase("login"); return; }
      if (!(await bindDevice())) { setPhase("denied"); return; } // ★0190: 別の端末に固定済み
      setPhase((await loadList()) ? "select" : "denied");
    })();
    return () => { if (timerRef.current) clearTimeout(timerRef.current); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function doLogin(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setLoginErr(null);
    const { error } = await supabase.auth.signInWithPassword({ email: loginEmail.trim(), password: loginPw });
    if (error) { setLoginErr("ログインIDまたはパスワードが違います"); setBusy(false); return; }
    setLoginPw("");
    if (!(await bindDevice())) { setPhase("denied"); setBusy(false); return; } // ★0190: 別の端末に固定済み
    setPhase((await loadList()) ? "select" : "denied");
    setBusy(false);
  }

  function backToSelect() {
    setTarget(null); setPin(""); setResult(null); setOkuriPlan(null); setPhase("select");
    void loadList(); // has_pin 変化を拾う（安価な唯一の読み口）
  }

  function pick(c: KRow) {
    if (!c.has_pin) return;
    setTarget(c); setPin(""); setPhase("pin");
    if (mig0214On()) void (async () => { // ★0214（相談役 11/25 の D5）: 名前を押した時に「出勤中／休憩中」を読む（PIN の前・スタッフのタイルと同じ程度）＝キャストのボタンも出し分ける
      const { data, error } = await supabase.rpc("kiosk_break_state", c.staff ? { p_cast_id: null, p_membership_id: c.cast_id } : { p_cast_id: c.cast_id, p_membership_id: null });
      const j = (data ?? null) as { ok?: boolean; state?: KioskPersonState; break_enabled?: boolean } | null;
      if (error || !j?.ok || !j.state) return;
      setTarget((cur) => (cur && cur.cast_id === c.cast_id ? { ...cur, kstate: { state: j.state as KioskPersonState, breakEnabled: j.break_enabled === true } } : cur));
    })();
  }

  /** ★0214: 端末の休憩（kiosk_break＝PIN の照合は打刻と同じ）。順序の拒否は rpcErrJa の和文 */
  async function breakPunch(action: "start" | "end") {
    if (!target || !pinOk(pin) || busy) return;
    setBusy(true);
    const { data, error } = await supabase.rpc("kiosk_break", target.staff ? { p_cast_id: null, p_membership_id: target.cast_id, p_pin: pin, p_action: action } : { p_cast_id: target.cast_id, p_membership_id: null, p_pin: pin, p_action: action });
    setBusy(false);
    const j = (data ?? null) as { ok?: boolean; reason?: string; at?: string; locked_until?: string } | null;
    let r: PunchResult;
    if (error && /punch self only/.test(error.message)) void loadList(); // ★0367: 開いたままの端末＝店の設定を読み直す（字は rpcErrJa）
    if (error) r = { kind: "ng", message: /confirmed/.test(error.message) ? "この月の勤怠は確定済みです（打刻の修正は店長以上に依頼してください）" : isBillingLocked(error.message) ? BILLING_LOCKED_MSG_KIOSK /* ★下書き 12/8（食い違い 172・相談役 12/8）: 契約で止まった時は端末向けの字（この画面は端末そのもの＝端末の見分けは足さない・止める判定は変えない） */ : rpcErrJa(error.message) };
    else if (j?.ok) r = { kind: "ok", name: target.cast_name, type: action === "start" ? "break_start" : "break_end", time: new Date(j.at ?? Date.now()).toLocaleTimeString("ja-JP", { timeZone: "Asia/Tokyo", hour: "2-digit", minute: "2-digit" }) };
    else if (j?.reason === "wrong_pin") r = { kind: "ng", message: "PINが違います" };
    else if (j?.reason === "locked") r = { kind: "ng", message: "ロック中です" };
    else if (j?.reason === "no_pin") r = { kind: "ng", message: "PINが設定されていません（店に確認してください）" };
    else r = { kind: "ng", message: "打刻できませんでした（選び直してください）" };
    setResult(r); setPhase("result");
    timerRef.current = setTimeout(backToSelect, RESULT_MS);
  }

  /** ★便 D M-103（保存は 0196 の kiosk_punch p_day_deductions）: 出勤＝pick ルールがある店は先に「今日の控除」を聞く（読取に失敗したら聞かずに従来どおり打刻）。0196 まで＝従来どおり */
  async function startIn() {
    if (!target || !pinOk(pin) || busy) return;
    if (target.staff || !mig0196On() || mig0198On()) { void punch("in"); return; } // ★0198（裁定461 ②）: 本人は選べない＝聞かずに打刻（店が付けた控除は結果に表示だけ）
    setBusy(true);
    const { data, error } = await supabase.rpc("kiosk_punch_state", { p_cast_id: target.cast_id });
    setBusy(false);
    const rules = error ? [] : (((data as { day_rules?: unknown } | null)?.day_rules ?? []) as DayDedPickRule[]);
    if (rules.length === 0) { void punch("in"); return; }
    setDayDed(rules); setDayDedOn({}); setPhase("dayded");
  }

  /** 退勤: 実費の店なら先に「送り あり／なし」を聞く（読取に失敗したら聞かずに従来どおり打刻） */
  async function startOut() {
    if (!target || !pinOk(pin) || busy) return;
    if (target.staff) { void punch("out"); return; } // ★便 P174 T-6: スタッフは送りなし
    setBusy(true);
    const { data, error } = await supabase.rpc("kiosk_punch_state");
    setBusy(false);
    const plan = okuriSelfPlanOf(error ? null : (data as { okuri_mode?: unknown; okuri_base_amount?: unknown } | null));
    if (!plan.ask) { void punch("out"); return; }
    // ★0236 追補（11/27・相談役 11:15）: 「送り ¥…」と「記録しました」の額＝記録する額（このキャストの送り区分の額 → ベース額・0236 の kiosk_transport_issue と同じ）。
    //   端末は stores／casts を読めない＝/api/kiosk/okuri-amount（端末の店のキャスト 1 人だけ・読むだけ）。読めなければベース額のまま（前と同じ）。
    let tierAmt: number | null = null;
    if (plan.issue && okuriTiersOn()) {
      setBusy(true);
      try {
        const res = await fetch(`/api/kiosk/okuri-amount?cast_id=${encodeURIComponent(target.cast_id)}`);
        const j = res.ok ? ((await res.json()) as { amount?: unknown }) : null;
        tierAmt = typeof j?.amount === "number" && Number.isInteger(j.amount) && j.amount >= 0 ? j.amount : null;
      } catch { tierAmt = null; } finally { setBusy(false); }
    }
    setOkuriPlan(tierAmt !== null ? { ...plan, amount: tierAmt } : plan); setPhase("okuri");
  }

  async function punch(type: "in" | "out", okuri?: boolean, dayRows?: { deduction_id: string; enabled: boolean }[] | null) {
    if (!target || !pinOk(pin) || busy) return;
    setBusy(true);
    const { data, error } = target.staff
      ? await supabase.rpc("staff_punch", { p_membership_id: target.cast_id, p_pin: pin, p_kind: type }) // ★便 P174 T-6（355・0174 ★5）
      : await supabase.rpc("kiosk_punch", dayRows
        ? { p_cast_id: target.cast_id, p_pin: pin, p_type: type, p_okuri: false, p_day_deductions: dayRows } // ★便 D M-103: 出勤と同時に「今日の控除」（0196 の 5 引数目）
        : okuri === undefined
        ? { p_cast_id: target.cast_id, p_pin: pin, p_type: type }
        : { p_cast_id: target.cast_id, p_pin: pin, p_type: type, p_okuri: okuri });
    // 送り あり: 基本額がある店だけ発行（失敗しても打刻は残る＝店が締めで確定）
    let note: string | undefined;
    const pj = data as { ok?: boolean; punch_id?: string; day_applied?: unknown } | null;
    if (!error && pj?.ok && type === "in" && mig0198On() && Array.isArray(pj.day_applied)) note = dayDedAppliedTextOf(pj.day_applied as DayDedApplied[]); // ★0198（裁定461 ②・M-120）: 店が付けた今日の控除＝表示だけ（kiosk_punch の返り day_applied）
    if (!error && pj?.ok && type === "out" && okuri) {
      if (okuriPlan?.issue && pj.punch_id) {
        const { data: tId, error: eT } = await supabase.rpc("kiosk_transport_issue", { p_punch_id: pj.punch_id });
        note = eT ? OKURI_PENDING_NOTE : tId == null ? OKURI_ZERO_NOTE /* ★0236（Agoora の決め 11/26 22:50）: 区分の額 0 円＝行を作らない */ : undefined; // ★Agoora 12/3 16:08・16:27: 送り あり の後に額を出さない（記録は前のまま）
      } else note = OKURI_PENDING_NOTE;
    }
    setBusy(false);
    let r: PunchResult;
    if (error) {
      if (/punch self only/.test(error.message)) void loadList(); // ★0367: 開いたままの端末＝店の設定を読み直す
      // ★裁定327（0161）: kiosk_punch は順序検査を raise で返す（'already in'／'already out'／'no open punch'）＝rpcErrJa の和文。それ以外は従来の端末文言
      r = { kind: "ng", message: /already in|already out|no open punch|punch self only/.test(error.message) ? rpcErrJa(error.message)
        : /confirmed/.test(error.message) ? "この月の勤怠は確定済みです（打刻の修正は店長以上に依頼してください）" // ★M-62（0193 ★5）: staff_punch が月の確定（staff_attendance_locks）を見る
        : /not in/.test(error.message) ? "出勤の打刻がありません（先に出勤を打刻してください）" // ★便 P174 T-6: staff_punch の順序検査
        : isBillingLocked(error.message) ? BILLING_LOCKED_MSG_KIOSK /* ★下書き 12/8（食い違い 172・相談役 12/8）: 契約で止まった時は端末向けの字（この画面は端末そのもの＝端末の見分けは足さない・止める判定は変えない） */
        : "この端末は現在使用できません（店に確認してください）" };
    } else {
      const j = data as { ok: boolean; reason?: string; punched_at?: string; locked_until?: string };
      if (j.ok) {
        const time = new Date(j.punched_at ?? Date.now()).toLocaleTimeString("ja-JP", {
          timeZone: "Asia/Tokyo", hour: "2-digit", minute: "2-digit",
        });
        r = { kind: "ok", name: target.cast_name, type, time, note };
      } else if (j.reason === "wrong_pin") {
        r = { kind: "ng", message: "PINが違います" }; // 残回数はあえて出さない（シンプル・総当たりヒント回避）
      } else if (j.reason === "locked") {
        const until = j.locked_until
          ? new Date(j.locked_until).toLocaleTimeString("ja-JP", { timeZone: "Asia/Tokyo", hour: "2-digit", minute: "2-digit" })
          : "";
        r = { kind: "ng", message: `ロック中です${until ? `（${until} 頃に解除）` : ""}` };
      } else if (j.reason === "no_pin") {
        r = { kind: "ng", message: "PINが設定されていません（店に確認してください）" };
      } else {
        r = { kind: "ng", message: "打刻できませんでした（選び直してください）" };
      }
    }
    setResult(r); setPhase("result");
    timerRef.current = setTimeout(backToSelect, RESULT_MS);
  }

  // ★起票175・342（裁定511-3・相談役 11/26 22:10 夜便 N 改・段ア）: 右上の「端末ログアウト」は消した＝店の端末の画面から端末ごとのログアウトはしない（だれでも押せて、端末の ID とパスワードが無いと戻れなかった）。
  //   端末を止めるのは マスタ › キオスク端末 の「無効化」だけ（KIOSK_DEVICE_LOGOUT_ON_SCREEN＝false）。端末でないアカウントの画面（denied）の「ログアウト」は残す＝端末に入り直す出口。

  return (
    <main className="nox-dark" style={{ ...t.loginBg, minHeight: "100dvh", position: "relative", padding: 20 }}>
      <div style={{ width: "100%", maxWidth: 720, margin: "0 auto", paddingTop: "clamp(26px, calc((600px - 100vw) * 0.2), 52px)" }}>{/* ★2026-11-19 夜（相談役 ② の C・通しの 375 で実測）: 狭い幅（約 440px 未満）では右上の「端末ログアウト」が「タイムレコーダー」の字に重なった＝狭いときだけ上の余白を足す（375 で 45px・500px 以上は今までの 26px のまま） */}{/* ★M-154 の残り（2026-11-11 夜・実測）: main は flex（中央寄せ）＝幅を指定しないと中身の幅に縮み、PIN 枠が 182px のまま（スタッフでログインは 339px）→ 100% にして同じ幅に */}
        <div style={{ textAlign: "center", marginBottom: 22 }}>
          <span style={{ ...t.brand, fontSize: 26 }}>NOX</span>
          <span style={{ marginLeft: 12, fontSize: 13, color: "var(--sub)" }}>タイムレコーダー</span>
        </div>

        {personDeny && <Message kind="error" style={{ margin: "0 0 14px" }}><span data-kiosk-person-deny="1">{KIOSK_PERSON_DENY}</span></Message>}{/* ★#51（12/8）: 店の端末で本人として入れない人（layout の redirect の行き先）＝訳を 1 行 */}

        {phase === "loading" && <Loading />}

        {phase === "login" && (
          <form onSubmit={doLogin} className="nox-lcardtop" style={{ ...t.lcard, maxWidth: 430, margin: "0 auto" }}>
            <h1 style={{ fontSize: 16, fontWeight: 800, margin: "0 0 10px" }} data-kiosk-login-head="1">店の端末ログイン<HelpQ spot="kiosk.login" /></h1>{/* ★字の便 3（12/15）: 説明の字は消して［？］（NX-0097） */}
            <label style={t.fieldLabel}>ログインID</label>
            <input value={loginEmail} onChange={(e) => setLoginEmail(e.target.value)} required autoComplete="username"
              style={{ ...t.input, marginTop: 5, marginBottom: 12 }} />
            <label style={t.fieldLabel}>パスワード</label>
            <input type="password" value={loginPw} onChange={(e) => setLoginPw(e.target.value)} required
              autoComplete="current-password" style={{ ...t.input, marginTop: 5 }} />
            {loginErr && <Message kind="error" style={{ margin: "10px 0 0" }}>{loginErr}</Message>}
            <button type="submit" disabled={busy} style={{ ...t.btnGold, width: "100%", marginTop: 14, padding: "13px 0", fontSize: 15 }}>
              {busy ? "確認中…" : "ログイン"}
            </button>
          </form>
        )}

        {phase === "denied" && (
          <div className="nox-cardtop" style={{ ...t.card, textAlign: "center" }}>
            <p style={{ fontSize: 15, fontWeight: 700, margin: "0 0 6px" }}>{bindMsg && bindMsg.includes("固定されています") ? "この端末では使えません" : "このアカウントは店の端末ではありません"}</p>
            <p style={{ ...t.sub, margin: 0 }} data-kiosk-bind-msg={bindMsg ? "1" : "0"}>{bindMsg ? <NoteKeep text={bindMsg} keep={KIOSK_UNBIND_PATH} /> : "端末アカウント（管理者が 設定 › 店の端末 で発行）でログインし直してください。"}</p>{/* ★下書き 12/10（食い違い 348 版 2）: 断りの字は区切りで折れる形（道筋は 1 かたまり） */}{/* ★0190: 'device bound' の案内 */}
            <button onClick={async () => { await supabase.auth.signOut(); setPhase("login"); }}
              style={{ ...t.btnGhost, marginTop: 14 }}>ログアウト</button>
            <p style={{ ...t.sub, margin: "8px 0 0" }} data-kiosk-logout-note="1">{KIOSK_LOGOUT_ALL_NOTE}</p>{/* ★下書き 12/10（食い違い 348・決め (B)）: 動きは今のまま・字で知らせる */}
          </div>
        )}

        {phase === "select" && (
          <>
            {rules0175On() && kioskTilesShownOf(kioskTiles) && (/* ★裁定468（M-127）: 1 つ以上で描く（出退勤だけは描かない） *//* ★追補 2 同乗 R-7（裁定423 候補）: ホームの大きなタイル＝出退勤（この画面）・レジ・シフト（店設定で ON のものだけ）。フラグ false＝従来の名前選択だけ */
              <div data-kiosk-tiles="1" style={{ display: "grid", gridTemplateColumns: `repeat(${kioskTiles.length}, 1fr)`, gap: 12, margin: "0 0 18px" }}>
                {kioskTiles.map((k) => (k === "punch"
                  ? <span key={k} style={{ ...bigBtn, textAlign: "center", padding: "18px 0", fontSize: 18, borderColor: "var(--gold)", color: "var(--gold)" }}>{KIOSK_FEATURE_LABEL[k]}</span>
                  : <button type="button" key={k} data-kiosk-tile={k} data-kiosk-tile-ready={KIOSK_FEATURE_READY[k] ? "1" : "0"} onClick={() => setTileDest(KIOSK_FEATURE_HREF[k])} style={{ ...bigBtn, textAlign: "center", padding: "18px 0", fontSize: 18, fontFamily: "inherit", cursor: "pointer" }}>{KIOSK_FEATURE_LABEL[k]}</button>))}{/* ★裁定469（M-128）: PIN → 本人セッション → 本店の同じページ（簡易画面は廃止） */}{/* ★0190（裁定435）: 5 タイル＝シフト・在庫・日報は案内画面（K client 第 2 便で本体） */}
              </div>
            )}
            {rules0175On() && kioskPunchOff && !castPunchOff && (<p data-kiosk-punch-off="1" style={{ textAlign: "center", fontSize: 13, color: "var(--sub)", margin: "0 0 12px" }}>{selfOnly ? <span style={{ ...KIOSK_STATE, fontSize: 14 }} data-kiosk-self-only="1">{SELF_ONLY_KIOSK_TEXT}</span> /* ★0367 */ : <><span style={KIOSK_STATE}>打刻なし</span><HelpQ spot="kiosk.punch_off" /></>}</p>)}{/* ★字の便 3（12/15）: 字は状態に縮め［？］（NX-0261） */}{/* ★裁定468（M-127） */}
            {rules0175On() && kioskTiles.length === 0 && (<p data-kiosk-no-tiles="1" style={{ textAlign: "center", fontSize: 13, color: "var(--sub)", margin: "0 0 12px" }}><span style={KIOSK_STATE}>使える機能なし</span><HelpQ spot="kiosk.features_off" /></p>)}{/* ★字の便 3（12/15）: NX-0472 */}{/* ★裁定468（M-127）: 0 個＝PIN の案内とボタンだけ（下の KioskPersonEntry） */}
            {/* ★便 M5 M-49（2026-10-30）: 本人でログイン＝店長以上がパスワードで本体画面を開く入口（タイルの構成＝裁定435 の 5 タイルは変えない・小さな文字リンク）。
                開いた本体画面は無操作 N 分（店設定 kiosk_person_idle_minutes・既定 10）で自動ログアウト→端末のセッションを復元してこの画面へ戻る（KioskPersonGuard） */}
            {mig0196On() && tileDest !== null && <KioskPersonEntry dest={tileDest} open onClose={() => setTileDest(null)} />}{/* ★裁定469（M-128）: タイル → PIN */}
            {mig0196On() ? <KioskPersonEntry /> : (/* ★便 E（0196 用＝裁定448 B 方式）: PIN の入口（フラグ false の間は M-49 のパスワードの入口のまま） */
            <p style={{ textAlign: "center", margin: "0 0 14px" }}>
              <button type="button" data-kiosk-person-login="1" onClick={() => void startKioskPersonLogin(supabase)}
                style={{ background: "none", border: "none", padding: 0, fontFamily: "inherit", fontSize: 12.5, color: "var(--sub)", textDecoration: "underline", cursor: "pointer" }}>{KIOSK_PERSON_LINK}</button>
            </p>)}
            {castPunchOff && (
              <p data-kiosk-cast-off="1" data-kiosk-store-off={storePunchOff ? "1" : undefined} style={{ textAlign: "center", fontSize: 13, color: "var(--sub)", margin: "0 0 12px" }}><span style={KIOSK_STATE}>{storePunchOff ? "出退勤は店が記録" : "キャストの出退勤は店が記録"}</span><HelpQ spot="kiosk.cast_off" />{/* ★字の便 3（12/15）: 2 通りとも NX-0261（決め 1） */}</p>
            )}
            {!storePunchOff && (/* ★2026-11-18 夜（相談役 ⑥ B）: 人のカードの並び＝出退勤の入口の見出し（「名前を選んでください」はタイルの下から、カードのすぐ上のここへ移した＝「スタッフでログイン（PIN）」と分ける） */
              <div data-kiosk-punch-head="1" style={{ textAlign: "center", margin: "8px 0 14px", paddingTop: 14, borderTop: "1px solid var(--line)" }}>
                <h2 style={{ fontSize: 18, fontWeight: 800, color: "var(--ink)", margin: "0 0 4px" }}>出退勤の打刻</h2>
                <p style={{ fontSize: 15, color: "var(--champ)", fontWeight: 700, margin: 0 }}>名前を選んでください</p>
              </div>
            )}
            {!storePunchOff && staffs.length > 0 && (/* ★便 E（0197）: 打刻しない店はスタッフ群も出さない */ /* ★便 P174 T-6（355）: キャスト群／スタッフ群の 2 段（スタッフがいる店だけ） */
              <div role="tablist" aria-label="打刻する人" data-kiosk-group={group} style={{ display: "flex", gap: 8, justifyContent: "center", margin: "0 0 14px" }}>
                {([["cast", "キャスト"], ["staff", "スタッフ"]] as const).filter(([k]) => !(castPunchOff && k === "cast")).map(([k, label]) => (
                  <button key={k} role="tab" aria-selected={group === k} onClick={() => setGroup(k)}
                    style={{ ...bigBtn, fontSize: 16, padding: "10px 22px", borderColor: group === k ? "var(--gold)" : "var(--line2)", color: group === k ? "var(--gold)" : "var(--ink)" }}>{label}</button>
                ))}
              </div>
            )}
            {!storePunchOff && group === "staff" && staffs.length > 0 ? (
              <div className="nox-kioskgrid" data-kiosk-grid="staff">
                {staffs.map((m) => (
                  <button key={m.membership_id} onClick={() => pick({ cast_id: m.membership_id, cast_name: m.user_name, has_pin: m.has_pin, staff: true, lastKind: m.last_kind })} disabled={!m.has_pin}
                    style={{ ...bigBtn, opacity: m.has_pin ? 1 : 0.35, cursor: m.has_pin ? "pointer" : "not-allowed" }}>
                    <span style={{ display: "flex", justifyContent: "center", marginBottom: 6 }}><CastAvatar name={m.user_name} url={photoUrls.operators[m.membership_id]} size={44} variant="flat" /></span>{/* ★便 M5 M-42 */}
                    {m.user_name}
                    {m.has_pin && demoPinLine(m.user_name)}
                    <div style={{ fontSize: 11, color: "var(--sub)", fontWeight: 600, marginTop: 4 }}>
                      {m.role === "manager" ? "店長" : "スタッフ"}{!m.has_pin ? "・PIN未設定" : m.last_kind === "in" ? "・出勤中" : m.last_kind === "out" ? "・退勤済み" : ""}
                    </div>
                  </button>
                ))}
              </div>
            ) : (
            <div className="nox-kioskgrid" data-kiosk-grid="1">{/* ★GV-4（便 N1014 A-3）: 名前タイル＝≥900px 4 列・600〜899 3 列・それ未満 2 列（globals.css） */}
              {(castPunchOff || kioskPunchOff ? [] : casts).map((c) => ( /* ★裁定468（M-127）: 打刻端末 OFF も名前を出さない ★便 X13-G W-23: キャストの打刻を使わない店はキャストの名前を出さない */
                <button key={c.cast_id} onClick={() => pick(c)} disabled={!c.has_pin}
                  style={{ ...bigBtn, opacity: c.has_pin ? 1 : 0.35, cursor: c.has_pin ? "pointer" : "not-allowed" }}>
                  <span style={{ display: "flex", justifyContent: "center", marginBottom: 6 }}><CastAvatar name={c.cast_name} url={photoUrls.casts[c.cast_id]} size={44} variant="flat" /></span>{/* ★便 M5 M-42: 写真（本体と同じ部品・同じ署名 URL） */}
                  {c.cast_name}
                  {c.has_pin && demoPinLine(c.cast_name)}
                  {!c.has_pin && <div style={{ fontSize: 11, color: "var(--sub)", fontWeight: 600, marginTop: 4 }}>PIN未設定</div>}
                </button>
              ))}
            </div>
            )}
            {mig0368On() && <KioskDeviceSignout onSignedOut={() => { setCasts([]); setStaffs([]); setBindMsg(null); setLoginPw(""); setPhase("login"); }} />}{/* ★0368（裁定511-3 を改める 12/25）: ホームのいちばん下に小さく。PIN の途中・送りを選ぶ途中・本人の画面には出ない（この段は phase === "select" の中だけ） */}
          </>
        )}

        {phase === "pin" && target && (
          <div className="nox-pinpad-frame" data-pin-frame="punch">{/* ★M-154 の残り（2026-11-11）: 枠の幅は部品の側（.nox-pinpad-frame）＝スタッフでログインと同じ */}
            <p style={{ textAlign: "center", fontSize: 17, fontWeight: 800, margin: "0 0 4px" }}>{target.cast_name}</p>
            {/* ★M-154（2026-11-11）: PIN 入力は共通部品（スタッフでログインと同じ）＝マスク表示・丸は入力した数だけ */}
            <PinPad value={pin} onChange={setPin} max={pinMax()} label={pinMax() === 6 ? "PIN（4〜6 桁）" : "PIN（4 桁）"} />
            {(() => { const sb = kioskBreakButtonsOf(mig0214On() ? target.kstate ?? null : null, { staff: !!target.staff, lastKind: target.lastKind }); const nShown = [sb.in, sb.out, sb.breakStart, sb.breakEnd].filter(Boolean).length; return nShown === 0 ? <p style={{ ...t.sub, textAlign: "center", margin: "12px 0 0" }} data-kiosk-done="1"><span style={KIOSK_STATE}>退勤済み</span><HelpQ spot="kiosk.done" /></p> : (/* ★0214: 状態が読めた端末は 出勤中＝休憩・退勤／休憩中＝休憩終了だけ（旗 false＝今のまま） *//* ★起票158 の 1（2026-11-24 夜）: スタッフは今日の打刻で「出勤」か「退勤」の 1 つ（キャストは状態を読めない＝両方・決めてほしい点） */
            <div className={nShown >= 2 ? "nox-pinpad-go two" : "nox-pinpad-go"} data-kiosk-shown={sb.breakEnd ? "break_end" : sb.in && sb.out ? "both" : sb.breakStart ? "out_break" : sb.in ? "in" : "out"}>
              {sb.breakEnd && <button disabled={!pinOk(pin) || busy} onClick={() => void breakPunch("end")} style={{ ...t.btnGold, ...(pinOk(pin) ? { opacity: 1 } : t.btnOff) }} data-kiosk-break="end">{BREAK_ACTION_LABEL.end}</button>}
              {sb.breakStart && <button disabled={!pinOk(pin) || busy} onClick={() => void breakPunch("start")} style={{ ...t.btnGhost, ...(pinOk(pin) ? { opacity: 1 } : t.btnOff) }} data-kiosk-break="start">{BREAK_ACTION_LABEL.start}</button>}
              {sb.in && <button disabled={!pinOk(pin) || busy} onClick={() => void startIn()}
                style={{ ...t.btnGold, ...(pinOk(pin) ? { opacity: 1 } : t.btnOff) }}>{/* ★便 D M-103: pick ルールがあれば先に聞く（0196 まで従来どおり） */}
                出勤
              </button>}
              {sb.out && <button disabled={!pinOk(pin) || busy} onClick={() => void startOut()}
                style={{ ...t.btnGold, ...(pinOk(pin) ? { background: "var(--primary-fill)", border: "1px solid var(--primary-fill)", color: "#fff", opacity: 1 } : t.btnOff) }}>
                退勤
              </button>}
            </div>); })()}
            <button onClick={backToSelect} style={{ ...t.btnGhost, ...t.btnSm, marginTop: 16, width: "100%" }}>もどる</button>
          </div>
        )}

        {phase === "dayded" && target && (/* ★便 D M-103: 出勤時の「今日の控除」（既定 off・名称と額）→ 出勤する＝kiosk_punch(p_day_deductions) */
          <div style={{ maxWidth: 380, margin: "0 auto" }} data-kiosk-day-ded="1">
            <p style={{ textAlign: "center", fontSize: 17, fontWeight: 800, margin: "0 0 4px" }}>{target.cast_name}</p>
            <p style={{ textAlign: "center", ...t.sub, margin: "0 0 14px" }}>{DAY_DED_PICK_HEAD}</p>
            <div style={{ display: "grid", gap: 8, marginBottom: 14 }}>
              {dayDed.map((r) => (
                <label key={r.id} style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 16, padding: "10px 12px", border: "1px solid var(--line2)", borderRadius: 12, background: dayDedOn[r.id] ? "var(--goldface2)" : "transparent" }}>
                  <input type="checkbox" checked={!!dayDedOn[r.id]} disabled={busy} onChange={(e) => setDayDedOn((m) => ({ ...m, [r.id]: e.target.checked }))} style={{ width: 20, height: 20 }} data-kiosk-day-ded-rule={r.id} />{dayDedPickLabelOf(r)}
                </label>
              ))}
            </div>
            <button disabled={busy} onClick={() => void punch("in", undefined, dayDedPickRowsOf(dayDed, dayDedOn) ?? [])}
              style={{ ...t.btnGold, padding: "20px 0", fontSize: 20, fontWeight: 900, borderRadius: 14, width: "100%" }}>出勤する</button>
            <button onClick={() => setPhase("pin")} disabled={busy} style={{ ...t.btnGhost, ...t.btnSm, marginTop: 16, width: "100%" }}>もどる</button>
          </div>
        )}
        {phase === "okuri" && target && okuriPlan && (
          <div style={{ maxWidth: 380, margin: "0 auto" }}>
            <p style={{ textAlign: "center", fontSize: 17, fontWeight: 800, margin: "0 0 4px" }}>{target.cast_name}</p>
            <p style={{ textAlign: "center", ...t.sub, margin: "0 0 14px" }}>送りを使いますか</p>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
              <button disabled={busy} onClick={() => void punch("out", true)}
                style={{ ...t.btnGold, padding: "20px 0", fontSize: 18, fontWeight: 900, borderRadius: 14 }}>送り あり</button>
              <button disabled={busy} onClick={() => void punch("out", false)} style={{ ...bigBtn, fontSize: 18 }}>送り なし</button>
            </div>
            <button onClick={() => { setOkuriPlan(null); setPhase("pin"); }} disabled={busy} style={{ ...t.btnGhost, ...t.btnSm, marginTop: 16, width: "100%" }}>もどる</button>
          </div>
        )}

        {phase === "result" && result && (
          <div className="nox-cardtop" style={{ ...t.card, textAlign: "center", maxWidth: 460, margin: "0 auto" }}>
            {result.kind === "ok" ? (
              <>
                <p style={{ fontSize: 22, fontWeight: 900, color: "var(--champ)", margin: "6px 0" }}>
                  {result.type === "break_start" ? BREAK_DONE_LABEL.start : result.type === "break_end" ? BREAK_DONE_LABEL.end : (result.type === "in" ? "出勤" : "退勤") + "しました"}{result.note && KIOSK_OKURI_NOTES.includes(result.note) && <HelpQ spot="kiosk.okuri" />}{/* ★字の便 3（12/15）: 送りの字は消して［？］（NX-0301） */}{/* ★0214 */}
                </p>
                <p style={{ fontSize: 17, fontWeight: 700, margin: "0 0 4px" }}>{result.name} さん</p>
                <p style={{ ...t.num, fontSize: 28, fontWeight: 700, margin: 0 }}>{result.time}</p>
                {result.note && !KIOSK_OKURI_NOTES.includes(result.note) && <p style={{ fontSize: 14, margin: "8px 0 0" }}>{result.note}</p>}
              </>
            ) : (
              <p style={{ fontSize: 18, fontWeight: 800, margin: "10px 0" }}>{result.message}</p>
            )}
            <p style={{ ...t.sub, marginTop: 12 }}>まもなく最初の画面に戻ります</p>
            <button onClick={backToSelect} style={{ ...t.btnGhost, ...t.btnSm, marginTop: 8 }}>すぐ戻る</button>
          </div>
        )}
      </div>
    </main>
  );
}
