// verify:nox-setup-landing（★束 SETUPPW 版 2 の下書きを 12/10 夜に今の頭 297a2595 で確かめた写し＝中身は版 2 と同じ・起草だけ・scripts/ には置いていない・package.json の chain にも足していない＝f0 の後に開発の CC が置く）
//   置く所の案：scripts/verify-nox-setup-landing.ts・"verify:nox-setup-landing": "tsx scripts/verify-nox-setup-landing.ts"・f0 の chain は multi-store の後ろ。
//   (1) 着く所の表＝役（オーナー・店長・スタッフ・キャスト・端末・端末の本人）× 店の形（全部済み・1 つだけまだ・全部まだ・名前の順で先がまだ）× cookie（無し・まだの店・済んだ店）。
//       判定はレイアウト（app/(manage)/layout.tsx）の順を、本物の純関数（needsSetupOf・setupGateRedirectOf・setupGateTargetOf・pickCurrentStore）でなぞる。
//   (2) 配線（レイアウト・ページの柵・/setup の page・cookie の既定）＝(1) の純関数が本当にその順で呼ばれている事
//   (3) 案 C（大見出しに店名）・案 D（入力があってから保存）・付記 (1)（写す印を消さない）・付記 (2)（済んだ店の ?step=10）・案 E（運営の店の追加の 1 行）
//   DB には繋がない。ログイン ID とパスワードの値は出さない。
import fs from "node:fs";
import { needsSetupOf, pendingSetupStoresOf, pickCurrentStore, setupGateTargetOf } from "../lib/nox/store/current";
import { setupGateRedirectOf } from "../lib/nox/setup/gate";

let pass = 0; const fails: string[] = [];
const check = (label: string, ok: boolean, detail?: unknown) => { if (ok) pass++; else { fails.push(label); console.error(`NG ${label} ${detail === undefined ? "" : JSON.stringify(detail).slice(0, 400)}`); } };
const src = (p: string) => fs.readFileSync(p, "utf8");

type St = { id: string; name: string; setupDone: boolean };
type Role = "owner" | "manager" | "staff" | "cast" | "device" | "kioskStaff";
/** レイアウトの順（cast は /mine・規約は同意済みとする・デモでない・開くのは /dashboard）。端末は (manage) を通らない＝/kiosk のまま。 */
function landOf(role: Role, stores: St[], cookie: string | null, ownStore = stores[0].id): string {
  if (role === "device") return "/kiosk";   // 端末のアカウントは /kiosk（app/kiosk/layout.tsx に柵は無い・(manage) の殻の外）
  if (role === "cast") return "/mine";
  const r = role === "kioskStaff" ? "staff" : role;   // 端末の本人（PIN）は、その人の役で (manage) の殻を通る（lib/nox/kiosk/person-session-client.ts:22 の dest /register）
  const visible = r === "owner" ? stores : stores.filter((s) => s.id === ownStore);   // 店長・スタッフは自店だけが見える
  const sorted = [...visible].sort((a, b) => a.name.localeCompare(b.name));
  const cur = pickCurrentStore({ flag: true, role: r, cookieId: cookie, storeIds: sorted.map((s) => s.id), authStoreId: ownStore, doneIds: sorted.filter((s) => s.setupDone).map((s) => s.id) });
  const curStore = r === "owner" ? sorted.find((s) => s.id === cur) ?? null : null;
  const needs = needsSetupOf({ flag: true, setupDone: sorted.map((s) => s.setupDone) });
  const to = setupGateRedirectOf({ role: r, isDemo: false, needsSetup: needs, pathname: "/dashboard" });
  if (to) return setupGateTargetOf(to, { flag: true, role: r, curStoreId: curStore?.id });
  if (curStore && !curStore.setupDone && r === "owner") return `/setup?store=${curStore.id}`;
  const banner = pendingSetupStoresOf({ flag: true, role: r, stores: sorted }).map((s) => s.id);
  return `/dashboard@${curStore?.id ?? ownStore}${banner.length ? `+案内:${banner.join(",")}` : ""}`;
}

function main() {
  // 店の形（a＝名前の順で先・b＝後）
  const S = (aDone: boolean, bDone: boolean): St[] => [{ id: "a", name: "A 店", setupDone: aDone }, { id: "b", name: "B 店", setupDone: bDone }];
  const rows: [string, Role, St[], string | null, string, string?][] = [
    // オーナー
    ["全部済み・cookie 無し", "owner", S(true, true), null, "/dashboard@a"],
    ["全部済み・cookie b", "owner", S(true, true), "b", "/dashboard@b"],
    ["1 つだけまだ（後の b）・cookie 無し", "owner", S(true, false), null, "/dashboard@a+案内:b"],
    ["名前の順で先がまだ（a）・cookie 無し＝★直す所（前は /setup?store=a）", "owner", S(false, true), null, "/dashboard@b+案内:a"],
    ["名前の順で先がまだ・cookie a（自分でまだの店を選んだ）", "owner", S(false, true), "a", "/setup?store=a"],
    ["名前の順で先がまだ・cookie b", "owner", S(false, true), "b", "/dashboard@b+案内:a"],
    ["全部まだ・cookie 無し＝★店の指定つき（前は /setup＝名前の順の先）", "owner", S(false, false), null, "/setup?store=a"],
    ["全部まだ・cookie b＝★cookie の店（前は cookie を見ずに a）", "owner", S(false, false), "b", "/setup?store=b"],
    // 店長・スタッフ（自店だけ）
    ["店長・自店が済み", "manager", S(true, false), null, "/dashboard@a", "a"],
    ["店長・自店がまだ", "manager", S(false, true), null, "/setup", "a"],
    ["スタッフ・自店がまだ（ほかの店は済み）", "staff", S(true, false), null, "/setup", "b"],
    ["スタッフ・自店が済み", "staff", S(false, true), null, "/dashboard@b", "b"],
    // キャスト・端末・端末の本人
    ["キャスト・全部まだ", "cast", S(false, false), null, "/mine"],
    ["端末・全部まだ（(manage) を通らない）", "device", S(false, false), null, "/kiosk"],
    ["端末の本人（スタッフ）・自店がまだ", "kioskStaff", S(false, true), null, "/setup", "a"],
  ];
  for (const [label, role, st, ck, want, own] of rows) {
    const got = landOf(role, st, ck, own ?? "a");
    check(`land ${role}｜${label}＝${want}`, got === want, got);
  }
  check("land(0) 前の既定（doneIds なし）は今と同じ＝multi-store (1) の 3 つの形", pickCurrentStore({ flag: true, role: "owner", cookieId: null, storeIds: ["s1", "s2"], authStoreId: "s2" }) === "s1" && pickCurrentStore({ flag: true, role: "owner", cookieId: null, storeIds: ["s1", "s2"], authStoreId: "s2", doneIds: ["s2"] }) === "s2" && pickCurrentStore({ flag: true, role: "owner", cookieId: null, storeIds: ["s1", "s2"], authStoreId: "s2", doneIds: [] }) === "s1");
  check("land(0) setupGateTargetOf：オーナーで店が分かる時だけ店の指定・店長と旗 false と /setup 以外は今のまま", setupGateTargetOf("/setup", { flag: true, role: "owner", curStoreId: "a" }) === "/setup?store=a" && setupGateTargetOf("/setup", { flag: true, role: "manager", curStoreId: "a" }) === "/setup" && setupGateTargetOf("/setup", { flag: false, role: "owner", curStoreId: "a" }) === "/setup" && setupGateTargetOf("/setup", { flag: true, role: "owner", curStoreId: null }) === "/setup");

  // (2) 配線
  const lay = src("app/(manage)/layout.tsx"), pg = src("lib/nox/nav/page-gate.ts"), sp = src("app/(manage)/setup/page.tsx"), cs = src("lib/nox/store/current-server.ts");
  check("land(2-1) レイアウト：店の柵の行は今のまま（login-land (3)・su(3-3) の pin）・送り先は setupGateTargetOf", lay.includes("const to = setupGateRedirectOf({ role, isDemo, needsSetup, pathname: pathnameSU });") && lay.includes("if (to) redirect(setupGateTargetOf(to, { flag: mig0203On(), role, curStoreId: curStore?.id }));") && lay.indexOf("if (to) redirect(setupGateTargetOf(") < lay.indexOf("if (!to && curStore && !curStore.setupDone && role === \"owner\""));
  check("land(2-2) ページの柵：同じ送り先（b2(1-2) の pin のまま）", pg.includes("setupGateRedirectOf({ role, isDemo, needsSetup, pathname })") && pg.includes("if (toSetup) redirect(setupGateTargetOf(toSetup, { flag: mig0203On(), role, curStoreId: mig0203On() && role === \"owner\" ? await currentStoreIdOf(supabase) : null }));"));
  check("land(2-3) 今見ている店の既定＝済んだ店（doneIds を settings_json.setup_done から）", cs.includes('supabase.from("stores").select("id, settings_json").order("name")') && cs.includes("doneIds: rs.filter((r) => r.settings_json?.setup_done === true).map((r) => r.id)"));
  check("land(2-4) /setup：?store が無い時は今見ている店（オーナー）", sp.includes('const want = sp.store ?? (mig0203On() && role === "owner" ? await currentStoreIdOf(supabase) : null);'));
  check("land(2-5) 案内の帯（pendingSetupStoresOf）は今のまま（全部まだの時は出さない）", pendingSetupStoresOf({ flag: true, role: "owner", stores: S(false, false) }).length === 0 && pendingSetupStoresOf({ flag: true, role: "owner", stores: S(true, false) }).map((s) => s.id).join() === "b" && lay.includes("pendingSetupStoresOf({ flag: mig0203On(), role: role as string, stores: multi })"));

  // (3) C・D・付記・E
  const wz = src("app/(manage)/setup/setup-wizard.tsx"), asp = src("app/ops/orgs/[id]/add-store-panel.tsx");
  check("land(3-1) 案 C：大見出しに店名（su(1-1) の「<h1>NOX 初期設定」は残る）", wz.includes('<h1>NOX 初期設定<span className="nox-setup-h1-store" data-setup-h1-store="1">：{store.name}</span>'));
  check("land(3-2) 案 D：保存は入力（dirty）か業態を選んだ後だけ", wz.includes("if (!S.dirty && !typePicked.current) return;") && wz.includes("typePicked.current = true;") && wz.indexOf("if (!S.dirty && !typePicked.current) return;") < wz.indexOf("window.localStorage.setItem(DRAFT_KEY(store.id)"));
  check("land(3-2b) 413 の残り（門 7）：戻した下書きの dirty では書かない＝この画面で入力・業態・進む・STEP を押した後だけ", wz.includes("if (!touched.current && !typePicked.current) return;") && wz.indexOf("if (!touched.current && !typePicked.current) return;") < wz.indexOf("window.localStorage.setItem(DRAFT_KEY(store.id)") && wz.includes("{ touched.current = true; setS((prev) => { const n = clone(prev); f(n); n.dirty = true; return n; }); }") && (wz.match(/touched\.current = true/g) ?? []).length >= 6);
  check("land(3-3) 付記 (1)：写す印（data.copy）を保存で消さない（page が読んだ物・server の下書きから読んだ物）", wz.includes("issued, ...(copyKeep.current ? { copy: copyKeep.current } : {}) } })") && wz.includes("if (d?.copy) copyKeep.current = d.copy;") && wz.includes("useRef<unknown>(copy ? { from: copy.from, parts: copy.parts } : null)"));
  check("land(3-4) 付記 (2)：済んだ店でも ?store と ?step=10 なら通す（それ以外は今のまま前の店だけ）", sp.includes('(r.settings_json?.setup_done !== true || (!!sp.store && sp.step === "10"))'));
  check("land(3-5) 案 E：運営の店の追加で、ほかの店が途中なら 1 行（足すのは止めない＝ボタンの条件は今のまま）", asp.includes("const pendingOthers = stores.filter((s) => !s.setupDone);") && asp.includes("data-ops-add-store-pending={pendingOthers.length}") && asp.includes("disabled={busy || !!blocked}"));

  if (fails.length) { console.error(`verify:nox-setup-landing FAIL ${fails.length}（OK ${pass}）`); process.exit(1); }
  console.log(`verify:nox-setup-landing OK (${pass} checks)`);
}
main();
