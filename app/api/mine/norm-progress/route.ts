// /mine ノルマ進捗（cast 本人専用・純参照＝DB 書き込みなし）。
// ★0160（裁定326-3・便 M2-1・2026-10-01）: 目標＝cast_quotas の当月行（本指名／場内／同伴／売上・NULL＝未設定・店が /casts で設定）。
//   旧 cast_norms（days／dohan／sales／shimei＋店フラグ）と loadPunch の出勤日数集計はこの route から外した（cast_norms 表・set_cast_norm は罰金系の結線のため DB は不触）。
// self ガード（/api/cast/invite と同型の厳しさ・ただし本人限定）:
//   ① 認証 401 → ② auth_role='cast' 以外 403 → ③ cast_id は auth_cast_id() でサーバ導出
//   （リクエスト入力を一切受けない GET＝他人の cast_id 指定は構造的に不可能）。
//   加えて全 SELECT/RPC を本人セッションで実行＝RLS パターン1・get_cast_sales の cast=本人スコープが物理保証。
// 集計定義（payroll と同一・SQL 再実装しない）:
//   - 期間 = 当月 'YYYY-MM'（営業日 cutoff 基準）。window は resolvePayrollWindow を再利用（period_bounds＋biz_cutoff_hm 既定 '06:00'）。
//   - hon/jonai/dohan/sales actual = get_cast_sales 月レンジ合算（collect.ts の合算と同型）。
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { bizDateOf } from "@/lib/nox/biz-date";
import { resolvePayrollWindow } from "@/lib/nox/payroll/window";
import { sumCastSales, type CastSalesRow } from "@/lib/nox/payroll/cast-sales"; // ★裁定346: 給与と同じ合算
import { createAdminClient } from "@/lib/supabase/admin"; // ★裁定347（0171）: プラン既定と店設定の読取（cast の RLS は comp_plans を読めない）
import { normAxesOf, normTargetsOf, planDefaultQuotaOf, resolveNormTargetsOf, resolveQuotaOf, shimeiScopeOf } from "@/lib/nox/store/norm-axes";
import type { Quota } from "@/lib/nox/mine/quota";
import { salesRpcOfSettings } from "@/lib/nox/payroll/sales-basis"; // ★287（Agoora 11/29・案 B）: 給与の判定と同じ売上（小計の店は小計）
import { loadAttendedDatesByCast } from "@/lib/nox/payroll/attend-days-load"; // ★門 17（484）
import { mig0201qOn } from "@/lib/nox/rules-0175/flag"; // ★287: 売上の基準（0201q の鍵）

export async function GET() {
  try {
    const supabase = await createClient();

    // ① 認証
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

    // ② cast ロール限定（manager/owner/staff は /mine の対象外＝この API も閉じる）
    const { data: role } = await supabase.rpc("auth_role");
    if (role !== "cast") return NextResponse.json({ error: "forbidden" }, { status: 403 });

    // ③ cast_id サーバ導出（auth.uid→users.auth_user_id→casts.user_id＝auth_cast_id() が DB 内で解決）
    const { data: castId } = await supabase.rpc("auth_cast_id");
    if (typeof castId !== "string") return NextResponse.json({ error: "no cast for caller" }, { status: 403 });

    // 自分の store（casts パターン1＝自行のみ可視）
    const { data: castRow, error: eCast } = await supabase.from("casts").select("store_id").eq("id", castId).single();
    if (eCast || !castRow?.store_id) return NextResponse.json({ error: `cast lookup failed: ${eCast?.message ?? "no store"}` }, { status: 500 });
    const storeId = castRow.store_id as string;

    // 当月 period（営業日 cutoff 基準）
    const { data: storeRow, error: eStore } = await supabase.from("stores").select("settings_json").eq("id", storeId).single();
    if (eStore) return NextResponse.json({ error: `store lookup failed: ${eStore.message}` }, { status: 500 });
    const settings = (storeRow?.settings_json ?? {}) as Record<string, unknown>;
    const cutoffHm = typeof settings.biz_cutoff_hm === "string" && settings.biz_cutoff_hm ? settings.biz_cutoff_hm : "06:00";
    const period = bizDateOf(new Date().toISOString(), cutoffHm).slice(0, 7);

    // payroll と同一の window（period_bounds＋cutoff）
    const win = await resolvePayrollWindow(supabase, storeId, period);

    // hon/jonai/dohan/sales = get_cast_sales 月レンジ合算（cast=本人スコープは RPC 内で物理保証）
    // ★287（Agoora 11/29・案 B）: 売上の基準が小計の店は get_cast_sales_subtotal（給与の collect と同じ選び方・同じ引数・同じ列・cast＝本人だけも同じ）＝ノルマの進捗が給与の判定と同じ売上になる。
    //   鍵の無い店（請求額）は get_cast_sales のまま＝返りも止まったときの文も今までと同じ。店の settings_json は上で本人のセッションで読んだ行（stores_select＝自店の 1 行）
    const salesRpc = salesRpcOfSettings(settings, mig0201qOn());
    const { data: salesRows, error: eSales } = await supabase.rpc(salesRpc, { p_store_id: storeId, p_from: win.periodStart, p_to: win.periodEnd });
    if (eSales) return NextResponse.json({ error: `${salesRpc} failed: ${eSales.message}` }, { status: 500 });
    // ★裁定346（便 N1013b）: 合算は給与の collect と同じ純関数（sumCastSales）＝ランキングの売上軸と同じ額。本人行だけに絞る（RPC が本人限定だが念のため照合）
    const actual = sumCastSales(((salesRows ?? []) as CastSalesRow[]).filter((r) => r.cast_id === castId)).get(castId) ?? { hon: 0, jonai: 0, dohan: 0, sales: 0 };

    // ★裁定511-9a（#262・2026-11-26 Agoora）: 目標の置き場は店の「ノルマ設定」の「キャスト別の目標」（cast_norms・当月・非 0＝個別）に 1 つ＝給与（collect.ts）と同じ解決
    //   （resolveNormTargetsOf＝個別の非 0＞プラン既定＞なし・採用 OFF の軸は出さない）。旧 cast_quotas（0160）は読まない（キャスト詳細の入力口は 511-9a で外した）。
    const admin = createAdminClient();
    const today = bizDateOf(new Date().toISOString(), win.cutoffHm);
    const [{ data: cpRows }, { data: storeSj }] = await Promise.all([
      admin.from("cast_plan").select("plan_id, valid_from, valid_to").eq("cast_id", castId).lte("valid_from", today).or(`valid_to.is.null,valid_to.gte.${today}`).order("valid_from", { ascending: false }).limit(1),
      admin.from("stores").select("settings_json").eq("id", storeId).maybeSingle(),
    ]);
    const planId = (cpRows ?? [])[0]?.plan_id as string | undefined;
    const { data: planRow } = planId ? await admin.from("comp_plans").select("norm_days_target, norm_dohan_target, norm_sales_target, norm_shimei_target").eq("id", planId).maybeSingle() : { data: null };
    const axes = normAxesOf(storeSj?.settings_json);
    const scope = shimeiScopeOf(storeSj?.settings_json);
    const { data: normRow } = await admin.from("cast_norms").select("days_target, dohan_target, sales_target, shimei_target").eq("cast_id", castId).eq("period", period).maybeSingle();
    const nr = (normRow ?? null) as { days_target: number | null; dohan_target: number | null; sales_target: number | string | null; shimei_target: number | string | null } | null;
    const pos = (v: number | string | null | undefined): number | null => { const n = Number(v ?? 0); return Number.isFinite(n) && n > 0 ? n : null; }; // cast_norms の 0＝個別なし（給与の resolveNormTargetsOf と同じ）
    const castQ: Partial<Quota> | null = nr ? { hon: pos(nr.shimei_target), jonai: null, dohan: pos(nr.dohan_target), sales: pos(nr.sales_target) } : null;
    const resolved = resolveQuotaOf(planDefaultQuotaOf(normTargetsOf(planRow ?? null), axes), castQ, axes, scope);
    // 出勤日数の軸＝目標は cast_norms（当月・個別＝非 0）＞プラン既定 norm_days_target（★裁定347 追補2）
    const daysT = resolveNormTargetsOf(normTargetsOf(planRow ?? null), { days: nr?.days_target ?? 0 }, axes);
    // ★門 17（484・9-2）: 出勤日数＝給与と同じ数え方（attendedDatesOf＝打刻の出勤日・予定の無い日を含む・記録を優先・当欠は数えない）。前＝出勤の打刻の営業日の数だけ（予定も記録も見ない）
    const daysActual = ((await loadAttendedDatesByCast(supabase, { storeId, month: period, settings, castId, from: win.periodStart, to: win.periodEnd })).get(castId) ?? []).length;
    const quota = { days: axes.days ? daysT.value.days : null, ...resolved.quota };
    const source = { days: axes.days ? daysT.source.days : null, ...resolved.source };

    if (salesRpc === "get_cast_sales_subtotal") return NextResponse.json({ period, quota, source, actual: { days: daysActual, ...actual }, salesBasis: "subtotal" }); // ★287: 小計の店だけ salesBasis を足す（カードが売上の軸を「売上（小計）」と出す）。請求額の店は下の行＝返りは今までと同じ
    return NextResponse.json({ period, quota, source, actual: { days: daysActual, ...actual } });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
