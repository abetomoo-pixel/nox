// verify:nox-setuppw-v3（束 SETUPPW 版 3→版 4・12/10 起草・下書き＝当てる便で scripts へ）: 416・90／407・408・半分残った店の仕上げ。DB に繋がない（ファイルと純関数だけ）。
//   sv(1) 416：どの業態 × どの時給スライドでも、基本プラン（comp_0）の p_slide_basis は set_comp_plan が受ける値（sales／hon_count／dohan_count／pay_rate）。ポイントスライドは p_point_slide と p_pt_rules が持つ。
//   sv(2) 半分残った店の仕上げ：店のデータを足す段（席・料金のルール・商品・待遇プラン）は全部「空の時だけ」の guard を持つ＝途中で止まった店で「続きから再実行」しても二重にならず、止まった段から先へ進む。
//   sv(3) 90／407：0310 の関数（相手は店長・管理者・自分は不可・メール無し・セッションを消す・監査）・route（target manager・owner だけ・旗の後ろ）・画面（オーナーと管理者・自分の行には出さない）。
//   sv(4) 408：0312 の関数（在籍中のスタッフ・キャストのセッションを消す・店長は自店だけ）・route 2 本（旗の後ろ・失敗は warn）。
import fs from "node:fs";
import { buildV5Plan, applyType, v5DefaultState, V5_TYPES, type V5Ctx, type V5State } from "../lib/nox/setup/v5";
import { MINE_SETTINGS_DEFAULT } from "../lib/nox/store/mine-settings";

let pass = 0; const fails: string[] = [];
const check = (label: string, ok: boolean, detail?: unknown) => { if (ok) pass++; else fails.push(`${label}${detail !== undefined ? `: ${JSON.stringify(detail).slice(0, 400)}` : ""}`); };
const src = (f: string) => (fs.existsSync(f) ? fs.readFileSync(f, "utf8") : "");
const ctx: V5Ctx = { storeId: "11111111-1111-4111-8111-111111111111", current: { round_unit: 1, round_mode: "down", time_mode: "manual", time_per: "person", receipt: { address: "", tel: "", reg_no: "", footer: "" }, mine: { ...MINE_SETTINGS_DEFAULT }, tax: { business_tax_status: "taxable", price_display: "tax_excluded", invoice_status: "unregistered", invoice_reg_no: "", tax_rounding: "floor", card_surcharge_rate: 0 } } as unknown as V5Ctx["current"], deviceIdemKey: "22222222-2222-4222-8222-222222222222", staffIdemKeys: [] }; // verify-nox-s3・b4 と同じ

// sv(1) 416
{
  const OK_BASIS = ["sales", "hon_count", "dohan_count", "pay_rate"];
  const bad: string[] = [];
  for (const t of V5_TYPES) for (const slide of ["sales", "point", "rate", "none"] as V5State["pay"]["slide"][]) {
    const S = applyType(v5DefaultState("2026-12-10"), t.id); S.pay.slide = slide;
    for (const st of buildV5Plan(S, ctx).steps.filter((x) => x.rpc === "set_comp_plan")) {
      const b = String(st.args?.p_slide_basis ?? "");
      if (!OK_BASIS.includes(b)) bad.push(`${t.id}/${slide}/${st.key}=${b}`);
    }
  }
  check("sv(1-1) 416：set_comp_plan の段の p_slide_basis は受ける値だけ（業態 6 × スライド 4）", bad.length === 0, bad);
  const S = applyType(v5DefaultState("2026-12-10"), "cabaret"); S.pay.slide = "point";
  const c0 = buildV5Plan(S, ctx).steps.find((x) => x.key === "comp_0");
  check("sv(1-2) 416：ポイントスライドの基本プランは p_point_slide（段 1 つ以上）と p_pt_rules を送り、p_sales_slide は空", !!c0 && Array.isArray(c0.args?.p_point_slide) && (c0.args?.p_point_slide as unknown[]).length > 0 && (c0.args?.p_sales_slide as unknown[]).length === 0 && !!c0.args?.p_pt_rules, c0?.args);
  check("sv(1-3) 416：v5.ts に 'pt' を判定基準に送る行が無い", !src("lib/nox/setup/v5.ts").includes('p_slide_basis: S.pay.slide === "point" ? "pt"'));
}

// sv(2) 半分残った店の仕上げ
{
  const S = applyType(v5DefaultState("2026-12-10"), "cabaret");
  const steps = buildV5Plan(S, ctx).steps;
  const want: Record<string, string> = { seat_: "seats_empty", products_bulk: "products_empty", comp_0: "plans_empty" };
  const miss = Object.entries(want).filter(([k, g]) => { const st = steps.find((x) => x.key === k || x.key.startsWith(k)); return !st || st.guard !== g; });
  check("sv(2-1) 店のデータを足す段（席・商品・基本プラン）は空の時だけの guard を持つ（続きから再実行で二重にならない）", miss.length === 0, { miss, keys: steps.map((x) => `${x.key}:${x.guard ?? "-"}`) });
  check("sv(2-2) 料金のルールを足す段のどれかが rules_empty の guard を持つ", steps.some((x) => x.guard === "rules_empty"), steps.filter((x) => x.group === "pricing").map((x) => `${x.key}:${x.guard ?? "-"}`));
  check("sv(2-3) 完了の印（setup_done）を立てる段は待遇プランの段より後（プランが 0 のまま済みにならない）", (() => { const iDone = steps.findIndex((x) => JSON.stringify(x.args ?? {}).includes("setup_done")); const iComp = steps.findIndex((x) => x.key === "comp_0"); return iComp >= 0 && (iDone === -1 || iDone > iComp); })());
}

// sv(2b) 版 4（相談役 13:00 の答え 2）: 席とプランは「この名前の物が無い時だけ」足す・完了した店は件数のまま
{
  const bad: string[] = [];
  for (const t of V5_TYPES) {
    const st = buildV5Plan(applyType(v5DefaultState("2026-12-10"), t.id), ctx).steps;
    for (const x of st.filter((y) => y.group === "seats")) if (x.guardName !== x.label.replace(/^席 /, "")) bad.push(`${t.id}/${x.key}`);
    const c0 = st.find((y) => y.key === "comp_0"); if (c0?.guardName !== "基本プラン") bad.push(`${t.id}/comp_0`);
    const c2 = st.find((y) => y.key === "comp_2"); if (c2 && c2.guardName !== "新人") bad.push(`${t.id}/comp_2`);
    if (t.id === "host" && !c2) bad.push("host/comp_2 が無い");
  }
  check("sv(2b-1) 席の段の guardName は席の名前・基本プランは「基本プラン」・新人は「新人」（業態 6）", bad.length === 0, bad);
  const wz = src("app/(manage)/setup/setup-wizard.tsx");
  check("sv(2b-2) 確定は完了していない店だけ名前を読み、席とプランの guard を名前で見る・名前が読めなければ件数に戻す・同じ回で同じ名前を 2 度足さない",
    wz.includes("if (store.setupDone !== true) try {") && wz.includes("const guardOk = (st: V5Step) => st.guardName !== undefined && names && (st.guard === \"seats_empty\" || st.guard === \"plans_empty\") ? !(st.guard === \"seats_empty\" ? names.seats : names.plans).has(st.guardName) : st.guard === \"seats_empty\" ? c.seats === 0")
    && wz.includes("if (st.guardName !== undefined && names) { if (st.guard === \"seats_empty\") names.seats.add(st.guardName); else if (st.guard === \"plans_empty\") names.plans.add(st.guardName); }"));
}
// sv(5) 版 4（相談役 13:00 の答え 4）: 監査の辞書に 0273・0312 の語
{
  check("sv(5-1) 監査の画面の辞書に auth_sessions_revoke＝「ログインの取り消し」（字は案）", src("lib/nox/audit/action-label.ts").includes("auth_sessions_revoke: \"ログインの取り消し\""));
}

// sv(3) 90／407（0310）
{
  const mig = src("docs/tmp/plan_1203/SETUPPW/v3_1210/0310_manager_password_reissue.sql") || src("supabase/migrations/0310_manager_password_reissue.sql");
  if (mig) check("sv(3-1) 0310：owner だけ・相手は店長か管理者・自分は不可・メール無し・セッションを消す・監査は本体の後・begin／commit",
    mig.includes("if v_role <> 'owner' then raise exception 'forbidden'; end if;") && mig.includes("if v_m.role not in ('manager', 'admin') or not v_m.is_active then raise exception 'not manager'; end if;")
    && mig.includes("if v_u.auth_user_id = auth.uid() then raise exception 'self'; end if;") && mig.includes("raise exception 'has email'")
    && mig.indexOf("delete from auth.sessions s where s.user_id = v_u.auth_user_id;") < mig.indexOf("perform public.audit_log_write('staff_password_reissue'")
    && mig.includes("revoke execute on function public.staff_password_reissue_manager_note(uuid) from public, anon;") && /^begin;$/m.test(mig) && /^commit;$/m.test(mig));
  const rt = src("app/api/staff/password-reissue/route.ts"), sb = src("app/(manage)/staff/staff-board.tsx"), fl = src("lib/nox/rules-0175/flag.ts");
  check("sv(3-2) route：target manager は旗の後ろ（false は 404）・owner だけ・別の関数", rt.includes('const forManager = body.target === "manager";') && rt.includes("if (forManager && !mig0310On())") && rt.includes('if (forManager && authRole !== "owner")') && rt.includes('"staff_password_reissue_manager_note"'));
  check("sv(3-3) 画面：店長・管理者の欄はオーナーと管理者だけ・自分の行に出さない・メール無しだけ・旗の後ろ", sb.includes('{mig0310On() && !isDemo && (sel.role === "manager" || sel.role === "admin") && isOwner && sel.is_active && !isSelf(sel) && /@o-[0-9a-f]{8}.nox.local$/i.test(') && sb.includes('void reissuePassword(sel.id, "manager")'));
  check("sv(3-4) 旗 MIG_0310_APPLIED は true（★門 5・0310 を当てた後＝12/11 12:26:43）", fl.includes("export const MIG_0310_APPLIED = true;"));
}

// sv(4) 408（0312）
{
  const mig = src("docs/tmp/plan_1203/SETUPPW/v3_1210/0312_reissue_sessions_revoke.sql") || src("supabase/migrations/0312_reissue_sessions_revoke.sql");
  if (mig) check("sv(4-1) 0312：owner／manager・店長は自店だけ・在籍中だけ・スタッフは役 staff だけ・自分は不可・消してから監査・begin／commit",
    mig.includes("if v_role not in ('owner','manager') then raise exception 'forbidden'; end if;") && mig.includes("if v_role = 'manager' and v_store is distinct from public.auth_store_id() then raise exception 'forbidden'; end if;")
    && mig.includes("if not v_active then raise exception 'not active'; end if;") && mig.includes("raise exception 'not staff'") && mig.includes("if v_auth = auth.uid() then raise exception 'self'; end if;")
    && mig.indexOf("delete from auth.sessions s where s.user_id = v_auth;") < mig.indexOf("perform public.audit_log_write('auth_sessions_revoke'") && /^begin;$/m.test(mig) && /^commit;$/m.test(mig));
  const rs = src("app/api/staff/password-reissue/route.ts"), rc = src("app/api/cast/invite/route.ts"), fl = src("lib/nox/rules-0175/flag.ts");
  check("sv(4-2) route 2 本：旗の後ろで auth_sessions_revoke_reissue を呼ぶ・失敗は warn（出し直しは戻さない）", rs.includes("if (!forManager && mig0312On()) {") && rs.includes('supabase.rpc("auth_sessions_revoke_reissue", { p_kind: "staff", p_id: membershipId })') && rs.includes('warn: "sessions revoke failed"')
    && rc.includes("if (mig0312On()) {") && rc.includes('g.supabase.rpc("auth_sessions_revoke_reissue", { p_kind: "cast", p_id: cast.id })') && rc.includes('warn: "sessions revoke failed"'));
  check("sv(4-3) 旗 MIG_0312_APPLIED は true（★門 5・0312 を当てた後＝12/11 12:26:49）", fl.includes("export const MIG_0312_APPLIED = true;"));
}

if (fails.length) { console.error(`FAIL ${fails.length} 件 / pass ${pass}`); for (const f of fails) console.error(" - " + f); process.exit(1); }
console.log(`verify:nox-setuppw-v3 ALL PASS (${pass} assertions)`);
