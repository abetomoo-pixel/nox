/**
 * verify-nox-leave-share（束 E＝途中で帰るお客様・裁定583・mig 0281／0282・12/7・DB を使わない）:
 *   (1) 純関数（lib/nox/register/leave-early.ts）：この方の分の目安（E-Q4）＝README 3 節の例を 1 円まで・写す行の選び方（DB の check_leave_share の鏡）・会計の記号・時刻・断りの字
 *   (2) 画面の配線（register-board.tsx）：入口・窓（人数 −／＋・帰る時刻・目安・ボタン 2 つ・中央・字は折り返さない）・入金の窓の 1 行・止めは会計 A（9 (c)）・行の削除は行の会計（E-Q5）・旗
 *   (3) mig の形（0278〜0282）：単一トランザクション・表 check_leaves の標準型・二重防御・監査・冪等のキーは照合の後・0282 の固め
 *   (4) 0282 の画面：入金のあった伝票は伝票の丸め（dueSettingsOf の 4 つめ）・料金の字 3 か所
 */
import fs from "node:fs";
import { LEAVE_BTN_LABEL, LEAVE_SHARE_LABEL, LEAVE_RECORD_LABEL, LEAVE_EXCLUDE_NOTE, LEAVE_REMOVE_PAID_JA, leaveShareZeroNoteOf, leaveRemoveErrJa, leaveEstimateOf, leaveMovedLinesOf, leaveGroupOf, leftAtOf, hhmmOf, leaveErrJa, leavePayLineOf, type LeaveLine, type LeaveCheck } from "../lib/nox/register/leave-early";
import { dueSettingsOf } from "../lib/nox/rules-0175/rounding";
import { MIG_0281_APPLIED, MIG_0282_APPLIED, MIG_LEAVE_Y_APPLIED } from "../lib/nox/rules-0175/flag";
import { LEAVE_Y_EXCLUDE_NOTE, LEAVE_Y_BELOW_PREPAID_JA, leaveYEstimateOf, leaveYPresetsOf, leaveYLinesUntilOf, leaveYDiscPaidOf, leaveYErrJa, leaveYPayLineOf, type LeaveYLine } from "../lib/nox/register/leave-y"; // ★案 Y（12/9）
import { rpcErrJa } from "../lib/nox/ui/rpc-err";
import { taxSavedTextOf } from "../lib/nox/pricing/price-display-switch";
const src = (p: string) => fs.readFileSync(p, "utf8").replace(/\r/g, "");
let pass = 0; const fails: string[] = [];
const check = (label: string, ok: boolean, detail?: string) => { if (ok) pass++; else fails.push(`${label}${detail ? `: ${detail}` : ""}`); };

// (1) 純関数：README 3 節の店（サ料 20%・内税・100 円切上げ・セット 60 分 ¥5,000／人・延長 30 分 ¥3,000／人・VIP ¥2,000／人）
const S = { service_rate: 20, round_unit: 100, round_mode: "up", business_tax_status: "taxable", price_display: "tax_included", tax_rounding: "floor" };
const START = Date.UTC(2026, 11, 7, 11, 0); const at = (min: number) => START + min * 60_000; const iso = (min: number) => new Date(at(min)).toISOString();
const C: LeaveCheck = { started_at: iso(0), set_min: 60, ext_min: 30, time_per: "person", set_unit: "person", ext_unit: "person", vip_charge_unit: "person", vip_ext_snap: null };
const L = (id: string, fee_kind: string, unit: number, qty: number, o: Partial<LeaveLine> = {}): LeaveLine => ({ id, pay_group: "A", kind: fee_kind === "vip_charge" ? "charge" : "time", fee_kind, unit_price_snapshot: unit, qty, line_total: unit * qty, time_auto: true, block_no: 0, created_at: iso(0), ...o });
const set3 = L("s", "set", 5000, 3), vip3 = L("v", "vip_charge", 2000, 3), ext1 = L("e1", "extension", 3000, 3, { block_no: 1 }), ext2 = L("e2", "extension", 3000, 3, { block_no: 2 });
const est = (ls: LeaveLine[], n: number, min: number) => leaveEstimateOf(ls, C, S, n, at(min)).due;
check("ls(1-1) 3-1 ア：60 分の前に 1 人帰る＝セット 5,000＋サ 1,000＝6,000（試走の会計 B と同じ）", est([set3], 1, 59) === 6000, String(est([set3], 1, 59)));
check("ls(1-2) 3-2 ア（VIP つき）：セット 5,000＋VIP 2,000＋サ 1,400＝8,400", est([set3, vip3], 1, 59) === 8400, String(est([set3, vip3], 1, 59)));
check("ls(1-3) 延長の途中（75 分）：セット＋延長 #1（60 分に始まった）＝8,000＋サ 1,600＝9,600", est([set3, ext1], 1, 75) === 9600, String(est([set3, ext1], 1, 75)));
check("ls(1-4) E-Q2：帰る時刻を 65 分に直す（100 分の伝票）＝#2（90 分に始まった）は含めない＝9,600", est([set3, ext1, ext2], 1, 65) === 9600 && est([set3, ext1, ext2], 1, 95) === 13200, `${est([set3, ext1, ext2], 1, 65)}・${est([set3, ext1, ext2], 1, 95)}`);
check("ls(1-5) ちょうど延長の始まり（60 分）に帰る＝その延長は含めない（始まり ≥ 帰る時刻）", est([set3, ext1], 1, 60) === 6000);
check("ls(1-6) 2 人帰る＝1 人分×2（セット 10,000＋サ 2,000＝12,000）・人数単位でない店（卓）は写さない＝0", est([set3], 2, 30) === 12000 && leaveEstimateOf([set3], { ...C, set_unit: "table" }, S, 1, at(30)).due === 0);
const join = L("j", "set", 5000, 1, { time_auto: false, block_no: null });
const mv = leaveMovedLinesOf([join, set3, L("x", "drink", 1500, 3, { time_auto: false, block_no: null })], C, 1, at(30));
check("ls(1-7) セットは 1 行だけ（自動の行を先・合流のセットの行は写さない）・ドリンクは含めない・数量が帰る人数以下の行は写さない", mv.length === 1 && mv[0].id === "s" && mv[0].qty === 1 && mv[0].line_total === 5000 && mv[0].pay_group === "B" && mv[0].time_auto === false && mv[0].block_no === null);
const manualExt = L("m", "extension", 3000, 3, { time_auto: false, block_no: null, created_at: iso(70) });
check("ls(1-8) 手動の延長は行を足した時刻で見る（70 分に足した延長は 65 分に帰った人に含めない・75 分なら含める）", leaveMovedLinesOf([set3, manualExt], C, 1, at(65)).length === 1 && leaveMovedLinesOf([set3, manualExt], C, 1, at(75)).length === 2);
check("ls(1-9) 会計の記号＝B〜F の空いている最初・全部使っていれば null", leaveGroupOf(["A"]) === "B" && leaveGroupOf(["A", "B", "D"]) === "C" && leaveGroupOf(["A", "B", "C", "D", "E", "F"]) === null);
const now = new Date(2026, 11, 8, 0, 10).getTime();
check("ls(1-10) 帰る時刻：今より前は同じ日・今より先は前の日（日付をまたいだ営業）・字が変なら null・HH:MM", leftAtOf("00:05", now) === new Date(2026, 11, 8, 0, 5).getTime() && leftAtOf("23:50", now) === new Date(2026, 11, 7, 23, 50).getTime() && leftAtOf("25:00", now) === null && leftAtOf("x", now) === null && hhmmOf(new Date(2026, 11, 7, 9, 5).getTime()) === "09:05");
check("ls(1-11) 断りの字（A の入金・入金のある会計・人数・時刻・会計の数）", leaveErrJa("has payments").includes("会計（A）に入金") && leaveErrJa("group paid").includes("入金があります") && leaveErrJa("bad share").includes("1 名少ない") && leaveErrJa("bad left_at").includes("入店から今まで") && leaveErrJa("bad group").includes("F まで"));
check("ls(1-12) 字：入口「途中で帰る」・ボタン 2 つ・含めない物（ボトル・ドリンク）・行の削除（E-Q5）・入金の窓の 1 行", LEAVE_BTN_LABEL === "途中で帰る" && LEAVE_SHARE_LABEL === "記録して、この額を入金する" && LEAVE_RECORD_LABEL === "記録だけする" && LEAVE_EXCLUDE_NOTE.includes("ボトル・ドリンクなどは目安に含めません") && LEAVE_REMOVE_PAID_JA === "入金のあった会計の行は消せません" && leavePayLineOf(1, new Date(2026, 11, 7, 21, 30).toISOString()) === "途中でお帰りの方の分（1名・21:30）の会計です。");
check("ls(1-13) 12/9 頼み 1 の d：目安の窓の字＝入金の窓では少なくだけ直せる（上へは注文か明細で移す）・「入金の窓で額を直せます」は使わない", LEAVE_EXCLUDE_NOTE === "ボトル・ドリンクなどは目安に含めません。入金の窓では額を少なくだけ直せます（足す時は、注文か明細でこの方の会計に移してから）。" && !LEAVE_EXCLUDE_NOTE.includes("入金の窓で額を直せます"));

// (2) 画面の配線
const rb = src("app/(manage)/register/register-board.tsx");
check("ls(2-1) 旗：MIG_0281_APPLIED・MIG_0282_APPLIED は true（★12/8 0278〜0282 を当てた後・裁定596 の旗の便の張り替え）・入口と窓は mig0281On() の時だけ", MIG_0281_APPLIED === true && MIG_0282_APPLIED === true && rb.includes("{mig0281On() && check.status === \"open\" && !orderOnly && (check.people ?? 0) >= 2 && !aGate && (") && rb.includes("{leaveOpen && check && mig0281On() && (() => {"));
check("ls(2-2) 入口：卓の人数の隣・data-leave-open・押すと人数 1・時刻は今", rb.includes('data-leave-open="1"') && rb.includes("setLeaveN(1); setLeaveTime(hhmmOf(mig0284On() ? Math.max(Date.now(), new Date(check.started_at).getTime()) : Date.now()));") /* ★束 E-2（0284・食い違い 384）: 入店が先の卓は入店の時刻（旗 false の間は今） */ && rb.indexOf('data-leave-open="1"') > rb.indexOf('aria-label="人数を増やす">＋</button>'));
check("ls(2-3) 窓：人数 −／＋（1〜今の人数−1）・帰る時刻（共通部品 TimeInput・当日 23 時まで）・この方の分の目安・含めない物の字", rb.includes('data-leave-minus="1"') && rb.includes('data-leave-plus="1"') && rb.includes("leaveN >= ppl - 1") && rb.includes("<TimeInput value={leaveTime} onChange={setLeaveTime} maxHour={23} nextDayMark={false}") && rb.includes("この方の分の目安") && rb.includes("{yOn ? LEAVE_Y_EXCLUDE_NOTE : LEAVE_EXCLUDE_NOTE}") /* ★案 Y（12/9）: 旗 false は今の字のまま */);
check("ls(2-4) ボタン 2 つ：中央（justifyContent center）・字は折り返さない（nowrap）・「記録して、この額を入金する」「記録だけする」", (() => { const a = rb.indexOf('justifyContent: "center", gap: 10 }}>', rb.indexOf("data-leave-msg")), b = rb.indexOf('data-leave-share="1"'), c = rb.indexOf("{LEAVE_SHARE_LABEL}</button>"), d = rb.indexOf('data-leave-record="1"'), e = rb.indexOf("{LEAVE_RECORD_LABEL}</button>"); return a > 0 && a < b && b < c && c < d && d < e && e - a < 1200; })() && (rb.match(/\.\.\.nowrap \}\} data-leave-(share|record)/g) ?? []).length === 2);
check("ls(2-5) 送る RPC：check_leave_share（p_group・p_n・p_left_at・p_idem_key）／check_leave_record（p_n・p_left_at・p_idem_key）・キーは押すたびに新しい", rb.includes('supabase.rpc("check_leave_share", { p_check_id: check.id, p_group: g, p_n: leaveN, p_left_at: leftIso, p_idem_key: key })') && rb.includes('supabase.rpc("check_leave_record", { p_check_id: check.id, p_n: leaveN, p_left_at: leftIso, p_idem_key: key })') && rb.includes("const key = crypto.randomUUID();"));
check("ls(2-6) 記録して入金の後：その会計の入金の窓を開く（額＝サーバの due_g・入金のキーは新しい）", rb.includes("const dueG = Number((data as { due_g?: number } | null)?.due_g ?? 0);") && rb.includes("setPayGroup(g); setPayAmount(dueG);") && rb.includes("payIdemRef.current = null; setPayModal(true);"));
check("ls(2-6b) ★h25 の小さい直し（食い違い 410）：記録して入金の後、サーバの due_g が 0 の時は入金の窓を開かず知らせだけ（居続けの rest > 0 と同じ守り）・字", rb.includes("if (dueG > 0) { setPayGroup(g); setPayAmount(dueG);") && rb.includes('else setMsg({ to: MSG_DETAIL, kind: "ok", text: leaveShareZeroNoteOf(leaveN, leaveTime), parts: true });') && leaveShareZeroNoteOf(1, "19:44") === "途中でお帰り 1名（19:44）を記録しました。この方の分は ¥0 のため、入金はありません");
check("ls(2-6c) ★h25 の小さい直し（食い違い 410・相談役 12/10）：¥0 の知らせは描く所で文と区切りで分けて並べる（字は leaveShareZeroNoteOf の 1 本のまま・ほかの知らせは今のまま）", rb.includes('type Notice = { to: string; text: string; kind: "ok" | "bad"; parts?: true };') && rb.includes("{msg.parts ? <NoteParts text={msg.text} /> : msg.text}") && rb.includes("function NoteParts({ text, cuts = [] }"));
check("ls(2-7) 入金の窓の 1 行（途中で帰った方の会計）・記録の読み（旗 true の時だけ check_leaves）", rb.includes('data-pay-leave-line="1"') && rb.includes("{leavePayLineOf(lv.n, lv.left_at)}") && rb.includes('if (mig0281On()) { const { data: lv } = await supabase.from("check_leaves")'));
check("ls(2-7b) 12/9 頼み 1 の c：入金の窓の 1 行＝先払いの時刻が帰る時刻と同じ分なら「（先払い）」（時刻を重ねない）・違う時は「（先払い HH:MMまで）」のまま", rb.includes('hhmmOf(new Date(lv.paid_until).getTime()) === hhmmOf(new Date(lv.left_at).getTime()) ? "（先払い）" : `（先払い ${hhmmOf(new Date(lv.paid_until).getTime())}まで）`'));
check("ls(2-7c) 12/9（相談役・画面だけ）：途中で帰る方の会計（記録して入金の会計）の入金の窓に「売掛」を出さない・前の窓で売掛を選んだままでも現金へ戻す（12/3 の決め）・ふつうの入金の窓は arEnabled のまま", rb.includes('...(arEnabled && !yPre && !(mig0281On() && leaves.some((x) => x.mode === "share" && x.pay_group === g)) ? [["ar", METHOD_LABEL.ar]] : [])') /* ★案 Y（門 7）: 先払いの窓（yPre）も売掛を出さない */ && rb.includes('if (payModal && payMethod === "ar" && ((mig0281On() && leaves.some((x) => x.mode === "share" && x.pay_group === (payGroup || "A"))) || (migLeaveYOn() && prepay))) setPayMethod("cash");'));
check("ls(2-7d) 12/9（Agoora「先払いでいい」）：卓のボタン「◯時で終わり」→「先払い」・決めた後は「先払い HH:MMまで」・窓の題「何時までの分を先払いしますか」", rb.includes('{check.end_at ? `先払い ${hhmmOf(new Date(check.end_at).getTime())}まで` : "先払い"}') && rb.includes('>何時までの分を先払いしますか<HelpQ spot="ext.prepay_end" /></h3>') && !rb.includes('"◯時で終わり"') && !rb.includes("何時で終わりますか"));
check("ls(2-8) 止めは会計 A（9 (c)）：人数 −／＋・延長（自動と手動）・時間の反映・席の移動は aGate（旗 false は今の payments.length > 0）", rb.includes('const aGate = mig0281On() ? payments.some((p) => !isPrepayRow(p) && (p.pay_group || "A") === "A") : payments.length > 0;') && rb.includes("const isPrepayRow = (p: Payment) => migLeaveYOn() && !!p.leave_id;") /* ★案 Y（12/9）: 途中で帰る方の先払いは数えない（DB の check_group_paid と同じ・旗 false は今と同じ判定） */ && (rb.match(/\baGate\b/g) ?? []).length >= 14 && rb.includes("disabled={peopleBusy || aGate || (check.people ?? 0) <= 1}") && rb.includes("const extDisabled = aGate;") && rb.includes("timeMode === \"auto\" && !aGate) void applyTimeCharge();"), String((rb.match(/\baGate\b/g) ?? []).length));
check("ls(2-9) E-Q5：行の削除と付け替えはその行の会計に入金がある時だけ止める・字「入金のあった会計の行は消せません」・明細の注も旗で", rb.includes("disabled={lineGate(l.pay_group) || (mig0283On() && removeBlockedByCopyOf(l, copies, paidGroupSet) != null)") /* ★束 E-2（頼み 2-c）: 写した行で先に止める（旗 0283） */ && rb.includes("l.time_auto || isDisc || lineGate(l.pay_group) ||") && rb.includes('(mig0281On() ? leaveRemoveErrJa(error.message ?? "") : null) ?? rpcErrJaCommon(error.message)') /* ★版 5（裁定596） */ && rb.includes('明細<HelpQ spot="check.lines" /></h3>')); // ★字の便 2: 明細の注は［？］NX-0135 の答えへ
check("ls(2-10) E-Q6：承認の断り 'group paid' の字", rb.includes('if (msg.includes("group paid")) return "入金のあった会計には値引きできません";'));

// (3) mig の形
const M = (n: string) => src(fs.readdirSync("supabase/migrations").filter((f) => f.startsWith(n + "_")).map((f) => "supabase/migrations/" + f)[0]);
for (const n of ["0278", "0279", "0280", "0281", "0282"]) { const m = M(n); check(`ls(3-${n}) ${n}：単一トランザクション（begin; と commit; が 1 つずつ・頭の注に番号）`, (m.match(/^begin;$/gm) ?? []).length === 1 && (m.match(/^commit;$/gm) ?? []).length === 1 && m.startsWith(`-- ${n}_`)); }
const m80 = M("0281"), m81 = M("0282");
const ord = ["create table public.check_leaves", "create index check_leaves_check_idx", "alter table public.check_leaves enable row level security", "create policy check_leaves_select on public.check_leaves for select to authenticated", "create policy check_leaves_select_kiosk", "revoke all on table public.check_leaves from public, anon, authenticated;", "grant select on table public.check_leaves to authenticated;"].map((s) => m80.indexOf(s));
check("ls(3-1) 表 check_leaves の標準型：表→索引→RLS→SELECT ポリシー 2（一般と端末）→revoke all→grant select だけ・書込のポリシーは無い", ord.every((x, i) => x > 0 && (i === 0 || x > ord[i - 1])) && !/create policy check_leaves_\w+ on public\.check_leaves for (insert|update|delete|all)/.test(m80) && !/grant (insert|update|delete|all)[^;]*check_leaves/.test(m80), ord.join(","));
for (const fn of ["check_leave_share", "check_leave_record"]) {
  const body = m80.slice(m80.indexOf(`CREATE OR REPLACE FUNCTION public.${fn}(`), m80.indexOf("$function$;", m80.indexOf(`CREATE OR REPLACE FUNCTION public.${fn}(`)));
  const iNull = body.indexOf("if public.auth_org_id() is null and public.auth_kiosk_register_store_id() is null then"), iRole = body.indexOf("perform public.assert_cast_register_level2();"), iIdem = body.indexOf("from public.check_leaves lv where lv.idem_key = p_idem_key");
  check(`ls(3-2) ${fn}：二重防御（冒頭の null の柵・revoke public, anon・grant authenticated）・冪等のキーは役の照合の後・監査・A の入金で断る・帰る時刻の柵`, iNull > 0 && iNull - body.indexOf("\nbegin\n") < 10 && iRole > iNull && iIdem > iRole && body.includes(`perform public.audit_log_write('${fn}'`) && body.includes("if public.check_group_paid(p_check_id, 'A') then raise exception 'has payments'") && body.includes("raise exception 'bad left_at'")
    && m80.includes(`revoke execute on function public.${fn}(`) && new RegExp(`revoke execute on function public\\.${fn}\\([^)]*\\) from public, anon;`).test(m80) && new RegExp(`grant execute on function public\\.${fn}\\([^)]*\\) to authenticated;`).test(m80));
}
check("ls(3-3) E-Q2／E-Q3：check_time_charge_apply は記録だけで帰った人数を数える（セット＝全部・延長と VIP 料金（延長）＝ブロックの始まりより後に帰った人）", m80.includes("then coalesce(v_chk.people, 1) + v_rleft else 1 end;") && (m80.match(/lv\.left_at > v_chk\.started_at \+ make_interval\(mins => v_chk\.set_min \+ \(v_k - 1\) \* v_chk\.ext_min\)/g) ?? []).length === 2 && m80.includes("v_fee_k, v_ek,") && m80.includes("v_fee_k * v_ek,"));
check("ls(3-4) E-Q5・E-Q6：行の削除は行の会計の入金で・承認の値引き（直接と申請の承認）は 'group paid'", m80.includes("if public.check_group_paid(v_chk.id, coalesce(v_line.pay_group, 'A')) then raise exception 'has payments'") && m80.includes("if public.check_group_paid(p_check_id, v_grp) then raise exception 'group paid'") && m80.includes("if public.check_group_paid(v_ap.check_id, coalesce(v_ap.pay_group, 'A')) then raise exception 'group paid'"));
check("ls(3-5) 写す行の選び方が画面の目安と同じ（セットと入店の VIP は 1 行・帰る時刻より後に始まった延長は写さない・数量が人数より多い行だけ）", m80.includes("continue when v_set_done; v_set_done := true;") && m80.includes("continue when v_vip_done; v_vip_done := true;") && m80.includes("v_after := v_bstart >= v_left;") && m80.includes("and l.qty > p_n"));
check("ls(3-6) 0282：最初の入金の前に丸めと手数料の率を伝票に固める・2 回目から固めた率・残額は入金があれば伝票の丸め", m81.includes("alter table public.checks add column pay_fee_rates_snap jsonb;") && m81.includes("if not exists (select 1 from public.payments p where p.check_id = p_check_id) then\n    update public.checks c set round_unit = s.round_unit, round_mode = s.round_mode, pay_fee_rates_snap") && m81.includes("coalesce(v_feesnap, coalesce(v_settings, '{}'::jsonb)->'pay_fee_rates')->>v_fkey") && m81.includes("and not exists (select 1 from public.payments p where p.check_id = c.id);"));

// ★版 4（裁定594-a）→★版 5（裁定596）: 写した行に写す元の行の id（check_lines.leave_src_line_id・前の版の伝票も）・延長の取消と訂正は写した行の会計に入金があれば 'group paid'・無ければ取消は一緒に消し、訂正は同じ単価に
{
  const fnOf = (fn: string) => m80.slice(m80.indexOf(`CREATE OR REPLACE FUNCTION public.${fn}(`), m80.indexOf("$function$;", m80.indexOf(`CREATE OR REPLACE FUNCTION public.${fn}(`)));
  const cx = fnOf("check_ext_cancel"), cr = fnOf("check_ext_correct"), ls = fnOf("check_leave_share");
  check("ls(3-7) 594-a・596：列 check_lines.leave_src_line_id（check_lines への参照・on delete は既定＝元の行だけ消えて写した行が残る消し方は DB が断る）を 0281 で足し、check_leave_share が写す行に元の行の id を入れる",
    m80.includes("alter table public.check_lines add column leave_src_line_id uuid constraint check_lines_leave_src_line_id_fkey references public.check_lines(id);") && ls.includes("fee_rate, all_in, leave_src_line_id)") && ls.includes("r.all_in, r.id);") && !m80.includes("add column leave_ext_id"));
  check("ls(3-8) 594-a：check_ext_cancel は写した行の会計に入金があれば 'group paid'（A の柵の後）・無ければ写した行も一緒に消す（監査の前の行も）・ACL は 0280 と同じ",
    cx.length > 0 && cx.indexOf("l.leave_src_line_id in (v_ext.line_id, v_ext.vip_line_id) and public.check_group_paid(v_chk.id, coalesce(l.pay_group, 'A'))) then") > cx.indexOf("if public.check_group_paid(v_chk.id, 'A') then raise exception 'has payments'") && cx.split("or l.leave_src_line_id in (v_ext.line_id, v_ext.vip_line_id))").length - 1 === 2
    && m80.includes("revoke execute on function public.check_ext_cancel(uuid, text) from public, anon;\ngrant execute on function public.check_ext_cancel(uuid, text) to authenticated, service_role;"));
  check("ls(3-9) 594-a：check_ext_correct も同じ柵（写した延長の行の会計に入金があれば 'group paid'）・無ければ写した行も同じ単価・額・名前（数量はそのまま）",
    cr.length > 0 && cr.includes("l.leave_src_line_id = v_ext.line_id and l.fee_kind = 'extension' and public.check_group_paid(v_chk.id, coalesce(l.pay_group, 'A'))) then") && cr.includes("set unit_price_snapshot = v_efee, line_total = v_efee * l.qty,") && cr.includes("|| '（途中でお帰り ' || l.qty || '名）'")
    && m80.includes("revoke execute on function public.check_ext_correct(uuid, uuid, text) from public, anon;\ngrant execute on function public.check_ext_correct(uuid, uuid, text) to authenticated, service_role;"));
  const rl = fnOf("check_remove_line");
  check("ls(3-10) 596：check_remove_line は元の行から写した行の会計に入金があれば 'group paid'（行の会計の柵の後）・反映が作る行（time_auto・block_no）は写した行があれば 'time line'・手で足した行は写した行も同じ文で消す・写した行が無い時の監査は今と同じ",
    rl.length > 0 && rl.indexOf("where l.leave_src_line_id = p_line_id and public.check_group_paid(v_chk.id, coalesce(l.pay_group, 'A'))) then") > rl.indexOf("if public.check_group_paid(v_chk.id, coalesce(v_line.pay_group, 'A')) then raise exception 'has payments'")
    && rl.includes("if (coalesce(v_line.time_auto, false) or v_line.block_no is not null) and exists (select 1 from public.check_lines l where l.leave_src_line_id = p_line_id) then") && rl.includes("delete from public.check_lines where id = p_line_id or leave_src_line_id = p_line_id;")
    && rl.includes("to_jsonb(v_line) || case when jsonb_array_length(v_copies) > 0 then jsonb_build_object('leave_copies', v_copies) else '{}'::jsonb end, null, v_chk.store_id);"));
  check("ls(3-11) 596：画面の断りの字 2 つ（支払い済みの分がある行・写した分がある時間の行）と 'has payments' の字は今のまま", leaveRemoveErrJa("group paid") === "途中でお帰りの方が支払い済みの分がある行は、消せません" && leaveRemoveErrJa("time line") === "途中でお帰りの方の会計に写した分がある時間の行は、消せません" && leaveRemoveErrJa("has payments") === "入金のあった会計の行は消せません" && leaveRemoveErrJa("forbidden") === null);
}

// (4) 0282 の画面
const ck = { round_unit: 100, round_mode: "up", status: "open" }, st = { round_unit: 1000, round_mode: "up" };
check("ls(4-1) dueSettingsOf：入金が無い開いた伝票は店の今の丸め・入金があれば伝票の丸め（4 つめ）・旗 false の呼び方は今のまま", dueSettingsOf(ck, st, true).round_unit === 1000 && dueSettingsOf(ck, st, true, true).round_unit === 100 && (rb.match(/dueSettingsOf\(check, estStore, rules0175On\(\), paidFrozen\)/g) ?? []).length === 6 && rb.includes("const paidFrozen = mig0282On() && payments.length > 0;"));
const pbd = src("app/(manage)/master/pricing/pricing-board.tsx");
check("ls(4-2) 料金の字 3 か所（旗 true の時）：カード手数料の保存・税設定の保存・税設定の注", pbd.includes("（入金のまだ無い伝票は次の入金から。入金のあった伝票は最初の入金の時の率のままです）") && pbd.includes("setTaxMsg(taxSavedTextOf(rules0175On(), mig0282On()));") && pbd.includes("（丸め設定は、入金のまだ無い開卓済みの伝票に次の会計から適用。入金のあった伝票は最初の入金の時のまま）") && taxSavedTextOf(true, true).includes("入金のあった伝票は最初の入金の時の丸めのまま") && taxSavedTextOf(true) === taxSavedTextOf(true, false));
check("ls(4-3) 入金の窓の手数料の率：入金のあった伝票は伝票に固めた率（pay_fee_rates_snap）", rb.includes("const payFeeRates = mig0282On() && (check as { pay_fee_rates_snap?: unknown }).pay_fee_rates_snap ? payFeeRatesOf({ pay_fee_rates: (check as { pay_fee_rates_snap?: unknown }).pay_fee_rates_snap }) : payFeeRatesStore;"));

// (5) ★案 Y（12/9・Agoora「始めていい」）: 割り勘の目安・同じ伝票（会計 A）への先払い（mig 03yy・旗 MIG_LEAVE_Y_APPLIED）
{
  const S5 = { service_rate: 20, round_unit: 1000, round_mode: "up", business_tax_status: "taxable", price_display: "tax_excluded", tax_rounding: "floor" };
  const T5 = Date.parse("2026-12-09T21:00:00+09:00"); const at5 = (m: number) => new Date(T5 + m * 60_000).toISOString(); const C5 = { started_at: at5(0), set_min: 60, ext_min: 30 };
  const set5 = (n: number): LeaveYLine => ({ kind: "time", fee_kind: "set", pay_group: "A", line_total: 7000 * n, time_auto: true, block_no: 0, created_at: at5(0) });
  const it5 = (amt: number, m: number, g = "A"): LeaveYLine => ({ kind: "custom", fee_kind: null, pay_group: g, line_total: amt, time_auto: false, block_no: null, created_at: at5(m) });
  const e5 = (ls: LeaveYLine[], n: number, p: number, paidA = 0) => leaveYEstimateOf({ lines: ls, check: C5, settings: S5, leftAtMs: T5 + 40 * 60_000, n, people: p, paidA, restA: 1_000_000 }).est;
  check("ls(5-1) 旗：MIG_LEAVE_Y_APPLIED は true（0307 を本番に当てて検証の全行が ok の後＝2026-12-12 15:20:17・門 7）", MIG_LEAVE_Y_APPLIED === true);
  check("ls(5-2) 目安＝ceil((帰る時刻までの会計 A の請求 − 既入金) × 帰る人数 ÷ 今の人数)：2 名 9,500・3 名 9,334・3 名から 2 名 18,667・ボトル込み 16,000／13,667", e5([set5(2)], 1, 2) === 9500 && e5([set5(3)], 1, 3) === 9334 && e5([set5(3)], 2, 3) === 18667 && e5([set5(2), it5(10000, 10)], 1, 2) === 16000 && e5([set5(3), it5(10000, 10)], 1, 3) === 13667);
  check("ls(5-3) 帰った後の注文・会計 B の行は目安に入れない・前の先払いは引いてから割る", e5([set5(2), it5(1000, 50)], 1, 2) === 9500 && e5([set5(2), it5(10000, 10, "B")], 1, 2) === 9500 && e5([set5(3)], 1, 2, 9334) === 9333 && leaveYLinesUntilOf([set5(2)], C5, T5 + 60_000).length === 1);
  check("ls(5-4) 早見のボタン＝目安と 1,000／5,000／10,000 単位の切り上げ（目安以上・残り以下）", JSON.stringify(leaveYPresetsOf(13667, 41000)) === JSON.stringify([13667, 14000, 15000, 20000]) && JSON.stringify(leaveYPresetsOf(9500, 9800)) === JSON.stringify([9500]));
  check("ls(5-5) 割引の母数＝この入金の額（見込みに渡す既入金＝請求 − 置いた額）", leaveYDiscPaidOf(19000, 9500) === 9500 && leaveYDiscPaidOf(19000, 30000) === 0);
  check("ls(5-6) 字：目安の注・先払いの 1 行・断り（below prepaid は共通の写像でも同じ字）", LEAVE_Y_EXCLUDE_NOTE.includes("ボトル・ドリンクも入れる") && leaveYPayLineOf(1, at5(40), false).startsWith("途中でお帰りの方の先払いです（1名・") && leaveYErrJa("below prepaid") === LEAVE_Y_BELOW_PREPAID_JA && rpcErrJa("below prepaid") === LEAVE_Y_BELOW_PREPAID_JA);
  check("ls(5-7) 配線：旗 true の時だけ check_leave_record の後に会計 A の先払いの窓（p_leave_id）・売掛を出さない・お預かりとお釣りを出さない", rb.includes('mode === "share" && !yOn') && rb.includes("...(migLeaveYOn() && prepay && (payGroup || \"A\") === \"A\" ? { p_leave_id: prepay.leaveId } : {})") && rb.includes("arEnabled && !yPre &&") && rb.includes('const isCash = payMethod === "cash" && !yPre;'));
  check("ls(5-8) 394：入店の時刻で記録する時は先払いの字を並べない", rb.includes("leftMs! > nowMs0 + 60_000 && !lt?.clamped && <span"));
}

if (fails.length) { console.error(`FAIL ${fails.length} 件 / pass ${pass}`); for (const f of fails) console.error(" - " + f); process.exit(1); }
console.log(`verify:nox-leave-share OK ${pass} checks（束 E＝途中で帰るお客様・裁定583・0281／0282）`);
