"use client";

// キオスク端末（打刻・レジ）の発行／無効化（owner 専用・mig0043）。
//
// ★M-11a（2026-08-27）: モック nox-staff-system-settings の2カラム構成へ追随
//   （左=登録端末の表／右=発行カード＋最近の操作。narrow は .nox-2col が1カラムへ落とす）。
//   ★fetch 先・POST body・RPC・引数・エラー文言・発行モーダルは DP1 P1 から逐語で不変＝表示と配置のみ。
//   ★モックの「最終アクセス」列は kiosk_devices に列が無いため出さない（教訓25・M-11b①へ起票済み）。
//   ★「最近の操作」の写像: audit after_json（= kiosk_devices 行）から purpose を読んで
//     「打刻端末を発行」「レジ端末を発行」「端末を無効化」へ日本語化。
//     ★「端末を有効化」の action は live に存在しない（kiosk_provision / kiosk_deactivate の2種のみ）＝出さない。
//     ★0190（2026-10-30）: kiosk_reactivate／kiosk_delete／kiosk_device_unbind／kiosk_device_bind が増えた＝「端末を有効化」「端末を削除」「端末の固定を解除」「端末を固定」。
//
// ★0190（裁定436 ①b／便 K ⑦ M-29 ⑤）: 列「端末の固定」（固定済＋「固定を解除」＝kiosk_device_unbind を owner セッションで直接／未固定）・
//   無効化した端末の操作＝「再発行して有効化」（route action reactivate＝reissue と同じ 1 回だけのモーダル）／「削除」（route action delete・Danger）・上限＝kioskDeviceLimit()（★0271 で店ごと 5 台）。
//   フラグ false の間は従来どおり（列なし・注記のまま・上限 1 台の文言）。
//
// 発行/無効化は POST /api/kiosk/provision、一覧は GET 同 route
// （kiosk_devices は deny-all＝owner でも直 SELECT 不可のため route が唯一の管理用読み口）。
// 初期パスワードは cast 招待と同じ「一度だけ表示」モーダル。真の防御は RPC（owner 限定・1店1台・bad target）。
import { useCallback, useEffect, useState } from "react";
import SegSelect from "@/components/ui/seg-select";
import { createClient } from "@/lib/supabase/client";
import * as t from "@/lib/nox/ui/theme";
import Modal from "@/components/ui/modal";

import { Message } from "@/components/ui/toast"; // ★裁定281（便 U）: メッセージ表示の共通部品
import { useIsDemo } from "@/lib/nox/demo/context"; // ★便 M3 M-28 ③
import { kioskErrJa, kioskDeviceLimit, kioskUrlOf, kioskCopyTextOf, KIOSK_BAN_FAIL_TEXT, KIOSK_REACTIVATE_KEPT_OFF, KIOSK_AUTH_DELETE_FAIL_TEXT, KIOSK_BAN_REDO_LABEL } from "@/lib/nox/kiosk/device-errors"; // ★便 M3 M-29 ③: 英語の生文を日本語に // ★0190: 上限は kioskDeviceLimit()（3 台 → ★0271 で 5 台）
import OnOffSeg from "@/components/ui/on-off"; // ★下書き 12/8（食い違い 34）: この端末で使う機能の 5 つのスイッチ
import { rpcErrJa } from "@/lib/nox/ui/rpc-err"; // ★下書き 12/8（食い違い 34）
import { KIOSK_FEATURES_ALL, KIOSK_FEATURE_LABEL, kioskFeaturesPatchOf, kioskFeaturesStateOf, KIOSK_FEATURES_SAVED_MSG, type KioskFeature } from "@/lib/nox/rules-0175/kiosk"; // ★下書き 12/8（食い違い 34）
import { mig0190On, mig0192On } from "@/lib/nox/rules-0175/flag"; // ★便 M5 M-47（裁定435 追補）: 0192 で用途の廃止 // ★0190（裁定436 ①b／M-29 ⑤）: 端末の固定の列・再発行して有効化・削除
type Store = { id: string; name: string };
// ★0190: bound＝device_fp の有無（route が boolean に写す・fp そのものは来ない）・bound_at／bound_ua＝初回ログインで束縛した日時と UA
type Device = { id: string; store_id: string; label: string | null; purpose: string; is_active: boolean; created_at: string; last_seen_at: string | null; bound: boolean; bound_at: string | null; bound_ua: string | null };
type ProvisionResult = { device_id: string; login_email: string; initial_password: string; reissued?: boolean; reactivated?: boolean; operator_closed?: boolean /* ★#121（121-2）: false＝操作担当の解除を終える所だけ失敗（新しいパスワードは出ている） */ };
const PURPOSE_LABEL: Record<string, string> = { punch: "打刻", register: "レジ" };
const ROLE_LABEL: Record<string, string> = { owner: "管理者", manager: "店長", staff: "スタッフ" };

const card: React.CSSProperties = t.card;
const h3: React.CSSProperties = { fontSize: 14, fontWeight: 800, color: "var(--champ)", marginTop: 0, marginBottom: 2 };
const sub: React.CSSProperties = { fontSize: 14, color: "var(--sub)", margin: "0 0 10px" };
const btn: React.CSSProperties = { ...t.btnGhost, ...t.btnSm };
const btnOn: React.CSSProperties = { ...t.btnGold, ...t.btnSm };
const inp: React.CSSProperties = { ...t.input, width: "auto", padding: "8px 10px", fontSize: 14 };

/** 相対時刻（N分前／N時間前／N日前／それ以前は M/D） */
function relTime(iso: string): string {
  const ms = Date.now() - new Date(iso).getTime();
  const min = Math.floor(ms / 60000);
  if (min < 1) return "たった今";
  if (min < 60) return `${min}分前`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h}時間前`;
  const d = Math.floor(h / 24);
  if (d < 7) return `${d}日前`;
  const dt = new Date(iso);
  return `${dt.getMonth() + 1}/${dt.getDate()}`;
}

export default function KioskDevicePanel({ stores }: { stores: Store[] }) {
  const supabase = createClient();
  const [devices, setDevices] = useState<Device[]>([]);
  const [storeId, setStoreId] = useState(stores[0]?.id ?? "");
  const [label, setLabel] = useState("");
  const [purpose, setPurpose] = useState<"punch" | "register">("punch");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [issued, setIssued] = useState<(ProvisionResult & { purpose: "punch" | "register" }) | null>(null);
  const [copied, setCopied] = useState(false);
  // E8-5 staff#4: 端末設定の監査履歴（audit_logs は既に記録済み＝画面側の読取追加のみ・直近10件）
  // ★M-11a: after_json（kiosk_devices 行）から purpose を読んで写像に使う。actor はロール名で出す。
  const isDemo = useIsDemo(); // ★便 M3 M-28 ③
  const [kioskAudit, setKioskAudit] = useState<{ id: string; action: string; target: string; at: string; after_json: Record<string, unknown> | null; actor_user_id: string | null }[]>([]);
  const [roleByUser, setRoleByUser] = useState<Record<string, string>>({});

  useEffect(() => {
    let alive = true;
    void supabase.from("audit_logs").select("id, action, target, at, after_json, actor_user_id")
      .in("action", ["kiosk_provision", "kiosk_deactivate", "kiosk_reactivate", "kiosk_delete", "kiosk_device_unbind", "kiosk_device_bind", "kiosk_reissue_revoke"]) // ★0190: 有効化・削除・固定の解除・固定（端末自身が bind＝audit_log_write_service）
      .order("at", { ascending: false }).limit(10)
      .then(({ data }) => { if (alive) setKioskAudit((data ?? []) as typeof kioskAudit); });
    // actor → ロール名（memberships はこの owner の可視範囲・active のみ採用）
    void supabase.from("memberships").select("user_id, role, is_active")
      .then(({ data }) => {
        if (!alive) return;
        const m: Record<string, string> = {};
        for (const r of (data ?? []) as { user_id: string; role: string; is_active: boolean }[]) {
          if (r.is_active && !m[r.user_id]) m[r.user_id] = r.role;
        }
        setRoleByUser(m);
      });
    return () => { alive = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const storeName = (id: string) => stores.find((s) => s.id === id)?.name ?? id;

  const reload = useCallback(async () => {
    try {
      const res = await fetch("/api/kiosk/provision");
      if (!res.ok) return;
      const j = (await res.json()) as { devices: Device[] };
      setDevices(j.devices ?? []);
    } catch {
      /* 一覧は補助表示＝失敗しても操作系は生きる */
    }
  }, []);

  useEffect(() => { void reload(); }, [reload]);

  async function provision() {
    if (!storeId || busy) return;
    setBusy(true); setMsg("");
    try {
      const res = await fetch("/api/kiosk/provision", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "provision", storeId, label: label || null, purpose, idemKey: crypto.randomUUID() }),
      });
      const j = await res.json();
      if (!res.ok) { setMsg(kioskErrJa(res.status, j.error, PURPOSE_LABEL[purpose] ?? purpose)); return; } // ★便 M3 M-29 ③
      setIssued({ ...(j as ProvisionResult), purpose }); setCopied(false); setLabel("");
      setMsg("端末を発行しました。パスワードは、発行の直後の窓にだけ表示されます。閉じた後は表示できません"); // ★12/02 相談役 13: 発行にも緑の 1 行（再発行・有効化とそろえる）
      await reload();
    } catch (e) {
      setMsg(`通信エラー: ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  }

  const [banRetry, setBanRetry] = useState<Device | null>(null); // ★食い違い 124（束 L）: 無効化は通ったがログインを止められなかった端末（やり直しのボタン）
  async function deactivate(d: Device, redo = false) {
    if (busy) return;
    if (!redo && !confirm(`${storeName(d.store_id)} の店の端末${mig0192On() ? "" : `（${PURPOSE_LABEL[d.purpose] ?? d.purpose}）`}を無効化しますか？（この端末では利用できなくなります）`)) return;
    setBusy(true); setMsg("");
    try {
      const res = await fetch("/api/kiosk/provision", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "deactivate", deviceId: d.id }),
      });
      const j = await res.json();
      if (!res.ok) { setMsg(kioskErrJa(res.status, j.error, PURPOSE_LABEL[d.purpose] ?? d.purpose)); return; } // ★便 M3 M-29 ③
      if (j.auth_banned === false) { setMsg(KIOSK_BAN_FAIL_TEXT); setBanRetry(d); } // ★食い違い 124（束 L）: route は 200 と warn＝成功だけを出さない
      else { setMsg("端末を無効化しました"); setBanRetry(null); }
      await reload();
    } catch (e) {
      setMsg(`通信エラー: ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  }

  // ★便 M3 M-29 ②: 認証情報を再発行（旧い PW は即時無効・新しい ID／PASS を発行時と同じモーダルで 1 回だけ）
  async function reissue(d: Device) {
    if (busy) return;
    if (!confirm(`${storeName(d.store_id)} の店の端末（${d.label ?? PURPOSE_LABEL[d.purpose] ?? d.purpose}）の認証情報を再発行しますか？（今のパスワードはすぐ使えなくなり、ログイン中の端末は読み込み直すとログインの画面に戻ります。開いたままの画面では、最大 24 時間ほど打刻が通ることがあります。無くした・盗まれた端末は先に「無効化」してください）`)) return;
    setBusy(true); setMsg("");
    try {
      const res = await fetch("/api/kiosk/provision", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "reissue", deviceId: d.id }) });
      const j = await res.json();
      if (!res.ok) { setMsg(kioskErrJa(res.status, j.error, PURPOSE_LABEL[d.purpose] ?? d.purpose)); return; }
      setIssued({ ...(j as ProvisionResult), purpose: d.purpose === "register" ? "register" : "punch" }); setCopied(false);
      setMsg((j as ProvisionResult).operator_closed === false ? "操作担当の解除を終えられませんでした（新しいパスワードは発行済みです）。もう一度「認証情報を再発行」を押すか、「無効化」してください" : "認証情報を再発行しました。新しいパスワードは、再発行の直後の窓にだけ表示されます。閉じた後は表示できません"); // ★#121（121-3）: 操作担当の解除を終える所だけ失敗したときは赤の帯（成功の帯の語で始めない）
      await reload();
    } catch (e) { setMsg(`通信エラー: ${(e as Error).message}`); } finally { setBusy(false); }
  }

  // ★0190（裁定436 ①b）: 端末の固定を解除＝kiosk_device_unbind（owner・device_fp を null に・audit）。次のログインで端末が kiosk_device_bind で固定し直す。
  //   route を介さず owner セッションで RPC を直接呼ぶ（admin 権限は要らない＝RPC の org／owner 照合が本体）。
  async function unbind(d: Device) {
    if (busy) return;
    if (!confirm(`${storeName(d.store_id)} の店の端末（${d.label ?? PURPOSE_LABEL[d.purpose] ?? d.purpose}）の固定を解除しますか？（次にログインした端末に固定し直されます）`)) return;
    setBusy(true); setMsg("");
    try {
      const { error } = await supabase.rpc("kiosk_device_unbind", { p_device_id: d.id });
      if (error) { setMsg(kioskErrJa(500, error.message, PURPOSE_LABEL[d.purpose] ?? d.purpose)); return; }
      setMsg("端末の固定を解除しました（次のログインで固定し直されます）");
      await reload();
    } catch (e) { setMsg(`通信エラー: ${(e as Error).message}`); } finally { setBusy(false); }
  }

  // ★0190 M-29 ⑤: 無効化した端末を「再発行して有効化」＝route action reactivate（kiosk_reactivate→unban＋新 PW）。結果は reissue と同じモーダル（PW は 1 回だけ）
  async function reactivate(d: Device) {
    if (busy) return;
    if (!confirm(`${storeName(d.store_id)} の店の端末（${d.label ?? PURPOSE_LABEL[d.purpose] ?? d.purpose}）を再発行して有効化しますか？（新しいパスワードを 1 回だけ表示します・上限は店舗ごとに ${kioskDeviceLimit()} 台・無効の端末は数えません）`)) return;
    setBusy(true); setMsg("");
    try {
      const res = await fetch("/api/kiosk/provision", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "reactivate", deviceId: d.id }) });
      const j = await res.json();
      if (!res.ok) { setMsg(kioskErrJa(res.status, j.error, PURPOSE_LABEL[d.purpose] ?? d.purpose) + (j.reactivated === false ? "。" + KIOSK_REACTIVATE_KEPT_OFF : "")); await reload(); return; } // ★便 B の画面の便（12/21 夕）: ログインの側が失敗したら有効にしない＝赤で知らせる
      setIssued({ ...(j as ProvisionResult), purpose: d.purpose === "register" ? "register" : "punch" }); setCopied(false);
      setMsg("端末を有効化しました。新しいパスワードは、有効化の直後の窓にだけ表示されます。閉じた後は表示できません");
      await reload();
    } catch (e) { setMsg(`通信エラー: ${(e as Error).message}`); } finally { setBusy(false); }
  }

  // ★0190 M-29 ⑤: 無効化済みの端末を削除＝route action delete（kiosk_delete→auth deleteUser）。履歴は audit_logs（'kiosk_delete'・before_json に行）に残る
  async function deleteDevice(d: Device) {
    if (busy) return;
    if (!confirm(`${storeName(d.store_id)} の店の端末（${d.label ?? PURPOSE_LABEL[d.purpose] ?? d.purpose}）を削除しますか？（端末アカウントも消えます・履歴は監査ログに残ります）`)) return;
    setBusy(true); setMsg("");
    try {
      const res = await fetch("/api/kiosk/provision", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "delete", deviceId: d.id }) });
      const j = await res.json();
      if (!res.ok) { setMsg(kioskErrJa(res.status, j.error, PURPOSE_LABEL[d.purpose] ?? d.purpose)); return; }
      setMsg(j.auth_deleted === false ? KIOSK_AUTH_DELETE_FAIL_TEXT : "端末を削除しました"); // ★食い違い 124（束 L）: 端末アカウントを消せなかった時は赤
      await reload();
    } catch (e) { setMsg(`通信エラー: ${(e as Error).message}`); } finally { setBusy(false); }
  }

  // ★12/02 相談役 13: 認証情報の窓は「閉じる」だけで閉じる（外・Esc では閉じない）。閉じる前に確かめる＝閉じた後はパスワードを出し直せない
  function closeIssued() {
    if (!confirm("閉じると、このパスワードは二度と表示できません。控えましたか？")) return;
    setIssued(null);
  }

  async function copyIssued() {
    if (!issued) return;
    await navigator.clipboard.writeText(kioskCopyTextOf(issued.login_email, issued.initial_password, kioskUrlOf(window.location.origin))); // ★束 N1 門の前（12/3 決め 8-1）: コピーの字に URL の 1 行を足す（窓の案内と同じ kioskUrlOf の値）
    setCopied(true);
  }

  // 監査行の写像（A-6 実測: action は kiosk_provision / kiosk_deactivate の2種のみ）
  const auditLabel = (a: { action: string; after_json: Record<string, unknown> | null }): string => {
    const p = typeof a.after_json?.purpose === "string" ? (a.after_json.purpose as string) : null;
    if (a.action === "kiosk_provision") {
      return p === "register" ? "レジ端末を発行" : p === "punch" ? "打刻端末を発行" : "端末を発行";
    }
    // ★0190: 有効化・削除・固定の解除・固定（端末自身）
    if (a.action === "kiosk_reactivate") return "端末を有効化";
    if (a.action === "kiosk_delete") return "端末を削除";
    if (a.action === "kiosk_device_unbind") return "端末の固定を解除";
    if (a.action === "kiosk_device_bind") return "端末を固定";
    if (a.action === "kiosk_reissue_revoke") return "端末の認証情報を再発行"; // ★#121: 台帳 M-29 ② の語
    return "端末を無効化";
  };
  // ★0190: 列＝端末／用途／端末の固定（フラグ true のみ）／最終アクセス／状態／操作
  const purposeHead = mig0192On() ? "タイル" : "用途"; // ★便 M5 M-47（裁定435 追補）: 0192 以降＝用途は無い（1 台で 5 タイル）
  // ★下書き 12/8（食い違い 303）: 列名「最終アクセス」→「最終の使用（ログイン・打刻・休憩）」＝last_seen_at を書くのはログイン・打刻・休憩だけ（ログインしたままのレジ・シフト・日報では変わらない）
  const LAST_SEEN_HEAD = "最終の使用（ログイン・打刻・休憩）";
  const columns = mig0190On() ? ["端末", purposeHead, "端末の固定", LAST_SEEN_HEAD, "状態", "操作"] : ["端末", purposeHead, LAST_SEEN_HEAD, "状態", "操作"];
  const actorLabel = (uid: string | null): string => {
    const role = uid ? roleByUser[uid] : undefined;
    return role ? (ROLE_LABEL[role] ?? role) : "—";
  };
  // ★便 M5 M-40 (c)（2026-10-30）: 端末自身の操作（kiosk_device_bind＝audit_log_write_service・actor_user_id null）は「—が実行」ではなく端末名で出す。
  //   target 'kiosk_devices:<id>' → devices の label ?? 用途（一覧に無い＝削除済みなら after_json の label／purpose → それも無ければ「端末」）
  const deviceActorLabel = (a: { target: string; after_json: Record<string, unknown> | null }): string => {
    const id = a.target.startsWith("kiosk_devices:") ? a.target.slice("kiosk_devices:".length) : null;
    const d = id ? devices.find((x) => x.id === id) : undefined;
    if (d) return d.label ?? (PURPOSE_LABEL[d.purpose] ?? d.purpose);
    const aj = a.after_json ?? {};
    if (typeof aj.label === "string" && aj.label) return aj.label;
    if (typeof aj.purpose === "string" && aj.purpose) return PURPOSE_LABEL[aj.purpose] ?? aj.purpose;
    return "端末";
  };

  return (
    <div>
      <div className="nox-2col nox-2col--kiosk">{/* ★束 N1 門の前（12/3 相談役 12:45 a）: 表が収まらない幅（1440 未満）は右の「端末アカウントを発行」を表の下に回す（表を全幅に）＝操作のボタンは折らない（nowrap）まま 1024〜1920 ではみ出し 0。1440 以上は今の 3:2 */}
        {/* ── 左: 登録端末（主カード） ── */}
        <section className="nox-cardtop" style={card}>
          <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
            <h3 style={h3}>登録端末</h3>
            <span className="nox-stpill" style={{ marginLeft: "auto" }} data-kiosk-kpi="1">{devices.length} 台登録・有効 {devices.filter((d) => d.is_active).length}</span>{/* ★便 M3 M-29 ⑥: KPI は一覧と同じ元 */}
          </div>
          <p style={sub}>店舗で使用できる打刻・レジ端末</p>
          <div style={{ overflowX: "auto" }}>
            <table style={{ borderCollapse: "collapse", width: "100%", fontSize: 14 }}>
              <thead>
                <tr style={{ textAlign: "left", borderBottom: "1px solid var(--line2)" }}>
                  {columns.map((h) => (
                    <th key={h} style={{ padding: 6, color: "var(--sub)", fontWeight: 700, whiteSpace: "nowrap" }}>{h === LAST_SEEN_HEAD ? <>最終の使用<small style={{ display: "block", fontWeight: 400 }}>（ログイン・打刻・休憩）</small></> : h}</th>/* ★下書き 12/8（食い違い 303）: 長い列名は 2 段（表の幅を広げない＝121s の直しを守る） */
                  ))}
                </tr>
              </thead>
              <tbody>
                {devices.length === 0 && (
                  <tr><td colSpan={columns.length} style={{ padding: 8, color: "var(--sub)" }} data-kiosk-empty={isDemo ? "demo" : "none"}>{isDemo ? "デモ環境では端末を発行できません" : "（発行済みの端末はありません）"}</td></tr>
                )}{/* ★便 M3 M-28 ③ */}
                {devices.map((d) => (
                  <tr key={d.id} style={{ borderBottom: "1px solid var(--line)" }}>
                    <td style={{ padding: 6 }}>
                      <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                        <span aria-hidden style={{
                          width: 24, height: 24, borderRadius: 6, display: "inline-grid", placeItems: "center",
                          background: "var(--bg2)", border: "1px solid var(--line2)", color: "var(--champ)", fontWeight: 800, fontSize: 14,
                        }}>{d.purpose === "register" ? "R" : "T"}</span>
                        <span style={{ minWidth: "8.5em" }}>{/* ★12/02 写し 121s（幅 1280）: 端末の名前が 1 行 2〜3 字で 4 行に割れた＝名前の欄に最小の幅（長い名前だけ 2 行） */}
                          <b>{d.label ?? (PURPOSE_LABEL[d.purpose] ?? d.purpose)}</b>
                          <small style={{ display: "block", color: "var(--sub)" }}>{storeName(d.store_id)}</small>
                        </span>
                      </span>
                    </td>
                    <td style={{ padding: 6, minWidth: "7em" }} data-kiosk-tiles={mig0192On() ? "all" : d.purpose}>{mig0192On() ? <>全タイル<small style={{ display: "block", color: "var(--sub)" }}>（打刻・レジ・シフト・在庫・日報）</small></> : (PURPOSE_LABEL[d.purpose] ?? d.purpose)}</td>{/* ★便 M5 M-47: 既存端末も全タイルに昇格（0192） ★12/02 写し 121s（幅 1280）: 1 行の長い字（nowrap）が表を枠の外へ押し出し、操作の列が見えなかった＝「全タイル」の下に中身を小さく・折り返し可 */}
                    {/* ★0190（裁定436 ①b）: 端末の固定＝初回ログインで端末が device_fp を束縛（kiosk_device_bind）。別の端末からは 'device bound'。解除は owner（kiosk_device_unbind）＝次のログインで固定し直す */}
                    {mig0190On() && (
                      <td style={{ padding: 6, minWidth: "7em" }} data-kiosk-bound={d.bound ? "1" : "0"}>{/* ★12/02 写し 121s: 「未固定（初回ログインで固定）」も折り返し可（表を枠に収める・操作の列を見せる） */}
                        {d.bound ? (
                          <span style={{ display: "inline-flex", gap: 6, alignItems: "center", flexWrap: "wrap" }} title={d.bound_ua ?? undefined}>
                            <span>固定済{d.bound_at ? `（${relTime(d.bound_at)}）` : ""}</span>
                            <button style={btn} disabled={busy} onClick={() => void unbind(d)} data-kiosk-unbind={d.id}>固定を解除</button>
                          </span>
                        ) : <span style={{ color: "var(--sub)" }}>未固定（初回ログインで固定）</span>}
                      </td>
                    )}
                    {/* ★最終アクセス（モックの5列構成・相対表記）: 打刻端末は kiosk_punch 成功時（mig0109）・
                        レジ端末は kiosk_login 成功時（mig0108）に last_seen_at が入る。未打刻/未ログインは null＝「—」。
                        IP は出さない（モックの端末表に列が無い＝裁定 2026-08-28。API も返していない）。 */}
                    <td style={{ padding: 6, whiteSpace: "nowrap", color: d.last_seen_at ? undefined : "var(--sub)" }}>
                      {d.last_seen_at ? relTime(d.last_seen_at) : "—"}
                    </td>
                    <td style={{ padding: 6, color: d.is_active ? "var(--ok)" : "var(--sub)" }}>{d.is_active ? "有効" : "無効"}</td>
                    <td style={{ padding: 6, textAlign: "center" }} data-kiosk-actions="1">{/* ★束の候補（12/01 写し wh_121_3）: 操作の列のボタンの字が 1 字ずつ縦に折れた＝ボタンは折れない形（nowrap）・並びは中央・幅が足りなければボタンごと次の行へ */}
                      {d.is_active && (
                        <span style={{ display: "inline-flex", gap: 6, flexWrap: "wrap", justifyContent: "center" }}>
                          <button style={{ ...btn, whiteSpace: "nowrap" }} disabled={busy} onClick={() => void reissue(d)} data-kiosk-reissue={d.id}>認証情報を再発行</button>{/* ★便 M3 M-29 ② ★束 N1 門の前（12/3 相談役 12:45 a）: ボタンは折らない（121 の直し＝nowrap を守る）・表の幅は .nox-2col--kiosk（1440 未満は 1 列）で取る */}
                          <button style={{ ...btn, whiteSpace: "nowrap" }} disabled={busy} onClick={() => void deactivate(d)}>無効化</button>
                        </span>
                      )}
                      {!d.is_active && mig0190On() && (/* ★0190 M-29 ⑤: 無効化した端末＝「再発行して有効化」（kiosk_reactivate＋unban＋新 PW）／「削除」（kiosk_delete＋deleteUser・Danger＝staff-board の在籍を解除と同じ色） */
                        <span style={{ display: "inline-flex", gap: 6, flexWrap: "wrap", justifyContent: "center" }}>
                          <button style={{ ...btn, whiteSpace: "nowrap" }} disabled={busy} onClick={() => void reactivate(d)} data-kiosk-reactivate={d.id}>再発行して有効化</button>{/* ★束 N1 門の前: 上と同じ（折らない） */}
                          <button style={{ ...btn, whiteSpace: "nowrap", color: "var(--danger)", border: "1px solid var(--danger-bd)" }} disabled={busy} onClick={() => void deleteDevice(d)} data-kiosk-delete={d.id}>削除</button>
                        </span>
                      )}
                      {/* ★便 M3 M-29 ⑤: RPC が無い（kiosk_reactivate／kiosk_delete＝0190）＝置かない（フラグ false の間だけ） */}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {msg && (/^(端末を無効化しました|端末を発行しました|認証情報を再発行しました|端末を有効化しました|端末を削除しました|端末の固定を解除しました)/.test(msg) ? <div style={{ margin: "8px 0 0" }}><Message kind="success">{msg}</Message></div> : <div style={{ margin: "8px 0 0" }}><Message kind="error">{msg}</Message></div>)}{/* ★便 M3 M-29: 成功＝緑の帯・失敗＝赤 */}
          {banRetry && msg === KIOSK_BAN_FAIL_TEXT && <div className="nox-actions" style={{ marginTop: 6 }}><button style={{ whiteSpace: "nowrap", ...btn }} disabled={busy} data-kiosk-ban-redo={banRetry.id} onClick={() => void deactivate(banRetry, true)}>{KIOSK_BAN_REDO_LABEL}</button></div>}{/* ★食い違い 124（束 L）: 同じ route の deactivate をもう一度（無効の端末にも通る＝ban をやり直す） */}
        </section>

        {/* ── 右: 発行カード＋最近の操作 ── */}
        <div style={{ display: "grid", gap: 14, alignContent: "start" }}>
          <section className="nox-cardtop" style={card}>
            <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
              <h3 style={h3}>端末アカウントを発行</h3>
            </div>
            <p style={sub}>認証情報は発行時に一度だけ表示されます（上限＝{mig0192On() ? "店舗ごとに" : "店舗×用途ごとに"} {kioskDeviceLimit()} 台・無効の端末は数えません）</p>{/* ★0190: 3 台（無効は数えない）・★便 M5 M-47: 0192 で店舗ごと・★0271: 5 台＝無効は数えないことを画面にも */}
            <p style={{ ...t.alert, fontSize: 14, margin: "0 0 10px" }}>
              安全な運用：端末ごとに専用アカウントを発行し、共有しないでください。
            </p>
            <div style={{ display: "grid", gap: 8 }}>
              {/* ★M-11b 4-f: 店舗／用途はモック同様の横並び（narrow は auto-fit で1カラムへ落ちる） */}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 8 }}>
                <label style={{ display: "grid", gap: 3 }}><span style={t.fieldLabel}>店舗</span>
                  <select value={storeId} onChange={(e) => setStoreId(e.target.value)} style={inp}>
                    {stores.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                </label>
                {mig0192On() ? (
                  <span style={{ fontSize: 14, color: "var(--sub)", alignSelf: "end" }} data-kiosk-no-purpose="1">
                    1 台で 5 タイル（打刻・レジ・シフト・在庫・日報）。解除は人を選ぶ→PIN（キャスト＝店の端末の PIN／スタッフ＝操作担当 PIN）。{/* ★便 M5 M-47（裁定435 追補）: 用途選択を外す（送る purpose は 'punch' 固定＝0192 の RPC は読まない） */}
                  </span>
                ) : (
                <label style={{ display: "grid", gap: 3 }}><span style={t.fieldLabel}>用途</span>
                  <SegSelect value={purpose} onChange={(v) => setPurpose(v === "register" ? "register" : "punch")}
                    options={[["punch", "打刻（タイムレコーダー）"], ["register", "レジ（会計）"]] as const} />
                  <span style={{ fontSize: 14, color: "var(--sub)" }}>
                    打刻＝名前選択＋PIN（「キャスト管理」で設定）／レジ＝操作担当選択＋PIN（「操作担当PIN」タブで設定）。
                  </span>
                </label>
                )}
              </div>
              <label style={{ display: "grid", gap: 3 }}><span style={t.fieldLabel}>端末ラベル（任意）</span>
                <input placeholder="例: 入口タブレット" value={label} onChange={(e) => setLabel(e.target.value)} style={inp} />
              </label>
              <div className="nox-actions">
                <button onClick={() => void provision()} disabled={busy || !storeId} style={btnOn}>アカウントを発行</button>
              </div>
            </div>
          </section>

          {/* E8-5 staff#4: 端末設定の監査履歴（発行・無効化＝audit_logs 直近10件・読取のみ。全量は /audit へ） */}
          {kioskAudit.length > 0 && (
            <section className="nox-cardtop" style={card}>
              <h3 style={h3}>最近の操作</h3>
              <p style={sub}>端末設定の監査履歴（直近10件）</p>
              {kioskAudit.map((a) => (
                <div key={a.id} title={a.target}
                  style={{ display: "flex", alignItems: "baseline", gap: 8, fontSize: 14, padding: "5px 0", borderBottom: "1px solid var(--line)" }}>
                  <span style={{ minWidth: 0 }}>
                    <b style={{ color: "var(--ink)" }}>{auditLabel(a)}</b>
                    {a.actor_user_id === null
                      ? <small style={{ display: "block", color: "var(--sub)" }} data-kiosk-audit-actor="device">端末「{deviceActorLabel(a)}」が実行</small>/* ★便 M5 M-40 (c) */
                      : <small style={{ display: "block", color: "var(--sub)" }} data-kiosk-audit-actor="role">{actorLabel(a.actor_user_id)}が実行</small>}
                  </span>
                  <span className="num" style={{ marginLeft: "auto", color: "var(--v2-muted)", whiteSpace: "nowrap" }}>{relTime(a.at)}</span>
                </div>
              ))}
              <p style={{ fontSize: 14, color: "var(--v2-muted)", margin: "6px 0 0" }}>すべての履歴は「操作履歴」ページ（オーナーだけ）で確認できます。</p>{/* ★下書き 12/8（食い違い 303）: 操作履歴（/audit）はオーナー以外を戻す＝行き先の字を今の動きに */}
            </section>
          )}
        </div>
      </div>

      {/* 発行結果モーダル（PW は一度だけ表示＝cast 招待と同パターン） */}
      {issued && (
        <Modal onClose={closeIssued} dismissible={false} portal>{/* ★12/02 相談役 13: 外・Esc では閉じない／body へ出す（表の下までスクロールした所から押しても画面の中に出る） */}
            <h3 style={h3}>{issued.reactivated ? "端末を再発行して有効化しました" : issued.reissued ? "認証情報を再発行しました" : "店の端末（タブレット）を発行しました"}</h3>{/* ★0190: reactivate も同じモーダル */}
            <div style={{ display: "grid", gap: 6, marginBottom: 10 }}>
              <div style={t.bdRow}><span style={t.bdKey}>ログインID</span><span style={{ ...t.bdVal, wordBreak: "break-all" }}>{issued.login_email}</span></div>
              <div style={t.bdRow}><span style={t.bdKey}>初期パスワード</span><span style={{ ...t.bdVal, color: "var(--champ)", letterSpacing: 1 }}>{issued.initial_password}</span></div>
            </div>
            <p style={{ ...t.alert, marginBottom: 10 }}>
              <span>このパスワードは再表示できません。端末のブラウザで <b style={{ wordBreak: "break-all" }} data-kiosk-url="1">{kioskUrlOf(window.location.origin)}</b> を開いてログインしてください。</span>{/* ★t.alert は flex＝字と URL を 1 つの span に入れる（入れないと 3 つの列に割れる・見本の写しで見た） ★束 N1（12/3）: 「/kiosk」だけでは開く所が分からない＝URL を全部書く（site 固定の 1 値＝NEXT_PUBLIC_SITE_URL・無ければ今の origin＝casts-board の招待リンクと同じ部品） */}
            </p>
            <div className="nox-actions" style={{ display: "flex", gap: 8 }}>
              <button style={btn} onClick={() => void copyIssued()}>{copied ? "コピーしました ✓" : "ID・パスワード・URL をコピー"}</button>
              <button style={btnOn} onClick={closeIssued} data-kiosk-issued-close="1">閉じる</button>
            </div>
        </Modal>
      )}
    </div>
  );
}

/** ★下書き 12/8（食い違い 34 案 A）: 「この端末で使う機能」＝店の端末（キオスク）のホームに出すタイル 5 つ（出退勤・レジ・シフト・在庫・日報）を店ごとに ON／OFF。
 *  保存は set_store_profile の {kiosk_features: 5 つの鍵を常に明示}（原則7・関数は 0233:841-847 で鍵ごと置き換える＝1 つだけ送ると他の鍵が消えて ON に戻る）。
 *  set_store_profile は owner 限定（0233:161）＝このカードはオーナーにだけ出す（page.tsx 側で isOwner のときだけ置く・店長には出さない＝画面を関数より広くしない）。 */
export function KioskFeaturesCard({ stores }: { stores: { id: string; name: string; settings: Record<string, unknown> | null }[] }) {
  const supabase = createClient();
  const [storeId, setStoreId] = useState(stores[0]?.id ?? "");
  const savedOf = (sid: string) => kioskFeaturesStateOf(stores.find((s) => s.id === sid)?.settings ?? null);
  const [saved, setSaved] = useState<Record<KioskFeature, boolean>>(() => savedOf(stores[0]?.id ?? ""));
  const [state, setState] = useState<Record<KioskFeature, boolean>>(() => savedOf(stores[0]?.id ?? ""));
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const dirty = KIOSK_FEATURES_ALL.some((k) => state[k] !== saved[k]);
  function pickStore(sid: string) { setStoreId(sid); const v = savedOf(sid); setSaved(v); setState(v); setMsg(null); }
  async function save() {
    if (!storeId) return;
    setBusy(true); setMsg(null);
    const { error } = await supabase.rpc("set_store_profile", { p_store_id: storeId, p_patch: kioskFeaturesPatchOf(state) });
    setBusy(false);
    if (error) { setMsg({ kind: "error", text: rpcErrJa(error.message) }); return; }
    setSaved(state); setMsg({ kind: "success", text: KIOSK_FEATURES_SAVED_MSG });
  }
  return (
    <section className="nox-cardtop" style={{ ...card, marginTop: 14 }} data-kiosk-features-card="1">
      <h3 style={h3}>この端末で使う機能</h3>
      <p style={sub}>店の端末（タブレット）のホームに出すタイルです。店ごとの設定で、その店のすべての端末に効きます。出退勤は「打刻方法」で店の端末を ON にしているときだけ出ます。</p>
      {stores.length > 1 && (
        <label style={{ display: "grid", gap: 3, maxWidth: 320, marginBottom: 10 }}><span style={t.fieldLabel}>店舗</span>
          <select value={storeId} onChange={(e) => pickStore(e.target.value)} style={inp}>
            {stores.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </label>
      )}
      <div style={{ display: "grid", gap: 8 }}>
        {KIOSK_FEATURES_ALL.map((k) => (
          <div key={k} style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }} data-kiosk-feature={k}>
            <span style={{ minWidth: "4.5em", fontWeight: 700, fontSize: 14 }}>{KIOSK_FEATURE_LABEL[k]}</span>
            <OnOffSeg value={state[k]} onChange={(v) => setState((s0) => ({ ...s0, [k]: v === true }))} disabled={busy} ariaLabel={KIOSK_FEATURE_LABEL[k]} />
          </div>
        ))}
      </div>
      <div className="nox-actions" style={{ marginTop: 10, justifyContent: "center" }}>
        <button style={{ ...btnOn, whiteSpace: "nowrap" }} disabled={busy || !storeId || !dirty} onClick={() => void save()} data-kiosk-features-save="1">保存</button>
      </div>
      {msg && <div style={{ marginTop: 8 }}><Message kind={msg.kind}>{msg.text}</Message></div>}
    </section>
  );
}
