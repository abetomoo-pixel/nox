"use client";

// ボトルキープ登録（A2・裁定8 N1-a）。書込は bottle_keep_register（mig0023）のみ＝
// can_register 準拠ゲート・顧客/商品の org/店照合・audit は RPC 側で完備（UI だけが無かった）。
// 配置は会計タブ内（NOX8 裁定「ボトル登録は checkout フロー」）。
// 顧客ピッカーは customers の SELECT（owner/manager＋staff∧can_crm）＝can_crm の無い staff は
// 候補 0件で登録ボタン無効（fail-closed・RPC 側も invalid customer で拒否＝二重）。
// ★レジの便 5（相談役 12/22）: レジの頭の［ボトルキープ］の中身。一覧は店の保管中・会計前・飲み切り（30 本で切らない）・行を押すと見る・直す窓。
// ★裁定543-5（キープの行を読める人）: 一覧は RLS が返す行だけ＝オーナー・店長・顧客の権限のあるスタッフは自店の全部／
//   レジの線の人（レジ権限だけのスタッフ・キャスト）は開いている伝票のお客様のキープだけ（limited＝注記を 1 行）。
// ★裁定254（2026-09-14・R8）: 顧客 select／ボトル select の二段をやめ、「ボトルキープを登録」→モーダル
//   （顧客ピッカー→ボトルピッカー→メモ→登録）へ。呼ぶ RPC と引数・データ源（customers 直 SELECT・props の products）は不変。
//   閉じる＝×・背景タップ・Esc。脚＝キャンセル左・登録 右（244）。ピッカーは components/nox/picker.tsx（汎用）。
import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import * as t from "@/lib/nox/ui/theme";
import Toast, { useToast } from "@/components/ui/toast";
import Modal from "@/components/ui/modal";
import Picker from "@/components/nox/picker";
import { rules0175On } from "@/lib/nox/rules-0175/flag"; // ★連続便 3 追補 P-9
import KeepList from "@/components/nox/keep-list"; // ★便 5（F-2）: 一覧と見る・直す窓は顧客管理の表と同じ部品
import { KEEP_LIMITED_NOTE, KEEP_NO_BOTTLE_TEXT, KEEP_NO_CUSTOMER_TEXT, tagLabelDefaultOf, type KeepEditLevel } from "@/lib/nox/rules-0175/keeps"; // ★連続便 3 追補 P-9（裁定419 候補）
import HelpQ from "@/components/nox/help/help-q"; // ★字の便 2（ボトルキープ）
import { errJa as dictErrJa } from "@/lib/nox/errors"; // ★231（12/8）: 専用の文言に無い語は共通の辞書へ（'off duty' など）

type Product = { id: string; name: string; type: string; price: number };
type Customer = { id: string; name: string; furigana?: string | null; store_id?: string; is_active?: boolean };

const card: React.CSSProperties = t.card;
const input: React.CSSProperties = { ...t.input, width: "auto", padding: "8px 10px", fontSize: 14 };
const yen = (n: number) => "¥" + n.toLocaleString();

function errJa(msg: string | undefined): string {
  if (!msg) return "不明なエラー";
  if (msg.includes("invalid customer")) return "顧客が不正です（同じ店の顧客を選択してください）";
  if (msg.includes("anonymized")) return "匿名化済みの顧客にはキープを登録できません"; // ★0253: bottle_keep_register の 'anonymized'
  if (msg.includes("inactive item")) return "この商品は無効化されています";
  if (msg.includes("bad item")) return "商品が不正です";
  if (msg.includes("forbidden")) return "権限がありません";
  return dictErrJa(msg); // ★231（12/8）: 前は生の語（'off duty' が英字のまま）
}

export default function BottleKeepPanel({ storeId, products, limited = false, edit }: { storeId: string; products: Product[]; limited?: boolean; /** ★便 5（F-9）: 直せる範囲（keepEditLevelOf） */ edit: KeepEditLevel }) {
  const supabase = createClient();
  const { msg, setMsg } = useToast();
  const bottles = products.filter((p) => p.type === "bottle");
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loaded, setLoaded] = useState(false); // ★言葉の便: 読み終わるまで「まだ登録されていません」を出さない
  const [reloadKey, setReloadKey] = useState(0);
  const [open, setOpen] = useState(false);
  const [fCustomer, setFCustomer] = useState("");
  const [fProduct, setFProduct] = useState("");
  const [fNote, setFNote] = useState("");
  const [fTag, setFTag] = useState(""); // ★連続便 3 追補 P-9（裁定419 候補）: タグ名（既定＝「{顧客名} {ボトル名}」・編集可）
  const [fShelf, setFShelf] = useState(""); // ★P-9: 棚（shelf_no）
  const [tagTouched, setTagTouched] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const { data: cs } = await supabase.from("customers").select("id, name, furigana, store_id, is_active").order("name"); // ★231（12/8）: 店と在籍を持つ（選ぶ候補は今の店・在籍だけ＝下の pickCustomers・一覧の名前は全部から引く）
    if (cs) { setCustomers(cs as Customer[]); setLoaded(true); }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { void load(); }, [load]);

  function openModal() {
    setFCustomer(""); setFProduct(""); setFNote(""); setFTag(""); setFShelf(""); setTagTouched(false); setMsg(null); setOpen(true);
  }

  async function register() {
    if (!fCustomer || !fProduct) return;
    setMsg(null);
    setBusy(true);
    const { error } = await supabase.rpc("bottle_keep_register", {
      p_store_id: storeId, p_customer_id: fCustomer, p_product_id: fProduct,
      p_note: fNote.trim() === "" ? null : fNote.trim(),
      ...(rules0175On() ? { p_tag_label: fTag.trim() || null, p_shelf_no: fShelf.trim() || null } : {}), // ★連続便 3 追補 P-9: 0175 v2 の tag_label（フラグ false＝従来の 4 引数）
    });
    setBusy(false);
    setMsg(error ? `登録に失敗: ${errJa(error.message)}` : "ボトルを登録しました");
    if (!error) { setOpen(false); setFNote(""); setReloadKey((n) => n + 1); }
  }

  // ★231（12/8）: 登録で選べるお客様＝今の店・在籍（匿名化すると is_active が false＝0155／0229）。前は 2 店以上のオーナーに全店と休眠・削除済みが並び、よその店を選ぶと 'invalid customer' で断られた
  const pickCustomers = customers.filter((c) => c.store_id === storeId && c.is_active === true);
  const selCustomer = pickCustomers.find((c) => c.id === fCustomer) ?? null;
  const selBottle = bottles.find((p) => p.id === fProduct) ?? null;
  // ★連続便 3 追補 P-9: 顧客・ボトルを選ぶとタグ名の既定値を入れる（手で直したら上書きしない）
  useEffect(() => { if (!rules0175On() || tagTouched) return; if (selCustomer && selBottle) setFTag(tagLabelDefaultOf(selCustomer.name, selBottle.name)); }, [selCustomer, selBottle, tagTouched]);

  const noAdd = customers.length === 0 || bottles.length === 0;
  const whyNot: React.CSSProperties = { fontSize: 14, color: "var(--sub)", margin: "6px 0 0", textAlign: "center", lineHeight: 1.6 };
  return (
    <section className="nox-cardtop" style={{ ...card, width: "100%" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <h2 style={{ ...t.cardTitle, margin: 0, color: "var(--v2-text)" }}>ボトルキープ{limited && <HelpQ spot="keep.limited" />}</h2>{/* ★字の便 2: 一覧が絞られている説明は［？］NX-0468 へ */}
      </div>
      <div className="nox-actions" style={{ marginTop: 8 }}>{/* ★便 BTN（裁定242）: 主ボタンは行の中央 */}
        <button style={noAdd ? { ...t.btnGhost, ...t.btnSm, minHeight: 44, borderColor: "var(--line2)", color: "var(--sub)", cursor: "default" } : { ...t.btnGold, ...t.btnSm, minHeight: 44 }} disabled={noAdd} onClick={openModal} data-keep-add={noAdd ? "off" : "on"}>{/* ★言葉の便（相談役 12/22 夕の 7）: 青の塗りは押せる物だけ＝押せない形は灰の枠と灰の字 */}
          ボトルキープを登録
        </button>
      </div>
      {bottles.length === 0 && <p style={whyNot} data-keep-why="product">{KEEP_NO_BOTTLE_TEXT}</p>}
      {loaded && customers.length === 0 && <p style={whyNot} data-keep-why="customer">{limited ? "顧客が見えない権限では登録できません" : KEEP_NO_CUSTOMER_TEXT}</p>}
      <Toast msg={msg} />
      {limited && <p style={{ fontSize: 14, color: "var(--sub)", margin: "8px 0 0" }} data-keep-limited="1">{KEEP_LIMITED_NOTE}</p>}{/* ★便 5（相談役 12/22 夕の 3）: レジの許可だけのスタッフとレジ中のキャスト＝開いている伝票のお客様の分だけ（RLS のまま） */}
      <div style={{ marginTop: 10 }}><KeepList storeId={storeId || null} mode="register" level={edit} reloadKey={reloadKey} customerLink={!limited} /></div>

      {open && (
        <Modal onClose={() => !busy && setOpen(false)} maxWidth={520} scroll>
          <div className="nox-formmodal-head">
            <strong>ボトルキープを登録</strong>
            <button type="button" className="nox-formmodal-x" aria-label="閉じる" disabled={busy} onClick={() => setOpen(false)}>×</button>
          </div>
          <div style={{ display: "grid", gap: 14 }}>
            <div>
              <div style={{ ...t.fieldLabel, marginBottom: 6 }}>顧客{selCustomer && <span style={{ color: "var(--champ)", marginLeft: 8 }}>{selCustomer.name}</span>}</div>
              <Picker
                items={pickCustomers.map((c) => ({ id: c.id, label: c.name, sublabel: c.furigana ?? undefined, avatar: true }))}
                value={fCustomer || null} onPick={setFCustomer} placeholder="顧客を検索（名前・ふりがな）" empty="該当する顧客がいません" limit={20} dense />
            </div>
            <div>
              <div style={{ ...t.fieldLabel, marginBottom: 6 }}>ボトル{selBottle && <span style={{ color: "var(--champ)", marginLeft: 8 }}>{selBottle.name}</span>}</div>
              <Picker
                items={bottles.map((p) => ({ id: p.id, label: p.name, sublabel: yen(p.price) }))}
                value={fProduct || null} onPick={setFProduct} placeholder="ボトルを検索" empty="ボトル商品がありません" limit={20} dense />
            </div>
            {rules0175On() && (/* ★連続便 3 追補 P-9（裁定419 候補・0175 v2 ★22）: タグ名と棚＝フラグ false では出ない */
              <div style={{ display: "grid", gap: 10, gridTemplateColumns: "1fr 120px" }} data-keep-tag-fields="1">
                <label style={{ display: "block" }}>
                  <span style={{ ...t.fieldLabel, display: "block", marginBottom: 4 }}>タグ名（ボトルに書く名前）</span>
                  <input value={fTag} maxLength={60} placeholder="例: 山田様 山崎" onChange={(e) => { setFTag(e.target.value); setTagTouched(true); }} style={{ ...input, width: "100%" }} aria-label="タグ名" />
                </label>
                <label style={{ display: "block" }}>
                  <span style={{ ...t.fieldLabel, display: "block", marginBottom: 4 }}>棚</span>
                  <input value={fShelf} maxLength={20} placeholder="A-3" onChange={(e) => setFShelf(e.target.value)} style={{ ...input, width: "100%" }} aria-label="棚" />
                </label>
              </div>
            )}
            <label style={{ display: "block" }}>
              <span style={{ ...t.fieldLabel, display: "block", marginBottom: 4 }}>メモ（棚番号等・任意）</span>
              <input placeholder="例: 棚 A-3" value={fNote} onChange={(e) => setFNote(e.target.value)} style={{ ...input, width: "100%" }} />
            </label>
          </div>
          <div className="nox-formmodal-foot">
            <button style={{ ...t.btnGhost, ...t.btnSm }} disabled={busy} onClick={() => setOpen(false)}>キャンセル</button>
            <button style={{ ...t.btnGold, ...t.btnSm }} disabled={busy || !fCustomer || !fProduct} onClick={() => void register()}>登録</button>
          </div>
        </Modal>
      )}
    </section>
  );
}
