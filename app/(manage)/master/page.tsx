import { redirect } from "next/navigation";
import MasterBoard from "./master-board";
import { managePageGate } from "@/lib/nox/nav/page-gate";
import { createClient } from "@/lib/supabase/server";
import { currentStoreRowsOf } from "@/lib/nox/store/current-server"; // ★0203（12:00 の ■2-a）
import { mig0202bOn, mig0212On } from "@/lib/nox/rules-0175/flag";
import { inquiryCardShownOf } from "@/lib/nox/inquiry/labels"; // ★0212
import { getSessionRole } from "@/lib/nox/auth";
import { supportCardShownOf } from "@/lib/nox/support/grant-entry"; // ★起票152
import { MASTER_ENTRY_GROUPS, entryOpenOf, entryShownOf, entryHrefOf, entryMoreOf, entryTagsOf, setupEntryHrefOf } from "@/lib/nox/master/entries";
import { entryValuesOf } from "@/lib/nox/master/entry-values";
import { loadEntryRaw } from "@/lib/nox/master/entry-load-server";

export const dynamic = "force-dynamic";

// 設定の入口（経営者と店長。スタッフとキャストは master/layout.tsx が遮断）。
//
// ★設定の入口の便（相談役 12/25 15:30・15:50・15:55・紙 S2/設定の入口の便_前後案_1225.md）: 4 パネル × 9 入口 → 7 組 × 51 行。
//   行の正本＝lib/nox/master/entries.ts。先は今の画面だけ（URL の道は変えない）。値はサーバーで字にしてから渡す
//   ＝店長に使えない行の値・LINE の鍵・位置の値は画面へ渡らない。上の 4 つの数は外した（15:55 の決め 3＝数は行の 2 行目）。
//   設定の値・保存・権限・関数の呼び方は変えていない（読むだけ）。
export default async function MasterPage() {
  await managePageGate(); // ★教訓142（2026-11-11）: 柵（キャストの入場・規約・初期設定）はページの先頭で＝画面の移動でも効く
  const { role: r0 } = await getSessionRole();
  if (r0 !== "owner" && r0 !== "manager") redirect("/dashboard"); // 入口の遮断は layout が先（二重）
  const role = r0;
  const supabase = await createClient();
  const [{ data: rows }, { data: org }] = await Promise.all([
    currentStoreRowsOf<{ id: string; name: string; settings_json: Record<string, unknown> | null }>(supabase, "id, name, settings_json"), // ★0203: 今見ている店
    supabase.from("orgs").select("is_demo").limit(1).maybeSingle(), // RLS orgs_select＝自分の会社の 1 行
  ]);
  const store = rows?.[0];
  const isDemo = org?.is_demo === true;
  const supportOn = supportCardShownOf({ flag: mig0202bOn(), role, isDemo: org ? isDemo : true }); // ★起票152: 会社の行が読めない時は出さない（今と同じ）
  const inquiryOn = inquiryCardShownOf({ flag: mig0212On(), role }); // ★0212: 運営への問い合わせ（経営者と店長・旗の後ろ）
  const values = entryValuesOf(store ? await loadEntryRaw(supabase, store.id, { owner: role === "owner", supportOn }) : {}, role);
  const setupHref = setupEntryHrefOf(store?.id ?? "", store?.settings_json?.setup_done === true);

  // 店長の「サポート許可」は、経営者だけの行として灰色で出す（押せない）＝supportOn は経営者の時だけ見る
  const shown = { isDemo, supportOn: role === "manager" ? mig0202bOn() : supportOn, inquiryOn };
  const groups = MASTER_ENTRY_GROUPS.map((g) => ({
    key: g.key, label: g.label,
    rows: g.entries.filter((e) => entryShownOf(e, shown)).map((e) => {
      const open = entryOpenOf(e, role);
      return { key: e.key, href: !open ? null : e.key === "setup" ? setupHref : entryHrefOf(e, role), open, tags: entryTagsOf(e, role), more: entryMoreOf(e, role), value: values[e.key] ?? null };
    }),
  }));
  return <MasterBoard storeName={store?.name ?? ""} groups={groups} />;
}
