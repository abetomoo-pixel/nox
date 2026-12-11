/*
 * verify:nox-open-nominate — 裁定591（開卓でお客様を選んだら、続けて指名のキャストを選ぶ）の N-3。DB 不触（純関数＋画面の形の静的 pin）。
 *   案の紙 docs/tmp/plan_1203/N/PLAN_open_nominate_1207.md・問い N/AGOORA_Q.md（Q1〜Q13 は推奨の側）。
 *   N-1（担当の表 customer_casts）の後の DB の段は、N-1 を当てる便で同じ検査に足す（相談役 S6）。
 */
import fs from "node:fs";
import {
  OPEN_NOM_FAIL_NOTE, OPEN_NOM_ORDER_ONLY_NOTE, OPEN_NOM_KIND_LABEL, initialOpenNomsOf, openNomOrderOf, openNomPayloadOf, openNomSummaryOf, openNominateShownOf,
  orderOpenNoms, setOpenNomKind, tantouOf, toggleOpenNom,
} from "../lib/nox/register/open-nominate";

let pass = 0; const fails: string[] = [];
const check = (name: string, ok: boolean) => { if (ok) pass++; else fails.push(name); };
const J = (x: unknown) => JSON.stringify(x);
const casts = [{ id: "a", name: "あかり" }, { id: "b", name: "みく" }, { id: "c", name: "れな" }, { id: "d", name: "さき" }];

// 1. 純関数
check("on(1-1) 2 段目を出す＝お客様あり かつ 段階 1 でない（Q5・Q13）",
  openNominateShownOf({ orderOnly: false, hasCustomer: true }) && !openNominateShownOf({ orderOnly: true, hasCustomer: true }) && !openNominateShownOf({ orderOnly: false, hasCustomer: false }));
check("on(1-2) 担当＝レジの名簿にいる人だけ・重ねない・付けた順（退店・別の店の人は出さない＝Q4）",
  J(tantouOf(["b", null, "z", "b", "a"], casts)) === J(["b", "a"]) && J(tantouOf([], casts)) === "[]" && J(tantouOf([undefined], casts)) === "[]");
check("on(1-3) 591-d：担当 1 人＝その人を本指名で選んだ形・0 人と 2 人以上＝だれも選ばない（591-e 本指名）",
  J(initialOpenNomsOf(["a"])) === J([{ castId: "a", kind: "hon" }]) && J(initialOpenNomsOf([])) === "[]" && J(initialOpenNomsOf(["a", "b"])) === "[]");
{
  const o = openNomOrderOf(casts, ["c"], { punchedInIds: new Set(["b"]), shiftIds: new Set(["d"]) });
  check("on(1-4) 591-b：担当が一番上（未出勤でも）・ほかはレジの共通の並び（待機中→…→休み）・担当は重ねない",
    J(o.tantou.map((x) => [x.id, x.working, x.status])) === J([["c", false, "off"]]) && J(o.others.map((x) => x.id)) === J(["b", "d", "a"]));
}
{
  let l = initialOpenNomsOf(["a"]);
  l = toggleOpenNom(l, "b", ["a"]); l = toggleOpenNom(l, "a", ["a"]); l = toggleOpenNom(l, "a", ["a"]);
  check("on(1-5) Q2：何人でも足せる・外せる・並びは担当が先（後から押し直しても先頭）・新しく足した人は本指名",
    J(l) === J([{ castId: "a", kind: "hon" }, { castId: "b", kind: "hon" }]) && J(toggleOpenNom(l, "b", ["a"])) === J([{ castId: "a", kind: "hon" }]));
  check("on(1-6) 担当が 2 人の時は担当の順（付けた順）→ほかは押した順",
    J(orderOpenNoms([{ castId: "c", kind: "hon" }, { castId: "b", kind: "hon" }, { castId: "a", kind: "jonai" }], ["b", "a"]).map((x) => x.castId)) === J(["b", "a", "c"]));
  check("on(1-7) 種別を替える（本指名／場内／同伴）＝その人だけ", J(setOpenNomKind(l, "b", "dohan")) === J([{ castId: "a", kind: "hon" }, { castId: "b", kind: "dohan" }]));
}
check("on(1-8) check_set_nominations の名簿：本指名 1 人＝weight 100・同伴なし（予約から開く時の 1 人と同じ形の種別）",
  J(openNomPayloadOf([{ castId: "a", kind: "hon" }])) === J([{ cast_id: "a", weight: 100, nom_kind: "hon", is_dohan: false }]));
check("on(1-9) 同伴＝nom_kind free＋is_dohan true＋dohan_count 1（予約から開く時と同じ写し方・店の「同伴は本指名」なら関数が本指名に上げる＝Q3）・分配は本指名と同伴で等分・場内は 0（決め D3）",
  J(openNomPayloadOf([{ castId: "a", kind: "hon" }, { castId: "b", kind: "jonai" }, { castId: "c", kind: "dohan" }])) === J([
    { cast_id: "a", weight: 50, nom_kind: "hon", is_dohan: false }, { cast_id: "b", weight: 0, nom_kind: "jonai", is_dohan: false }, { cast_id: "c", weight: 50, nom_kind: "free", is_dohan: true, dohan_count: 1 }]));
check("on(1-10) 場内だけ＝場内で等分（今の指名タブの初めの値＝defaultWeights）・合計は 100（端数は先頭へ）",
  J(openNomPayloadOf([{ castId: "a", kind: "jonai" }, { castId: "b", kind: "jonai" }, { castId: "c", kind: "jonai" }]).map((x) => x.weight)) === J([34, 33, 33]));
check("on(1-11) 開卓の窓の 1 行＝「あかり（本指名）・みく（場内）」（名前の分からない人は出さない）",
  openNomSummaryOf([{ castId: "a", kind: "hon" }, { castId: "z", kind: "hon" }, { castId: "b", kind: "jonai" }], (id) => casts.find((c) => c.id === id)?.name) === "あかり（本指名）・みく（場内）"
  && OPEN_NOM_KIND_LABEL.dohan === "同伴");
check("on(1-12) 字（Q5・Q6）", OPEN_NOM_ORDER_ONLY_NOTE === "指名は、会計まで許可のある人が付けます" && OPEN_NOM_FAIL_NOTE === "指名を付けられませんでした。指名タブから付けてください");

// 2. 画面の形（静的 pin）
const rb = fs.readFileSync("app/(manage)/register/register-board.tsx", "utf8");
const cpm = fs.readFileSync("components/nox/customer-pick-modal.tsx", "utf8");
const st = fs.readFileSync("components/nox/open-nominate-step.tsx", "utf8");
check("on(2-1) 開卓の確定＝check_open（p_nom_type free のまま）→ check_customer_add → check_set_nominations（2 段目で決めた名簿・関数は作り直さない＝S2）・断られても開卓は残し赤の 1 行（Q6）",
  rb.includes('await supabase.rpc("check_open", openCheckArgsOf({ seatId: seat.id, people: n, ruleSel: openRuleSel, catSel: openCatSel, orderOnly }));') && fs.readFileSync("lib/nox/register/open-estimate-db.ts", "utf8").includes('p_seat_id: i.seatId, p_people: i.people, p_nom_type: "free",') /* ★束 N の 1 節 版 2 */
  && /rpc\("check_customer_add", \{ p_check_id: data as string, p_customer_id: openCust\.id \}\)[\s\S]{0,900}rpc\("check_set_nominations", \{ p_check_id: data as string, p_nominations: openNomPayloadOf\(openSeatNoms\) \}\);\n\s+if \(eN\) nomNote = OPEN_NOM_FAIL_NOTE;/.test(rb)
  && rb.includes('setMsg(custNote || nomNote ? { to: MSG_DETAIL, kind: "bad", text: [custNote, nomNote].filter(Boolean).join("／") } : null);'));
check("on(2-2) 開卓のお客様の窓＝select のまま・2 段目は段階 1 では渡さない（Q5）・担当＝tantouOf（customers.cast_id の配列）・初めの選び＝initialOpenNomsOf",
  rb.includes('step2={openNominateShownOf({ orderOnly, hasCustomer: true }) ? (pc, back) => {') && rb.includes("const tantou = tantouOf(pc.castIds, casts);")
  && rb.includes("initial={same ? openSeatNoms : initialOpenNomsOf(tantou)}") && rb.includes("step2Start={openNomAt} />"));
check("on(2-3) 開卓の窓＝お客様の下に「指名：…」と「変更」（2 段目から開く）・段階 1 は案内の 1 行・卓を替えたら指名も空へ・お客様を外すと指名も外す",
  rb.includes("data-open-nom-summary={openSeatNoms.length}") && rb.includes('data-open-nom-change="1"') && rb.includes("{openCust && orderOnly && <p data-open-nom-order-only=\"1\"")
  && rb.includes("setOpenSeatNoms([]); setOpenCustTantou([]); setOpenNomAt(null); // ★裁定591（N-3）: 卓を替えたら指名も空へ")
  && rb.includes("onClick={() => { setOpenCust(null); setOpenSeatNoms([]); setOpenCustTantou([]); }}>外す</button>"));
check("on(2-4) 共通の窓：select＋step2 の時だけ同じ Modal の中身を 2 段目に替える（窓を重ねない＝Q1）・ほかの入口（line／add・キープ）は今のまま",
  cpm.includes('if (mode === "select" && step2 && customerId && name) {') && cpm.includes('if (picked && step2) return (') && cpm.includes('data-cust-step="2"')
  && cpm.includes('if (mode === "select") { await onPicked(name, customerId); return; }') && (cpm.match(/<Modal /g) ?? []).length === 2);
check("on(2-5) 2 段目の部品＝担当（見出し・未出勤の印）→ ほかのキャスト（レジの共通の CastPicker・出勤中／全員）→ 種別 3 つ → 決める／飛ばす（591-a）／お客様を選び直す・RPC を呼ばない",
  st.includes("data-open-nom-tantou=\"1\"") && st.includes("<CastPicker casts={order.others}") && st.includes('grouped chips chipSet="two" defaultChip="working"')
  && st.includes("data-open-nom-decide=\"1\"") && st.includes("data-open-nom-skip=\"1\" onClick={() => onDecide([])}") && st.includes("data-open-nom-back=\"1\"") && !st.includes(".rpc(") && !st.includes("createClient"));
check("on(2-6) 591-f：担当に足すかを聞く物は作らない（customer_assign_cast を 2 段目・開卓から呼ばない）",
  !st.includes("customer_assign_cast") && !/customer_assign_cast/.test(rb));

if (fails.length) { console.log(`✗ verify:nox-open-nominate 失敗 ${fails.length}（成功 ${pass}）`); for (const x of fails) console.log(" - " + x); process.exit(1); }
console.log(`verify:nox-open-nominate OK (${pass} checks)`);
console.log("裁定591 N-3: 開卓のお客様の窓の 2 段目（担当が一番上・1 人なら選んだ形・本指名が初め・飛ばせる）・開卓の確定で check_set_nominations・段階 1 は出さない");
