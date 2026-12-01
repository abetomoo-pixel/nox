// レシート印刷 poll（F4b-2・認証外＝プリンタが定期 POST・LINE/Stripe webhook 同型）。
// 認証は URL パスの store_token のみ（rotate_store_token 発行の 24hex・printer_config 隔離テーブル照合）。
// フロー: print_claim（service_role・queued→printing の状態ガード付き claim）
//   → found:false / unknown_token / printer_disabled / serial_mismatch は全て 200 空ボディ
//     （★存在オラクル封じ＋プリンタが延々エラー retry しない形＝ePOS の「ジョブなし」応答）
//   → found:true は service_role で checks/check_lines(pay_group)/payments(pay_group)/stores を収集し
//     buildReceiptXml → Server Direct Print エンベロープ（BOM 無し）で返却。
// ★group_due は check-calc.ts（check_group_due の TS 鏡像・0035 discount 対応と同式）で算出:
//   check_group_due の EXECUTE は postgres のみ（内部専用 ACL）＝service_role から呼べないため。
//   closed 伝票は金額不変＝同式順算は決定的（権威コメントは check-calc.ts 冒頭）。
// 印刷確定は result route（print_result）＝ここでは printed にしない（printing 止まり）。
import { createAdminClient } from "@/lib/supabase/admin";
import { buildReceiptXml, type ReceiptLine, type ReceiptPayment } from "@/lib/nox/receipt";
import { buildPrintEnvelope, EMPTY_POLL_RESPONSE } from "@/lib/nox/print-envelope";
import { groupDueFull } from "@/lib/nox/check-calc"; // ★0152: 税設定＋客負担の紹介料込みの完全鏡像
import { mig0210On, firstVisitReceiptR1On } from "@/lib/nox/rules-0175/flag"; // ★0210（起票140）: 税・サ込みの行（all_in）は列のある本番でだけ読む
import { printedRegNoAtOf, checkBizDateOf, receiptCutoffOf } from "@/lib/nox/rules-0175/invoice-receipt"; // ★裁定536（決め 11・食い違い 118）: 登録番号は料金・会計の列と「登録済み」から ★119（決めの問い 119-1）: ＋登録日より前の会計は出さない

export const dynamic = "force-dynamic";

const XML_HEADERS = { "content-type": "text/xml; charset=utf-8" };
const emptyOk = () => new Response(EMPTY_POLL_RESPONSE, { status: 200, headers: XML_HEADERS });

// プリンタ POST のボディからシリアル名を寛容に拾う（ePOS の実フィールドは P4.6 実機確認＝薄層）。
async function extractSerial(req: Request): Promise<string | null> {
  try {
    const ct = req.headers.get("content-type") ?? "";
    if (ct.includes("application/json")) {
      const j = (await req.json()) as Record<string, unknown>;
      for (const k of ["Name", "name", "ID", "id", "serial"]) {
        if (typeof j[k] === "string" && (j[k] as string).trim()) return (j[k] as string).trim();
      }
      return null;
    }
    // x-www-form-urlencoded / multipart とも formData で読める
    const fd = await req.formData();
    for (const k of ["Name", "name", "ID", "id", "serial"]) {
      const v = fd.get(k);
      if (typeof v === "string" && v.trim()) return v.trim();
    }
    return null;
  } catch {
    return null;
  }
}

export async function POST(req: Request, ctx: { params: Promise<{ store_token: string }> }) {
  try {
    const { store_token } = await ctx.params;
    const serial = await extractSerial(req);
    const admin = createAdminClient();

    // 形式不正 token は RPC が raise（bad token）→ 無害応答へ落とす
    const { data: claim, error: eClaim } = await admin.rpc("print_claim", {
      p_store_token: store_token,
      p_serial: serial,
    });
    if (eClaim) return emptyOk();
    const c = claim as {
      ok: boolean; found?: boolean; job_id?: string; print_token?: string;
      check_id?: string; pay_group?: string; is_reprint?: boolean; reason?: string;
    };
    if (!c?.ok || !c.found || !c.check_id || !c.pay_group || !c.print_token) return emptyOk();

    // ── レシート素材の収集（service_role＝RLS バイパス・store_token で店は確定済み）──
    const [{ data: chk }, { data: lines }, { data: pays }] = await Promise.all([
      admin.from("checks")
        .select("id, store_id, closed_at, started_at, nom_type, service_rate, round_unit, round_mode, business_tax_status, price_display, tax_rounding") // ★119: started_at＝会計の営業日の予備（receipt_issue と同じ coalesce）
        .eq("id", c.check_id).single(),
      admin.from("check_lines")
        .select((mig0210On() ? "name_snapshot, qty, unit_price_snapshot, line_total, kind, sort_order, created_at, tax_category, fee_kind, block_no, all_in" : "name_snapshot, qty, unit_price_snapshot, line_total, kind, sort_order, created_at, tax_category, fee_kind, block_no") as "name_snapshot, qty, unit_price_snapshot, line_total, kind, sort_order, created_at, tax_category, fee_kind, block_no") // ★0210: 込みの行＝請求の鏡とレシートの書き方（案 R1）に渡す
        .eq("check_id", c.check_id).eq("pay_group", c.pay_group)
        .order("sort_order", { ascending: true }).order("created_at", { ascending: true }),
      admin.from("payments")
        .select("method, amount, tendered, paid_at")
        .eq("check_id", c.check_id).eq("pay_group", c.pay_group)
        .order("paid_at", { ascending: true }),
    ]);
    if (!chk || !lines || lines.length === 0) return emptyOk(); // 素材欠損＝この poll では刷らない（job は printing のまま→result 経路や運用で回収）

    const { data: store } = await admin.from("stores")
      .select("name, settings_json, invoice_status, invoice_reg_no, invoice_registered_on").eq("id", chk.store_id).single(); // ★裁定536（118）: 登録番号は列（料金・会計）から ★119: 登録日も
    const sj = (store?.settings_json ?? {}) as Record<string, unknown>;
    const sjs = (k: string) => (typeof sj[k] === "string" ? (sj[k] as string).trim() : "");

    // ★0152（裁定298-4／298-9）: 伝票の紹介（1 伝票 1 紹介）。客負担の amount は pay_group 'A' の請求に乗る＝group due と印字の両方へ渡す
    const { data: cref } = await admin.from("check_referrals").select("amount, burden").eq("check_id", c.check_id).maybeSingle();
    const referral = c.pay_group === "A" && cref ? { amount: cref.amount as number, burden: cref.burden as string } : undefined;
    const refCustomer = referral && referral.burden === "customer" ? referral.amount : 0;
    // group_due ＝ check-calc.ts の完全鏡像（税設定 3 値＋客負担の紹介料＝DB check_group_due と同式）
    const ls = lines as ReceiptLine[];
    const due = groupDueFull(ls, {
      service_rate: chk.service_rate as number,
      round_unit: chk.round_unit as number,
      round_mode: chk.round_mode as string,
      business_tax_status: chk.business_tax_status as string,
      price_display: chk.price_display as string,
      tax_rounding: chk.tax_rounding as string,
    }, refCustomer);

    const xml = buildReceiptXml({
      store: {
        name: (store?.name as string) ?? "",
        address: sjs("receipt_address"),
        tel: sjs("receipt_tel"),
        reg_no: printedRegNoAtOf(store, checkBizDateOf(chk, receiptCutoffOf(store?.settings_json))), // ★裁定536（118）: 「登録済み」の店だけ列の番号・それ以外は ""（行を出さない＝裁定90）。settings_json.invoice_reg_no は読まない ★119: 会計の営業日が店のインボイス登録日より前なら ""（receipt_issue と同じ判定）
        footer: sjs("receipt_footer"),
      },
      check: { id: chk.id as string, closed_at: chk.closed_at as string, nom_type: chk.nom_type as string },
      payGroup: c.pay_group,
      lines: ls,
      payments: (pays ?? []) as ReceiptPayment[],
      serviceRate: chk.service_rate as number,
      groupDue: due,
      referral, // ★0152
      isReprint: c.is_reprint === true,
      allInLayout: mig0210On() && firstVisitReceiptR1On() ? "r1" : null, // ★0210 v2（【F5】）: 案 R1 は税理士の答えの後（旗 FIRST_VISIT_RECEIPT_R1）
    });

    // BOM 無し（print-envelope.ts 冒頭の実機教訓）
    return new Response(buildPrintEnvelope(c.print_token, xml), { status: 200, headers: XML_HEADERS });
  } catch {
    return emptyOk(); // 認証外経路＝内部事情を漏らさない
  }
}
