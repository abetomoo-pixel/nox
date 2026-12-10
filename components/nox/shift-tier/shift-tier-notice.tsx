"use client";
// ★0292（旧 0221）（起票168・枝 shift-tier-1126・D14＝店長とオーナー）: ホームのお知らせ枠の先頭に「段を付け替えました」の 1 枚（判定から 7 日間・保証時給の先例と同じ＝表に書かずに読んだ結果から出す）。
//   D16 のボタン（作成済みのシフトを新しい時刻にそろえる）と押す前の件数をここにも置く。旗 MIG_0292_APPLIED の後ろでだけ描く（dashboard 側で判定）。
import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { tierNoticeVisibleOf, type RealignPreview, type TierRunLike } from "@/lib/nox/shift/tier";
import { loadTierStore, tierRpc } from "./data";
import { RealignBox, ShiftTierNoticeView } from "./views";

export default function ShiftTierNotice({ storeId }: { storeId: string }) {
  const supabase = createClient();
  const [run, setRun] = useState<{ key: string; run: TierRunLike } | null>(null);
  const [preview, setPreview] = useState<RealignPreview | null>(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    const st = await loadTierStore(supabase, storeId);
    setRun(st.run && tierNoticeVisibleOf(st.run.ran_at, Date.now()) ? { key: st.curKey, run: st.run } : null);
  }, [supabase, storeId]);
  useEffect(() => { void load(); }, [load]);
  if (!run) return null;
  return (
    <ShiftTierNoticeView run={run.run} href="/master/business-hours#shift-tier"
      realign={(
        <RealignBox compact preview={preview} busy={busy}
          onPreview={async () => { const r = await tierRpc.preview(supabase, storeId, run.key); if ("err" in r) return r.err; setPreview(r); return null; }}
          onApply={async (n) => { setBusy(true); try { const r = await tierRpc.realign(supabase, storeId, run.key, n); if (!("err" in r)) setPreview(null); return r; } finally { setBusy(false); } }} />
      )} />
  );
}
