// verify:nox-g10（門 10・相談役 12/12 23:40 の 1-a と d）: 先払いの後の扱い（指名・紹介・時間料金の字・開始の時刻の断り）と mig 0315 の形と 390 幅のメニュー。
//   見張り：レジの画面で payments.length を使う分岐の名簿（数と字）を pin する＝先払い（leave_id あり）を数えるか数えないかを分岐ごとに決めた後で、黙って増えたら赤。
import fs from "node:fs";
let pass = 0; const fails: string[] = [];
const check = (label: string, ok: boolean) => { if (ok) pass++; else fails.push(label); };
const rb = fs.readFileSync("app/(manage)/register/register-board.tsx", "utf8");
const flag = fs.readFileSync("lib/nox/rules-0175/flag.ts", "utf8");
const e2 = fs.readFileSync("lib/nox/register/e2-time.ts", "utf8");
const css = fs.readFileSync("app/globals.css", "utf8");
const mig = fs.readFileSync("supabase/migrations/0315_prepay_nom_referral.sql", "utf8").replace(/\r/g, "");

// (1) payments.length の分岐の名簿（12 か所＝コメント 2・座席の移動の paid 1・aGate／lineGate／nomPaidGate の旗 off の形 3・prepayOnly 1・paidFrozen 1・開始の時刻の直し 2・クリア 1・手順の段 1）
const PIN = [
  "payments.length > 0 でボタンを出さない",                       // コメント（行の削除）
  "paid: payments.length > 0, toKind",                              // 席の移動の確かめの字（先払いも入金に数える＝今のまま）
  ": payments.length > 0; // ★束 E（裁定583・0281）",              // aGate の旗 off の形
  ": payments.length > 0); // ★束 E（",                             // lineGate の旗 off の形
  "const nomPaidGate = mig0315On() ? payments.some((p) => !isPrepayRow(p)) : payments.length > 0;",
  "const prepayOnly = migLeaveYOn() && payments.length > 0 && payments.every((p) => isPrepayRow(p));",
  "const paidFrozen = mig0282On() && payments.length > 0;",          // 伝票の丸め（DB も先払いを数える＝今のまま）
  "!kioskNoms && payments.length === 0 && (",                       // 開始の時刻の直し（2 か所・止めたまま）
  "return n > 0 && payments.length === 0 && check?.status === \"open\"", // 商品をクリア（今のまま＝決め 477）
  "payments.length と allCovered のみを読む",                       // コメント（手順の段）
  "!allCovered && payments.length === 0 ? 1",                        // 手順の段
];
const n = rb.split("payments.length").length - 1;
check(`g10(1) レジの画面の payments.length は 12 か所（今 ${n}）`, n === 12);
for (const p of PIN) check(`g10(1) 名簿の分岐が在る：${p.slice(0, 50)}`, rb.includes(p));
check("g10(1) 開始の時刻の直しは 2 か所とも止めたまま", rb.split("!kioskNoms && payments.length === 0 && (").length - 1 === 2);
// (2) 指名・紹介は nomPaidGate・時間料金の字は aGate
check("g10(2) 指名の自動の行の止め（lockDerive）は nomPaidGate", rb.includes('const lockDerive = feeBusy || check.status !== "open" || nomPaidGate;'));
check("g10(2) 「入金後は指名料・同伴料の変更はできません」は nomPaidGate の時だけ", /\{nomPaidGate && check\.status === "open" && \([^\n]*\n[^\n]*\n\s*入金後は指名料・同伴料の変更はできません/.test(rb));
check("g10(2) 紹介を付ける・外すは !nomPaidGate", rb.includes('{check.status === "open" && !referral.frozen_at && !nomPaidGate && ('));
check("g10(2) 「入金済みのため時間料金は凍結されています」は aGate の時だけ（先払いだけの時は出さない）", /\{aGate [^\n]*\n\s*\? "入金済みのため時間料金は凍結されています（訂正は取消から）。"/.test(rb));
// (3) 開始の時刻の断りの字
check("g10(3) 断りの字は相談役の字のまま", e2.includes('export const STARTED_AT_PREPAY_NOTE = "先払いの後は開始の時刻を直せません（訂正は取消から）";'));
check("g10(3) 断りの字は先払いだけの時に 2 か所とも出す", rb.split("prepayOnly && <span data-started-fix-prepay=\"1\"").length - 1 === 2);
// (4) 旗
check("g10(4) MIG_0315_APPLIED は false（mig 0315 を本番に当てた後に true）", /export const MIG_0315_APPLIED = false;/.test(flag));
check("g10(4) mig0315On は案 Y の旗の後", flag.includes("export function mig0315On(): boolean { return override0315 ?? (MIG_0315_APPLIED && migLeaveYOn()); }"));
// (5) mig 0315 の形
check("g10(5) mig は begin と commit が 1 組", mig.split("\nbegin;\n").length === 2 && mig.split("\ncommit;\n").length === 2);
check("g10(5) 先頭のコメントに検証の貼り先証明", mig.includes("--     select 'nox-project-proof', count(*) from public.orgs;"));
check("g10(5) 指名の数え方に leave_id is null", mig.includes("select count(*) into v_paycnt from public.payments where check_id = p_check_id and leave_id is null;"));
check("g10(5) 紹介を外すの数え方に leave_id is null", mig.includes("select count(*) into v_paycnt from public.payments where check_id = v_chk.id and leave_id is null;"));
check("g10(5) 作り直すのは 2 本だけ（紹介を付ける・開始の時刻は触らない）", (mig.match(/CREATE OR REPLACE FUNCTION/g) ?? []).length === 2 && !/FUNCTION public\.check_referral_set|FUNCTION public\.check_set_started_at/.test(mig));
check("g10(5) 2 本とも anon と public から外し authenticated に戻す", mig.includes("revoke execute on function public.check_set_nominations(uuid, jsonb) from public, anon;") && mig.includes("grant execute on function public.check_set_nominations(uuid, jsonb) to authenticated;") && mig.includes("revoke execute on function public.check_referral_remove(uuid) from public, anon;") && mig.includes("grant execute on function public.check_referral_remove(uuid) to authenticated;"));
// (6) 390 幅のメニュー
check("g10(6) その他の操作のメニューは右寄せ・画面の幅を超えない", /\.nox-moreops-list \{ position: absolute; top: calc\(100% \+ 4px\); right: 0; left: auto; max-width: calc\(100vw - 16px\);/.test(css));
// (7) LP のフッターの利用規約のリンク（相談役 12/13 00:10）
for (const [f, k] of [["app/lp/page.tsx", "lp"], ["app/lp-next/page.tsx", "lp-next"]] as const) {
  const src = fs.readFileSync(f, "utf8");
  check(`g10(7) ${k} のフッターに利用規約（/terms）のリンク・プライバシーポリシーの前`, src.includes(`<Link href={TERMS_PATH} data-terms-link="${k}">利用規約</Link>`) && src.indexOf(`data-terms-link="${k}"`) < src.indexOf(`data-privacy-link="${k}"`) && src.includes('import { TERMS_PATH } from "@/lib/nox/terms";'));
}
if (fails.length) { console.error(`FAIL ${fails.length} 件 / pass ${pass}`); for (const f of fails) console.error(" - " + f); process.exit(1); }
console.log(`verify:nox-g10 ALL PASS (${pass} assertions)`);
