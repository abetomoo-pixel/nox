"use client";

// スタッフ管理ボード（F3a 束3 UI）。一覧＝memberships＋users 直接 SELECT（RLS: owner=org 全店/manager=自店）。
// 操作は全て RPC 経由＝トグル set_staff_perms（束3-1）・編集 staff_update_profile/transfer_store/change_role・
// 在籍解除/再雇用 staff_deactivate/reactivate（Q-1）・追加 POST /api/staff/create（Q-2）。
// UI の出し分け（owner/manager・自店・自分の行）は利便のための表示制御＝真の防御は RPC ゲート（二重に守る）。
import Staff0193 from "@/components/nox/staff-0193";
import MoneyInput from "@/components/ui/money-input"; // ★M-155: 金額欄の共通部品
import { mig0193On, mig0195On, mig0211On, mig0215On, mig0310On } from "@/lib/nox/rules-0175/flag"; // ★0193 ★0211 ★0215 ★0310（束 SETUPPW 版 3・90／407）
import { onceAlertOf } from "@/lib/nox/ui/once-secret"; // ★SETUPPW 版 1b: 1 回だけ出す画面の字の 1 か所
import { INVITE_EXPIRED_SHOWN_DAYS, INVITE_REISSUE_NOTE, inviteMailResultLineOf } from "@/lib/nox/people/invite-mail"; // ★0211（D1）
import { LoadMoreBar, useLoadMore } from "@/components/ui/load-more"; // ★便 M5b M-60
import AddButton from "@/components/ui/add-button"; // ★便 M5b M-55
export const STAFF_ADD_DEMO_NOTE = "デモ環境ではスタッフを追加できません（本番ではここから登録→招待まで進めます）"; // ★M-79（2026-11-04）
import { useCallback, useEffect, useState } from "react";
import SegSelect from "@/components/ui/seg-select";
import PageHead from "@/components/ui/page-head";
import { createClient } from "@/lib/supabase/client";
import * as t from "@/lib/nox/ui/theme";
import CastAvatar from "@/components/ui/cast-avatar";
import PhotoEdit from "@/components/ui/photo-edit"; // ★X-13-4: 名前の横に写真（現在・変更・削除）＝キャスト詳細と同じ部品
import Toast, { Message, messageKindOf } from "@/components/ui/toast";
import Modal from "@/components/ui/modal";
import KioskPinField, { type StaffPinStatus } from "@/components/nox/kiosk-pin-field"; // ★M-133: キオスクの PIN 欄（キャストと同じ桁数ルール）
import StaffWorkSection, { type StaffWorkContract } from "@/components/nox/staff-work-section";
import { attachStaffAllowances, type StaffAllowanceRow } from "@/lib/nox/staff/pay"; // ★0195: 名称つきの固定手当 // ★便 A M-80: 編集モーダルの「働き方」（給与側と同じ保存先）
import { staffContractLineOf } from "@/lib/nox/staff/pay"; // ★便 A M-80: 一覧の契約チップ
import { CONTRACT_KIND_OPTS, payAmountKeyOf, payKindForContractOf, payKindOptsOf } from "@/lib/nox/staff/work"; // ★食い違い 102: 追加の窓の給与の形を雇用形態で絞る
import { retireAuthFailNoteOf, unbanRedoShownOf, UNBAN_REDO_CONFIRM, UNBAN_REDO_DONE, RETIRE_OTHER_ROLE_NOTE_STAFF, STAFF_RETIRE_CONFIRM, banRedoShownOf, BAN_REDO_CONFIRM, BAN_REDO_DONE, RETIRE_SESSIONS_WARN_NOTE, retireWarnOf } from "@/lib/nox/staff/retire-auth"; // ★食い違い 111: ログインの止めを外し直す
import { FieldStack, TelLink } from "@/components/ui/responsive-kit"; // ★裁定381（GV-B W-10）・★0172: TelLink（スタッフの電話）

import { useIsDemo } from "@/lib/nox/demo/context"; // ★N7-2 ③
import { rpcErrJa } from "@/lib/nox/ui/rpc-err";
// ★0162（裁定329／329 追補1・便 M5-1）: スタッフ写真＝キャストと同じ bucket・同じ縮小・u_{user_id}.jpg。登録／差替え＝uploadUserPhoto・削除＝storage.remove → clear_user_photo
import { resolveOrgId } from "@/lib/nox/cast-photo";
import { photoActionLabelOf, removeUserPhoto, signUserPhotos, uploadUserPhoto } from "@/lib/nox/staff-photo";
import { mig0183On, mig0190On, rules0175On } from "@/lib/nox/rules-0175/flag"; // ★追補 3 R-8 // ★便 M-9（0183） // ★0190（裁定436 ①c）: 在籍解除の失効（route）
import { roleRpcErrJaOf, ownerOnlyNoteOf, roleChangeTargetsOf, roleChangeTextOf, roleLabelOf, rolePillKindOf, staffListRolesOf, staffListOwnerRowsShownOf, staffListOwnerRowKeptOf, STAFF_OWNER_ROW_NOTE } from "@/lib/nox/rules-0175/roles"; // ★起票281（段ア）: 管理者にした人を一覧に残す
import { INVITE_ADD_NOTE, INVITE_STATE_LABEL, LOGIN_METHOD_DEFAULT, LOGIN_METHOD_NOTE, LOGIN_METHOD_OPTIONS, loginEmailLabelOf, inviteContractOf, inviteErrJa, inviteExpiryTextOf, inviteFormErrorOf, inviteStateOf, type LoginMethod } from "@/lib/nox/people/invite"; // ★便 ON-3（0176 ★2 I-1）: 登録→招待の 2 段
import { liffBindUrlOf, siteOriginOf } from "@/lib/nox/line/liff-endpoint";
import { transferLineNoteOf } from "@/lib/nox/staff/transfer-line"; // ★86（0309 の画面の側・12/9）: 異動で LINE の連携が外れる時の 1 行（判定は DB の 0309 と同じ形・verify:nox-transfer-line）
import LineBindLink from "@/components/nox/line-bind-link"; // ★2026-11-16 夜（N6）: 招待リンクの QR
import ContractChip from "@/components/nox/contract-chip"; // ★便 D M-99 // ★便 ON-3（0176 ★1 401）: LINE 連携のリンク
import ContactChangesPanel from "@/components/nox/contact-changes-panel"; // ★便 ON-3（0176 ★4 400）: 連絡先の変更（未確認） // ★追補 3 R-8（裁定425 候補）: 役割「管理者」
import { OWNER_TRANSFER_TEXT, transferTargetOkOf } from "@/lib/nox/staff/owner-transfer"; // ★門 17（夜便 3 決め 3・319）
import HelpQ from "@/components/nox/help/help-q";
import { errJa } from "@/lib/nox/errors"; // ★裁定467（M-126）: 利用者向けの文言は辞書 1 本
type Mem = {
  id: string; user_id: string; store_id: string; role: string; is_active: boolean;
  can_register: boolean; can_crm: boolean; can_shift: boolean; can_view_backs: boolean;
  can_close: boolean; can_reopen: boolean; // ★C層③（mig0138・横断 §2）: 締め／解除の個別付与
  tel: string | null; line_id: string | null; // ★0172（裁定381・便 P172）: 電話・LINE ID（memberships の列）
};
type UserRow = { id: string; name: string | null; email: string; auth_user_id: string; photo_updated_at: string | null }; // ★0162（裁定329・便 M5-1）: スタッフ写真
type Store = { id: string; name: string };

type CreateResult = { membership_id: string; login_email: string; initial_password: string | null };

const input: React.CSSProperties = { ...t.input, width: "auto", padding: "8px 10px", fontSize: 13 };
const btnGold: React.CSSProperties = { ...t.btnGold, ...t.btnSm };
const btnGhost: React.CSSProperties = { ...t.btnGhost, ...t.btnSm };
const secTitle: React.CSSProperties = t.cardTitle;
const rolePillMini = (role: string): React.CSSProperties => ({
  fontSize: 10, fontWeight: 800, letterSpacing: 0.5, borderRadius: 999, padding: "2px 8px",
  color: rolePillKindOf(role) === "admin" ? "var(--card)" : role === "manager" ? "var(--on-gold)" : "var(--ink)", // ★追補 3 R-8: 管理者＝濃い地（オーナーの隣）
  background: rolePillKindOf(role) === "admin" ? "var(--ink)" : role === "manager" ? "linear-gradient(135deg,var(--gold2),var(--gold3))" : "var(--card2)",
  border: role === "manager" || rolePillKindOf(role) === "admin" ? "0" : "1px solid var(--line2)",
});
/** ★追補 3 R-8（裁定425 候補）: 役割の表示名＝フラグ true で「管理者」・false は従来の roleLabelJa */
const labelOf = (r: string) => (rules0175On() ? roleLabelOf(r) : t.roleLabelJa(r));

// 段L2: 権限チップの定義＝現行テーブルの見出し語彙をそのまま使う（会計/顧客/シフト*/バック†）。
//   4つとも出す＝can_view_backs を落とさない（表示項目を減らさない）。
type PermKey = "can_register" | "can_crm" | "can_shift" | "can_view_backs" | "can_close" | "can_reopen";
// ★下書き 12/8（食い違い 46）: チップ「バック」を外した（付けても見える画面が無い＝案 A）。列 can_view_backs と set_staff_perms の引数は残す＝toggleFlag は今の値をそのまま送る。
// ★下書き 12/8（食い違い 47）: 3 つ目＝注の印（名の横に小さく描く・title「◯◯権限を切り替え」は名だけ）
const PERM_DEFS: Array<[ PermKey, string, string? ]> = [
  ["can_register", "会計"],
  ["can_crm", "顧客"],
  ["can_shift", "シフト", "*"],
  ["can_close", "締め"],   // ★C③-11: 日報の締め・差異承認（staff∧can_close）
  ["can_reopen", "解除"],  // ★C③-11: 日報／給与の解除（staff∧can_reopen）
];

export default function StaffBoard({
  isOwner, roleRaw = "", stores, myStoreId, myAuthUserId, tabs,
}: {
  isOwner: boolean; roleRaw?: string; stores: Store[]; myStoreId: string; myAuthUserId: string; // ★追補 3 R-8: roleRaw＝本来の役割（フラグ true のとき admin が来る）
  tabs?: React.ReactNode; // ★0172（裁定356・便 P172）: 一覧／勤怠・報酬のタブ（page が描く）→ ★M-64: タブは外し、page は「勤怠は 給与 › 勤怠（スタッフ）」の案内 1 行を渡す
}) {
  const supabase = createClient();
  const isDemo = useIsDemo(); // ★N7-2 ③
  const [mems, setMems] = useState<Mem[]>([]);
  const [users, setUsers] = useState<Record<string, UserRow>>({});
  // ★0162（便 M5-1）: 写真＝org_id を 1 回引き、users の photo_updated_at から署名 URL（user_id → URL）
  const [orgId, setOrgId] = useState<string | null>(null);
  const [photoUrls, setPhotoUrls] = useState<Map<string, string>>(new Map());
  const [phBusy, setPhBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // 編集対象（行クリックで選択）
  const [sel, setSel] = useState<Mem | null>(null);
  const [transferTo, setTransferTo] = useState<Mem | null>(null); // ★便 M2 事後承認 A 15-③（Agoora 確定 10/27）: オーナーの譲渡＝確認ダイアログを 1 段（相手の名前・「譲渡する」）
  const [eName, setEName] = useState("");
  const [eStore, setEStore] = useState("");
  const [eEmail, setEEmail] = useState(""); // ★裁定267-2: メール（ログイン ID）変更＝owner のみ・POST /api/staff/update-email
  const [eTel, setETel] = useState("");   // ★0172（裁定381・便 P172）: 編集シートの電話・LINE ID（staff_update_profile の p_tel／p_line_id＝null は変更なし）
  const [eLine, setELine] = useState("");

  // 追加モーダル
  const [addOpen, setAddOpen] = useState(false);
  const [aName, setAName] = useState("");
  const [aEmail, setAEmail] = useState("");
  const [aStore, setAStore] = useState(myStoreId || stores[0]?.id || "");
  const [aRole, setARole] = useState<"staff" | "manager">("staff");
  const [aIdemKey, setAIdemKey] = useState("");
  // ★裁定381（GV-B W-10）→★0172（便 P172）: 電話・LINE ID は memberships.tel／line_id へ保存（staff_create 7 引数）。契約区分（staff_contracts）は器のみ＝書込 RPC は次便＝注記
  const [aTel, setATel] = useState("");
  const [aLine, setALine] = useState("");
  const [aErr, setAErr] = useState<string | null>(null);
  const [aResult, setAResult] = useState<CreateResult | null>(null);
  const [copied, setCopied] = useState(false);
  // ★便 ON-3（0176 ★2 I-1）: ログインの方法（初期パスワード＝従来／招待リンク＝本人がパスワードを決める）・招待の結果・招待中の一覧・LINE 連携
  const [aMethod, setAMethod] = useState<LoginMethod>(LOGIN_METHOD_DEFAULT); // ★起票157: 既定は招待リンク（おすすめ）
  const [aInvite, setAInvite] = useState<{ url: string; expires_at: string | null; email: string; name?: string; mail?: { status: "sent" | "skipped" | "failed"; reason?: string } | null; reissued?: boolean; leftToday?: number | null } | null>(null); // ★0211: メールの結果・出し直し
  const [aWork, setAWork] = useState<{ contract_kind: string; pay_kind: string; amount: string }>({ contract_kind: "parttime", pay_kind: "hourly", amount: "" }); // ★便 M3 M-20／M-21
  // ★便 M5 M-35（2026-10-30）: 初期設定 STEP 6 と同じ項目＝「シフトを組める」（staff のみ・ON のときだけ登録後に set_staff_perms＝can_shift true・他 5 フラグ false 明示）と
  //   PIN（4〜6 桁・任意＝入れたときだけ登録後に set_staff_pin）。結果モーダルに「PIN 発行済み（n 桁）／未発行」の 1 行（data-staff-pin-mark）
  const [aShiftOk, setAShiftOk] = useState(false);
  const [aPin, setAPin] = useState("");
  const [aPinMark, setAPinMark] = useState<number>(0); // 0＝未発行・n＝発行した桁数
  const [invites, setInvites] = useState<{ id: string; store_id: string; email: string; name: string; role: string; expires_at: string; accepted_at: string | null }[]>([]);
  const [lineLinked, setLineLinked] = useState<Set<string>>(new Set());
  const [lineBlocked, setLineBlocked] = useState<Set<string>>(new Set()); // ★食い違い 181（12/8 下書き）: unfollow でブロック中（blocked_at）＝キャストの画面と同じ（0195 M-77 ②）
  const [pinStatus, setPinStatus] = useState<Record<string, StaffPinStatus>>({}); // ★M-133: staff_pin_status（owner＝全店／manager＝自店）
  const [contracts, setContracts] = useState<Record<string, StaffWorkContract>>({}); // ★便 A M-80: 働き方（staff_contracts＝RLS owner 全店／manager 自店）
  const [eWorkOpen, setEWorkOpen] = useState(false); // ★便 A M-80 追記: 契約チップから開いたときは「働き方」の入力を開いた状態
  const [bindUrl, setBindUrl] = useState<string | null>(null);
  const [bindCopied, setBindCopied] = useState(false);

  const storeName = (id: string) => stores.find((s) => s.id === id)?.name ?? "—";
  useEffect(() => { void resolveOrgId(supabase).then((o) => setOrgId(o)); }, [supabase]);
  useEffect(() => {
    if (!orgId) return;
    let alive = true;
    void signUserPhotos(supabase, orgId, Object.values(users)).then((m) => { if (alive) setPhotoUrls(m); });
    return () => { alive = false; };
  }, [orgId, users, supabase]);
  /** ★0162（便 M5-1）: 写真の登録／差替え（owner・manager 自店＝真の防御は storage policy と set_user_photo_updated_at の同一式） */
  async function pickStaffPhoto(userId: string, f: File | null) {
    if (!f || !orgId) return;
    setPhBusy(true); setMsg(null);
    try {
      await uploadUserPhoto(supabase, orgId, userId, f);
      await load();
      setMsg("写真を保存しました");
    } catch (e) {
      setMsg(rpcErrJa(e instanceof Error ? e.message : "保存に失敗しました"));
    } finally {
      setPhBusy(false);
    }
  }
  /** ★0162（329 追補1）: 削除＝storage.remove（delete policy）→ clear_user_photo（null 戻し） */
  async function removeStaffPhoto(userId: string, name: string) {
    if (!orgId) return;
    if (!confirm(`${name} の写真を削除しますか？`)) return;
    setPhBusy(true); setMsg(null);
    try {
      await removeUserPhoto(supabase, orgId, userId);
      await load();
      setMsg("写真を削除しました");
    } catch (e) {
      setMsg(rpcErrJa(e instanceof Error ? e.message : "削除に失敗しました"));
    } finally {
      setPhBusy(false);
    }
  }

  const load = useCallback(async () => {
    // 一覧＝staff/manager のみ（cast はキャスト管理で別画面）。inactive（在籍解除済み）も表示＝再雇用の入口。
    const { data: mm } = await supabase
      .from("memberships")
      .select("id, user_id, store_id, role, is_active, can_register, can_crm, can_shift, can_view_backs, can_close, can_reopen, tel, line_id") // ★0172: +tel／line_id
      .in("role", staffListRolesOf(rules0175On()).concat(staffListOwnerRowsShownOf(mig0193On(), roleRaw) ? ["owner"] : [])); // ★追補 3 R-8（裁定425 候補）: フラグ true で管理者も一覧に ★起票281（段ア）: 0193 の後の管理者（role owner）もオーナーが見るときは一覧に
    let rows = (mm ?? []) as Mem[];
    const userIds = [...new Set(rows.map((m) => m.user_id))];
    const map: Record<string, UserRow> = {};
    if (userIds.length) {
      const { data: us } = await supabase.from("users").select("id, name, email, auth_user_id, photo_updated_at").in("id", userIds); // ★0162: +photo_updated_at
      for (const u of (us ?? []) as UserRow[]) map[u.id] = u;
    }
    rows = rows.filter((m) => staffListOwnerRowKeptOf(m, map[m.user_id]?.auth_user_id ?? null, myAuthUserId)); // ★起票281（段ア）: 管理者の行は在籍中のほかの人だけ（自分・解除済みは出さない）
    // 並び: 店 → manager 先頭 → 名前
    rows.sort((a, b) =>
      storeName(a.store_id).localeCompare(storeName(b.store_id))
      || (a.role === b.role ? 0 : a.role === "manager" ? -1 : 1)
      || (map[a.user_id]?.name ?? "").localeCompare(map[b.user_id]?.name ?? ""));
    setMems(rows);
    setUsers(map);
    // ★便 ON-3: 招待中（未受諾・期限内）と LINE 連携済み（line_links subject membership）＝RLS（owner 全店／manager 自店）
    const [{ data: inv }, { data: ll }] = await Promise.all([
      (mig0211On() ? supabase.from("staff_invites").select("id, store_id, email, name, role, expires_at, accepted_at").is("accepted_at", null).is("revoked_at", null).gt("expires_at", new Date(Date.now() - INVITE_EXPIRED_SHOWN_DAYS * 86_400_000).toISOString()) : supabase.from("staff_invites").select("id, store_id, email, name, role, expires_at, accepted_at").is("accepted_at", null)).order("created_at", { ascending: false }).limit(100), // ★0211: 取り消していない・期限切れは 30 日まで
      supabase.from("line_links").select(mig0195On() ? "subject_id, blocked_at" : "subject_id").eq("subject_kind", "membership"), // ★食い違い 181: ブロック中も読む（キャストの画面と同じ形・0195 の後）
    ]);
    setInvites(((inv ?? []) as typeof invites).filter((i) => mig0211On() || inviteStateOf(i, Date.now()) === "ok")); // ★0211: 期限切れも出す（出し直せる）
    const llRows = (ll ?? []) as unknown as { subject_id: string; blocked_at?: string | null }[];
    setLineLinked(new Set(llRows.map((x) => x.subject_id)));
    setLineBlocked(new Set(llRows.filter((x) => !!x.blocked_at).map((x) => x.subject_id)));
    { // ★M-133: PIN の状態（店ごと・読めない店は行なし＝「未設定」と言わない＝チップは出さない）
      const ps: Record<string, StaffPinStatus> = {};
      for (const st of (isOwner ? stores : stores.filter((x) => x.id === myStoreId))) {
        const { data } = await supabase.rpc("staff_pin_status", { p_store_id: st.id });
        for (const r of ((data ?? []) as ({ membership_id: string } & StaffPinStatus)[])) ps[r.membership_id] = { has_pin: r.has_pin, fail_count: r.fail_count, locked_until: r.locked_until };
      }
      setPinStatus(ps);
    }
    { // ★便 A M-80: 働き方＝一覧の契約チップと編集モーダルの「働き方」（withholding_kind は 0183 の列）
      const { data: cc } = await supabase.from("staff_contracts").select(mig0183On() ? "membership_id, contract_kind, pay_kind, hourly, monthly, daily, fixed_allowance, tax_class, withholding_kind" : "membership_id, contract_kind, pay_kind, hourly, monthly, daily, fixed_allowance, tax_class");
      const { data: al } = mig0195On() ? await supabase.from("staff_allowances").select("membership_id, name, amount, sort").eq("is_active", true).order("sort") : { data: null }; // ★0195: 名称つきの固定手当（RLS＝owner 全店／manager 自店／本人）
      setContracts(Object.fromEntries(attachStaffAllowances((cc ?? []) as unknown as StaffWorkContract[], al as StaffAllowanceRow[] | null).map((c) => [c.membership_id, c])));
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { void load(); }, [load]);

  const isSelf = (m: Mem) => users[m.user_id]?.auth_user_id === myAuthUserId;

  // ★下書き 12/8（食い違い 282）: 写しの関数を渡せるように（既定は errJa）。set_membership_role だけ roleRpcErrJaOf を通す
  async function rpc(label: string, fn: string, args: Record<string, unknown>, errOf: (m: string) => string = errJa) {
    setBusy(true); setMsg(null);
    const { error } = await supabase.rpc(fn, args);
    setMsg(error ? `${label}に失敗: ${errOf(error.message)}` : `${label}しました`);
    setBusy(false);
    await load();
    return !error;
  }
  // ★0190（裁定436 ①c）: 在籍解除＝ban／再雇用＝unban を route に頼む（RPC 成功の後だけ・RPC 側は staff_pin の削除と kiosk_sessions の終了を済ませている）。
  //   失敗は在籍解除を止めない（memberships.is_active=false が真の防御・再実行で ban し直せる）＝メッセージに注記を足すだけ
  // ★食い違い 111（2026-12-01）: unban の失敗の文を ban と分ける（前は unban でも「ログインの失効は後で再実行できます」＝言葉が逆で、やり直す道も無かった）。
  //   やり直す道＝編集の窓の「ログインの止めを外し直す」（在籍中の人・再雇用と同じ幅）。返り＝route が通ったか（旗 0190 false は true＝今のまま何もしない）
  async function retireAuth(membershipId: string, mode: "ban" | "unban"): Promise<boolean> {
    if (!mig0190On()) return true;
    let ok = false;
    try {
      const res = await fetch("/api/auth/retire", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ kind: "staff", id: membershipId, mode }) });
      ok = res.ok;
      const j = (await res.json().catch(() => ({}))) as { banned?: boolean; reason?: string; warn?: string };
      if (ok && mode === "ban" && j.banned === false && j.reason === "other active role") setMsg((m) => `${m ?? ""}${RETIRE_OTHER_ROLE_NOTE_STAFF}`);
      if (ok && mode === "ban" && retireWarnOf(j)) setMsg((m) => `${m ?? ""}${RETIRE_SESSIONS_WARN_NOTE}`); // ★r3 377 // ★食い違い 112（束 L）: 兼務の人はキャストとしてのログインが続く
    } catch { ok = false; }
    if (!ok) setMsg((m) => `${m ?? ""}${retireAuthFailNoteOf(mode)}`);
    return ok;
  }

  // トグル＝規約7: 4フラグとも明示 boolean を常に全送信（部分更新しない）
  async function toggleFlag(m: Mem, key: PermKey) {
    // ★規約 7＝6 フラグとも明示 boolean を全送信（mig0138 で 7 引数化・部分更新しない）
    const next = {
      can_register: m.can_register, can_crm: m.can_crm, can_shift: m.can_shift, can_view_backs: m.can_view_backs,
      can_close: m.can_close, can_reopen: m.can_reopen,
      [key]: !m[key],
    };
    await rpc("権限を更新", "set_staff_perms", {
      p_membership_id: m.id,
      p_can_register: next.can_register, p_can_crm: next.can_crm, p_can_shift: next.can_shift,
      p_can_view_backs: next.can_view_backs, p_can_close: next.can_close, p_can_reopen: next.can_reopen,
    });
  }

  function openEdit(m: Mem, work = false) {
    setEWorkOpen(work); // ★便 A M-80 追記
    setPwOnce(null); // ★12/02 夜便 C-9: 出し直した初期パスワードは開き直した窓に出さない（1 回だけ）
    setSel(m);
    setEName(users[m.user_id]?.name ?? "");
    setEEmail(users[m.user_id]?.email ?? "");
    setETel(m.tel ?? ""); setELine(m.line_id ?? ""); // ★0172
    setEStore(stores.find((s) => s.id !== m.store_id)?.id ?? "");
  }

  // ★便 ON-3（0176 ★1 401）: LINE 連携のリンク＝line_bind_token_create（owner／自店 manager・平文トークンは 1 回だけ）→ <origin>/liff/<store>?t=…&m=bind
  async function issueBind(m: Mem) {
    setBusy(true); setMsg(null); setBindUrl(null); setBindCopied(false);
    const { data, error } = await supabase.rpc("line_bind_token_create", { p_subject_kind: "membership", p_subject_id: m.id, p_purpose: "bind" });
    setBusy(false);
    if (error || typeof data !== "string") { setMsg(`LINE 連携のリンクを発行できませんでした: ${rpcErrJa(error?.message ?? "")}`); return; }
    setBindUrl(liffBindUrlOf(siteOriginOf(window.location.origin), m.store_id, data)); // ★便 D M-102: site 固定
  }

  // ★0228（#110）: 「LINE の紐付けを解除」＝line_link_remove（キャストの画面と同じ形・管理者・自店の店長・audit）。再紐付けは連携のリンク
  async function unlinkLine(m: Mem) {
    if (busy || !window.confirm(`${users[m.user_id]?.name ?? ""} の LINE の紐付けを解除しますか？（通知は届かなくなります。もう一度つなぐには連携のリンクを発行します）`)) return;
    setBusy(true); setMsg(null);
    const { error } = await supabase.rpc("line_link_remove", { p_subject_kind: "membership", p_subject_id: m.id });
    setBusy(false);
    if (error) { setMsg(`LINE の紐付けを解除できませんでした: ${rpcErrJa(error.message)}`); return; }
    setBindUrl(null); setMsg("LINE の紐付けを解除しました"); await load();
  }

  // ★12/02 夜便 C-9（13 と同じ形）: 招待リンクの窓を閉じた後の緑の 1 行（Toast は文言で色を決める＝ERROR_WORDS の語を入れない）
  const inviteOnceLine = (reissued: boolean) => `${reissued ? "招待リンクを出し直しました。リンクは、出し直しの直後の窓" : "招待リンクを発行しました。リンクは、発行の直後の窓"}にだけ表示されます。閉じた後は、もう表示されません${mig0211On() ? "（見つからないときは招待中の一覧の「リンクを出し直す」）" : ""}`;
  // ★12/02 夜便 C-9（13 と同じ形）: 招待リンク・初期パスワードを出した追加の窓は「閉じる」だけで閉じる。閉じる前に確かめる（リンクの出し方・期限・送り方は変えない）
  function closeAdd() {
    if (aInvite && !confirm("閉じると、この招待リンクは二度と表示できません。控えましたか？")) return;
    if (!aInvite && aResult?.initial_password && !confirm("閉じると、このパスワードは二度と表示できません。控えましたか？")) return;
    setAddOpen(false);
  }
  // ★0211（相談役 11/25 の便 D1）: 出し直し（link／mail）・取り消し
  async function reissueInvite(i: { id: string; email: string; name: string }, mode: "link" | "mail") {
    if (!window.confirm(mode === "mail" ? `${i.email} に新しいリンクをメールで送ります。前のリンクは使えなくなります。` : "新しいリンクを出します。前のリンクは使えなくなります。")) return;
    setBusy(true); setMsg(null);
    try {
      const res = await fetch("/api/staff/invite/reissue", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ inviteId: i.id, mode }) });
      const b = (await res.json().catch(() => ({}))) as { url?: string; expires_at?: string | null; email?: string | null; name?: string | null; left_today?: number | null; mail?: { status: "sent" | "skipped" | "failed"; reason?: string } | null; error?: string };
      if (!res.ok || !b.url) { setMsg(inviteErrJa(b.error ?? `出し直せませんでした（${res.status}）`)); return; }
      setCopied(false); setAResult(null);
      setAInvite({ url: b.url, expires_at: b.expires_at ?? null, email: b.email ?? i.email, name: b.name ?? i.name, mail: mode === "mail" ? b.mail ?? null : null, reissued: true, leftToday: b.left_today ?? null });
      setMsg(inviteOnceLine(true)); // ★12/02 夜便 C-9: 窓を閉じた後の緑の 1 行
      setAddOpen(true); await load();
    } finally { setBusy(false); }
  }
  // ★0215（旗の後ろ）: メール無しのスタッフの初期パスワードを出し直す
  const [pwOnce, setPwOnce] = useState<{ id: string; pw: string } | null>(null);
  const [pwOnceCopied, setPwOnceCopied] = useState(false); // ★SETUPPW 版 1b: 出し直した ID とパスワードのコピー（追加の窓の copyPassword と同じ形・:463-467）
  async function copyPwOnce(loginId: string) { if (!pwOnce) return; await navigator.clipboard.writeText(`${loginId}\n${pwOnce.pw}`); setPwOnceCopied(true); }
  async function reissuePassword(membershipId: string, target?: "manager") { // ★0310（束 SETUPPW 版 3・90／407）: target＝"manager" はメール無しの店長・管理者（オーナーと管理者だけ・自分は不可）・字はスタッフと同じ
    if (!window.confirm("新しい初期パスワードを出します。今のパスワードは使えなくなります。本人は最初のログインで自分のパスワードに変えます。")) return;
    setBusy(true); setMsg(null); setPwOnce(null); setPwOnceCopied(false);
    try {
      const res = await fetch("/api/staff/password-reissue", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(target ? { membershipId, target } : { membershipId }) });
      const b = (await res.json().catch(() => ({}))) as { ok?: boolean; password?: string; error?: string };
      if (!res.ok || !b.password) { setMsg(b.error === "has email" ? "メールを登録している人は、本人がログイン画面の「パスワードをお忘れの方」から再設定します" : `出し直せませんでした（${res.status}）`); return; }
      setPwOnce({ id: membershipId, pw: b.password });
      setMsg("初期パスワードを出し直しました。新しいパスワードは、この編集の窓にだけ表示されます。閉じた後は、もう表示されません"); // ★12/02 夜便 C-9（13 と同じ形）: 窓を閉じた後の緑の 1 行
    } finally { setBusy(false); }
  }
  // ★12/02 夜便 C-9（13 と同じ形）: 出し直した初期パスワードを出している編集の窓は × だけで閉じる（外・Esc では閉じない）。閉じる前に確かめる
  function closeEdit() {
    if (busy) return;
    if (pwOnce && sel && pwOnce.id === sel.id && !confirm("閉じると、このパスワードは二度と表示できません。控えましたか？")) return;
    setPwOnce(null); setPwOnceCopied(false); setSel(null);
  }
  async function revokeInvite(i: { id: string; name: string }) {
    if (!window.confirm(`${i.name}さんへの招待を取り消します。送ったリンクは使えなくなります。`)) return;
    setBusy(true); setMsg(null);
    const { error } = await supabase.rpc("staff_invite_revoke", { p_invite_id: i.id });
    setBusy(false);
    setMsg(error ? inviteErrJa(error.message) : `${i.name}さんへの招待を取り消しました`);
    await load();
  }

  function openAdd() {
    setAName(""); setAEmail(""); setATel(""); setALine(""); setAStore(isOwner ? (myStoreId || stores[0]?.id || "") : myStoreId); // ★裁定381・#286: オーナーの初めの値は今見ている店（無い時だけ先頭の店）
    setARole("staff"); setAErr(null); setAResult(null); setCopied(false);
    setAMethod(LOGIN_METHOD_DEFAULT); setAInvite(null); // ★便 ON-3 ★起票157: 既定は招待リンク
    setAWork({ contract_kind: "parttime", pay_kind: "hourly", amount: "" }); // ★便 M3 M-20／M-21: 追加の時点で働き方
    setAShiftOk(false); setAPin(""); setAPinMark(0); // ★便 M5 M-35
    setAIdemKey(crypto.randomUUID()); // 送信意図ごとに1つ＝リトライは同キー（route が二重作成を止める）
    setAddOpen(true);
  }

  async function submitAdd() {
    if (!aName.trim()) { setAErr("名前を入力してください"); return; }
    // ★便 ON-3（0176 ★2 I-1）: 招待リンク＝POST /api/staff/invite（staff_invite_create・Auth は作らない・URL は 1 回だけ表示）
    if (aMethod === "invite") {
      const v = inviteFormErrorOf({ name: aName, email: aEmail, method: aMethod }); if (v) { setAErr(v); return; }
      // ★決め 4（#27・Agoora 2026-11-28）: 働き方は招待でも送る（route は contract を受け staff_invite_create の p_contract へ・受諾の staff_invite_accept が staff_contracts に写す）。額が空なら送らない。電話・LINE ID は送らない（招待では欄を出さない）
      const w = inviteContractOf(aWork); if (w.error) { setAErr(w.error); return; }
      setBusy(true); setAErr(null);
      try {
        const res = await fetch("/api/staff/invite", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: aName.trim(), email: aEmail.trim(), storeId: isOwner ? aStore : myStoreId, role: isOwner ? aRole : "staff", ...(w.contract ? { contract: w.contract } : {}) }) });
        const body = (await res.json()) as { url?: string; expires_at?: string | null; email?: string; error?: string };
        if (!res.ok || !body.url) setAErr(inviteErrJa(body.error ?? `招待に失敗しました（${res.status}）`));
        else { setAInvite({ url: body.url, expires_at: body.expires_at ?? null, email: body.email ?? aEmail.trim(), name: aName.trim(), mail: (body as { mail?: { status: "sent" | "skipped" | "failed"; reason?: string } | null }).mail ?? null }); setMsg(inviteOnceLine(false)); await load(); }
      } catch (e) { setAErr((e as Error).message); } finally { setBusy(false); }
      return;
    }
    // ★便 M5 M-35: PIN は入れたときだけ検査（4〜6 桁）＝route を呼ぶ前に止める
    if (aPin !== "" && !/^[0-9]{4,6}$/.test(aPin)) { setAErr("PIN は数字 4〜6 桁で入力してください"); return; }
    setBusy(true); setAErr(null);
    try {
      const res = await fetch("/api/staff/create", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: aName.trim(),
          email: aEmail.trim() || undefined, // 空なら送らない＝合成 email を route が自動発行
          storeId: isOwner ? aStore : myStoreId, // manager は自店固定（RPC でも二重に守る）
          role: isOwner ? aRole : "staff",       // manager は staff 固定
          idemKey: aIdemKey,
          tel: aTel.trim() || undefined,     // ★0172（裁定381）: 任意＝空は送らない（route が null）
          lineId: aLine.trim() || undefined,
        }),
      });
      const body = (await res.json()) as CreateResult & { error?: string };
      if (!res.ok) setAErr(body.error ?? `追加に失敗しました（${res.status}）`);
      else {
        // ★便 M3 M-20／M-21: 働き方（雇用形態・給与の形・額）＝staff_contract_set（額が空なら契約は作らない）
        const n = Number(String(aWork.amount).replace(/[,，\s円¥]/g, ""));
        if (body.membership_id && aWork.amount.trim() !== "" && Number.isInteger(n) && n >= 0) {
          const { error: eC } = await supabase.rpc("staff_contract_set", { p_membership_id: body.membership_id, p_patch: { contract_kind: aWork.contract_kind, pay_kind: aWork.pay_kind, [payAmountKeyOf(aWork.pay_kind)]: n } }); // ★食い違い 102: 額の列名（月額固定は monthly 列）
          if (eC) setMsg(`働き方の保存に失敗: ${rpcErrJa(eC.message)}（スタッフは追加済み＝勤怠・報酬から入れ直せます）`);
        }
        // ★便 M5 M-35: 「シフトを組める」ON（staff のみ）＝set_staff_perms 7 引数（規約 7＝6 フラグとも明示 boolean・can_shift だけ true）。OFF なら呼ばない（新規は全 OFF が既定）
        const roleSent = isOwner ? aRole : "staff";
        if (body.membership_id && roleSent === "staff" && aShiftOk) {
          const { error: eP } = await supabase.rpc("set_staff_perms", {
            p_membership_id: body.membership_id,
            p_can_register: false, p_can_crm: false, p_can_shift: true,
            p_can_view_backs: false, p_can_close: false, p_can_reopen: false,
          });
          if (eP) setMsg((m) => `${m ? `${m}・` : ""}シフト権限の保存に失敗: ${rpcErrJa(eP.message)}（一覧の権限チップから付け直せます）`);
        }
        // ★便 M5 M-35: PIN（任意）＝set_staff_pin（kiosk-pin-panel と同じ 1 本・RPC 側は現状 4 桁＝'bad pin' は桁数の注記で返す）
        let pinDigits = 0;
        if (body.membership_id && aPin !== "") {
          const { error: eK } = await supabase.rpc("set_staff_pin", { p_membership_id: body.membership_id, p_pin: aPin });
          if (eK) setMsg((m) => `${m ? `${m}・` : ""}PIN の保存に失敗: ${eK.message.includes("bad pin") ? "PIN は数字 4〜6 桁で入力してください" : rpcErrJa(eK.message)}（マスタ › 操作担当PIN で設定できます）`);
          else pinDigits = aPin.length;
        }
        setAPinMark(pinDigits);
        if (body.initial_password) { const once = "スタッフを登録しました。初期パスワードは、登録の直後の窓にだけ表示されます。閉じた後は、もう表示されません"; setMsg((m) => (m && messageKindOf(m) === "error" ? `${m}・${once}` : once)); } // ★12/02 夜便 C-9（13 と同じ形）: 窓を閉じた後の 1 行（働き方・権限・PIN の失敗の赤は消さずに後ろへ足す）
        setAResult(body); await load();
      }
    } catch (e) {
      setAErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  // ★裁定381（GV-B W-10）: 編集シートの保存＝1 ボタン（名前は staff_update_profile・メールは owner のみ POST /api/staff/update-email＝変わった項目だけ送る）
  async function saveEdit() {
    if (!sel) return;
    const u = users[sel.user_id];
    const nameChanged = eName.trim() !== (u?.name ?? "");
    const emailChanged = isOwner && !isDemo && eEmail.trim().length > 0 && eEmail.trim().toLowerCase() !== (u?.email ?? "").toLowerCase();
    const telChanged = eTel.trim() !== (sel.tel ?? "");   // ★0172（裁定381）: 変わった項目だけ（''＝消す・null＝変更なし＝RPC の nullif(trim)）
    const lineChanged = eLine.trim() !== (sel.line_id ?? "");
    if (!nameChanged && !emailChanged && !telChanged && !lineChanged) { setMsg("変更はありません"); return; }
    setBusy(true); setMsg(null);
    try {
      const done: string[] = [];
      if (nameChanged || telChanged || lineChanged) {
        if (eName.trim() === "") { setMsg("名前を入力してください"); return; }
        const { error } = await supabase.rpc("staff_update_profile", { p_membership_id: sel.id, p_name: eName.trim(), p_tel: telChanged ? eTel.trim() : null, p_line_id: lineChanged ? eLine.trim() : null }); // ★0172: 4 引数
        if (error) { setMsg(`${nameChanged ? "名前" : "連絡先"}の更新に失敗: ${rpcErrJa(error.message)}`); return; }
        if (nameChanged) done.push("名前");
        if (telChanged) done.push("電話番号");
        if (lineChanged) done.push("LINE ID");
      }
      if (emailChanged) {
        const res = await fetch("/api/staff/update-email", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId: sel.user_id, email: eEmail.trim() }) });
        const j = (await res.json().catch(() => ({}))) as { error?: string; email?: string };
        if (!res.ok) { setMsg(`${done.length > 0 ? "名前は保存しました・" : ""}メールの更新に失敗: ${j.error ?? res.status}`); await load(); return; }
        done.push("メール（新しいメールでログインします）");
      }
      setMsg(`${done.join("・")}を保存しました`);
      await load();
      setSel(null);
    } finally {
      setBusy(false);
    }
  }

  // ★便 M5 M-35（2026-10-30）: 結果モーダルの PIN 行＝発行済み（n 桁）／未発行（マスタ › 操作担当PIN＝/master/system#pins で設定）
  const pinMarkLine = (
    <div style={t.bdRow} data-staff-pin-mark={aPinMark > 0 ? "1" : "0"}>
      <span style={t.bdKey}>PIN</span>
      <span style={t.bdVal}>{aPinMark > 0 ? `PIN 発行済み（${aPinMark} 桁）` : "PIN 未発行（マスタ › 操作担当PIN で設定）"}</span>
    </div>
  );

  async function copyPassword() {
    if (!aResult?.initial_password) return;
    await navigator.clipboard.writeText(`${aResult.login_email}\n${aResult.initial_password}`);
    setCopied(true);
  }

  const pageStaff = useLoadMore(mems, 50, "staff"); // ★便 M5b M-60: スタッフは 50 名ずつ（絞り込み・検索は無い＝全件の並び）
  return (
    <div className="nox-mv1 nox-mv1-m">
      {/* 段0R 第3陣: ヘッダを新シェルの nox-hero へ（他画面と同基準・表示のみ）。
          ＋追加ボタンは casts/customers と同じくツールバー行（nox-ctoolbar）の右端へ＝
          onClick も disabled 条件も文言も1文字も変えていない。 */}
      <PageHead eyebrow="STAFF ACCOUNTS" title="スタッフ"
        desc="スタッフ・店長の権限と在籍を管理します（キャストはマスタ側で管理）。" />
      <Toast msg={msg} />
      {tabs}{/* ★0172（裁定356・便 P172）: 一覧／勤怠・報酬 → ★M-64: 案内 1 行（勤怠の正本は 給与 › 勤怠（スタッフ）） */}

      <div style={{ marginBottom: 8 }}>{/* ★便 M3 M-20 → ★便 M5b M-55: 一覧の上・中央・主ボタン（大）＝AddButton（キャストと同じ部品） */}
        <AddButton testId="staff-add" onClick={() => { if (isDemo) { setMsg(STAFF_ADD_DEMO_NOTE); return; } openAdd(); }} disabled={busy}><span data-staff-add="1">＋ スタッフを追加</span></AddButton>{/* ★M-79（2026-11-04）: 管理者と店長に出す（店長は自店の staff のみ＝裁定444）・デモはボタンを出して押すと注記（入力はさせない＝N7-2 ③の「隠す」から変更・真の防御は route の柵） */}{/* ★裁定381 */}{/* ★N7-2 ③: デモはスタッフ作成の導線を隠す */}
      </div>

      <section className="nox-panel">
        <h3>スタッフ一覧（行クリックで編集）</h3>
        {/* 段L2: テーブル→名簿行＋権限チップ（モック .srow/.perms/.perm）。
            ★出す情報は現行と完全に同一＝名前(自分)・ログインID・店(owner)・役職・4権限・在籍状態。
              権限は can_view_backs も含めて4つとも出す（列を落とさない）。
            ★トグルは既存 toggleFlag → set_staff_perms をそのまま呼ぶ＝送る引数も経路も不変。
              staff 以外は役職で固定＝チップを押せない（現行の「固定」表示と同義）。
            ★アバターは共通部品を使うが写真は無い＝段P の写真は cast_id 由来のキャスト専用で、
              スタッフ（users）の写真は現スキーマに存在しない。頭文字フォールバックのまま。 */}
        {pageStaff.shown.map((m) => {
          const u = users[m.user_id];
          const dim = !m.is_active;
          return (
            <div key={m.id} className="nox-srow2" onClick={() => openEdit(m)}
              style={{ cursor: "pointer", opacity: dim ? 0.55 : 1, background: sel?.id === m.id ? "var(--card2)" : "transparent" }}>
              <CastAvatar name={u?.name ?? ""} url={photoUrls.get(m.user_id)} size={34} />{/* ★0162（便 M5-1）: スタッフ写真（未登録は頭文字） */}
              <div style={{ minWidth: 0 }}>
                <div className="nm">
                  {u?.name ?? "—"}
                  {isSelf(m) && <span style={{ ...t.sub, marginLeft: 5 }}>(自分)</span>}
                  <span style={{ ...rolePillMini(m.role), marginLeft: 6 }} data-role-pill={m.role}>{labelOf(m.role)}</span>
                  <span style={{ marginLeft: 6, fontSize: 11, fontWeight: 700, color: m.is_active ? "var(--ok)" : "var(--bad)" }}>
                    {m.is_active ? "在籍" : "在籍解除"}{/* ★下書き 12/8（食い違い 47）: 権限チップの「解除」と見分ける */}
                  </span>
                  {m.is_active && pinStatus[m.id] && !pinStatus[m.id].has_pin && <span className="nox-stpill" style={{ marginLeft: 6 }} data-staff-pin-chip="none">PIN 未設定</span>}{/* ★M-133 */}
                  {m.role !== "owner" && <ContractChip dataKey="data-staff-contract-chip" dataSet={contracts[m.id] ? "set" : "none"} style={{ marginLeft: 6 }} title="働き方を編集"
                    onClick={(e) => { e.stopPropagation(); openEdit(m, true); }} text={contracts[m.id] ? staffContractLineOf(contracts[m.id]) : "働き方を登録"} />}{/* ★便 D M-99: 共通の契約チップ（本文色・輪郭だけ） */}{/* ★便 A M-80 追記: 契約の要約チップ＝押すと「働き方」を開いた状態で編集 */}
                </div>
                <div className="role">
                  {u?.email ?? "—"}{isOwner ? ` / ${storeName(m.store_id)}` : ""}{m.tel ? <> / <TelLink tel={m.tel} /></> : null}{/* ★0172（裁定381）: tel: リンク */}
                </div>
              </div>
              <div className="nox-perms" onClick={(e) => e.stopPropagation()}>
                {PERM_DEFS.map(([k, label, mark]) => (m.role !== "staff" || !m.is_active) ? (
                  <span key={k} className={`nox-perm ro ${m[k] ? "on" : ""}`} data-perm-ro="1"
                    title={m.role !== "staff" ? "管理者/店長は役職で権限固定（権限の切替の対象外）" : "退店済み（権限は変えられません）"}>{label}{mark && <sup style={{ fontSize: 9, marginLeft: 1 }}>{mark}</sup>}</span>
                ) : (
                  <button
                    key={k} type="button"
                    className={`nox-perm ${m[k] ? "on" : ""}`}
                    disabled={m.role !== "staff" || busy || !m.is_active}
                    title={m.role !== "staff" ? "管理者/店長は役職で権限固定（権限の切替の対象外）" : `${label}権限を切り替え`}
                    onClick={() => void toggleFlag(m, k)}
                  >
                    {label}{mark && <sup style={{ fontSize: 9, marginLeft: 1 }}>{mark}</sup>}{/* ★下書き 12/8（食い違い 47）: 注の印（名の字には入れない） */}
                  </button>
                ))}
                {m.role !== "staff" && <span style={{ ...t.sub, fontSize: 10, alignSelf: "center" }}>固定</span>}
              </div>
            </div>
          );
        })}
        <LoadMoreBar {...pageStaff} unit="名" testId="staff" />{/* ★便 M5b M-60: 50 名ずつ */}
        <p style={{ ...t.sub, margin: "8px 0 0" }} data-staff-shift-note={mig0183On() ? "manager" : "open"}>{mig0183On() ? "* シフト＝キャストのシフトの作成・配置・承認まで（スタッフのシフトは店長以上）。OFF のスタッフはメニューに出ず、開いてもホームへ戻ります。" : "* シフト＝シフト画面を開ける権限（OFF のスタッフはメニューに出ず、開いてもホームへ戻ります）。"}</p>{/* ★便 M-9（裁定429）: 0183 手貼り後に注記を「店長と同じ」に */}{/* ★裁定381（GV-B W-10）: can_shift を効かせた（shift/page.tsx・layout.tsx） */}
        {/* ★下書き 12/8（食い違い 326）: 上の注を動きに合わせた（スタッフシフトの配置・確定は関数 staff_shift_can_manage＝店長以上のまま）。 */}
        {/* ★下書き 12/8（食い違い 46）: 「† バック＝…」の注はチップと一緒に外した。★下書き 12/8（食い違い 47）: 締め・解除の注を 1 行 */}
        <p style={{ ...t.sub, margin: "3px 0 0" }} data-staff-close-note="1">締め＝日報の締めと差異の承認／解除＝日報と給与の締めの解除</p>
      </section>

      {/* 編集パネル（Q-1 編集5RPC）。★裁定253 R5（2026-09-14）: インラインの nox-panel をやめ共通 Modal へ（器のみ＝5 RPC・引数・confirm は不変）。
          閉じる＝×・背景タップ・Esc（「閉じる」ボタンは × に集約）。脚＝Danger 左端（在籍を解除）・補助（役職変更）・実行 右端（再雇用）＝244。 */}
      {sel && (
        <Modal onClose={closeEdit} maxWidth={480} scroll dismissible={!(pwOnce && pwOnce.id === sel.id)}>{/* ★12/02 夜便 C-9（13 と同じ形）: 出し直した初期パスワードを出している間は外・Esc で閉じない（× で確かめて閉じる）。body へは出さない＝既に開いている窓の途中で portal に切り替えると中身（写真・Staff0193）が作り直されるため */}
          <div className="nox-formmodal-head">
            <strong>編集: {users[sel.user_id]?.name ?? "—"}</strong>
            <button type="button" className="nox-formmodal-x" aria-label="閉じる" onClick={closeEdit} data-staff-edit-close="1">×</button>
          </div>
          <p style={{ ...t.sub, margin: "-8px 0 12px" }}>{storeName(sel.store_id)} / {labelOf(sel.role)} / {sel.is_active ? "在籍" : "在籍解除"}</p>{/* ★下書き 12/8（食い違い 47）: 一覧の在籍の印と同じ字 */}
          {/* ★X-13-4（便 X-13a）: 名前の横に写真（現在・変更・削除）＝共通部品 PhotoEdit（キャスト詳細 X-13-5 と同じ経路）。デモは表示するが無効（裁定328 ④） */}
          <div style={{ display: "flex", gap: 14, alignItems: "center", flexWrap: "wrap" }}>
            <PhotoEdit name={users[sel.user_id]?.name ?? ""} url={photoUrls.get(sel.user_id)} hasPhoto={!!users[sel.user_id]?.photo_updated_at} busy={phBusy || busy || !orgId} size={56}
              disabled={isDemo} disabledReason="デモ環境では写真を変更できません" note="自動で縮小・JPEG 化されます。スタッフ一覧・シフトに表示されます。"
              onPick={(f) => void pickStaffPhoto(sel.user_id, f)} onRemove={() => void removeStaffPhoto(sel.user_id, users[sel.user_id]?.name ?? "")} />
          </div>
          {/* ★裁定381（GV-B W-10）: 入力は 1 行 1 項目・保存は 1 ボタン（変わった項目だけ送る＝名前 staff_update_profile／メール owner のみ update-email） */}
          {sel.role === "owner" ? (<p data-staff-owner-row="1" style={{ ...t.sub, margin: "12px 0 0", lineHeight: 1.7 }}>{STAFF_OWNER_ROW_NOTE}</p>) : (<>{/* ★起票281（段ア）: 管理者の行＝名前・連絡先・メール・PIN・働き方・異動は扱わない（関数が受けない）＝肩書・役割・個人情報・在籍の解除だけ */}
          <div style={{ display: "grid", gap: 10, marginTop: 12 }} data-staff-edit="1">
            <FieldStack label="名前" htmlFor="staff-edit-name">
              <input id="staff-edit-name" placeholder="名前" value={eName} onChange={(e) => setEName(e.target.value)} style={{ ...t.input, width: "100%" }} />
            </FieldStack>
            {/* ★0172（裁定381・便 P172）: 電話・LINE ID（memberships.tel／line_id）＝空で保存＝消す */}
            <FieldStack label="電話番号" htmlFor="staff-edit-tel">
              <input id="staff-edit-tel" inputMode="tel" placeholder="090-0000-0000" maxLength={30} value={eTel} onChange={(e) => setETel(e.target.value)} style={{ ...t.input, width: "100%" }} data-staff-edit-tel="1" />
            </FieldStack>
            <FieldStack label="LINE ID" htmlFor="staff-edit-line">
              <input id="staff-edit-line" placeholder="@line_id" maxLength={40} value={eLine} onChange={(e) => setELine(e.target.value)} style={{ ...t.input, width: "100%" }} data-staff-edit-line="1" />
            </FieldStack>
            {mig0215On() && !isDemo && sel.role === "staff" && /@o-[0-9a-f]{8}.nox.local$/i.test(users[sel.user_id]?.email ?? "") && (isOwner || sel.store_id === myStoreId) && (/* ★0215（旗の後ろ・相談役 11/25 の便 D1）: メール無しのスタッフの初期パスワードを出し直す（最初のログインで変更を求める・監査） */
              <FieldStack label="パスワード" htmlFor="staff-edit-pw-reissue">
                <div style={{ display: "grid", gap: 6 }} data-staff-pw-reissue={sel.id}>
                  <span style={{ fontSize: 12.5, color: "var(--sub)" }}>メールを登録していない人です。パスワードを忘れたときは、ここで新しい初期パスワードを出せます（本人は最初のログインで変えます）。</span>
                  <button id="staff-edit-pw-reissue" type="button" style={btnGhost} disabled={busy} onClick={() => void reissuePassword(sel.id)}>初期パスワードを出し直す</button>
                  {pwOnce && pwOnce.id === sel.id && <div style={t.bdRow} data-staff-pw-once="1"><span style={t.bdKey}>新しい初期パスワード（この 1 回だけ）</span><span style={{ ...t.bdVal, fontFamily: "ui-monospace, monospace", wordBreak: "break-all" }}>{pwOnce.pw}</span></div>}
                  {pwOnce && pwOnce.id === sel.id && (<>{/* ★SETUPPW 版 1b（相談役 12/9 の足し A-3）: 追加の窓（:866・:870・:872）と同じ字と手立て＝ログインID の行・注意の 1 文・「ID とパスワードをコピー」 */}
                    <div style={t.bdRow} data-staff-pw-once-id="1"><span style={t.bdKey}>ログインID</span><span style={{ ...t.bdVal, wordBreak: "break-all" }}>{users[sel.user_id]?.email ?? ""}</span></div>
                    <p style={{ ...t.alert, margin: 0 }} data-staff-pw-once-alert="1">{onceAlertOf("スタッフ")}</p>
                    <div className="nox-actions"><button type="button" style={btnGhost} onClick={() => void copyPwOnce(users[sel.user_id]?.email ?? "")} data-staff-pw-once-copy="1">{pwOnceCopied ? "コピーしました ✓" : "ID とパスワードをコピー"}</button></div>
                  </>)}
                </div>
              </FieldStack>)}
            {mig0310On() && !isDemo && (sel.role === "manager" || sel.role === "admin") && isOwner && sel.is_active && !isSelf(sel) && /@o-[0-9a-f]{8}.nox.local$/i.test(users[sel.user_id]?.email ?? "") && (/* ★0310（束 SETUPPW 版 3・12/10・食い違い 90／407・裁定597）: メール無しの店長・管理者の初期パスワードを出し直す＝オーナーと管理者だけ（isOwner＝auth_role owner）・自分は不可・旗の後ろ。字と手立てはスタッフの欄（:580〜）と同じ */
              <FieldStack label="パスワード" htmlFor="staff-edit-pw-reissue-mgr">
                <div style={{ display: "grid", gap: 6 }} data-staff-pw-reissue-manager={sel.id}>
                  <span style={{ fontSize: 12.5, color: "var(--sub)" }}>メールを登録していない人です。パスワードを忘れたときは、ここで新しい初期パスワードを出せます（本人は最初のログインで変えます）。</span>
                  <button id="staff-edit-pw-reissue-mgr" type="button" style={btnGhost} disabled={busy} onClick={() => void reissuePassword(sel.id, "manager")}>初期パスワードを出し直す</button>
                  {pwOnce && pwOnce.id === sel.id && (<>
                    <div style={t.bdRow} data-staff-pw-once="1"><span style={t.bdKey}>新しい初期パスワード（この 1 回だけ）</span><span style={{ ...t.bdVal, fontFamily: "ui-monospace, monospace", wordBreak: "break-all" }}>{pwOnce.pw}</span></div>
                    <div style={t.bdRow} data-staff-pw-once-id="1"><span style={t.bdKey}>ログインID</span><span style={{ ...t.bdVal, wordBreak: "break-all" }}>{users[sel.user_id]?.email ?? ""}</span></div>
                    <p style={{ ...t.alert, margin: 0 }} data-staff-pw-once-alert="1">{onceAlertOf("スタッフ")}</p>
                    <div className="nox-actions"><button type="button" style={btnGhost} onClick={() => void copyPwOnce(users[sel.user_id]?.email ?? "")} data-staff-pw-once-copy="1">{pwOnceCopied ? "コピーしました ✓" : "ID とパスワードをコピー"}</button></div>
                  </>)}
                </div>
              </FieldStack>)}
            {/* ★便 ON-3（0176 ★1 401）: LINE 連携（line_links）＝紐付けのリンクを発行（line_bind_token_create 'membership'・7 日・1 回だけ）→ 本人が LINE で開く。デモは出さない */}
            <FieldStack label="LINE 連携" htmlFor="staff-edit-line-bind">
              <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }} data-staff-line-bind={lineLinked.has(sel.id) ? "linked" : "none"}>
                <span style={{ fontSize: 12.5, color: lineLinked.has(sel.id) ? "var(--ok)" : "var(--sub)" }}>{lineLinked.has(sel.id) ? (lineBlocked.has(sel.id) ? "連携済み" : "連携済み（LINE に通知が届きます）") : "未連携"}</span>
                {lineBlocked.has(sel.id) && <span className="nox-stpill" style={{ color: "var(--bad)" }} data-staff-line-blocked="1">LINE ブロック中（通知は止まっています・本人が連携のリンクを開き直すと復帰）</span>}{/* ★食い違い 181（12/8 下書き）: キャストの画面（data-cast-line-blocked）と同じ字 */}
                {!isDemo && <button id="staff-edit-line-bind" type="button" style={btnGhost} disabled={busy} onClick={() => void issueBind(sel)}>{lineLinked.has(sel.id) ? "別の LINE に付け替えるリンク" : "連携のリンクを発行"}</button>}
                {mig0195On() && lineLinked.has(sel.id) && !isDemo && (isOwner || (sel.role === "staff" && sel.store_id === myStoreId)) && <button type="button" style={btnGhost} disabled={busy} data-staff-line-unlink="1" onClick={() => void unlinkLine(sel)}>紐付けを解除</button>}{/* ★0228（#110）・相談役 11/28 16:35 の 0-2: 店長には自店のスタッフの行にだけ出す（ほかの店長・管理者・オーナーの行はオーナーと管理者にだけ）。関数 line_link_remove は変えない */}
              </div>
              {bindUrl && (/* ★2026-11-16 夜（N6）: リンクの横に QR（左に QR・右にリンクとコピー）・閉じたら消える */
                <div style={{ marginTop: 6 }}>
                  <LineBindLink url={bindUrl} copied={bindCopied} buttonStyle={btnGhost} dataAttr="data-staff-line-bind-url"
                    onCopy={() => { void navigator.clipboard?.writeText(bindUrl).then(() => setBindCopied(true)).catch(() => undefined); }} />
                </div>
              )}
            </FieldStack>
            {/* ★M-133（2026-11-10）: キオスクの PIN（LINE 連携の下）＝set_staff_pin／staff_pin_unlock（owner／自店の店長）・店長の行も対象・値は画面と記録に残さない */}
            {sel.is_active && (isOwner || sel.store_id === myStoreId) && (
              <FieldStack label="キオスクの PIN" htmlFor="staff-edit-pin">
                <KioskPinField membershipId={sel.id} name={users[sel.user_id]?.name ?? ""} status={pinStatus[sel.id]} onChanged={() => load()} canSet={isOwner || sel.role === "staff"} />{/* ★0246（決め a）: 店長は自店のスタッフの PIN だけ決められる（ほかの店長・管理者・自分の行はオーナーと管理者だけ）＝関数（set_staff_pin）と同じ幅 */}
              </FieldStack>
            )}
            {isOwner && !isDemo && (
              <FieldStack label="メール（ログインID）" htmlFor="staff-edit-email" note="変更すると新しいメールでログインします">
                <input id="staff-edit-email" type="email" placeholder="メール（ログインID）" value={eEmail} onChange={(e) => setEEmail(e.target.value)} style={{ ...t.input, width: "100%" }} />
              </FieldStack>
            )}
          </div>
          <div className="nox-actions" data-staff-edit-actions="1" style={{ marginTop: 10 }}>{/* ★便 A M-80 ④（教訓133）: 保存は中央 */}
            <button type="button" style={{ ...btnGold, minHeight: 48, minWidth: 180, fontSize: 15 }} disabled={busy} data-staff-save="1" onClick={() => void saveEdit()}>{busy ? "保存中…" : "保存"}</button>
          </div></>)}
          {sel.role !== "owner" && <StaffWorkSection key={`${sel.id}-${eWorkOpen ? "w" : "c"}`} memId={sel.id} contract={contracts[sel.id] ?? null} initialOpen={eWorkOpen} onSaved={() => load()} storeId={sel.store_id} /* ★M-88 */
            canEdit={isOwner || (sel.role === "staff" && sel.store_id === myStoreId)} />}{/* ★便 A M-80 ①②: 働き方＝staff_contract_set／源泉区分／控除（給与 › 勤怠（スタッフ）と同じ保存先・店長は自店の staff だけ） */}
          {isOwner && stores.length > 1 && sel.is_active && sel.role !== "owner" && (
            <div style={{ display: "grid", gap: 8, marginTop: 12 }} data-staff-transfer="1">{/* ★便 A M-80 ④: 配属店（異動先）は select ではなくボタン群（教訓27）・実行は中央 */}
              <span style={t.fieldLabel}>異動先（配属店）</span>
              <SegSelect value={eStore} onChange={setEStore} options={stores.filter((s) => s.id !== sel.store_id).map((s) => [s.id, s.name] as const)} ariaLabel="異動先" wrap />
              <div className="nox-actions"><button style={btnGhost} disabled={busy || !eStore} onClick={async () => {
                // ★86（0309 の画面の側・12/9）: 連携が消える組（前と後の店のログインチャネルが両方あって同じ、でない時）で本人に連携がある時だけ 1 行。移り先（戻る店の古い行）に連携があれば残る＝出さない。
                //   チャネルが読めない時は null＝「消える」側に倒す（DB も片方が無ければ消す）。
                const transferTarget = mems.find((m) => m.user_id === sel.user_id && m.store_id === eStore);
                const { data: transferChs } = await supabase.from("stores").select("id, login_channel_id:line_config->>login_channel_id").in("id", [sel.store_id, eStore]);
                const transferChOf = (id: string) => ((transferChs ?? []) as unknown as { id: string; login_channel_id: string | null }[]).find((x) => x.id === id)?.login_channel_id ?? null;
                const transferLineNote = transferLineNoteOf({ linked: lineLinked.has(sel.id), targetLinked: !!transferTarget && lineLinked.has(transferTarget.id), fromChannel: transferChOf(sel.store_id), toChannel: transferChOf(eStore) });
                if (!confirm(`${users[sel.user_id]?.name ?? ""} を ${storeName(eStore)} へ異動しますか？（出戻りは元の権限設定で復帰します）${transferLineNote ? `\n${transferLineNote}` : ""}`)) return;
                await rpc("異動", "staff_transfer_store", { p_membership_id: sel.id, p_new_store_id: eStore });
                setSel(null);
              }}>異動を実行</button></div>
            </div>
          )}
          {mig0193On() && <Staff0193 sel={sel} isOwner={isOwner} roleRaw={roleRaw} onChanged={() => void load()} />}{/* ★0193: 肩書・役割の変更・個人情報 */}
          <div className="nox-formmodal-foot">
            {/* ★裁定244: Danger 左端（在籍を解除）・補助（役職変更）・実行 右端（再雇用）。★裁定253 R5: 閉じるは × へ集約・脚は .nox-formmodal-foot（中央） */}
            {sel.is_active && !isSelf(sel) && (isOwner || sel.role === "staff") && ( /* ★0226（#113・裁定511-4）: 店長は自店のスタッフだけ（ほかの店長はオーナーと管理者だけ）＝関数と同じ幅 */
              // ★裁定146（裁定120 適用）: 在籍解除＝取り消し困難な操作＝Danger 系トークン（--bad 系は警告面用・値は同系）
              <button style={{ ...btnGhost, color: "var(--danger)", border: "1px solid var(--danger-bd)" }} disabled={busy} onClick={async () => {
                if (!confirm(STAFF_RETIRE_CONFIRM(users[sel.user_id]?.name ?? ""))) return; // ★食い違い 112（束 L）: 「即時に失効」をやめ、兼務の人のことを書く
                const ok = await rpc("在籍を解除", "staff_deactivate", { p_membership_id: sel.id });
                if (ok) await retireAuth(sel.id, "ban"); // ★0190（裁定436 ①c）
                setSel(null);
              }}>在籍を解除</button>
            )}
            {isOwner && sel.is_active && !isSelf(sel) && rules0175On() && (/* ★追補 3 R-8（裁定425 候補・0175 v2 ★28）: 役割の候補＝呼び手の本来の役割 × 相手の今の役割（オーナー＝管理者の任命・解除も・管理者＝店長↔スタッフだけ）＝RPC set_membership_role。フラグ false＝下の従来ボタン */
              <span data-role-change="0175" style={{ display: "inline-flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
                {roleChangeTargetsOf(roleRaw, sel.role).map((to) => (
                  <button key={to} style={btnGhost} disabled={busy} data-role-to={to} onClick={async () => {
                    if (!confirm(`${users[sel.user_id]?.name ?? ""} を ${roleChangeTextOf(sel.role, to)}しますか？${to === "admin" ? "\n管理者はオーナーと同じ権限です。契約と請求・解約・譲渡・管理者の任命はできません。" /* ★食い違い 507（相談役 12/15）: 「管理者と同じ」は「オーナーと同じ」の書き違い＝短く 1 行に */ : ""}`)) return;
                    await rpc("役職を変更", "set_membership_role", { p_membership_id: sel.id, p_new_role: to }, (m) => errJa(roleRpcErrJaOf(m))); // ★下書き 12/8（食い違い 282）: no change・self・bad target を和文に
                    setSel(null);
                  }}>{roleChangeTextOf(sel.role, to)}</button>
                ))}
                {ownerOnlyNoteOf(roleRaw) && <span style={{ ...t.sub, fontSize: 11 }} data-owner-only-note="1">管理者の任命・解除は{ownerOnlyNoteOf(roleRaw)}</span>}
              </span>
            )}
            {roleRaw === "owner" && sel.is_active && !isSelf(sel) && rules0175On() && transferTargetOkOf(sel.role, mig0193On()) && (/* ★門 17（夜便 3 決め 3・319【重大】）: 旗 0193 が true でも出す＝相手は管理者だけ（前は !mig0193On() で本番に道が無かった） *//* ★0193: 管理者は複数置ける＝譲渡は出さない（任命は Staff0193 の「管理者にする」） *//* ★便 M2 A 15-③: オーナーの譲渡＝オーナー本人だけ・相手は有効な管理者／店長（owner_transfer と同じ条件） */
              <button style={btnGhost} disabled={busy} data-owner-transfer={sel.id} onClick={() => { setTransferTo(sel); setSel(null); }}>オーナーを譲渡</button>
            )}
            {isOwner && sel.is_active && !isSelf(sel) && !rules0175On() && (
              <button style={btnGhost} disabled={busy} onClick={async () => {
                const to = sel.role === "staff" ? "manager" : "staff";
                if (!confirm(`${users[sel.user_id]?.name ?? ""} を ${labelOf(to)} に${to === "manager" ? "昇格" : "降格"}しますか？`)) return;
                await rpc("役職を変更", "staff_change_role", { p_membership_id: sel.id, p_new_role: to });
                setSel(null);
              }}>{sel.role === "staff" ? "店長に昇格" : "スタッフに降格"}</button>
            )}
            {!sel.is_active && (isOwner || sel.role === "staff") && ( /* ★0226（#113）: 再雇用も同じ幅 */
              <button style={btnGold} disabled={busy} onClick={async () => {
                const ok = await rpc("再雇用", "staff_reactivate", { p_membership_id: sel.id });
                if (ok) await retireAuth(sel.id, "unban"); // ★0190（裁定436 ①c）: 再雇用＝ban を解く
                setSel(null);
              }}>再雇用（復帰）</button>
            )}
            {mig0190On() && unbanRedoShownOf({ isActive: sel.is_active, isSelf: isSelf(sel), isOwner, role: sel.role }) && ( /* ★食い違い 111（2026-12-01）: 再雇用でログインの止めを外せなかった人の、やり直す道（route の unban＝在籍中の人だけ通る・同じ呼び出しを何度しても同じ） */
              <button style={btnGhost} disabled={busy} data-staff-unban-redo={sel.id} onClick={async () => {
                if (!confirm(UNBAN_REDO_CONFIRM(users[sel.user_id]?.name ?? ""))) return;
                setBusy(true); setMsg(null);
                const ok = await retireAuth(sel.id, "unban");
                setBusy(false);
                if (ok) setMsg(UNBAN_REDO_DONE);
              }}>ログインの止めを外し直す</button>
            )}
            {mig0190On() && banRedoShownOf({ isActive: sel.is_active, isSelf: isSelf(sel), isOwner, role: sel.role }) && ( /* ★食い違い 26（束 L・12/3）: 在籍を解除した人の「ログインの止めをやり直す」＝route の ban をもう一度（セッションも消す） */
              <button style={btnGhost} disabled={busy} data-staff-ban-redo={sel.id} onClick={async () => {
                if (!confirm(BAN_REDO_CONFIRM(users[sel.user_id]?.name ?? ""))) return;
                setBusy(true); setMsg(null);
                const ok = await retireAuth(sel.id, "ban");
                setBusy(false);
                if (ok) setMsg((m) => `${BAN_REDO_DONE}${m ?? ""}`);
              }}>ログインの止めをやり直す</button>
            )}
          </div>
        </Modal>
      )}

      {transferTo && (/* ★便 M2 A 15-③: 譲渡の確認（DB 変更なし＝owner_transfer を呼ぶだけ・1 回で移る） */
        <Modal onClose={() => !busy && setTransferTo(null)} maxWidth={420}>
          <div data-owner-transfer-confirm={transferTo.id}>
            {/* ★門 17（夜便 3 決め 3・319）: 字とヘルプの決まり＝見出し・相手を選ぶ欄・戻せない事の 1 行（濃く太く）・ボタン。説明の文は置かない（請求先は［？］） */}
            <h3 style={{ margin: "0 0 10px" }}>{OWNER_TRANSFER_TEXT.title}<HelpQ spot="staff.owner_transfer_billing" onlyIfReady>{OWNER_TRANSFER_TEXT.billingQ}</HelpQ></h3>
            <label style={{ display: "block", fontSize: 13, margin: "0 0 10px" }}>{OWNER_TRANSFER_TEXT.pick}
              <select value={transferTo.id} disabled={busy} aria-label={OWNER_TRANSFER_TEXT.pick} data-owner-transfer-pick="1" style={{ display: "block", width: "100%", marginTop: 4 }}
                onChange={(e) => { const m = mems.find((x) => x.id === e.target.value); if (m) setTransferTo(m); }}>
                {mems.filter((m) => m.is_active && !isSelf(m) && transferTargetOkOf(m.role, mig0193On())).map((m) => (
                  <option key={m.id} value={m.id}>{users[m.user_id]?.name ?? "—"}（{roleLabelOf(m.role)}）</option>
                ))}
              </select>
            </label>
            <p style={{ margin: "0 0 14px", fontSize: 14, fontWeight: 800, color: "var(--ink)" }} data-owner-transfer-warn="1">{OWNER_TRANSFER_TEXT.warn}<br />{OWNER_TRANSFER_TEXT.warn2}</p>
            <div className="nox-actions">
              <button style={btnGhost} disabled={busy} onClick={() => setTransferTo(null)}>やめる</button>
              <button style={btnGold} disabled={busy} data-owner-transfer-go="1" onClick={async () => {
                const ok = await rpc("オーナーを譲渡", "owner_transfer", { p_membership_id: transferTo.id });
                setTransferTo(null);
                if (ok) window.location.reload(); // 自分の役割が管理者に変わる＝画面の権限を読み直す
              }}>{OWNER_TRANSFER_TEXT.go}</button>
            </div>
          </div>
        </Modal>
      )}

      {/* ★便 ON-3（0176 ★4）: 連絡先の変更（未確認）＝0 件なら出ない */}
      <ContactChangesPanel canConfirm={isOwner || myStoreId !== ""} />
      {/* ★便 ON-3（0176 ★2 I-1）: 招待中（未受諾・期限内）＝受諾で users／memberships ができて一覧に移る */}
      {invites.length > 0 && (
        <section className="nox-panel" data-staff-invites={invites.length} style={{ marginBottom: 12 }}>
          <h3>招待中（{invites.length}）</h3>
          <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 8, fontSize: 12.5 }}>
            {invites.map((i) => <li key={i.id} data-staff-invite={i.id} style={{ display: "grid", gap: 6 }}><span><b>{i.name}</b>（{labelOf(i.role)}・{storeName(i.store_id)}）<span style={{ color: "var(--sub)" }}> {i.email}・{INVITE_STATE_LABEL[inviteStateOf(i, Date.now())]}・{inviteExpiryTextOf(i.expires_at)}</span></span>
              {mig0211On() && !isDemo && (/* ★0211（相談役 11/25 の便 D1）: 出し直す（前のリンクは無効・期限は今から 14 日）・メールで送り直す・取り消す */
                <span style={{ display: "flex", gap: 6, flexWrap: "wrap" }} data-staff-invite-acts={i.id}>
                  <button type="button" style={btnGhost} disabled={busy} onClick={() => void reissueInvite(i, "link")} data-staff-invite-reissue={i.id}>リンクを出し直す</button>
                  <button type="button" style={btnGhost} disabled={busy} onClick={() => void reissueInvite(i, "mail")} data-staff-invite-remail={i.id}>メールを送り直す</button>
                  <button type="button" style={{ ...btnGhost, color: "var(--bad)" }} disabled={busy} onClick={() => void revokeInvite(i)} data-staff-invite-revoke={i.id}>取り消す</button>
                </span>)}
            </li>)}
          </ul>
          <p style={{ ...t.sub, margin: "6px 0 0" }}>{mig0211On() ? `リンクは発行時に 1 回だけ表示されます。見つからないときは「リンクを出し直す」（前のリンクは使えなくなります）。${INVITE_REISSUE_NOTE}` : "リンクは発行時に 1 回だけ表示されます。期限切れは再登録（同じメールで再発行）してください。"}</p>
        </section>
      )}
      {/* 追加モーダル（Q-2・POST /api/staff/create） */}
      {addOpen && (
        <Modal onClose={() => !busy && !aResult && !aInvite && setAddOpen(false)} dismissible={!aInvite && !aResult?.initial_password} portal>{/* ★12/02 夜便 C-9（13 と同じ形）: 招待リンク・初期パスワードを出している間は外・Esc で閉じない／body へ出す */}
            {aInvite ? (/* ★便 ON-3（0176 ★2 I-1）: 招待リンク（1 回だけ表示・14 日） */
              <>
                <h2 style={secTitle}>{aInvite.reissued ? "招待リンクを出し直しました" : "招待リンクを発行しました"}</h2>
                {(() => { const ml = inviteMailResultLineOf(aInvite.mail, { name: aInvite.name ?? "", email: aInvite.email }); return ml ? <Message kind={ml.kind} style={{ margin: "0 0 10px" }}>{ml.text}</Message> : null; })()}{/* ★0211: メールの結果（送れなくてもリンクで動く） */}
                {aInvite.reissued && aInvite.leftToday != null && <p style={{ ...t.sub, margin: "0 0 8px" }} data-staff-invite-left={aInvite.leftToday}>前のリンクは使えなくなりました。今日はあと {aInvite.leftToday} 回出し直せます。</p>}
                {/* ★起票157（相談役 11/24 夜 N2）: リンクと「コピー」を大きく・「このリンクを本人に送ってください」 */}
                <p style={{ fontSize: 16, fontWeight: 800, margin: "0 0 10px" }} data-staff-invite-send-note="1">このリンクを本人に送ってください</p>
                <div style={{ display: "grid", gap: 10, marginBottom: 10 }} data-staff-invite-result="1">
                  <div style={{ fontSize: 15, lineHeight: 1.6, wordBreak: "break-all", padding: "12px 14px", borderRadius: 10, border: "1px solid var(--line)", background: "var(--surface)", fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace" }} data-staff-invite-url="1">{aInvite.url}</div>
                  <button type="button" data-staff-invite-copy="1" style={{ ...t.btnGold, width: "100%", minHeight: 52, fontSize: 17 }} onClick={() => { void navigator.clipboard?.writeText(aInvite.url).then(() => setCopied(true)).catch(() => undefined); }}>{copied ? "コピーしました ✓" : "コピー"}</button>
                  <div style={t.bdRow}><span style={t.bdKey}>宛先</span><span style={{ ...t.bdVal, wordBreak: "break-all" }}>{aInvite.email}</span></div>
                  {aInvite.expires_at && <div style={t.bdRow}><span style={t.bdKey}>有効期限</span><span style={t.bdVal}>{inviteExpiryTextOf(aInvite.expires_at)}</span></div>}
                </div>
                <p style={{ ...t.sub, lineHeight: 1.7, marginBottom: 10 }}>本人がリンクを開いてパスワードを決めるとログインできます。このリンクは再表示できません（LINE やメールに貼ってから閉じてください）。</p>
                <div className="nox-actions" style={{ display: "flex", gap: 8 }}>
                  <button style={btnGhost} onClick={closeAdd} data-staff-invite-close="1">閉じる</button>
                </div>
              </>
            ) : !aResult ? (
              <>
                <div className="nox-formmodal-head" data-staff-register-head="1">{/* ★便 A M-81: 題名と × は sticky（スマホ幅で最上部まで届く） */}
                  <strong>スタッフ登録</strong>{/* ★裁定381 */}
                  <button type="button" className="nox-formmodal-x" aria-label="閉じる" onClick={() => !busy && setAddOpen(false)}>×</button>
                </div>
                <div style={{ display: "grid", gap: 10 }}>
                  <label style={{ display: "grid", gap: 4 }}>
                    <span style={t.fieldLabel}>名前（必須）</span>
                    <input value={aName} onChange={(e) => setAName(e.target.value)} style={t.input} placeholder="例: 山田 太郎" />
                  </label>
                  {/* ★便 ON-3（0176 ★2 I-1）: ログインの方法＝招待リンク（本人がパスワードを決める・メール必須・Auth は受諾まで作らない）／初期パスワード（即時）
                      ★起票157（相談役 11/24 夜 N2）: 縦に 2 枚のカード（上＝おすすめで既定）・名前の次に置き、メールの欄はその下（招待は必須・初期パスワードは任意） */}
                  <div role="radiogroup" aria-label="ログインの方法" style={{ display: "grid", gap: 8 }} data-staff-login-method={aMethod}>
                    <span style={t.fieldLabel}>ログインの方法</span>
                    {LOGIN_METHOD_OPTIONS.map(([v, label]) => {
                      const on = aMethod === v;
                      return (
                        <button key={v} type="button" role="radio" aria-checked={on} data-staff-login-card={v} onClick={() => setAMethod(v)}
                          style={{ textAlign: "left", display: "grid", gap: 4, padding: "12px 14px", borderRadius: 12, cursor: "pointer", border: on ? "2px solid var(--gold)" : "1px solid var(--line)", background: "var(--surface)", color: "var(--ink)" }}>
                          <span style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 15, fontWeight: 800 }}>
                            <span aria-hidden="true" style={{ width: 16, height: 16, borderRadius: 8, border: on ? "5px solid var(--gold)" : "2px solid var(--sub)", boxSizing: "border-box", flex: "0 0 auto" }} />{label}
                          </span>
                          <span style={{ ...t.sub, fontSize: 12.5, lineHeight: 1.6 }}>{LOGIN_METHOD_NOTE[v]}</span>
                        </button>
                      );
                    })}
                  </div>
                  <label style={{ display: "grid", gap: 4 }}>
                    <span style={t.fieldLabel} data-staff-email-label={aMethod}>{loginEmailLabelOf(aMethod)}</span>
                    <input value={aEmail} onChange={(e) => setAEmail(e.target.value)} style={t.input} required={aMethod === "invite"}
                      placeholder={aMethod === "invite" ? "リンクの宛先（本人のメール）" : "入れたときだけログインIDに使います（空なら自動で作ります）"} type="email" />
                  </label>
                  {/* ★裁定381（GV-B W-10）→★0172（便 P172）: 電話・LINE ID は staff_create の p_tel／p_line_id で保存。契約区分は staff_contracts（器のみ＝書込 RPC は次便）＝注記 */}
                  {/* ★決め 4（#27・Agoora 2026-11-28）: 招待リンクのときは電話・LINE ID の欄を出さない（招待の表に個人情報を持たない＝本人が受け取った後にスタッフの編集で入れる） */}
                  {aMethod === "password" && (
                    <label style={{ display: "grid", gap: 4 }}>
                      <span style={t.fieldLabel}>電話番号（任意）</span>
                      <input value={aTel} onChange={(e) => setATel(e.target.value)} style={t.input} inputMode="tel" placeholder="090-0000-0000" maxLength={30} data-staff-tel="1" />
                    </label>
                  )}
                  {aMethod === "password" && (
                    <label style={{ display: "grid", gap: 4 }}>
                      <span style={t.fieldLabel}>LINE ID（任意）</span>
                      <input value={aLine} onChange={(e) => setALine(e.target.value)} style={t.input} placeholder="@line_id" maxLength={40} data-staff-line="1" />
                    </label>
                  )}
                  <label style={{ display: "grid", gap: 4 }}>
                    <span style={t.fieldLabel}>配属店</span>
                    {isOwner ? (
                      <select value={aStore} onChange={(e) => setAStore(e.target.value)} style={t.input}>
                        {stores.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                      </select>
                    ) : (
                      <span style={{ ...t.input, display: "block", color: "var(--sub)" }}>{storeName(myStoreId)}（自店）</span>
                    )}
                  </label>
                  <label style={{ display: "grid", gap: 4 }}>
                    <span style={t.fieldLabel}>役職</span>
                    {isOwner ? (
                      /* ★裁定40: 権限付与は**ボタン化＋確認ダイアログ必須**。
                         ボタンは1タップで入るぶん取り違えが起きやすいので、店長を選ぶときだけ確認を挟む
                         （スタッフへ戻すときは確認しない＝権限が上がる方向にだけガードを置く）。
                         ★既存の役職変更（staff_change_role）は元からボタン＋confirm で、ここはその流儀に揃えた。
                         送る値（staff / manager）も submitAdd の引数も1文字も変えていない。 */
                      <SegSelect
                        value={aRole} onChange={(v) => setARole(v as "staff" | "manager")}
                        options={[["staff", "スタッフ（staff）"], ["manager", "店長（manager）"]] as const}
                        ariaLabel="役職"
                        confirm={(nv, nl) => nv === "manager"
                          ? `${aName.trim() || "この方"} を ${nl} として追加しますか？（店長は売上・給与・設定を操作できます）`
                          : undefined}
                      />
                    ) : (
                      <span style={{ ...t.input, display: "block", color: "var(--sub)" }}>スタッフ（staff）</span>
                    )}
                  </label>
                  {/* ★便 M5 M-35（2026-10-30）: 初期設定 STEP 6 と同じ 2 項目（招待リンクでは membership が受諾まで無いので初期パスワードのときだけ） */}
                  {aMethod === "password" && (isOwner ? aRole : "staff") === "staff" && (
                    <label style={{ display: "grid", gap: 4 }} data-staff-add-shift={aShiftOk ? "1" : "0"}>
                      <span style={t.fieldLabel}>シフトを組める</span>
                      <SegSelect value={aShiftOk ? "on" : "off"} onChange={(v) => setAShiftOk(v === "on")} options={[["off", "OFF"], ["on", "ON（店長と同じシフトの操作ができます）"]] as const} ariaLabel="シフトを組める" />
                    </label>
                  )}
                  {aMethod === "password" && (
                    <label style={{ display: "grid", gap: 4 }}>
                      <span style={t.fieldLabel}>PIN（4〜6 桁・任意）</span>
                      <input value={aPin} onChange={(e) => setAPin(e.target.value.replace(/\D/g, "").slice(0, 6))} inputMode="numeric" pattern="[0-9]*" autoComplete="off" placeholder="店の端末で本人を選んだ後に入れる番号（空なら後で）" maxLength={6} style={t.input} data-staff-add-pin="1" />
                    </label>
                  )}
                  <div data-staff-add-work="1" style={{ display: "grid", gap: 6 }}>{/* ★便 M3 M-20／M-21: 働き方（任意＝額が空なら契約は後で） */}
                    <span style={t.fieldLabel}>働き方（任意・あとでスタッフの編集か 給与 › スタッフ からも）</span>
                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "flex-end" }}>
                      {/* ★食い違い 102（2026-12-01）: 給与の形は雇用形態で絞る（staff_contract_set の 'bad pay_kind for contract' と同じ線＝委託＝日給・月額固定・時給（問い 102-1 の起草＝0268）／雇用＝時給・月給）。雇用形態を変えたら合わない形は候補の先頭へ */}
                      <label style={t.fieldLabel}>雇用形態<br /><SegSelect value={aWork.contract_kind} onChange={(v) => setAWork({ ...aWork, contract_kind: v, pay_kind: payKindForContractOf(v, aWork.pay_kind) })} options={CONTRACT_KIND_OPTS} ariaLabel="雇用形態" /></label>
                      <label style={t.fieldLabel}>給与の形<br /><SegSelect value={aWork.pay_kind} onChange={(v) => setAWork({ ...aWork, pay_kind: v })} options={payKindOptsOf(aWork.contract_kind)} ariaLabel="給与の形" /></label>
                      <label style={t.fieldLabel}>額<br /><MoneyInput value={aWork.amount} onChange={(d) => setAWork({ ...aWork, amount: d })} placeholder="例: 1,500" width={140} ariaLabel="働き方の額" /></label>
                    </div>
                    <span style={{ ...t.sub, lineHeight: 1.6 }}>源泉区分は雇用形態から既定で入ります（業務委託＝対象外・社員／アルバイト＝給与）。</span>
                  </div>
                  {aMethod === "invite"
                    ? <p style={{ ...t.sub, margin: 0, lineHeight: 1.6 }} data-staff-invite-note="1">{INVITE_ADD_NOTE}</p>
                    : <p style={{ ...t.sub, margin: 0, lineHeight: 1.6 }}>電話番号・LINE ID は登録時に保存されます。</p>}
                  <div className="nox-inset" data-staff-after="1" style={{ padding: "12px 14px" }}>{/* ★便 X13-H H-12 ①: キャストと同じ形の案内 */}
                    <p style={{ fontSize: 12, fontWeight: 800, color: "var(--champ)", margin: "0 0 8px" }}>登録した後に設定する項目</p>
                    <ol style={{ margin: 0, paddingLeft: 18, fontSize: 11.5, color: "var(--sub)", lineHeight: 1.9 }}>
                      <li><b style={{ color: "var(--v2-text)" }}>写真</b>：一覧でそのスタッフを選び「写真」から設定します（任意）。</li>
                      <li><b style={{ color: "var(--v2-text)" }}>権限</b>：一覧の行の権限チップで、できる操作を選びます。</li>
                      <li><b style={{ color: "var(--v2-text)" }}>ログイン</b>：登録したメールアドレスでログインします（初期パスワードは登録直後に 1 回だけ表示）。</li>
                      <li><b style={{ color: "var(--v2-text)" }}>契約</b>：スタッフの編集か 給与 › スタッフ で変更。</li>{/* ★便 A M-80 ③ */}
                    </ol>
                  </div>
                  {aErr && <Message kind="error" style={{ margin: 0 }}>{aErr}</Message>}
                  <div className="nox-formmodal-foot" data-staff-register-foot="1" style={{ flexDirection: "column", alignItems: "stretch" }}>{/* ★便 A M-81: 登録する／キャンセルは sticky で常に見える */}
                    <button type="button" style={t.btnPrimary56} disabled={busy} data-staff-register="1" onClick={() => void submitAdd()}>{busy ? "登録中…" : aMethod === "invite" ? "登録して招待リンクを発行" : "登録する"}</button>
                    <div style={{ ...t.btnRow48, marginTop: 0 }}>
                      <button type="button" style={t.btnSecondary48} disabled={busy} onClick={() => setAddOpen(false)}>キャンセル</button>
                    </div>
                  </div>
                </div>
              </>
            ) : aResult.initial_password ? (
              <>
                <h2 style={secTitle}>スタッフを登録しました</h2>
                <div style={{ display: "grid", gap: 6, marginBottom: 10 }}>
                  <div style={t.bdRow}><span style={t.bdKey}>ログインID</span><span style={{ ...t.bdVal, wordBreak: "break-all" }}>{aResult.login_email}</span></div>
                  <div style={t.bdRow}><span style={t.bdKey}>初期パスワード</span><span style={{ ...t.bdVal, color: "var(--champ)", letterSpacing: 1 }}>{aResult.initial_password}</span></div>
                  {pinMarkLine}{/* ★便 M5 M-35 */}
                </div>
                <p style={{ ...t.alert, marginBottom: 10 }}>このパスワードは再表示できません。スタッフに安全に渡してください。</p>
                <div className="nox-actions" style={{ display: "flex", gap: 8 }}>
                  <button style={btnGhost} onClick={() => void copyPassword()}>{copied ? "コピーしました ✓" : "ID とパスワードをコピー"}</button>
                  <button style={btnGold} onClick={closeAdd} data-staff-pw-close="1">閉じる</button>
                </div>
              </>
            ) : (
              <>
                <h2 style={secTitle}>既存スタッフを再配属しました</h2>
                <p style={{ fontSize: 12.5, color: "var(--sub)", margin: "0 0 10px" }}>
                  {aResult.login_email} は登録済みのため、既存のログイン情報のまま配属を追加しました（パスワードの再発行はありません）。
                </p>
                <div style={{ display: "grid", gap: 6, marginBottom: 10 }}>{pinMarkLine}</div>{/* ★便 M5 M-35 */}
                <div className="nox-actions" style={{ display: "flex" }}>
                  <button style={btnGold} onClick={() => setAddOpen(false)}>閉じる</button>
                </div>
              </>
            )}
        </Modal>
      )}
    </div>
  );
}
