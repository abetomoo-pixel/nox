// ★裁定560（Agoora 2026-11-29・月 2 回払い）: 「前半分の支払い（1〜15 日）」の全員分の見込み（店長・オーナー）。POST { storeId, period } → 人ごとの見込みの額と内訳・上限・発行済みの印。
//   読むだけ（DB 書込なし・run も作らない）。権限は guardPayroll（owner 全店／manager 自店・給与の preview と同じ）。組み立ては lib/nox/payroll/first-half-sheet.ts。
//   月 1 回の店（鍵なし）は { enabled: false } だけを返す（下書きも日払いの表も読まない）＝給与の画面はこの route を呼ばない。
import { NextResponse } from "next/server";
import { guardPayroll } from "@/lib/nox/payroll/route-guard";
import { buildFirstHalfSheet } from "@/lib/nox/payroll/first-half-sheet";

export async function POST(req: Request) {
  const g = await guardPayroll(req);
  if (!g.ok) return NextResponse.json(g.body, { status: g.status });
  try {
    const sheet = await buildFirstHalfSheet(g.admin, g.supabase, g.storeId, g.period);
    return NextResponse.json(sheet);
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
