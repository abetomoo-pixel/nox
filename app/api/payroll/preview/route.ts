// 給与プレビュー: payOf を回すだけ（DB 書き込みなし・run_create もしない＝純参照・裁定D/論点4）。
// 参考値（確定時点で再計算が正）。未登録税区分は既定 '委託' で試算しつつ blockers に警告返し。
import { NextResponse } from "next/server";
import { guardPayroll } from "@/lib/nox/payroll/route-guard";
import { computePayrollDraft } from "@/lib/nox/payroll/core";
import { previewSyncOf } from "@/lib/nox/payroll/preview-sync"; // ★門 17（414）: 体の sync:false＝同期しない（一覧・日払いの窓）
import { shortfallSyncRowsOf } from "@/lib/nox/payroll/shortfall-sync"; // ★裁定324-4（便 L-2-4→P-4）: 不就労控除の同期（0159 適用済み＝失敗は error）

export async function POST(req: Request) {
  const sync = previewSyncOf(await req.clone().json().catch(() => null)); // ★門 17（414）: guardPayroll が体を読む前に写しで読む
  const g = await guardPayroll(req);
  if (!g.ok) return NextResponse.json(g.body, { status: g.status });
  try {
    // ★裁定272-1（0148）: draft run があるときだけ payroll_carryover_sync(run_id) を毎回呼ぶ（冪等・前期 payslip の adjustOverflow を carryover 行へ）。
    //   run が無ければ呼ばない（run_create はしない＝純参照のまま）。RPC 不在（手貼り前）はエラーを返して止まる（細工しない）。
    const { data: runRow } = await g.supabase.from("payroll_runs").select("id, status").eq("store_id", g.storeId).eq("period", g.period).maybeSingle();
    if (sync && runRow && runRow.status === "draft") { // ★門 17（414）: sync:false は同期しない
      const { data: n, error: eCo } = await g.supabase.rpc("payroll_carryover_sync", { p_run_id: runRow.id as string });
      if (eCo) return NextResponse.json({ error: `payroll_carryover_sync: ${eCo.message}` }, { status: 500 });
      console.log(`[payroll/preview] payroll_carryover_sync run=${runRow.id} period=${g.period} changed=${String(n)}`);
    }
    let draft = await computePayrollDraft(g.admin, g.supabase, g.storeId, g.period, { previewDefaults: true }); // ★G-1（12/6）: 同期で行が変われば計算し直す＝let
    // ★裁定324-4／追補2-2（便 L-2-4→P-4）: 店が 'shift' で draft run があるときだけ payroll_shortfall_sync(run_id, p_rows) を 1 回呼ぶ（冪等 upsert＋delete＝0159）。
    //   0159 適用済み（2026-09-30）＝probe（PGRST202 素通り）は撤去・失敗は preview の error（500）＝carryover_sync と同じ扱い。'punch' の店・run なしは呼ばない。
    let shortfallSynced: number | null = null;
    let shortfallChanged = false; // ★G-1（12/6）: 同期で行の中身が変わったか（画面が「調整控除」の一覧を読み直す合図）
    if (sync && draft.payTimeBasis === "shift" && runRow && runRow.status === "draft") { // ★門 17（414）
      // ★G-1（12/6）: 同期の前と後で、この run の不就労控除の行（キャスト・日・額・理由）を読み比べる＝関数の返り（upsert＋delete の数）は中身が同じでも行があれば 1 以上のため
      const sfSig = async () => JSON.stringify((await g.supabase.from("payroll_adjustments").select("cast_id, biz_date, amount, reason, target_shift_id").eq("run_id", runRow.id as string).eq("source", "shortfall").order("cast_id").order("biz_date")).data ?? []);
      const sfBefore = await sfSig();
      const { data: n, error: eSf } = await g.supabase.rpc("payroll_shortfall_sync", { p_run_id: runRow.id as string, p_rows: shortfallSyncRowsOf(draft.shortfall ?? []) });
      if (eSf) return NextResponse.json({ error: `payroll_shortfall_sync: ${eSf.message}` }, { status: 500 });
      shortfallSynced = Number(n);
      // ★G-1（12/6・相談役 12/6 21:09 の 3）: 同期で不就労控除の行の中身が変わったら計算し直す（確定＝finalize/route.ts:47 は返りの数で見る・こちらは中身で見る＝読み込みのたびに 2 回計算しない）。同期の前の行で描くと 1 回目の手取りに shortfall が入らない（12/5 の写し plate）
      shortfallChanged = (await sfSig()) !== sfBefore;
      if (shortfallChanged) draft = await computePayrollDraft(g.admin, g.supabase, g.storeId, g.period, { previewDefaults: true });
      console.log(`[payroll/preview] payroll_shortfall_sync run=${runRow.id} period=${g.period} changed=${String(n)}`);
    }
    return NextResponse.json({
      ...(draft.payTimeBasis === "shift" ? { payTimeBasis: "shift", shortfall: draft.shortfall ?? [], shortfallSynced, shortfallChanged } : {}), // ★324（便 L-2-4）: 'punch' はキーなし
      period: g.period,
      storeId: g.storeId,
      rows: draft.rows.map((r) => ({
        castId: r.castId,
        castName: r.castName,
        net: r.net,
        taxMode: r.taxMode,
        anomalyCount: r.anomalyCount,
        missingOutDates: r.missingOutDates, // ★N3 AV-4: 退勤の記録が無い勤務（表示のみ）
        ...(r.openBreakDates?.length ? { openBreakDates: r.openBreakDates } : {}), // ★0214: 休憩の終了なしの日（表示のみ）
        ...(r.noShiftDates?.length ? { noShiftDates: r.noShiftDates } : {}), // ★2026-11-17（相談役・通しの確かめ 20）: シフト無し出勤の日を下書きの画面にも渡す（旧＝渡していなかった＝確定前は印が一度も出なかった・計算は不変）
        ...(r.beforeJoinedDates?.length ? { beforeJoinedDates: r.beforeJoinedDates } : {}), // ★起票255（決め ウ）: 入店日より前の出勤の日を下書きの画面へ（要対応の赤の 1 行・確定のボタンを止める・計算は不変）
        breakdown: { pay: r.pay, extras: r.extras, ...(r.priorMonths?.length ? { prior_months: r.priorMonths } : {}) }, // ★0239（裁定511-8a）: 前の月の分の送り・前借り（ある行だけ＝finalize の凍結形と同じキー）
        arDeductTotal: r.arDeductTotal, // F2e-1 売掛天引き明細
        arCarriedTotal: r.arCarriedTotal,
        advDeductTotal: r.advDeductTotal, // F2e-2 前借り天引き
        advCarriedTotal: r.advCarriedTotal,
        okuriDeductTotal: r.okuriDeductTotal, // F2e-2 送り実費天引き（繰越なし）
        adjustmentsShown: r.adjustmentsShown, // ★裁定264-10: 右パネルの明細プレビューが finalize と同じ凍結形を合成するため
        adjustmentsHiddenTotal: r.adjustmentsHiddenTotal,
        dailyPaidGross: r.dailyPaidGross, dailyWithheld: r.dailyWithheld, dailyN: r.dailyN, // ★0156（309-6）: 右パネル「日払い済み ¥n（源泉既徴収 ¥m・k 件）」
        deductionOverridesApplied: r.deductionOverridesApplied, // ★0156（309-8）: 右パネル「固定控除」節の現在値
        ...(r.normProposal ? { normProposal: r.normProposal } : {}), // ★便 X13-I I-5: ノルマ未達の減額の提案

      })),
      blockers: draft.blockers,
      warnings: draft.warnings, // ★裁定98: sanction 二層ガードの警告（確定は止めない）
      incentives: draft.incentives, // #32 可視化: 総配分額・受給者数・warnEmptyPool
    });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
