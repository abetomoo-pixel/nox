// ★便 B の画面の便（相談役 12/21 夕・BANZEN の 3 つと同じ形の 3 節）: 端末の無効化・認証情報の再発行・再発行して有効化の流れ。
//   app/api/kiosk/provision/route.ts から呼ぶ。DB・auth の呼び出しは deps で受ける（検査で auth の管理の呼び出しを 1 回だけ失敗させるため）。
//   決め：
//     - 再発行：端末が有効なら、パスワードを替える時にログインの止め（ban）も解く。
//     - 再発行して有効化：先に ban を解いて新しいパスワード → 済んでから kiosk_reactivate（有効・監査）。auth が失敗したら有効にしない。RPC が断ったら ban を戻す。
//     - 無効化：頭の読みが失敗したら無効化せず、成功にしない（赤）。
//   ログインの側の失敗は console.error に残す（監査に残すには mig が要る＝audit_log_write_service は service_role も呼べない（0135）＝便の報告で知らせた）。

export type Res<T> = { data: T | null; error: { message: string } | null };
export type DeviceRow = { auth_user_id: string | null; is_active?: boolean; store_id?: string };
export type FlowDeps = {
  readDevice: (deviceId: string) => Promise<Res<DeviceRow>>;
  rpc: (name: string, args: Record<string, unknown>) => Promise<Res<unknown>>;
  authUpdate: (authUserId: string, attrs: { password?: string; ban_duration?: string }) => Promise<Res<{ user?: { email?: string | null } | null }>>;
  genPassword: () => string;
  managerStoreId: string | null;
  log: (line: string) => void;
};
export type FlowOut = { status: number; body: Record<string, unknown> };
const ok = (body: Record<string, unknown>): FlowOut => ({ status: 200, body });
const ng = (status: number, body: Record<string, unknown>): FlowOut => ({ status, body });
export const BAN_LONG = "876000h";

export async function deactivateFlow(d: FlowDeps, deviceId: string): Promise<FlowOut> {
  const { data: dev, error: eRead } = await d.readDevice(deviceId);
  if (eRead) { d.log(`[kiosk/provision] deactivate: 端末の読みに失敗（無効化していない） device_id=${deviceId} error=${eRead.message}`); return ng(500, { error: `device read failed: ${eRead.message}` }); }
  if (!dev) return ng(404, { error: "not found" });
  const { error: eRpc } = await d.rpc("kiosk_deactivate", { p_device_id: deviceId });
  if (eRpc) {
    const m = eRpc.message;
    return ng(m.includes("forbidden") ? 403 : m.includes("not found") ? 404 : 500, { error: m });
  }
  // auth 側 ban（≈100年）。失敗しても kiosk_devices.is_active=false が真の防御＝画面の「ログインの止めをやり直す」でリトライ
  if (dev.auth_user_id) {
    const { error: eBan } = await d.authUpdate(dev.auth_user_id, { ban_duration: BAN_LONG });
    if (eBan) {
      d.log(`[kiosk/provision] deactivate: auth ban 失敗（device は無効化済み・再実行でリトライ可） auth_user_id=${dev.auth_user_id} error=${eBan.message}`);
      return ok({ deactivated: true, auth_banned: false, warn: `auth ban failed: ${eBan.message}` });
    }
  }
  return ok({ deactivated: true, auth_banned: true });
}

export async function reissueFlow(d: FlowDeps, deviceId: string): Promise<FlowOut> {
  const { data: dev, error: eRead } = await d.readDevice(deviceId);
  if (eRead) return ng(500, { error: `device read failed: ${eRead.message}` });
  if (d.managerStoreId && dev && dev.store_id !== d.managerStoreId) return ng(403, { error: "forbidden" }); // ★0194: 店長は自店の端末だけ
  if (!dev?.auth_user_id) return ng(404, { error: "not found" });
  if (!dev.is_active) return ng(409, { error: "device inactive" });
  const password = d.genPassword();
  // 有効な端末の再発行は、ログインの止めも解く＝「再発行して有効化」の後半が前の作りで失敗した端末（有効・止まったまま）も、ここで直る
  const { data: au, error: eUp } = await d.authUpdate(dev.auth_user_id, { password, ban_duration: "none" });
  if (eUp) { d.log(`[kiosk/provision] reissue: auth PW 更新／unban 失敗（パスワードは前のまま） auth_user_id=${dev.auth_user_id} error=${eUp.message}`); return ng(500, { error: `auth update failed: ${eUp.message}` }); }
  // ★#121: kiosk_reissue_revoke（押した人のログインで呼ぶ）＝操作担当を終える・監査「端末の認証情報を再発行」
  const { data: rv, error: eRv } = await d.rpc("kiosk_reissue_revoke", { p_device_id: deviceId });
  const email = au?.user?.email ?? "";
  if (eRv) return ok({ device_id: deviceId, login_email: email, initial_password: password, reissued: true, operator_closed: false, warn: `operator close failed: ${eRv.message}` });
  return ok({ device_id: deviceId, login_email: email, initial_password: password, reissued: true, operator_closed: true, closed: rv ?? null });
}

export async function reactivateFlow(d: FlowDeps, deviceId: string): Promise<FlowOut> {
  const { data: dev, error: eRead } = await d.readDevice(deviceId);
  if (eRead) return ng(500, { error: `device read failed: ${eRead.message}` });
  if (!dev?.auth_user_id) return ng(404, { error: "not found" });
  if (d.managerStoreId && dev.store_id !== d.managerStoreId) return ng(403, { error: "forbidden" }); // 店長は自店の端末だけ（auth を先に触るので RPC の前にも見る）
  if (dev.is_active) return ng(409, { error: "already active" });
  const password = d.genPassword();
  const { data: au, error: eUp } = await d.authUpdate(dev.auth_user_id, { ban_duration: "none", password });
  if (eUp) {
    d.log(`[kiosk/provision] reactivate: auth unban／PW 更新失敗（端末は無効のまま・有効にしていない） auth_user_id=${dev.auth_user_id} error=${eUp.message}`);
    return ng(500, { error: `auth update failed: ${eUp.message}`, reactivated: false });
  }
  const { error: eRpc } = await d.rpc("kiosk_reactivate", { p_device_id: deviceId });
  if (eRpc) {
    const { error: eBack } = await d.authUpdate(dev.auth_user_id, { ban_duration: BAN_LONG }); // 有効にできなかった＝解いた止めを元に戻す
    if (eBack) d.log(`[kiosk/provision] reactivate: 有効化に失敗した後の止め直しに失敗（端末は無効・ログインは止まっていない＝「無効化」をもう一度） auth_user_id=${dev.auth_user_id} error=${eBack.message}`);
    const m = eRpc.message;
    const status = m.includes("forbidden") ? 403 : m.includes("not found") ? 404 : m.includes("already active") ? 409 : m.includes("device limit") ? 409 : m.includes("billing locked") ? 423 : 500;
    return ng(status, { error: m, reactivated: false, ...(eBack ? { warn: `auth re-ban failed: ${eBack.message}` } : {}) });
  }
  return ok({ device_id: deviceId, login_email: au?.user?.email ?? "", initial_password: password, reissued: true, reactivated: true });
}
