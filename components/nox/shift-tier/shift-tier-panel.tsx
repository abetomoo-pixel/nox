"use client";
// ★0292（旧 0221）（起票168・枝 shift-tier-1126）: 「営業時間・定休日」の中の出勤の時刻の段（D10＝シフトの設定の近く）。旗 MIG_0292_APPLIED の後ろでだけ描く（page 側で判定）。
//   段の表・今の期の段の一覧（手の直し・対象外・今すぐ判定）・作成済みのシフトをそろえる（D16）。
import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import * as t from "@/lib/nox/ui/theme";
import type { RealignPreview } from "@/lib/nox/shift/tier";
import { loadTierStore, tierRpc, type TierStoreState } from "./data";
import { RealignBox, TierPeriodList, TierTableEditor } from "./views";

export default function ShiftTierPanel({ stores }: { stores: { id: string; name: string }[] }) {
  const supabase = createClient();
  const [storeId, setStoreId] = useState(stores[0]?.id ?? "");
  const [st, setSt] = useState<TierStoreState | null>(null);
  const [ver, setVer] = useState(0);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<RealignPreview | null>(null);
  const load = useCallback(async () => { if (storeId) setSt(await loadTierStore(supabase, storeId)); }, [supabase, storeId]);
  useEffect(() => { void load(); setPreview(null); }, [load, ver]);
  const wrap = async <T,>(f: () => Promise<T>): Promise<T> => { setBusy(true); try { return await f(); } finally { setBusy(false); setVer((v) => v + 1); } };

  if (!storeId || !st) return null;
  return (
    <div data-shift-tier-panel="1">
      {stores.length > 1 && (
        <div style={{ margin: "16px 0 8px" }}>
          <select value={storeId} onChange={(e) => setStoreId(e.target.value)} style={t.input} aria-label="店">
            {stores.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </div>
      )}
      <TierTableEditor key={`tbl-${storeId}-${ver}`} rows={st.tiers} busy={busy}
        onSave={(d) => wrap(() => tierRpc.save(supabase, storeId, d))}
        onRemove={(id) => wrap(() => tierRpc.remove(supabase, id))} />
      {st.tiers.some((x) => x.is_active) && (
        <TierPeriodList periodKey={st.curKey} ranAt={st.run?.ran_at ?? null} tiers={st.tiers} casts={st.casts}
          assignments={st.assignments} prevAssignments={st.prevAssignments} excluded={st.excluded} busy={busy}
          onAssign={(c, tier, reason) => wrap(() => tierRpc.assign(supabase, c, st.curKey, tier, reason))}
          onExclude={(c, ex) => wrap(() => tierRpc.exclude(supabase, c, ex))}
          onRunNow={() => wrap(() => tierRpc.runNow(supabase, storeId))}
          realign={st.run ? (
            <RealignBox preview={preview} busy={busy}
              onPreview={async () => { const r = await tierRpc.preview(supabase, storeId, st.curKey); if ("err" in r) return r.err; setPreview(r); return null; }}
              onApply={(n) => wrap(() => tierRpc.realign(supabase, storeId, st.curKey, n))} />
          ) : null} />
      )}
    </div>
  );
}
