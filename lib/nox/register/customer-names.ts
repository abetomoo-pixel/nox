// ★門 17（201・当てる形_門17_1214.md 1 節）: 会計だけのスタッフ（can_register あり・can_crm なし）にもレジでお客様の候補を出す。
//   customers の直読み（RLS＝staff は can_crm だけ）が 0 行の時だけ、customer_names_for_register（0318・id・名前・ふりがなだけ）に聞く。
//   オーナー・店長・顧客の権限のあるスタッフは直読みのまま（今と同じ）。関数が無い（0318 の前）・断られた（キャスト等）時は 0 行のまま＝今と同じ。
import type { SupabaseClient } from "@supabase/supabase-js";

export type RegisterCustomer = { id: string; name: string; furigana: string | null; tel: string | null };
/** 直読みが 0 行（読みの失敗ではない）の時だけ関数に聞く */
export const needNamesFallbackOf = (rows: readonly unknown[] | null | undefined, error: unknown): boolean => !error && (rows?.length ?? 0) === 0;
/** 関数の返り（電話の列は無い）を直読みと同じ形に（tel は null） */
export const namesAsCustomersOf = (rows: readonly { id: string; name: string; furigana: string | null }[]): RegisterCustomer[] => rows.map((r) => ({ id: r.id, name: r.name, furigana: r.furigana ?? null, tel: null }));

export async function registerCustomersOf(supabase: SupabaseClient, storeId: string): Promise<RegisterCustomer[]> {
  const c = await supabase.from("customers").select("id, name, furigana, tel").eq("store_id", storeId).eq("is_active", true).order("name");
  if (!needNamesFallbackOf(c.data, c.error)) return ((c.data ?? []) as RegisterCustomer[]);
  const f = await supabase.rpc("customer_names_for_register", { p_store_id: storeId, p_q: null });
  return f.error ? [] : namesAsCustomersOf((f.data ?? []) as { id: string; name: string; furigana: string | null }[]);
}
