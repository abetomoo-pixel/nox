// ★裁定560（Agoora 2026-11-29・月 2 回払い）: 「前半分の支払い（1〜15 日）」の発行（店長・オーナー）。POST { storeId, period, idemKey, items: [{ castId, gross, method, note }] }。
//   画面から受けるのは「誰に・いくら・払い方・訳」だけ。見込みの額と内訳（suggested_gross／suggested_basis）は、この route が発行の直前にサーバで計算し直して関数に渡す
//   （画面の値は使わない＝お金が動く操作はサーバ再計算＋冪等キー＋1 取引＝CLAUDE.md 二重防御 4）。
//   書くのは関数 first_half_pay_issue_bulk だけ（★相談役 12/2 13:33: service_role だけが呼べる＝admin で呼ぶ・p_org_id／p_actor をサーバで渡す・関数も会社／actor の所属と役／店／課金／月 2 回の店／確定済みの月／1 人 1 か月 1 回／実績 を見る）。
//   p_idem_key は必ず送る（再送は今の行を返す）。部分成功なし。
//   ★裁定571（案 B-1）: 源泉 W1 と日数 D1 は画面からも route からも渡さない＝関数が額面・入店日／退店日・区分・税率表から計算して行に書く（サーバ再計算）。
import { NextResponse } from "next/server";
import { guardPayroll } from "@/lib/nox/payroll/route-guard";
import { buildFirstHalfSheet } from "@/lib/nox/payroll/first-half-sheet";
import { firstHalfBasisOf } from "@/lib/nox/payroll/first-half";

type RawItem = { castId?: unknown; gross?: unknown; method?: unknown; note?: unknown };
const METHODS = ["cash", "transfer", "other"];

export async function POST(req: Request) {
  // guardPayroll が body を 1 度読むので、先に写しから items を取る
  const raw = (await req.clone().json().catch(() => null)) as { items?: unknown } | null;
  const g = await guardPayroll(req);
  if (!g.ok) return NextResponse.json(g.body, { status: g.status });
  if (!g.idemKey) return NextResponse.json({ error: "idemKey required (uuid)" }, { status: 400 });
  const rawItems = raw?.items;
  if (!Array.isArray(rawItems) || rawItems.length === 0 || rawItems.length > 500) return NextResponse.json({ error: "bad items" }, { status: 400 });
  const items: { castId: string; gross: number; method: string; note: string | null }[] = [];
  for (const it of rawItems as RawItem[]) {
    if (!it || typeof it.castId !== "string" || !it.castId) return NextResponse.json({ error: "bad cast" }, { status: 400 });
    if (typeof it.gross !== "number" || !Number.isInteger(it.gross) || it.gross <= 0) return NextResponse.json({ error: "bad amount" }, { status: 400 });
    const method = typeof it.method === "string" && it.method ? it.method : "cash";
    if (!METHODS.includes(method)) return NextResponse.json({ error: "bad method" }, { status: 400 });
    const note = typeof it.note === "string" && it.note.trim() !== "" ? it.note.trim() : null;
    if (note != null && note.length > 200) return NextResponse.json({ error: "bad note" }, { status: 400 });
    items.push({ castId: it.castId, gross: it.gross, method, note });
  }
  if (new Set(items.map((x) => x.castId)).size !== items.length) return NextResponse.json({ error: "duplicate cast" }, { status: 409 });
  try {
    // 発行の直前に、見込みと上限をサーバで計算し直す（画面を開いてから時間がたっていても、行に残る見込みは発行の時点の値）
    const sheet = await buildFirstHalfSheet(g.admin, g.supabase, g.storeId, g.period);
    if (!sheet.enabled) return NextResponse.json({ error: "first half not enabled" }, { status: 409 });
    if (sheet.finalized) return NextResponse.json({ error: "period closed" }, { status: 409 });
    const at = new Date().toISOString();
    const by = new Map(sheet.rows.map((r) => [r.castId, r]));
    const pItems: Record<string, unknown>[] = [];
    for (const it of items) {
      const r = by.get(it.castId);
      if (!r) return NextResponse.json({ error: "bad cast" }, { status: 400 });
      if (!r.active) return NextResponse.json({ error: "inactive cast" }, { status: 409 });
      if (it.gross > r.cap && it.note == null) return NextResponse.json({ error: "note required", castName: r.castName, cap: r.cap }, { status: 400 });
      if (r.sumDaily != null && it.gross > r.sumDaily) return NextResponse.json({ error: "over actual", castName: r.castName, sumDaily: r.sumDaily }, { status: 400 }); // ★裁定572-3: 1〜15 日の実績を超える額は断る（訳でも通さない・関数も sum_daily で同じ柵）
      pItems.push({
        cast_id: it.castId, gross: it.gross, method: it.method, note: it.note,
        suggested_gross: r.suggested,
        suggested_basis: firstHalfBasisOf(g.period, { mode: r.mode, sumDaily: r.sumDaily, alreadyPaid: r.alreadyPaid, estimate: r.estimate, cap: r.cap, suggested: r.suggested, capped: r.capped, shiftCount: r.shiftCount, perShiftAmount: r.perShiftAmount }, r.d1, at), // ★裁定571: 源泉は送らない（関数が額面・D1・区分から計算する）
      });
    }
    // ★相談役 12/2 13:33: 関数は service_role だけが呼べる（payroll_finalize と同じ ACL）＝admin で呼ぶ。org はサーバ導出（guardPayroll の auth_org_id）・actor は users.id（finalize の route と同じ読み）
    const { data: actor, error: eA } = await g.admin.from("users").select("id").eq("auth_user_id", g.authUserId).single();
    if (eA || !actor) return NextResponse.json({ error: "actor resolve failed" }, { status: 500 });
    const { data, error } = await g.admin.rpc("first_half_pay_issue_bulk", { p_org_id: g.orgId, p_actor: actor.id, p_store_id: g.storeId, p_period: g.period, p_items: pItems, p_idem_key: g.idemKey });
    if (error) {
      const m = error.message;
      const status = m.includes("forbidden") ? 403 : (m.includes("already issued") || m.includes("period closed") || m.includes("duplicate cast") || m.includes("first half not enabled") || m.includes("inactive cast")) ? 409 : 400;
      return NextResponse.json({ error: m }, { status });
    }
    return NextResponse.json(data);
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
