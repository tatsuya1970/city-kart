// コースガイドのコース図を作る — public/images/guide/<街>/map.svg
//   node scripts/make-course-map.mjs hiroshima
//
// 隣に置いた各ゲームのリポジトリの data/course_path.json（走行線。2m 間隔、x が東・y が南の m）と
// data/course.json（経由地）から、北を上にした図を書き出す。コースを変えたら作り直すこと。
// きつい曲がり角は、前後 30m ずつの向きの差が 45 度以上の所（1 か所につき最も曲がる点）。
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
    deck: [7155, 250],
  },
};

const city = process.argv[2];
const conf = CITIES[city];
if (!conf) {
  console.error(`街の名前を渡してください: ${Object.keys(CITIES).join(' / ')}`);
  process.exit(1);
}
const load = f => JSON.parse(readFileSync(path.resolve(ROOT, conf.repo, 'data', f), 'utf8'));
const { points: P, origin } = load('course_path.json');
const { waypoints } = load('course.json');
const n = P.length;

const dist = [0];
for (let i = 1; i < n; i++) dist.push(dist[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
const rad = Math.PI / 180;
const nearest = w => {
  const x = (w.lon - origin.lon) * rad * 6378137 * Math.cos(origin.lat * rad);
  const y = -(w.lat - origin.lat) * rad * 6378137;
  let best = 0, bd = Infinity;
  for (let i = 0; i < n; i++) {
    const d = Math.hypot(P[i][0] - x, P[i][1] - y);
    if (d < bd) { bd = d; best = i; }
  }
  return best;
};

// 図の座標。余白は名前の分
const W = 1000, PAD = { l: 50, r: 160, t: 50, b: 60 };
const xs = P.map(p => p[0]), ys = P.map(p => p[1]);
const minX = Math.min(...xs), minY = Math.min(...ys);
const k = (W - PAD.l - PAD.r) / (Math.max(...xs) - minX);
const H = Math.round((Math.max(...ys) - minY) * k + PAD.t + PAD.b);
const pt = i => [PAD.l + (P[i][0] - minX) * k, PAD.t + (P[i][1] - minY) * k].map(v => +v.toFixed(1));
const line = idx => 'M' + idx.map(i => pt(i).join(' ')).join('L');

const at = i => P[((i % n) + n) % n];
const head = (a, b) => Math.atan2(at(b)[1] - at(a)[1], at(b)[0] - at(a)[0]);
const turn = P.map((_, i) => {
  const d = head(i, i + 15) - head(i - 15, i);
  return Math.atan2(Math.sin(d), Math.cos(d)) / rad;
});
const used = new Array(n).fill(false);
const corners = [];
for (const i of [...turn.keys()].sort((a, b) => Math.abs(turn[b]) - Math.abs(turn[a]))) {
  if (Math.abs(turn[i]) < 45) break;
  if (used[i]) continue;
  corners.push(i);
  for (let d = -40; d <= 40; d++) used[((i + d) % n + n) % n] = true;
}
corners.sort((a, b) => a - b);

const every = [];
for (let i = 0; i < n; i += 4) every.push(i);
const iAt = s => dist.findIndex(d => d >= s);
const deck = [];
for (let i = iAt(conf.deck[0]); i < n; i += 4) deck.push(i);
for (let i = 0; i < iAt(conf.deck[1]); i += 4) deck.push(i);

// 進む向きの矢印（1km ごと）
const arrows = [];
for (let s = 600; s < dist[n - 1]; s += 1000) {
  const i = iAt(s);
  const [x, y] = pt(i);
  arrows.push(`<path d="M-7 -7L8 0L-7 7z" transform="translate(${x} ${y}) rotate(${(head(i - 4, i + 4) / rad).toFixed(0)})"/>`);
}

const OFF = { n: [0, -24, 'middle'], s: [0, 38, 'middle'], e: [24, 7, 'start'], w: [-24, 7, 'end'] };
const stops = conf.stops.map(([name, label, side], no) => {
  const w = waypoints.find(v => v.name === name);
  if (!w) throw new Error(`${name} が course.json にありません`);
  const i = nearest(w);
  const [x, y] = pt(i);
  const [dx, dy, anchor] = OFF[side];
  // 急カーブの印は番号の丸に隠れるので、角にある番号は輪をオレンジにする
  const ring = corners.some(c => Math.abs(dist[c] - dist[i]) < 25) ? '#ff8a3d' : '#ffd83d';
  console.log(`${no + 1}\t${name}\t${(dist[i] / 1000).toFixed(2)} km`);
  return `<g transform="translate(${x} ${y})"><circle r="15" fill="${no ? '#0b1a2a' : '#b6201f'}" stroke="${ring}" stroke-width="${ring === '#ffd83d' ? 3 : 6}"/>`
    + `<text y="6.5" text-anchor="middle" font-size="18" fill="#fff">${no + 1}</text>`
    + `<text x="${dx}" y="${dy}" text-anchor="${anchor}" font-size="21" fill="#eef1f4" stroke="#0f2135" stroke-width="5" paint-order="stroke">${label}</text></g>`;
});
for (const i of corners) console.log(`角\t${(dist[i] / 1000).toFixed(2)} km\t${turn[i] > 0 ? '右' : '左'} ${Math.round(Math.abs(turn[i]))}度`);

const [cx, cy] = [W - 60, H - 46];
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" font-family="'Hiragino Sans','Yu Gothic UI','Noto Sans JP',sans-serif" font-weight="700">
<title>${conf.title}</title>
<rect width="${W}" height="${H}" fill="#0f2135"/>
<path d="${line(every)}Z" fill="none" stroke="#eef1f4" stroke-width="9" stroke-linejoin="round"/>
<path d="${line(deck)}" fill="none" stroke="#4aa3ff" stroke-width="9" stroke-linecap="round"/>
<g fill="#b6201f">${arrows.join('')}</g>
<g fill="#ff8a3d" stroke="#0f2135" stroke-width="2">${corners.map(i => { const [x, y] = pt(i); return `<rect x="-8" y="-8" width="16" height="16" transform="translate(${x} ${y}) rotate(45)"/>`; }).join('')}</g>
${stops.join('\n')}
<g transform="translate(${cx} ${cy})" stroke="#9aa8b6" stroke-width="3" fill="none"><path d="M${-500 * k} 0H0M${-500 * k} -6V6M0 -6V6"/></g>
<text x="${(cx - 250 * k).toFixed(1)}" y="${cy + 26}" text-anchor="middle" font-size="17" fill="#9aa8b6">500 m</text>
</svg>
`;
const out = path.join(ROOT, 'public/images/guide', city);
mkdirSync(out, { recursive: true });
writeFileSync(path.join(out, 'map.svg'), svg);
console.log(`${path.join(out, 'map.svg')} (${W}x${H})`);
