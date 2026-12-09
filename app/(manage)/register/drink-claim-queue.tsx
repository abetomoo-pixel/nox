"use client";

// F3f 自己申告ドリンクの承認キュー（mig0037＋0047）。
// 一覧は drink_claims の RLS が自動で絞る（owner/manager=自店全件・staff は can_register=true のみ・
//   can_register=false は 0行）＝ここでロール判定を書かない（真の防御は RLS/RPC）。
// cast 源氏名・商品名・伝票の nom_type は client join（casts/products/checks とも staff 可視）。
// ★プレビュー額は drink_claim_decide の焼付式と同式の client 計算＝あくまで目安。
//   権威は DB 側の焼付（承認時点の products を直読みして back_amount を確定）。
//   マスタ改定と承認のタイミング差でズレうるため、確定額は承認後の値を表示する。
import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import * as t from "@/lib/nox/ui/theme";
import { offDutyActionTextOf, storeDecidesPunchOf } from "@/lib/nox/shift/punch-mode"; // ★裁定472（0268）: 'off duty' の和文 ★束 N1（12/3）: 「操作できます」の向き（盤面の代行・取消と同じ部品）

import Toast from "@/components/ui/toast"; // ★裁定281（便 U）: メッセージ表示の共通部品
type Claim = {
  id: string; qty: number; status: string; created_at: string; cast_id: string; check_id: string;
  casts: { name: string } | { name: string }[] | null;
  products: { name: string; price: number; back_mode: string; back_value: number | null; unit4_json: Record<string, number> | null }
    | { name: string; price: number; back_mode: string; back_value: number | null; unit4_json: Record<string, number> | null }[] | null;
  checks: { nom_type: string } | { nom_type: string }[] | null;
};

const yen = (n: number) => "¥" + n.toLocaleString();
const one = <T,>(x: T | T[] | null): T | null => (Array.isArray(x) ? x[0] ?? null : x);
const hhmm = (iso: string) =>
  new Date(iso).toLocaleTimeString("ja-JP", { timeZone: "Asia/Tokyo", hour: "2-digit", minute: "2-digit" });

/** ★R-2b（0119）: nom_unit4_key の鏡＝種別優先（hon/jonai）→同伴→free。 */
function nomUnit4Key(kind: string | undefined, dohan: boolean | undefined): string {
  if (kind === "hon" || kind === "jonai") return kind;
  return dohan ? "dohan" : "free";
}
/** drink_claim_decide の焼付式と同式（★0119: unit4 キー＝申告キャスト自身の名簿行・無ければ伝票の派生サマリ）。表示は目安・権威は DB。 */
function previewBack(c: Claim, qty: number, nomKey: string | undefined): number {
  const p = one(c.products);
  const key = nomKey ?? one(c.checks)?.nom_type ?? "free"; // DB の coalesce(v_key, v_chk.nom_type) と同輪郭
  if (!p) return 0;
  const unit = p.back_mode === "unit4"
    ? Number(p.unit4_json?.[key] ?? 0)
    : Math.round((p.price * Number(p.back_value ?? 0)) / 100);
  return unit * qty;
}

export default function DrinkClaimQueue({ storeId }: { storeId?: string } = {}) {
  const supabase = createClient();
  // ★裁定472（0268）: drink_claim_decide の打刻の柵＝'off duty'。打刻しない店（punch_mode 'store'）は窓の案内（盤面 register-board の offDutyJa と同じ字）。
  //   店の設定は断られた時だけ読む（店長以上は柵を免除＝断られるのは出勤していないスタッフだけ）。
  const offDutyText = async (): Promise<string> => {
    const { data: st } = storeId ? await supabase.from("stores").select("settings_json").eq("id", storeId).maybeSingle() : { data: null };
    return offDutyActionTextOf(storeDecidesPunchOf((st?.settings_json ?? null) as Record<string, unknown> | null)); // ★束 N1（12/3）: 承認はレジを開く話でない＝「出勤してから操作できます」の向き（打刻しない店は窓の案内・同じ部品）
  };
  const [claims, setClaims] = useState<Claim[]>([]);
  // ★R-2b: 申告キャスト自身の名簿キー（`${check_id}:${cast_id}` → unit4 キー）。無ければ派生サマリへ縮退。
  const [nomKeys, setNomKeys] = useState<Record<string, string>>({});
  const [qtyOv, setQtyOv] = useState<Record<string, string>>({}); // claim_id → 杯数訂正（空なら null 送信）
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    // ★162（12/8）: 今の店の申告だけ（ホームの件数 app/api/home/pending と同じ店で数える・2 店以上のオーナーでよその店の申告が混ざらない）
    let qy = supabase
      .from("drink_claims")
      .select("id, qty, status, created_at, cast_id, check_id, casts(name), products(name, price, back_mode, back_value, unit4_json), checks(nom_type)")
      .eq("status", "pending");
    if (storeId) qy = qy.eq("store_id", storeId);
    const { data } = await qy.order("created_at", { ascending: true });
    const rows = (data ?? []) as Claim[];
    setClaims(rows);
    // ★R-2b: 申告キャストの名簿行（nom_kind/is_dohan）を1回で読む＝目安式をキャスト別キーへ。
    const checkIds = Array.from(new Set(rows.map((r) => r.check_id)));
    if (checkIds.length > 0) {
      const { data: noms } = await supabase
        .from("check_nominations").select("check_id, cast_id, nom_kind, is_dohan").in("check_id", checkIds);
      const m: Record<string, string> = {};
      for (const n of (noms ?? []) as { check_id: string; cast_id: string; nom_kind?: string; is_dohan?: boolean }[]) {
        m[`${n.check_id}:${n.cast_id}`] = nomUnit4Key(n.nom_kind, n.is_dohan);
      }
      setNomKeys(m);
    } else setNomKeys({});
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function decide(c: Claim, approve: boolean) {
    if (busy) return;
    setBusy(true); setMsg(null);
    const raw = (qtyOv[c.id] ?? "").trim();
    const override = approve && raw !== "" ? Number(raw) : null;
    const { error } = await supabase.rpc("drink_claim_decide", {
      p_claim_id: c.id, p_approve: approve, p_qty_override: override,
    });
    if (error) {
      // 0047: void 伝票への事後 decide は check voided／競合承認は already decided
      setMsg(
        error.message.includes("check voided") ? "この伝票は取消済みのため承認できません（申告は自動で却下されています）"
        : error.message.includes("already decided") ? "この申告は既に処理済みです（他の端末で承認/却下された可能性があります）"
        : error.message.includes("bad qty") ? "杯数の指定を確認してください"
        : error.message.includes("already attributed") ? "同じ伝票の同じ商品が「キャストに付ける」でこのキャストに付いています（同じ杯に 2 回付けないため承認できません・却下してください）" // ★0243（裁定511-21b）
        : error.message.includes("drink back off") ? "この店はドリンクバックを本数で払わない設定のため、キャストドリンクの申告は承認できません（指名の按分で付きます・却下してください）" // ★0243 決め e
        : error.message.includes("off duty") ? await offDutyText() // ★裁定472（0268）
        : error.message.includes("forbidden") ? "権限がありません"
        : `処理に失敗しました: ${error.message}`,
      );
    } else {
      setMsg(approve ? "承認しました（バックを確定しました）" : "却下しました");
      setQtyOv((m) => ({ ...m, [c.id]: "" }));
    }
    setBusy(false);
    await load();
  }

  // pending 0 件なら出さない（fail-closed 表示＝can_register OFF の staff も RLS で 0行→非表示）。
  // ただし直前の処理結果（msg）が出ている間は残す＝最後の1件を捌いた瞬間に成功表示ごと消えないように。
  if (claims.length === 0 && !msg) return null;

  const card: React.CSSProperties = t.card;
  const inp: React.CSSProperties = { ...t.input, width: "auto", padding: "6px 8px", fontSize: 12 };
  const btnGold: React.CSSProperties = { ...t.btnGold, ...t.btnSm };
  const btnGhost: React.CSSProperties = { ...t.btnGhost, ...t.btnSm };

  return (
    <section id="drink-claim-queue" className="nox-cardtop" style={{ ...card, width: "100%" }}>{/* ★M-170: 要承認カードからの行き先 */}
      <h2 style={t.cardTitle}>
        ドリンク申告（承認待ち {claims.length}件）
      </h2>
      {claims.length === 0 && (
        <p style={{ fontSize: 13, color: "var(--sub)", margin: 0 }}>承認待ちの申告はありません。</p>
      )}
      {claims.length > 0 && (
      <div className="nox-tablewrap">
        <table className="nox-table">
          <thead>
            <tr>
              {["申告時刻", "キャスト", "商品", "杯数", "バック（目安）", "杯数訂正", "操作"].map((h) => (
                <th key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {claims.map((c) => {
              const raw = (qtyOv[c.id] ?? "").trim();
              const effQty = raw !== "" && Number(raw) > 0 ? Number(raw) : c.qty;
              return (
                <tr key={c.id}>
                  <td className="num" style={{ textAlign: "left", whiteSpace: "nowrap" }}>{hhmm(c.created_at)}</td>
                  <td style={{ fontWeight: 700, whiteSpace: "nowrap" }}>{one(c.casts)?.name ?? "(不明)"}</td>
                  <td>{one(c.products)?.name ?? "(商品不明)"}</td>
                  <td className="num" style={{ textAlign: "left" }}>{c.qty}</td>
                  <td className="num" style={{ textAlign: "left", color: "var(--champ)", whiteSpace: "nowrap" }}>{yen(previewBack(c, effQty, nomKeys[`${c.check_id}:${c.cast_id}`]))}</td>
                  <td>
                    <input type="number" min={1} placeholder={String(c.qty)} value={qtyOv[c.id] ?? ""}
                      onChange={(e) => setQtyOv((m) => ({ ...m, [c.id]: e.target.value }))}
                      style={{ ...inp, width: 60 }} />
                  </td>
                  <td style={{ whiteSpace: "nowrap" }}>
                    <button style={btnGold} disabled={busy} onClick={() => void decide(c, true)}>承認</button>
                    <button style={{ ...btnGhost, marginLeft: 6 }} disabled={busy} onClick={() => void decide(c, false)}>却下</button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      )}
      {claims.length > 0 && (
        <p style={{ fontSize: 12, color: "var(--sub)", margin: "8px 0 0" }}>
          ※バックは目安です（確定額は承認時にサーバで計算されます）。杯数訂正を入れると、その杯数で承認します。
        </p>
      )}
      {msg && <Toast msg={msg} style={{ margin: "6px 0 0" }} />}
    </section>
  );
}
