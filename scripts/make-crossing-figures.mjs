// 制作記「無いはずの踏切」の断面図と地図を描く — public/images/making/crossing/*.svg
//
//   node scripts/make-crossing-figures.mjs
//
// 元の数字は scripts/crossing-figures.json。線路・道・地面の高さは、各ゲームを開発モード (?debug=1) で動かし、
// window.__debug の track と rail から読み取った値。福山は 7ee9027、呉は 1e10637 の直前と今の版で比べている。広島の hiroshima.game は直す前 (967ce34) の線路。
// 実際の線路と道路は OpenStreetMap (ODbL)。
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const DATA = JSON.parse(readFileSync(path.join(import.meta.dirname, 'crossing-figures.json'), 'utf8'));
const OUT = path.resolve(import.meta.dirname, '..', 'public/images/making/crossing');
mkdirSync(OUT, { recursive: true });

// 図はスマホの幅 (約 345px) まで縮むので、文字は 26 以上にする。
// 色は制作記の 1 本目と同じ組（まちがい = オレンジ、正しい線路 = 青、コースと道 = 白）
const C = { bg: '#0f2135', panel: '#0b1a2a', ink: '#eef1f4', muted: '#9aa8b6', ground: '#3b4a5a', deck: '#8b98a5', ok: '#2f8fd6', ng: '#e5702a' };
const f = v => +v.toFixed(1);
const text = (x, y, s, { size = 24, fill = C.ink, anchor = 'start' } = {}) =>
  `<text x="${f(x)}" y="${f(y)}" font-size="${size}" fill="${fill}" text-anchor="${anchor}" stroke="${C.bg}" stroke-width="5" paint-order="stroke" stroke-linejoin="round">${s}</text>`;
const poly = pts => pts.map(p => p.map(f).join(' ')).join('L');
const save = (name, w, h, title, body) => {
  writeFileSync(path.join(OUT, `${name}.svg`), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" font-family="'Hiragino Sans','Yu Gothic UI','Noto Sans JP',sans-serif" font-weight="700">
<title>${title}</title>
<rect width="${w}" height="${h}" fill="${C.bg}"/>
${body.join('\n')}
</svg>
`);
  console.log(`${name}.svg ${w}x${h}`);
};

// ---- 福山: 線路の向きに見た断面。縦横とも同じ縮尺 ----
{
  const W = 800, H = 500, K = 17, base = 440;
  const y = m => base - m * K;
  const body = [];
  // 車両の寸法は src/rail.ts の TRAINS と buildCar から（床下 0.6m、屋根 +0.72m、パンタグラフ +1.85m）
  const train = (cx, rail, width, height, color) => {
    const x = cx - width * K / 2;
    return `<path d="M${f(cx - 12)} ${f(y(rail + height + 1.85))}H${f(cx + 12)}M${f(cx)} ${f(y(rail + height + 1.85))}V${f(y(rail + height + 0.7))}" stroke="${C.ink}" stroke-width="3" fill="none"/>`
      + `<rect x="${f(x)}" y="${f(y(rail + height + 0.72))}" width="${f(width * K)}" height="${f((height + 0.12) * K)}" rx="6" fill="${color}" stroke="${C.ink}" stroke-width="2"/>`
      + `<rect x="${f(x + 7)}" y="${f(y(rail + height * 0.88 + 0.6))}" width="${f(width * K - 14)}" height="${f(height * 0.36 * K)}" rx="3" fill="${C.panel}"/>`;
  };
  const girder = (cx, rail, half) => `<rect x="${f(cx - half * K)}" y="${f(y(rail))}" width="${f(half * 2 * K)}" height="${f(1.8 * K)}" fill="${C.deck}"/>`;
  const height = (x, m, label) => `<path d="M${x} ${f(y(0))}V${f(y(m))}M${x - 7} ${f(y(m))}H${x + 7}" stroke="${C.muted}" stroke-width="2" fill="none"/>` + text(x, y(m) - 10, label, { size: 30, anchor: 'middle' });
  // 線路は地面や桁より 5cm 浮かせて描いているので、その分を引いて高架の高さにそろえる
  const label = h => `${(h - 0.05).toFixed(1)}m`;
  [['before', '直す前', 0], ['after', '今', 400]].forEach(([key, name, ox]) => {
    const d = DATA.fukuyama[key], cx = ox + 238, ng = d.jr.h < 2;
    body.push(text(ox + 24, 42, name, { size: 34 }));
    body.push(`<rect x="${ox + 16}" y="${base}" width="368" height="36" fill="${C.ground}"/><rect x="${ox + 16}" y="${f(y(0.4))}" width="368" height="${f(0.4 * K)}" fill="${C.ink}"/>`, text(ox + 200, base + 27, '道路', { size: 26, anchor: 'middle' }));
    body.push(girder(cx, d.shinkansen.h, 3.6), train(cx, d.shinkansen.h, 3.4, 3.6, C.ok));
    if (!ng) body.push(girder(cx, d.jr.h, 3.6));
    body.push(train(cx, d.jr.h, 2.95, 3.5, ng ? C.ng : C.ok));
    body.push(height(ox + 62, d.shinkansen.h, label(d.shinkansen.h)));
    if (!ng) body.push(height(ox + 116, d.jr.h, label(d.jr.h)));
    body.push(text(cx + 42, y(d.shinkansen.h + 1.6), '新幹線', { size: 30 }), text(cx + 42, y(d.jr.h + 1.6), '在来線', { size: 30 }));
  });
  body.push(`<path d="M400 24V476" stroke="#38506a" stroke-width="2"/>`);
  save('fukuyama-section', W, H, '福山の2.04km地点の断面。直す前は在来線が路面を走り、今は在来線が7.0m、新幹線が15.5mの高架を走る', body);
}

// ---- 呉: 線路に沿った断面。縦を横の 3 倍に伸ばしてある ----
{
  const W = 800, PH = 300, KX = 5, KY = 15, HALF = 8.9 + 1.4, PANTO = 5.35, THICK = 1.9;
  const X = m => 340 + m * KX;
  const body = [];
  // 線路の上を、道の端から端までが橋の下
  const at = (rows, m, col) => {
    const i = Math.max(1, rows.findIndex(r => r[0] >= m)), [a, b] = [rows[i - 1], rows[i]];
    return a[col] + (b[col] - a[col]) * (m - a[0]) / (b[0] - a[0]);
  };
  const edge = (rows, dir) => { for (let m = 0; ; m += dir * 0.5) if (at(rows, m, 4) >= HALF) return m; };
  [['before', '直す前', 0], ['after', '今', PH]].forEach(([key, name, oy]) => {
    const rows = DATA.kure[key], Y = m => oy + PH - 40 - m * KY;
    const [x0, x1] = [edge(rows, -1), edge(rows, 1)];
    const xs = []; for (let m = -64; m <= 88; m += 1) xs.push(m);
    const top = m => at(rows, m, 2) + PANTO;
    body.push(text(24, oy + 42, name, { size: 34 }));
    body.push(`<path d="M${poly([...xs.map(m => [X(m), Y(at(rows, m, 1))]), [X(88), Y(0)], [X(-64), Y(0)]])}Z" fill="${C.ground}"/>`);
    body.push(`<path d="M${poly([...xs.map(m => [X(m), Y(top(m))]), ...xs.toReversed().map(m => [X(m), Y(at(rows, m, 2))])])}Z" fill="${C.ok}" fill-opacity=".38"/>`);
    const road = at(rows, (x0 + x1) / 2, 3), under = xs.filter(m => m >= x0 && m <= x1);
    body.push(`<rect x="${f(X(x0))}" y="${f(Y(road))}" width="${f((x1 - x0) * KX)}" height="${f(THICK * KY)}" fill="${C.ink}"/>`);
    const hit = Math.max(...under.map(top)) > road - THICK;
    if (hit) body.push(`<path d="M${poly([...under.map(m => [X(m), Y(top(m))]), ...under.toReversed().map(m => [X(m), Y(road - THICK)])])}Z" fill="${C.ng}"/><rect x="${f(X(x0))}" y="${f(Y(road))}" width="${f((x1 - x0) * KX)}" height="${f(THICK * KY)}" fill="none" stroke="${C.ink}" stroke-width="4"/>`);
    body.push(`<path d="M${poly(xs.map(m => [X(m), Y(at(rows, m, 2))]))}" fill="none" stroke="${C.ok}" stroke-width="5"/>`);
    body.push(text(X((x0 + x1) / 2), Y(Math.max(road, hit ? top(5) : 0)) - 14, '三条通りの橋', { size: 30, anchor: 'middle' }));
    body.push(text(X(87), Y(at(rows, 60, 2) + 1.8), '電車が通る高さ', { size: 30, anchor: 'end' }));
    if (key === 'before') body.push(text(X(5), Y(3.9), '線路が盛り上がっている', { size: 30, anchor: 'middle' }));
    console.log(`  呉 ${name}: 橋は ${x0}〜${x1}m、路面 ${road.toFixed(2)}、桁の底 ${(road - THICK).toFixed(2)}、線路 ${at(rows, 0, 2).toFixed(2)}、パンタグラフ ${top(0).toFixed(2)}`);
  });
  body.push(`<path d="M24 ${PH}H776" stroke="#38506a" stroke-width="2"/>`);
  body.push(`<path d="M676 ${PH * 2 - 18}h100M676 ${PH * 2 - 24}v12M776 ${PH * 2 - 24}v12" stroke="${C.muted}" stroke-width="3" fill="none"/>`, text(664, PH * 2 - 11, '20m', { size: 26, fill: C.muted, anchor: 'end' }));
  save('kure-section', W, PH * 2, '呉の三条通りを線路に沿って見た断面。直す前は線路が盛り上がって電車が橋に当たり、今は橋の下を通る', body);
}

// ---- 地図 ----
function map(name, w, box, title, draw) {
  const [x0, z0, x1, z1] = box, k = w / (x1 - x0), h = Math.round((z1 - z0) * k);
  const at = ([x, z]) => [(x - x0) * k, (z - z0) * k];
  const line = (pts, color, width, extra = '') => `<path d="M${poly(pts.map(at))}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linejoin="round" ${extra}/>`;
  const scale = m => `<path d="M${f(w - 28 - m * k)} ${h - 24}H${w - 28}M${f(w - 28 - m * k)} ${h - 30}v12M${w - 28} ${h - 30}v12" stroke="${C.muted}" stroke-width="3" fill="none"/>` + text(w - 28 - m * k / 2, h - 36, m >= 1000 ? `${m / 1000}km` : `${m}m`, { size: 26, fill: C.muted, anchor: 'middle' });
  const label = (p, dx, dy, s, o) => { const [x, y] = at(p); return text(x + dx, y + dy, s, o); };
  const mark = (p, color) => { const [x, y] = at(p); return `<circle cx="${f(x)}" cy="${f(y)}" r="13" fill="none" stroke="${C.bg}" stroke-width="9"/><circle cx="${f(x)}" cy="${f(y)}" r="13" fill="none" stroke="${color}" stroke-width="5"/>`; };
  save(name, w, h, title, draw({ line, scale, label, mark }));
}
const cross = (a, b) => {
  for (let i = 1; i < a.length; i++) for (let j = 1; j < b.length; j++) {
    const [[ax, ay], [bx, by], [cx, cy], [dx, dy]] = [a[i - 1], a[i], b[j - 1], b[j]];
    const q = (bx - ax) * (dy - cy) - (by - ay) * (dx - cx);
    const t = ((cx - ax) * (dy - cy) - (cy - ay) * (dx - cx)) / q, u = ((cx - ax) * (by - ay) - (cy - ay) * (bx - ax)) / q;
    if (t >= 0 && t <= 1 && u >= 0 && u <= 1) return [ax + (bx - ax) * t, ay + (by - ay) * t];
  }
};

{
  const d = DATA.hiroshima, loop = [...d.course, d.course[0]];
  const X = d.course.map(p => p[0]), Z = d.course.map(p => p[1]);
  const box = [Math.min(...X) - 420, Math.min(...Z) - 560, Math.max(...X) + 260, Math.max(...Z) + 260];
  // 駅の 2 階を貫く所 (0km) は除いて、白島の側の交わる所だけを印にする
  const north = loop.filter(([, z]) => z < d.labels['広島駅'][1] - 120);
  const ng = cross(north, d.game), ok = d.real.map(r => cross(north, r)).find(Boolean);
  map('hiroshima-map', 800, box, '広島のコースと山陽本線。直す前の線路は実際より南を通り、白島の手前でコースと交わっている', ({ line, scale, label, mark }) => [
    ...d.real.map(r => line(r, C.ok, 5)),
    line(loop, C.bg, 13), line(loop, C.ink, 7), line(d.game, C.bg, 10), line(d.game, C.ng, 5),
    mark(ng, C.ng), mark(ok, C.ok),
    label(ng, -34, 30, '直す前に交わった所', { anchor: 'end', size: 30 }), label(ok, 196, -48, '実際に交わる所', { anchor: 'end', size: 30 }),
    label(d.labels['広島駅'], -54, 62, '広島駅', { anchor: 'end', size: 30, fill: C.muted }),
    label(d.game.toSorted((a, b) => a[0] - b[0])[0], 0, -20, '直す前の山陽本線', { size: 30 }), label([-1500, box[1] + 110], 8, 18, '実際の山陽本線', { anchor: 'end', size: 30 }),
    label(d.labels['原爆ドーム'], 0, 50, '原爆ドーム', { anchor: 'middle', size: 30, fill: C.muted }),
    scale(500),
  ]);
  console.log('  広島: ゲームで交わる所', ng, '実際', ok, '間', Math.round(Math.hypot(ng[0] - ok[0], ng[1] - ok[1])), 'm');
}
{
  const d = DATA.matsue;
  map('matsue-map', 800, [-160, -120, 160, 120], '松江の浜乃木で、コースが線路を渡る所。実際の道は線路の両側で途切れていて、つながっていない', ({ line, scale, label, mark }) => [
    ...d.roads.map(r => line(r.pts, '#4a5d70', r.main ? 14 : 9, 'stroke-linecap="round"')),
    ...d.real_rail.map(r => line(r, C.bg, 12)), ...d.real_rail.map(r => line(r, C.ok, 6)),
    line(d.course, C.bg, 11), line(d.course, C.ink, 6), mark([0, 0], C.ng),
    label([0, 0], 30, 44, 'ゲームの踏切', { size: 30 }), label([-6, -104], -16, 0, 'JR山陰本線', { anchor: 'end', size: 30 }),
    scale(50),
  ]);
}
