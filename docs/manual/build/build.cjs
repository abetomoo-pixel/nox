// 手引きを画面に載せるための束を作る（読む＝docs/manual/q/ と docs/manual/症状_案.md・書く＝docs/manual/build/ だけ）
// 使い方: node docs/manual/build/build.cjs
const fs = require("fs"), path = require("path");
const M = path.join(__dirname, ".."), Q = path.join(M, "q"), OUT = __dirname;
// 候補 270 の分類（記事 id → 分類の番号）。2026-11-27 の一覧から写した
const CODE = {"1":"01","2":"03","3":"22","4":"12","5":"02","6":"09","7":"07","8":"08","9":"07","10":"09","11":"10","12":"25","13":"07","14":"23","15":"08","16":"11","17":"11","18":"17","19":"17","20":"17","21":"18","22":"18","23":"02","24":"04","25":"04","26":"22","27":"04","28":"03","29":"21","30":"21","31":"13","32":"13","33":"15","34":"13","35":"14","36":"14","37":"15","38":"14","39":"14","40":"15","41":"06","42":"06","43":"05","44":"05","45":"06","46":"07","47":"24","48":"20","49":"19","50":"02","51":"26","52":"26","53":"26","54":"22","55":"27","56":"27","57":"06","58":"06","59":"06","60":"18","61":"01","62":"01","63":"01","64":"01","65":"02","66":"02","67":"02","68":"02","69":"02","70":"03","71":"03","72":"03","73":"03","74":"03","75":"04","76":"04","77":"04","78":"04","79":"04","80":"04","81":"04","82":"05","83":"05","84":"05","85":"05","86":"05","87":"05","88":"05","89":"06","90":"06","91":"06","92":"06","93":"06","94":"07","95":"07","96":"07","97":"07","98":"07","99":"07","100":"08","101":"08","102":"08","103":"08","104":"08","105":"08","106":"08","107":"08","108":"09","109":"09","110":"09","111":"09","112":"09","113":"09","114":"09","115":"10","116":"10","117":"10","118":"10","119":"10","120":"10","121":"10","122":"11","123":"11","124":"11","125":"11","126":"11","127":"11","128":"12","129":"12","130":"12","131":"12","132":"12","133":"12","134":"12","135":"12","136":"12","137":"13","138":"13","139":"13","140":"13","141":"13","142":"14","143":"14","144":"14","145":"14","146":"14","147":"14","148":"15","149":"15","150":"15","151":"15","152":"15","153":"16","154":"16","155":"16","156":"16","157":"16","158":"16","159":"16","160":"16","161":"17","162":"17","163":"17","164":"17","165":"17","166":"17","167":"17","168":"17","169":"17","170":"18","171":"18","172":"18","173":"18","174":"18","175":"18","176":"18","177":"18","178":"18","179":"19","180":"19","181":"19","182":"19","183":"19","184":"19","185":"20","186":"20","187":"20","188":"20","189":"20","190":"20","191":"20","192":"20","193":"21","194":"21","195":"21","196":"21","197":"22","198":"22","199":"22","200":"22","201":"22","202":"22","203":"23","204":"23","205":"23","206":"23","207":"23","208":"23","209":"23","210":"23","211":"24","212":"24","213":"24","214":"24","215":"24","216":"24","217":"24","218":"25","219":"25","220":"25","221":"25","222":"25","223":"25","224":"25","225":"26","226":"26","227":"26","228":"26","229":"26","230":"26","231":"27","232":"27","233":"27","234":"27","235":"27","236":"27","237":"01","238":"03","239":"02","240":"01","241":"27","242":"27","243":"26","244":"21","245":"17","246":"17","247":"09","248":"13","249":"27","250":"01","264":"23","265":"17","266":"18","267":"14","268":"14","269":"04"};
const PRI = {"1":1,"2":1,"3":1,"4":2,"5":3,"6":1,"7":1,"8":1,"9":1,"10":1,"11":1,"12":1,"13":2,"14":2,"15":1,"16":1,"17":2,"18":1,"19":1,"20":2,"21":1,"22":2,"23":1,"24":1,"25":1,"26":1,"27":1,"28":1,"29":1,"30":2,"31":1,"32":1,"33":1,"34":2,"35":1,"36":2,"37":1,"38":2,"39":2,"40":3,"41":1,"42":1,"43":1,"44":1,"45":1,"46":1,"47":1,"48":1,"49":1,"50":1,"51":3,"52":3,"53":3,"54":1,"55":1,"56":1,"57":1,"58":1,"59":1,"60":1,"61":1,"62":3,"63":1,"64":1,"65":1,"66":1,"67":2,"68":3,"69":3,"70":1,"71":2,"72":2,"73":1,"74":3,"75":1,"76":2,"77":1,"78":3,"79":1,"80":2,"81":3,"82":1,"83":1,"84":1,"85":3,"86":1,"87":2,"88":3,"89":1,"90":2,"91":1,"92":1,"93":3,"94":1,"95":1,"96":1,"97":1,"98":1,"99":1,"100":2,"101":2,"102":2,"103":2,"104":2,"105":2,"106":2,"107":2,"108":1,"109":1,"110":1,"111":1,"112":1,"113":1,"114":2,"115":1,"116":1,"117":2,"118":2,"119":2,"120":2,"121":3,"122":1,"123":1,"124":1,"125":1,"126":1,"127":1,"128":1,"129":2,"130":3,"131":2,"132":3,"133":2,"134":3,"135":2,"136":3,"137":2,"138":3,"139":1,"140":3,"141":3,"142":2,"143":2,"144":2,"145":2,"146":2,"147":3,"148":1,"149":2,"150":2,"151":2,"152":1,"153":1,"154":1,"155":1,"156":2,"157":3,"158":3,"159":3,"160":3,"161":1,"162":1,"163":1,"164":1,"165":1,"166":1,"167":1,"168":2,"169":3,"170":1,"171":1,"172":1,"173":1,"174":2,"175":1,"176":2,"177":2,"178":2,"179":3,"180":3,"181":2,"182":2,"183":1,"184":2,"185":2,"186":3,"187":2,"188":2,"189":2,"190":1,"191":2,"192":2,"193":1,"194":2,"195":1,"196":3,"197":3,"198":1,"199":1,"200":1,"201":3,"202":2,"203":1,"204":1,"205":2,"206":2,"207":2,"208":1,"209":3,"210":3,"211":1,"212":2,"213":2,"214":3,"215":2,"216":2,"217":3,"218":2,"219":1,"220":3,"221":2,"222":3,"223":1,"224":2,"225":2,"226":3,"227":3,"228":3,"229":3,"230":3,"231":1,"232":1,"233":2,"234":2,"235":2,"236":1,"237":3,"238":2,"239":3,"240":1,"241":3,"242":3,"243":1,"244":1,"245":3,"246":2,"247":3,"248":2,"249":3,"250":2,"264":1,"265":1,"266":2,"267":2,"268":2,"269":2};
const GROUP_OF = { "01": "はじめに", "07": "毎日の営業", "08": "毎日の営業", "09": "毎日の営業", "10": "毎日の営業", "11": "毎日の営業", "12": "毎日の営業", "23": "毎日の営業", "25": "毎日の営業",
  "17": "シフトと打刻", "18": "シフトと打刻", "22": "シフトと打刻", "03": "キャストとスタッフ", "04": "キャストとスタッフ", "21": "キャストとスタッフ",
  "13": "報酬と給与", "14": "報酬と給与", "15": "報酬と給与", "16": "報酬と給与", "05": "料金と商品", "06": "料金と商品", "24": "料金と商品",
  "19": "お知らせ", "20": "お知らせ", "02": "店の設定", "26": "店の設定", "27": "困ったとき" };
const GROUPS = ["はじめに", "毎日の営業", "シフトと打刻", "キャストとスタッフ", "報酬と給与", "料金と商品", "お知らせ", "店の設定", "困ったとき"];
const listOf = v => { v = (v || "").trim(); if (v.startsWith("[")) return v.slice(1, -1).split(/,\s*/).map(s => s.trim()).filter(Boolean); return v ? [v] : []; };
function parse(file) {
  const t = fs.readFileSync(path.join(Q, file), "utf8").replace(/\r\n/g, "\n");
  const m = t.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/); if (!m) return null;
  const fm = {}; let key = null;
  for (const line of m[1].split("\n")) { const k = line.match(/^([^\s:][^:]*):\s?(.*)$/); if (k) { key = k[1]; fm[key] = k[2]; } else if (key && line.startsWith("  ")) fm[key] += "\n" + line; }
  const body = m[2]; const sections = []; let cur = null;
  for (const line of body.split("\n")) { const h = line.match(/^## (.+)$/); if (h) { cur = { title: h[1].trim(), md: [] }; sections.push(cur); continue; } if (cur) cur.md.push(line); }
  for (const s of sections) s.md = s.md.join("\n").trim();
  return { fm, sections };
}
const files = fs.readdirSync(Q).filter(f => f.endsWith(".md"));
const all = files.map(f => ({ f, p: parse(f) })).filter(x => x.p);
const pub = all.filter(x => (x.p.fm["状態"] || "").trim() === "公開可");
const pubIds = new Set(pub.map(x => +x.p.fm.id));
const STD = ["まず知っておくこと", "手順", "いつから効くか", "よくあるつまずき"];
const articles = []; let droppedLinks = 0;
for (const { p } of pub) {
  const id = +p.fm.id; const code = CODE[id];
  const rel = (p.sections.find(s => s.title === "関係する問い") || { md: "" }).md.split("\n").map(l => l.match(/^- (\d+)（(.*)）$/)).filter(Boolean);
  const related = rel.filter(r => { const ok = pubIds.has(+r[1]); if (!ok) droppedLinks++; return ok; }).map(r => ({ id: +r[1], 問い: r[2] }));
  const body = {}; const other = [];
  for (const s of p.sections) { if (s.title === "関係する問い") continue; if (STD.includes(s.title)) body[s.title] = s.md; else other.push({ 見出し: s.title, 本文: s.md }); }
  articles.push({ id, 問い: p.fm["問い"].trim(), 別の言い方: listOf(p.fm["別の言い方"]), 分け方: GROUP_OF[code] || "困ったとき", できる人: listOf(p.fm["役割"]), 画面: (p.fm["画面"] || "").trim(), 飛び先: listOf(p.fm["飛び先"]),
    本文: { まず知っておくこと: body["まず知っておくこと"] || null, ほかの節: other, 手順: body["手順"] || null, いつから効くか: body["いつから効くか"] || null, よくあるつまずき: body["よくあるつまずき"] || null, 関係する問い: related } });
}
articles.sort((a, b) => GROUPS.indexOf(a.分け方) - GROUPS.indexOf(b.分け方) || (PRI[a.id] || 9) - (PRI[b.id] || 9) || a.id - b.id);
// 症状
const sy = fs.readFileSync(path.join(M, "症状_案.md"), "utf8").replace(/\r\n/g, "\n"); const symptoms = []; let cs = null;
for (const line of sy.split("\n")) { const h = line.match(/^## \d+\. (.+?)（.*）$|^## \d+\. (.+)$/); if (h) { cs = { 症状: (h[1] || h[2]).trim(), 確かめる順: [] }; symptoms.push(cs); continue; }
  const st = line.match(/^\d+\. (.+?)\s*→\s*([\d・ ]+)$/); if (cs && st) { const ids = st[2].split(/[・\s]+/).filter(Boolean).map(Number); cs.確かめる順.push({ 確かめること: st[1].trim(), 行き先: ids.filter(i => pubIds.has(i)), 下書きで外した行き先: ids.filter(i => !pubIds.has(i)) }); } }
// 役（screen_map の記事の行・字は 4 つだけ）＝前書きの役割の 1 つずつから括弧（条件）を外し、オーナー・店長・スタッフ・キャストの字が入っていれば、その役。「全員」は 4 つとも。「管理者」はオーナーと店長。店長があればオーナーも（相談役 12/10 21:00）
const ROLE4 = ["オーナー", "店長", "スタッフ", "キャスト"];
const roleOf = (xs) => { const ys = xs.map(x => x.replace(/（[^）]*）/g, "")); const has = (r) => ys.some(y => y.startsWith("全員") || y.includes(r) || (y.includes("管理者") && (r === "オーナー" || r === "店長"))); return ROLE4.filter(r => has(r) || (r === "オーナー" && has("店長"))); };
// 画面 → 記事（候補 6 本まで・画面の側が絞ってから上から 3 本を出す）
const smap = {};
for (const a of articles) for (const raw of a.飛び先) { const k = raw.replace(/#.*$/, ""); (smap[k] = smap[k] || []).push(a); }
const screen = Object.keys(smap).sort().map(k => ({ 画面: k, 記事: smap[k].sort((x, y) => (PRI[x.id] || 9) - (PRI[y.id] || 9) || x.id - y.id).slice(0, 6).map(a => ({ id: a.id, 問い: a.問い, 役: roleOf(a.できる人) })) }));
// 内向きの言葉の検査
const BAD = [/要確認/, /食い違い/, /調査役/, /別の一覧/, /報告の/, /下書きの記事/, /状態: /, /docs\//, /\.sql\b/, /\.tsx?\b/, /裁定\d/, /\bmig\b/i, /HEAD/, /起票\d/, /[0-9a-f]{8}/];
const text = JSON.stringify({ articles, symptoms });
const hits = []; for (const a of articles) { const s = JSON.stringify(a); for (const re of BAD) { const g = new RegExp(re.source, re.flags + "g"); for (const m of s.matchAll(g)) { const i = m.index; const ctx = s.slice(Math.max(0, i - 12), i + 16); if (/「[^」]*要確認[^」]*」/.test(s.slice(Math.max(0, i - 12), i + 20)) && re.source === "要確認") continue; hits.push({ id: a.id, 語: m[0], 前後: ctx }); } } }
const drafts = articles.filter(a => !pubIds.has(a.id)).length;
const out = { 作った日: new Date().toISOString().slice(0, 10), 記事の数: articles.length, 分け方: GROUPS.map(g => ({ 名前: g, 数: articles.filter(a => a.分け方 === g).length })), 記事: articles, 症状: symptoms };
// ★2026-12-09（相談役 12/9・問い 2 の答え）: 別の製品の名・NOX に無い役や機能の語の見張り（BAD とは別の 1 段・BAD の並びは変えない）。束の「問い」「別の言い方」「本文」に当たったら、束を書かずに止まる（check.json に結果の欄を足す）
const OTHER = /BANZEN|Yuiba|makanai|町田|居酒屋|カフェ|レストラン|本部|席料|テーブルチャージ|POS|飲み放題|食べ放題|ランチ|ディナー|持ち帰り|テイクアウト|お通し|まかない|キッチン|厨房|QRレシート|チャージ開始/g;
const otherHits = []; for (const a of articles) for (const [k, v] of [["問い", a.問い], ["別の言い方", a.別の言い方], ["本文", a.本文]]) { const s = JSON.stringify(v); for (const m of s.matchAll(OTHER)) otherHits.push(a.id + ":" + k + ":" + m[0]); }
if (otherHits.length) { fs.writeFileSync(path.join(OUT, "check.json"), JSON.stringify({ 記事の数: articles.length, 下書きの混ざり: drafts, 外した関係する問い: droppedLinks, 内向きの言葉: hits, "別の製品の名とNOXに無い語": otherHits }, null, 1)); console.error("止まった：別の製品の名とNOXに無い語", otherHits.length, otherHits.slice(0, 10).join(" ")); process.exit(1); }
fs.writeFileSync(path.join(OUT, "index.json"), JSON.stringify(out, null, 1));
const pubSet = new Set(articles.map(a => a.id)); const bodyRefs = []; for (const a of articles) { for (const m of JSON.stringify(a.本文).matchAll(/問い (\d+)/g)) if (!pubSet.has(+m[1])) bodyRefs.push(a.id + "→" + m[1]); }
fs.writeFileSync(path.join(OUT, "check.json"), JSON.stringify({ 記事の数: articles.length, 下書きの混ざり: drafts, 外した関係する問い: droppedLinks, 内向きの言葉: hits, "本文の問いNで下書きを指す": [...new Set(bodyRefs)], "別の製品の名とNOXに無い語": otherHits }, null, 1));
// ★qa（相談役 12/11 14:20・14:35・14:55）: 1 問 1 答の層を束ねる。探す字だけの軽い一覧（qa_list.json）を先に配り、答えは窓を開いた時に読む。
//   根拠・写しで見る所・記事の直し待ちは束に入れない。札は「確認済み」「この機能はありません」だけ（「行で確かめた」は null＝札を出さない）。
// ★表 a（相談役 12/14）: 画面ごとの頭の問の並び（その画面で最初に聞かれそうな順・頭は 5 問まで・6 番目から先は番号の順）。今ある問だけ（起こす題は番号を振るまで入れない）
const QA_HEAD = {"/setup":["NX-0001","NX-0005","NX-0009","NX-0004","NX-0002"],"/dashboard":["NX-0038","NX-0364","NX-0055","NX-0039","NX-0034"],"/register":["NX-0110","NX-0126","NX-0113","NX-0118","NX-0148"],"/report":["NX-0192","NX-0194","NX-0195","NX-0198","NX-0180"],"/shift":["NX-0234","NX-0233","NX-0236","NX-0248","NX-0238"],"/shift?tab=make&step=1":["NX-0230","NX-0231","NX-0246","NX-0232"],"/casts":["NX-0064","NX-0066","NX-0071","NX-0068","NX-0104"],"/staff":["NX-0085","NX-0086","NX-0091","NX-0027","NX-0052"],"/payroll":["NX-0315","NX-0317","NX-0320","NX-0346","NX-0335"],"/payroll?tab=attendance":["NX-0266","NX-0268"],"/payroll?tab=attendance&who=staff":["NX-0275","NX-0279","NX-0276","NX-0278","NX-0280"],"/payroll?who=staff":["NX-0324","NX-0277","NX-0340","NX-0341"],"/receipts":["NX-0175","NX-0171","NX-0174","NX-0177","NX-0172"],"/customers":["NX-0021","NX-0145"],"/analytics":["NX-0367","NX-0361","NX-0366","NX-0373","NX-0359"],"/audit":["NX-0062","NX-0060"],"/billing":["NX-0398","NX-0403","NX-0404","NX-0400","NX-0045"],"/kiosk":["NX-0255","NX-0097","NX-0262","NX-0258","NX-0261"],"/login":["NX-0030","NX-0035"],"/master":["NX-0017","NX-0019","NX-0018","NX-0207"],"/master/cast-comp/plan":["NX-0288","NX-0294","NX-0286","NX-0295","NX-0289"],"/master/cast-comp/plan?tab=backs":["NX-0291","NX-0307","NX-0293","NX-0292"],"/master/cast-comp/deduction":["NX-0296","NX-0300","NX-0299","NX-0297","NX-0303"],"/master/categories":["NX-0204","NX-0205","NX-0212"],"/master/inquiry":["NX-0413","NX-0414","NX-0415","NX-0418","NX-0012"],"/master/products":["NX-0201","NX-0202","NX-0208","NX-0223","NX-0216"],"/master/seats":["NX-0146","NX-0147"],"/master/stock":["NX-0218","NX-0217","NX-0221","NX-0219","NX-0178"],"/master/store-profile":["NX-0047","NX-0044","NX-0050","NX-0048"],"/master/store-profile?tab=data":["NX-0063","NX-0061"],"/master/store-profile?tab=mine":["NX-0368","NX-0241","NX-0244","NX-0242","NX-0369"],"/master/store-profile?tab=pay":["NX-0332","NX-0344","NX-0075","NX-0271","NX-0029"],"/master/store-profile?tab=shift":["NX-0263","NX-0264","NX-0265","NX-0049","NX-0260"],"/master/system":["NX-0096","NX-0098","NX-0100","NX-0105","NX-0107"],"/mine":["NX-0342","NX-0109","NX-0084","NX-0243","NX-0385"],"/mine/ranking":["NX-0370"],"/notices":["NX-0377","NX-0378","NX-0381","NX-0383","NX-0384"]};
// ★表 a: 同じ部品が出ている画面に並べる問（開く画面の道では落ちない物・相談役 12/14 の決め）
const QA_EXTRA = {"/staff":["NX-0389","NX-0390","NX-0393","NX-0394","NX-0395","NX-0396"],"/payroll?who=staff":["NX-0276","NX-0278","NX-0280"],"/master/cast-comp/plan?tab=backs":["NX-0288"],"/shift":["NX-0635"],"/master/cast-comp/norma":["NX-0597","NX-0331","NX-0494"],"/master/cast-comp/systems":["NX-0029","NX-0271","NX-0273","NX-0328","NX-0663"]};
// ★選ぶ 5 つ（相談役 12/15 朝の合図・選ぶ 5 つの字_2026-12-14.md の 1 節と 5 節・6-1 節の形）: ヘルプの窓の 1 段目に出す困りごとの字。道ごとに [番号, 字] を 5 つまで。/shift の NX-0635 は開く画面が /casts のため、上の QA_EXTRA で /shift の問にも並べた
const QA_PICK = {"/analytics":[["NX-0367","キャストの順位が見たい"],["NX-0361","今日の売上が出ない"],["NX-0366","日報と売上が合わない"],["NX-0373","人件費率の出し方が分からない"],["NX-0359","売上を表で持ち出したい"]],"/audit":[["NX-0062","記録を手元に残したい"],["NX-0060","記録がいつ消えるか知りたい"],["NX-0523","記録を直したい・消したい"],["NX-0524","要確認に何が出るか"],["NX-0526","取消の承認者と理由"]],"/billing":[["NX-0398","契約の申し込みをしたい"],["NX-0403","料金がいくらか知りたい"],["NX-0404","お試しの後どうなるか"],["NX-0400","支払いのカードを変えたい"],["NX-0045","操作ができないと出る"]],"/casts":[["NX-0064","新しいキャストを登録したい"],["NX-0066","本人のスマホで使わせたい"],["NX-0071","体入のキャストを登録したい"],["NX-0068","パスワードを渡し忘れた"],["NX-0104","キャストが PIN を忘れた"]],"/customers":[["NX-0021","前の名簿を取り込みたい"],["NX-0145","同じお客様が 2 人いる"]],"/dashboard":[["NX-0038","使いたい画面が出ない"],["NX-0364","今日の売上が出ない"],["NX-0055","許可したのにレジが出ない"],["NX-0039","開けないと言われた"],["NX-0041","会計を任されたのにレジが出ない"]],"/kiosk":[["NX-0255","出勤・退勤の押し方"],["NX-0097","タブレットで入れない"],["NX-0262","PIN が違うと出る"],["NX-0258","名前が押せない"],["NX-0261","名前の一覧が出ない"]],"/login":[["NX-0627","パスワードを忘れた"],["NX-0639","パスワードが違うと出る"],["NX-0628","招待されて初めて入る"],["NX-0640","ご利用いただけないと出る"],["NX-0035","急にログインが切れた"]],"/master":[["NX-0017","設定の場所が分からない"],["NX-0019","スタッフが設定を開けない"],["NX-0018","設定を名前で探したい"]],"/master/cast-comp/norma":[["NX-0601","目標をまとめて変えたい"],["NX-0662","未達の減額の引かれ方"],["NX-0597","プランの目標を決めたい"],["NX-0331","減額が上限で止まった"],["NX-0494","本人の進み具合を見たい"]],"/master/cast-comp/systems":[["NX-0029","使わない制度を切りたい"],["NX-0663","減給の定めの ON・OFF"],["NX-0271","遅刻の罰金の額を決めたい"],["NX-0273","ひな形に遅刻の行が無い"],["NX-0328","懲戒として減給したい"]],"/master/cast-comp/deduction":[["NX-0296","送り代を決めたい"],["NX-0300","送りをまとめて付けたい"],["NX-0299","送りを取り消したい"],["NX-0297","距離で送り代を変えたい"],["NX-0303","後から付けた送りの月"]],"/master/cast-comp/plan":[["NX-0288","給与の決まりを作りたい"],["NX-0294","時間で時給を変えたい"],["NX-0286","給与の決まりを替えたい"],["NX-0295","古い決まりを止めたい"],["NX-0289","似た決まりを写したい"]],"/master/cast-comp/plan?tab=backs":[["NX-0291","時給やバックを変えたい"],["NX-0307","売上で歩合を上げたい"],["NX-0293","別の所まで保存された"],["NX-0292","保存のボタンが無い"]],"/master/categories":[["NX-0204","商品の分類を足したい"],["NX-0205","足した商品のバックと在庫"],["NX-0212","同じ名前と言われる"]],"/master/inquiry":[["NX-0413","運営に聞きたい"],["NX-0414","運営の返事を見たい"],["NX-0415","画面の写しを送りたい"],["NX-0418","スタッフも聞けるか"],["NX-0416","問い合わせに返事ができない"]],"/master/products":[["NX-0201","メニューを足したい"],["NX-0202","値段を変えたい"],["NX-0208","商品をまとめて入れたい"],["NX-0223","出さない商品を隠したい"],["NX-0216","入荷を入れたい"]],"/master/seats":[["NX-0146","卓なしで会計したい"],["NX-0147","物販で 2 件同時に売りたい"],["NX-0618","席を使えなくしたい"],["NX-0619","席の種類で何が変わるか"]],"/master/stock":[["NX-0218","在庫がいつ減るか"],["NX-0217","棚卸しをしたい"],["NX-0221","在庫がマイナスになった"],["NX-0219","在庫の出入りを見たい"],["NX-0178","取消で在庫は戻るか"]],"/master/store-profile":[["NX-0047","誰が設定を変えられるか"],["NX-0044","保存が押せない"],["NX-0050","どの店に効くか分からない"],["NX-0048","店長だと中身が無い"]],"/master/store-profile?tab=data":[["NX-0063","お客様の情報の保管期間"],["NX-0061","記録を残す年数を変えたい"],["NX-0426","利用目的に何を書くか"]],"/master/store-profile?tab=mine":[["NX-0368","本人に順位を見せたい"],["NX-0241","休みの希望だけ集めたい"],["NX-0244","休みの希望の締切"],["NX-0242","1 人だけ出し方を変えたい"],["NX-0369","ほかのキャストの額が見えるか"]],"/master/store-profile?tab=pay":[["NX-0332","給料日を変えたい"],["NX-0344","働いた時間の数え方"],["NX-0075","体入の時給を決めたい"],["NX-0271","遅刻の罰金の額を決めたい"],["NX-0029","使わない制度を切りたい"]],"/master/store-profile?tab=shift":[["NX-0263","休憩を記録したい"],["NX-0264","休憩の押し方"],["NX-0265","休憩中で退勤できない"],["NX-0049","店長では変えられない"],["NX-0260","端末に店長の名前が無い"]],"/master/system":[["NX-0096","タブレットを店で使いたい"],["NX-0098","端末のパスワードを見たい"],["NX-0100","端末のパスワードを無くした"],["NX-0105","ロック中で打刻できない"],["NX-0107","スタッフが PIN を忘れた"]],"/mine":[["NX-0109","PIN を忘れた・変えたい"],["NX-0342","給与明細が見たい"],["NX-0488","出勤のボタンが無い"],["NX-0243","シフトの希望はいつまで"],["NX-0084","お客様の予約を入れたい"]],"/mine/ranking":[["NX-0370","自分の順位しか出ない"]],"/notices":[["NX-0377","みんなに知らせたい"],["NX-0378","誰に届くか分からない"],["NX-0381","LINE でも届けたい"],["NX-0383","出した知らせを直したい"],["NX-0384","後で知らせを出したい"]],"/payroll":[["NX-0315","月末の給与の締め方"],["NX-0317","給与が確定できない"],["NX-0320","払った記録を付けたい"],["NX-0346","明細を印刷したい"],["NX-0335","明細を表で持ち出したい"]],"/payroll?tab=attendance":[["NX-0266","休憩の終わりの押し忘れ"],["NX-0268","スタッフの休憩を直したい"],["NX-0519","計算対象外と出る"],["NX-0520","勤怠を表や紙で出したい"]],"/payroll?tab=attendance&who=staff":[["NX-0275","スタッフの勤怠を直したい"],["NX-0279","日付をまたぐ勤務を入れたい"],["NX-0276","スタッフの勤怠を締めたい"],["NX-0278","スタッフの締めを戻せない"],["NX-0280","辞めたスタッフが出るか"]],"/payroll?who=staff":[["NX-0324","スタッフの給与の締め方"],["NX-0277","スタッフに払った記録を付けたい"],["NX-0340","給与をどこで見るか"],["NX-0341","スタッフが給与を開けない"],["NX-0278","スタッフの締めを戻せない"]],"/receipts":[["NX-0175","出した領収書が見つからない"],["NX-0171","宛名を直して出し直したい"],["NX-0174","宛名や番号で探したい"],["NX-0177","お客様が開けないと言う"],["NX-0172","取引の日付を直したい"]],"/register":[["NX-0110","お客様の伝票を開きたい"],["NX-0126","注文を入れたい"],["NX-0113","現金で会計したい"],["NX-0118","会計を終わらせたい"],["NX-0148","延長を入れたい"]],"/report":[["NX-0192","営業後の締め方"],["NX-0194","会計が残っていて締めない"],["NX-0195","現金の数を入れていない"],["NX-0198","締めた後に間違いに気づいた"],["NX-0180","ツケを払ってもらった"]],"/setup":[["NX-0001","何から始めればいいか"],["NX-0005","次へ進めない"],["NX-0009","スタッフの ID が分からない"],["NX-0004","要確認と出た"],["NX-0002","店長でも設定できるか"]],"/shift":[["NX-0636","シフトが組めない"],["NX-0635","キャストが希望を出せない"],["NX-0651","入口のボタンの違い"],["NX-0248","予定外のキャストが来た"],["NX-0236","決まった時間を変えたい"]],"/shift?tab=make&step=1":[["NX-0230","シフトの組み方の流れ"],["NX-0231","希望を出していないキャスト"],["NX-0246","出した希望を取り下げたい"],["NX-0232","前の画面が見当たらない"]],"/staff":[["NX-0085","スタッフにレジを任せたい"],["NX-0086","札で何ができるか"],["NX-0091","店長に上げたい・戻したい"],["NX-0027","別の店に移したい"],["NX-0052","権限がいつ効くか"]]};
const QA_DIR = path.join(M, "qa"); let qaLine = "qa 0";
if (fs.existsSync(path.join(QA_DIR, "道具", "qa_parse.cjs"))) {
  const qaAll = require(path.join(QA_DIR, "道具", "qa_parse.cjs"))(QA_DIR);
  const qaPub = qaAll.filter(q => q.元の記事.length && q.元の記事.every(i => pubIds.has(i)));
  const qaOther = []; for (const q of qaPub) for (const m of JSON.stringify([q.質問, q.答え, q.確認すること, q.別の言い方, q.開く画面]).matchAll(OTHER)) qaOther.push(q.番号 + ":" + m[0]);
  if (qaOther.length) { console.error("止まった：qa に別の製品の名とNOXに無い語", qaOther.length, qaOther.slice(0, 10).join(" ")); process.exit(1); }
  const 札Of = q => (q.印 === "行で確かめた" ? null : q.印);
  const catKey = q => q.file.slice(0, 2); // 分け方の番号（01〜20）＝答えの塊の名
  const ansOf = q => ({ 番号: q.番号, 質問: q.質問, だれ向け: q.だれ向け, 札: 札Of(q), 答え: q.答え, 開く画面: { 名: q.開く画面, path: q.path }, 確認すること: q.確認すること, 元の記事: q.元の記事, 近い質問: q.近い質問 });
  const QA_OUT = path.join(OUT, "qa"); fs.rmSync(QA_OUT, { recursive: true, force: true }); fs.mkdirSync(QA_OUT, { recursive: true });
  // 軽い一覧＝[番号, 分け方の番号, 質問, 別の言い方, 札]・分け方の名は頭の「分け方」に 1 度だけ
  const cats = [...new Set(qaPub.map(catKey))].sort();
  const list = { 作った日: out.作った日, 問の数: qaPub.length, 分け方: Object.fromEntries(cats.map(c => [c, qaPub.find(q => catKey(q) === c).分け方])), 問: qaPub.map(q => [q.番号, catKey(q), q.質問, q.別の言い方, 札Of(q)]) };
  fs.writeFileSync(path.join(OUT, "qa_list.json"), JSON.stringify(list));
  // 答え＝分け方ごとの塊（build/qa/NN.json）。窓を開いた時に、その問の分け方の塊を 1 つ読む
  for (const c of cats) fs.writeFileSync(path.join(QA_OUT, c + ".json"), JSON.stringify(Object.fromEntries(qaPub.filter(q => catKey(q) === c).map(q => [q.番号, ansOf(q)]))));

  // ★表 a（相談役 12/14・候補の紙「build に小さい表を 2 つ足す案」a）: 道 → 問。問の開く画面の道を、道が同じで札が全部合う行のうち札のいちばん多い行に入れる。無ければ道の親へ 1 段ずつ上がる（札は見ない）
  if (!screen.some(r => r.画面 === "/customers")) { screen.push({ 画面: "/customers", 記事: [] }); screen.sort((a, b) => a.画面 < b.画面 ? -1 : a.画面 > b.画面 ? 1 : 0); }
  // ★表 Q 版 3（相談役 12/18 18:37 の 3・20:14 の 3）: 報酬設定の下のノルマ設定と報酬制度にも、選ぶ 5 つの行を作る（公開の記事が飛び先に持たない頁）
  for (const k of ["/master/cast-comp/norma", "/master/cast-comp/systems"]) if (!screen.some(r => r.画面 === k)) { screen.push({ 画面: k, 記事: [] }); screen.sort((a, b) => a.画面 < b.画面 ? -1 : a.画面 > b.画面 ? 1 : 0); }
  const routeOf = p => { const [d, q] = (p || "").replace(/#.*$/, "").split("?"); return { d, prm: [...new URLSearchParams(q || "").entries()].map(([k, v]) => k + "=" + v) }; };
  const rows = screen.map(r => ({ r, ...routeOf(r.画面), 問: [] }));
  const qaUnroutedList = [];
  for (const q of qaPub) {
    const { d, prm } = routeOf(q.path); let hit = rows.filter(x => x.d === d && x.prm.every(p => prm.includes(p))).sort((a, b) => b.prm.length - a.prm.length)[0];
    for (let up = d; !hit && up.lastIndexOf("/") > 0;) { up = up.slice(0, up.lastIndexOf("/")); hit = rows.filter(x => x.d === up).sort((a, b) => a.prm.length - b.prm.length)[0]; }
    if (hit) hit.問.push(q.番号); else qaUnroutedList.push(q.番号);
  }
  const qaNos = new Set(qaPub.map(q => q.番号)); const qaHeadBad = [];
  for (const k of Object.keys(QA_HEAD)) if (!rows.some(x => x.r.画面 === k)) qaHeadBad.push("行が無い:" + k);
  for (const x of rows) {
    const head = QA_HEAD[x.r.画面] || [], extra = QA_EXTRA[x.r.画面] || [];
    for (const n of [...head, ...extra]) if (!qaNos.has(n)) qaHeadBad.push(x.r.画面 + ":" + n);
    const rest = [...new Set([...x.問, ...extra])].filter(n => !head.includes(n)).sort();
    x.r.問 = [...head, ...rest];
    x.r.選ぶ = (QA_PICK[x.r.画面] || []).map(([n, 字]) => ({ 番号: n, 字 }));
  }
  // ★選ぶ 5 つの検査（6-1 節）: 道が行に在る・番号が公開の問でその行の「問」に在る・5 つまで・同じ番号を 2 度使わない・字は空白を除いて 15 字まで・画面に無い呼び方（黒服・子）が無い
  const qaPickBad = [];
  for (const k of Object.keys(QA_PICK)) if (!rows.some(x => x.r.画面 === k)) qaPickBad.push("行が無い:" + k);
  for (const x of rows) { const p = x.r.選ぶ; if (p.length > 5) qaPickBad.push(x.r.画面 + ":6 つ以上"); const seen = new Set();
    for (const { 番号: n, 字 } of p) { if (seen.has(n)) qaPickBad.push(x.r.画面 + ":2 度:" + n); seen.add(n);
      if (!qaNos.has(n) || !x.r.問.includes(n)) qaPickBad.push(x.r.画面 + ":問に無い:" + n);
      if ([...字.replace(/\s/g, "")].length > 15) qaPickBad.push(x.r.画面 + ":15 字より長い:" + 字);
      if (/黒服|子/.test(字)) qaPickBad.push(x.r.画面 + ":画面に無い呼び方:" + 字); } }
  const qaPickN = rows.filter(x => x.r.選ぶ.length).length, qaPickPairs = rows.reduce((s, x) => s + x.r.選ぶ.length, 0);
  if (qaPickBad.length) { console.error("止まった：選ぶ 5 つ", qaPickBad.join(" ")); process.exit(1); }
  const qaScreenEmpty = rows.filter(x => !x.r.問.length).map(x => x.r.画面);
  if (qaScreenEmpty.length || qaHeadBad.length || qaUnroutedList.length) { console.error("止まった：表 a（道 → 問）", "問の無い行", qaScreenEmpty.join(" "), "番号の無い問", qaHeadBad.join(" "), "入らない問", qaUnroutedList.join(" ")); process.exit(1); }
  // ★表 b（相談役 12/14・同じ案の b）: NX 番号 → 答えの塊（01〜20）。箇所ごとの［？］が、番号だけで塊を 1 つ読む
  const chunkOf = Object.fromEntries(qaPub.map(q => [q.番号, catKey(q)]));
  const qaChunkBad = Object.entries(chunkOf).filter(([n, c]) => !(n in JSON.parse(fs.readFileSync(path.join(QA_OUT, c + ".json"), "utf8")))).map(([n]) => n);
  if (Object.keys(chunkOf).length !== qaPub.length || qaChunkBad.length) { console.error("止まった：表 b（NX → 塊）", Object.keys(chunkOf).length, qaPub.length, qaChunkBad.join(" ")); process.exit(1); }
  fs.writeFileSync(path.join(OUT, "qa_chunk_of.json"), JSON.stringify({ 作った日: out.作った日, 塊: chunkOf }));
  const qaBad = []; const qs = JSON.stringify(qaPub.map(ansOf)); for (const re of BAD) for (const m of qs.matchAll(new RegExp(re.source, re.flags + "g"))) { if (re.source === "要確認") continue; qaBad.push(m[0]); }
  qaLine = `qa ${qaPub.length} qaDraftOut ${qaAll.length - qaPub.length} qaBad ${qaBad.length} qaChunks ${cats.length} qaScreens ${rows.length} qaScreenEmpty ${qaScreenEmpty.length} qaUnrouted ${qaUnroutedList.length} qaChunkOf ${Object.keys(chunkOf).length} qaPick ${qaPickN} qaPickPairs ${qaPickPairs}`;
}
fs.writeFileSync(path.join(OUT, "screen_map.json"), JSON.stringify({ 作った日: out.作った日, 画面: screen }, null, 1));
console.log(qaLine);
console.log("articles", articles.length, "symptoms", symptoms.length, "screens", screen.length, "drafts", drafts, "droppedLinks", droppedLinks, "hits", hits.length, "other", otherHits.length);
