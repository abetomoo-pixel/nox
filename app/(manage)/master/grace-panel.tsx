"use client";
// ★束 T（食い違い 276・案 A）: 遅刻・早退・残留の猶予（penalty_config の 3 欄＋1 回の勤務時間）を 店舗設定 › シフトと打刻 に置く（制度の ON／OFF に関わらず出す）。
//   猶予は罰金でなく勤怠の判定の設定（給与の打刻の照合 collect.ts が使う）。保存＝set_penalty_config（全引数を送る＝PenaltyTab の save のまま・オーナーだけ編集）。
//   前の置き場（報酬設定 › 控除・送り の「遅刻・当欠の検知（閾値）」）は案内の 1 行に替えた（二重に編集する場所を作らない）。
import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import * as t from "@/lib/nox/ui/theme";
import Toast from "@/components/ui/toast";
import { DEFAULT_PENALTY, PenaltyTab, type Penalty } from "./cast-comp/comp-sections";

type Store = { id: string; name: string };
export const GRACE_NOTE = "遅刻・早退・残留をどこから数えるかの猶予です（罰金や精算調整を使わない店でも、給与の勤怠の判定に使います）。行の無い店は遅刻 10 分です。";
export default function GracePanel({ stores, isOwner }: { stores: Store[]; isOwner: boolean }) {
  const storeId = stores[0]?.id ?? "";
  const [penalty, setPenalty] = useState<Penalty>(DEFAULT_PENALTY);
  const [exists, setExists] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const load = useCallback(async () => {
    if (!storeId) return;
    const { data, error } = await createClient().from("penalty_config").select("*").eq("store_id", storeId).maybeSingle();
    if (error) { setMsg("猶予の読み込みに失敗しました"); return; }
    if (data) { setPenalty(data as unknown as Penalty); setExists(true); } else { setPenalty(DEFAULT_PENALTY); setExists(false); }
  }, [storeId]);
  useEffect(() => { void load(); }, [load]);
  if (!storeId) return null;
  return (
    <section className="nox-panel" data-grace-panel="276" style={{ marginBottom: 12 }}>
      <h3>遅刻・早退・残留の猶予</h3>
      <p style={{ ...t.sub, margin: "0 0 8px", lineHeight: 1.6 }}>{GRACE_NOTE}</p>
      <PenaltyTab penalty={penalty} setPenalty={setPenalty} exists={exists} isOwner={isOwner} storeId={storeId} setMsg={setMsg} reload={load} part="detect" />
      <Toast msg={msg} style={{ margin: "4px 0 0" }} />
    </section>
  );
}
