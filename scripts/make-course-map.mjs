// コースガイドのコース図を作る — public/images/guide/<街>/map.svg
//   node scripts/make-course-map.mjs hiroshima
//   node scripts/make-course-map.mjs fukuyama --stats   (図は書かず、記事に使う数字だけ出す)
//
// 隣に置いた各ゲームのリポジトリの data/course_path.json（走行線。2m 間隔、x が東・y が南の m）と
// data/course.json（経由地）から、北を上にした図を書き出す。コースを変えたら作り直すこと。
// きつい曲がり角は、前後 30m ずつの向きの差が 45 度以上の所（同じ向きに続く 80m は 1 か所とし、最も曲がる点をとる）。
// 見つけた角と経由地の距離は画面にも出すので、記事の数字はそれに合わせる。
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const CITIES = {
  hiroshima: {
    repo: '../mariokart-Hiroshima',
    title: '広島グランプリのコース図',
    // [経由地の名前, 図での名前, 名前を置く側]。番号は記事の見どころの番号と同じ
    stops: [
      ['広島駅', '広島駅', 'e'],
      ['銀山町', '銀山町', 's'],
      ['八丁堀', '八丁堀', 's'],
      ['紙屋町', '紙屋町', 's'],
      ['原爆ドーム前', '原爆ドーム前', 's'],
      ['十日市', '十日市', 's'],
      ['寺町', '寺町', 'n'],
      ['エディオンピースウィング', 'ピースウィング', 'n'],
      ['警察署前', '警察署前', 's'],
      ['合同庁舎東', '合同庁舎東', 'e'],
      ['白島', '白島', 's'],
      ['二葉の里', '二葉の里', 'e'],
      ['広島駅北口', '広島駅北口', 'e'],
    ],
    // 駅の 2 階を抜けるデッキ（道路の無い所に作った区間。周回の終わりから始まりへまたがる）
    blue: [[7155, 7309], [0, 250]],
    pad: { l: 50, r: 160, t: 50, b: 60 },
  },
  fukuyama: {
    repo: '../kart-fukuyama',
    title: '福山グランプリのコース図',
    stops: [
      ['福山駅', '', 'w'],
      ['入船町', '入船町', [26, 22, 'start']],
      ['福山城', '', 'n'],
      ['草戸稲荷神社', '草戸稲荷神社', 'w'],
      ['草戸町', '草戸町', 'e'],
      ['芦田川大橋', '芦田川大橋', 'e'],
      ['水呑町', '水呑町', 'w'],
      ['田尻町', '田尻町', 'e'],
      ['鞆の浦', '鞆の浦', 'e'],
      ['鞆の浦 常夜燈', '常夜燈（ゴール）', 'w'],
    ],
    pad: { l: 190, r: 440, t: 60, b: 60 },
    scale: 2000,
    arrow: 1500,
    insets: [
      { title: '福山駅と福山城のまわり', box: [640, 40, 330, 300], range: [[0, 900], [3150, 5000]], stops: { 1: ['福山駅', [26, 24, 'start']], 3: ['福山城', 'w'] } },
      { title: 'ゴール前の 3 つの角', box: [640, 790, 330, 270], range: [[20150, 20699]], stops: { 10: ['常夜燈', [-14, 44, 'start']] } },
    ],
  },
  kure: {
    repo: '../kart-kure',
    title: '呉グランプリのコース図',
    stops: [
      ['呉駅', '呉駅', 'w'],
      ['国道31号', '国道31号', 'w'],
      ['てつのくじら館', 'てつのくじら館', [-22, 18, 'end']],
      ['大和ミュージアム', '大和ミュージアム', [-22, 44, 'middle']],
      ['蔵本通り', '蔵本通り', [-2, -24, 'end']],
      ['呉市役所', '呉市役所', [12, -22, 'start']],
      ['呉本通り', '呉本通り', 'e'],
      ['めがね橋', 'めがね橋', [24, -3, 'start']],
      ['入船山記念館', '入船山記念館', [24, 24, 'start']],
      ['宮原', '宮原', 'e'],
      ['アレイからすこじま', 'アレイからすこじま', [20, 26, 'start']],
      ['警固屋', '警固屋', 'e'],
      ['音戸大橋', '音戸大橋', [26, 16, 'start']],
      ['音戸 (ゴール)', '音戸（ゴール）', [0, 40, 'middle']],
    ],
    pad: { l: 130, r: 370, t: 60, b: 70 },
    scale: 1000,
    insets: [
      { title: '音戸大橋の二重らせん', box: [370, 590, 600, 360], range: [[11720, 12590]], stops: { 13: ['音戸大橋', [0, 40, 'middle']] } },
    ],
  },
  miyoshi: {
    repo: '../kart-miyoshi',
    title: '三次グランプリのコース図',
    stops: [
      ['三次駅', '三次駅', 's'],
      ['三次市役所', '三次市役所', 'e'],
      ['巴橋', '巴橋', 'e'],
      ['三次本通り', '三次本通り', 'e'],
      ['三次もののけミュージアム', 'もののけミュージアム', 'w'],
      ['尾関山公園', '尾関山公園', 'w'],
      ['祝橋', '祝橋', 's'],
      ['ことぶき橋', 'ことぶき橋', [4, 42, 'start']],
      ['十日市', '十日市', 's'],
    ],
    pad: { l: 160, r: 160, t: 60, b: 80 },
  },
  matsue: {
    repo: '../kart-matsue',
    title: '松江グランプリのコース図',
    stops: [
      ['松江駅', '松江駅', 's'],
      ['くにびき大橋', 'くにびき大橋', 'e'],
      ['島根県庁', '島根県庁', 'e'],
      ['松江城', '松江城', 'e'],
      ['塩見縄手', '塩見縄手', 'n'],
      ['松江市役所', '松江市役所', [4, 40, 'start']],
      ['宍道湖大橋', '宍道湖大橋', 'e'],
      ['宍道湖夕日スポット', '夕日スポット', 'w'],
      ['浜乃木', '浜乃木の踏切', [26, 24, 'start']],
    ],
    pad: { l: 200, r: 180, t: 60, b: 60 },
  },
};

const [city, ...flags] = process.argv.slice(2);
const conf = CITIES[city];
if (!conf) {
  console.error(`街の名前を渡してください: ${Object.keys(CITIES).join(' / ')}`);
  process.exit(1);
}
const load = f => JSON.parse(readFileSync(path.resolve(ROOT, conf.repo, 'data', f), 'utf8'));
const { points: P, labels, open = false, halfWidth, elevated, length: LENGTH } = load('course_path.json');
const n = P.length;

const dist = [0];
for (let i = 1; i < n; i++) dist.push(dist[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
const rad = Math.PI / 180;
// 図の座標。余白は名前の分
const W = 1000, PAD = conf.pad;
const xs = P.map(p => p[0]), ys = P.map(p => p[1]);
const minX = Math.min(...xs), minY = Math.min(...ys);
const k = (W - PAD.l - PAD.r) / (Math.max(...xs) - minX);
const H = Math.round((Math.max(...ys) - minY) * k + PAD.t + PAD.b);
const pt = i => [PAD.l + (P[i][0] - minX) * k, PAD.t + (P[i][1] - minY) * k].map(v => +v.toFixed(1));
const line = idx => 'M' + idx.map(i => pt(i).join(' ')).join('L');

const wrap = i => (open ? Math.min(n - 1, Math.max(0, i)) : ((i % n) + n) % n);
const at = i => P[wrap(i)];
const head = (a, b) => Math.atan2(at(b)[1] - at(a)[1], at(b)[0] - at(a)[0]);
const turn = P.map((_, i) => {
  if (open && (i < 15 || i > n - 16)) return 0;
  const d = head(i, i + 15) - head(i - 15, i);
  return Math.atan2(Math.sin(d), Math.cos(d)) / rad;
});
const used = new Array(n).fill(false);
const corners = [];
for (const i of [...turn.keys()].sort((a, b) => Math.abs(turn[b]) - Math.abs(turn[a]))) {
  if (Math.abs(turn[i]) < 45) break;
  if (used[i]) continue;
  corners.push(i);
  // 同じ向きの曲がりだけをまとめる。左、右とすぐ切り返す所は別の角として数える
  for (let d = -40; d <= 40; d++) if (turn[wrap(i + d)] * turn[i] > 0) used[wrap(i + d)] = true;
}
corners.sort((a, b) => a - b);

const every = [];
for (let i = 0; i < n; i += 4) every.push(i);
if (open) every.push(n - 1);
const iAt = s => { const i = dist.findIndex(d => d >= s); return i < 0 ? n - 1 : i; };
const span = ([a, b]) => { const r = []; for (let i = iAt(a); i < iAt(b); i += 4) r.push(i); return r; };

if (flags.includes('--stats')) {
  const km = v => (v / 1000).toFixed(2);
  console.log(`全長 ${LENGTH} m / ${open ? '一本道' : '周回'}`);
  for (const l of labels) console.log(`${km(dist[l.idx])}\t${l.name}\t幅 ${halfWidth ? (halfWidth[l.idx] * 2).toFixed(1) : '-'}`);
  for (const i of corners) console.log(`角\t${km(dist[i])}\t${turn[i] > 0 ? '右' : '左'} ${Math.round(Math.abs(turn[i]))}度\t高さ ${elevated[i].toFixed(1)}`);
  // アイテムボックスとコインの位置は src/items.ts と同じ式
  console.log('アイテム\t' + Array.from({ length: 8 }, (_, r) => km((r + 0.6) / 8 * LENGTH)).join(' '));
  console.log(`コイン\t${Math.floor(LENGTH / 220)} か所 x 5 枚`);
  // 直線: 前後 30m ずつの向きの差が 8 度未満の所が続く区間（長い順に 3 本）
  const runs = [];
  for (let i = 0, from = 0; i <= n; i++) if (i === n || Math.abs(turn[i]) >= 8) { runs.push([from, i - 1]); from = i + 1; }
  const len = r => (r[1] > r[0] ? dist[r[1]] - dist[r[0]] : 0);
  for (const r of runs.sort((p, q) => len(q) - len(p)).slice(0, 3)) console.log(`直線\t${Math.round(len(r))} m\t${km(dist[r[0]])} → ${km(dist[r[1]])}`);
  if (halfWidth) {
    const w = halfWidth.map(h => h * 2), share = f => Math.round(w.filter(f).length / n * 100);
    console.log(`幅\t${Math.min(...w)}〜${Math.max(...w)} m / 10m 未満 ${share(v => v < 10)}% / 16m 以上 ${share(v => v >= 16)}%`);
  }
  process.exit();
}

// 進む向きの矢印（1km ごと）
const arrows = [];
for (let s = 600; s < dist[n - 1]; s += conf.arrow ?? 1000) {
  const i = iAt(s);
  const [x, y] = pt(i);
  arrows.push(`<path d="M-7 -7L8 0L-7 7z" transform="translate(${x} ${y}) rotate(${(head(i - 4, i + 4) / rad).toFixed(0)})"/>`);
}

// 番号の丸と名前。side は OFF の向きか、[横, 縦, そろえ] のずらし方
const OFF = { n: [0, -24, 'middle'], s: [0, 38, 'middle'], e: [24, 7, 'start'], w: [-24, 7, 'end'] };
const badge = (no, i, [x, y], label, side) => {
  const [dx, dy, anchor] = Array.isArray(side) ? side : OFF[side];
  // 急カーブの印は番号の丸に隠れるので、角にある番号は輪をオレンジにする
  const ring = corners.some(c => Math.abs(dist[c] - dist[i]) < 25) ? '#ff8a3d' : '#ffd83d';
  return `<g transform="translate(${x} ${y})"><circle r="15" fill="${no ? '#0b1a2a' : '#b6201f'}" stroke="${ring}" stroke-width="${ring === '#ffd83d' ? 3 : 6}"/>`
    + `<text y="6.5" text-anchor="middle" font-size="18" fill="#fff">${no + 1}</text>`
    + (label ? `<text x="${dx}" y="${dy}" text-anchor="${anchor}" font-size="21" fill="#eef1f4" stroke="#0f2135" stroke-width="5" paint-order="stroke">${label}</text>` : '') + '</g>';
};
const mark = ([x, y]) => `<rect x="-8" y="-8" width="16" height="16" transform="translate(${x} ${y}) rotate(45)"/>`;
const stopIdx = [];
const stops = conf.stops.map(([name, label, side], no) => {
  const w = labels.find(v => v.name === name);
  if (!w) throw new Error(`${name} が course_path.json にありません`);
  // 周回の終わりの点に付いた名前はスタート地点のこと
  const i = !open && w.idx > n - 10 ? 0 : w.idx;
  stopIdx.push(i);
  console.log(`${no + 1}\t${name}\t${(dist[i] / 1000).toFixed(2)} km`);
  return badge(no, i, pt(i), label, side);
});
for (const i of corners) console.log(`角\t${(dist[i] / 1000).toFixed(2)} km\t${turn[i] > 0 ? '右' : '左'} ${Math.round(Math.abs(turn[i]))}度`);

// 拡大図: box = [左, 上, 幅, 高さ]、range = 描く区間 (スタートからの m)。立体交差は高いほうを上に描く
const insets = (conf.insets ?? []).map(({ title, box: [bx, by, bw, bh], range, stops: names }) => {
  const parts = range.map(([a, b]) => { const r = []; for (let i = iAt(a); i <= iAt(b); i += 2) r.push(i); return r; });
  const all = parts.flat(), X = all.map(i => P[i][0]), Y = all.map(i => P[i][1]);
  const [x0, x1, y0, y1] = [Math.min(...X), Math.max(...X), Math.min(...Y), Math.max(...Y)];
  const m = { x: 50, t: 78, b: 50 };
  const q = Math.min((bw - m.x * 2) / (x1 - x0), (bh - m.t - m.b) / (y1 - y0));
  const ox = bx + (bw - (x1 - x0) * q) / 2, oy = by + m.t + (bh - m.t - m.b - (y1 - y0) * q) / 2;
  const at2 = i => [ox + (P[i][0] - x0) * q, oy + (P[i][1] - y0) * q].map(v => +v.toFixed(1));
  const bits = [];
  for (const r of parts) for (let j = 0; j < r.length - 1; j += 6) {
    const d = c => 'M' + c.map(i => at2(i).join(' ')).join('L'), c = r.slice(j, j + 7);
    // 縁取りで隣の白線の端が欠けるので、白線は前後に少し長く引く
    bits.push({ h: Math.max(...c.map(i => elevated[i] ?? 0)), edge: d(c), d: d(r.slice(Math.max(0, j - 2), j + 9)) });
  }
  bits.sort((p, r) => p.h - r.h);
  const inside = i => range.some(([a, b]) => dist[i] >= a && dist[i] <= b);
  const dirs = range.map(([a, b]) => { const i = iAt(a + (b - a) * 0.12), [x, y] = at2(i); return `<path d="M-7 -7L8 0L-7 7z" transform="translate(${x} ${y}) rotate(${(head(i - 4, i + 4) / rad).toFixed(0)})"/>`; });
  return `<g><rect x="${bx}" y="${by}" width="${bw}" height="${bh}" rx="10" fill="#0b1a2a" stroke="#38506a" stroke-width="2"/>`
    + `<text x="${bx + 18}" y="${by + 32}" font-size="19" fill="#9aa8b6">${title}</text>`
    + bits.map(({ d, edge }) => `<path d="${edge}" fill="none" stroke="#0b1a2a" stroke-width="17"/><path d="${d}" fill="none" stroke="#eef1f4" stroke-width="9" stroke-linejoin="round"/>`).join('')
    + `<g fill="#b6201f">${dirs.join('')}</g><g fill="#ff8a3d" stroke="#0b1a2a" stroke-width="2">${corners.filter(inside).map(i => mark(at2(i))).join('')}</g>`
    + Object.entries(names).map(([no, [label, side]]) => badge(no - 1, stopIdx[no - 1], at2(stopIdx[no - 1]), label, side)).join('') + '</g>';
});

const BAR = conf.scale ?? 500;
const [cx, cy] = [W - 60, H - 46];
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" font-family="'Hiragino Sans','Yu Gothic UI','Noto Sans JP',sans-serif" font-weight="700">
<title>${conf.title}</title>
<rect width="${W}" height="${H}" fill="#0f2135"/>
<path d="${line(every)}${open ? '' : 'Z'}" fill="none" stroke="#eef1f4" stroke-width="9" stroke-linejoin="round"/>
${(conf.blue ?? []).map(r => `<path d="${line(span(r))}" fill="none" stroke="#4aa3ff" stroke-width="9" stroke-linecap="round"/>`).join('\n')}
<g fill="#b6201f">${arrows.join('')}</g>
<g fill="#ff8a3d" stroke="#0f2135" stroke-width="2">${corners.map(i => mark(pt(i))).join('')}</g>
${stops.join('\n')}
${insets.join('\n')}
<g transform="translate(${cx} ${cy})" stroke="#9aa8b6" stroke-width="3" fill="none"><path d="M${(-BAR * k).toFixed(1)} 0H0M${(-BAR * k).toFixed(1)} -6V6M0 -6V6"/></g>
<text x="${(cx - BAR / 2 * k).toFixed(1)}" y="${cy + 26}" text-anchor="middle" font-size="17" fill="#9aa8b6">${BAR < 1000 ? `${BAR} m` : `${BAR / 1000} km`}</text>
</svg>
`;
const out = path.join(ROOT, 'public/images/guide', city);
mkdirSync(out, { recursive: true });
writeFileSync(path.join(out, 'map.svg'), svg);
console.log(`${path.join(out, 'map.svg')} (${W}x${H})`);
