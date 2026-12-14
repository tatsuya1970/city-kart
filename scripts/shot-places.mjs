// コースガイドに載せる、経由地ごとのゲーム画面を撮る — public/images/guide/<街>/<名前>-game.jpg
//   1) その街のゲームのリポジトリ（../mariokart-Hiroshima、../kart-fukuyama など）で開発サーバーを立てる
//      （例: npx vite --port 5185）
//   2) PORT=5185 node scripts/shot-places.mjs hiroshima [名前 ...]
//
// 名前を並べると、その地点だけ撮り直す。wp は各ゲームの data/course.json の経由地の番号（0 始まり）、
// idx は走行線の点の番号（2m 間隔）。
// playwright は広島版のものを借りる。HUD は消し、800x450（写真と同じ大きさ）で書き出す。
import { chromium } from 'file:///C:/projects/mariokart-Hiroshima/node_modules/playwright/index.mjs';
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync } from 'node:fs';
import path from 'node:path';

const SHOTS = {
  hiroshima: [
    { name: 'station', wp: 0 },
    { name: 'kanayama', wp: 3 },
    { name: 'hatchobori', wp: 5 },
    { name: 'kamiyacho', wp: 7 },
    { name: 'tokaichi', wp: 10 },
    { name: 'teramachi', wp: 11 },
    { name: 'peacewing', wp: 12 },
    { name: 'police', wp: 15 },
    { name: 'godo', wp: 16 },
    { name: 'hakushima', wp: 19 },
    { name: 'futaba', wp: 21 },
    { name: 'north', wp: 22 },
    // 名所を全体が見える位置から撮る (photo = 緯度,経度,注視点の高さ,距離,方位。方位 0 が南、90 が東)。
    // 空はカートを中心に描かれるので、スタートから遠い所では idx も渡してカートを近くに置く
    { name: 'dome-wide', photo: '34.39549,132.45358,9,80,55' },
    { name: 'peacewing-wide', photo: '34.40167,132.45389,14,230,25' },
    { name: 'castle-wide', photo: '34.40180,132.45968,12,300,205' },
  ],
  fukuyama: [
    { name: 'station', wp: 0 },
    { name: 'irifune', idx: 693 },
    { name: 'castle', wp: 2 },
    { name: 'kusadoinari', wp: 3 },
    { name: 'kusado', wp: 4 },
    { name: 'ashida', wp: 5 },
    { name: 'minomi', wp: 6 },
    { name: 'tajiri', wp: 7 },
    { name: 'tomo', wp: 8 },
    { name: 'viaduct', idx: 1005 },
    { name: 'castle-wide', photo: '34.49104,133.36113,12,90,20', idx: 1830 },
    { name: 'ashida-wide', photo: '34.44994,133.38961,14,150,60', idx: 6140 },
    { name: 'joyato-wide', photo: '34.382446,133.380795,6,42,250', idx: 10300 },
  ],
  kure: [
    { name: 'station', photo: '34.24476,132.5579,7,85,140' },
    { name: 'route31', wp: 1 },
    { name: 'yamato', wp: 3 },
    { name: 'kuramoto', wp: 5 },
    { name: 'cityhall', wp: 4 },
    { name: 'hondori', wp: 6 },
    { name: 'megane', wp: 7 },
    { name: 'irifune', wp: 8 },
    { name: 'alley', wp: 10 },
    { name: 'keigoya', wp: 11 },
    { name: 'ondobridge', idx: 6092 },
    { name: 'goal', idx: 6352 },
    { name: 'akishio-wide', photo: '34.241972,132.555213,5,75,330', idx: 1130 },
    { name: 'spiral-wide', photo: '34.19515,132.53760,10,260,150', idx: 6040 },
    { name: 'shipyard-wide', photo: '34.2324,132.5564,15,420,250', idx: 3200 },
    { name: 'battleship-wide', photo: '34.2035,132.5380,12,330,330', idx: 5300 },
  ],
  miyoshi: [
    { name: 'cityhall', wp: 1 },
    { name: 'tomoe', wp: 2 },
    { name: 'hondori', wp: 3 },
    { name: 'mononoke', wp: 4 },
    { name: 'ozekiyama', wp: 5 },
    { name: 'iwai', wp: 6 },
    { name: 'kotobuki', wp: 8 },
    { name: 'tokaichi', wp: 9 },
    { name: 'okubi', idx: 1222 },
    { name: 'ukai-wide', photo: '34.80700,132.84780,3,62,235' },
    { name: 'station-wide', photo: '34.80291,132.85616,4,52,200' },
  ],
  matsue: [
    { name: 'station', wp: 0 },
    { name: 'kunibiki', wp: 1 },
    { name: 'prefoffice', wp: 2 },
    { name: 'shiomi', wp: 4 },
    { name: 'cityhall', wp: 5 },
    { name: 'ohashi', wp: 6 },
    { name: 'sunset', wp: 7 },
    { name: 'crossing', photo: '35.45395,133.05130,1,32,290', idx: 3800 },
    { name: 'castle-wide', photo: '35.4752,133.0506,14,70,40', idx: 1400 },
    { name: 'yomegashima-wide', photo: '35.45617,133.04671,4,85,75', idx: 3560 },
  ],
  // 制作記「5つの街に水を張る」(public/images/making/water/)。terrain はゲームの terrain.bin と差し替えて撮る。
  // 先に python scripts/make-water-maps.py --terrain <フォルダ> で作り、TERRAIN_DIR=<フォルダ> で渡す
  'water-kure': [
    { name: 'kure-land', photo: '34.22600,132.54700,6,260,120', idx: 4150, terrain: 'kure.bin' },
    { name: 'kure-sea', photo: '34.22600,132.54700,6,260,120', idx: 4150 },
  ],
  'water-fukuyama': [
    { name: 'fukuyama-sunk', photo: '34.4570,133.3850,8,420,250', idx: 5750, terrain: 'fukuyama.bin' },
    { name: 'fukuyama-fixed', photo: '34.4570,133.3850,8,420,250', idx: 5750 },
  ],
  // 制作記「無いはずの踏切」(public/images/making/crossing/)。train は [緯度, 経度, 半径 m] で、列車がそこへ来た瞬間で止めて撮る。
  // -old は直す前の版で撮る。作り方は README の「制作記を作る・直す」
  'crossing-fukuyama-old': [
    { name: 'fukuyama-before', photo: '34.49203,133.37499,4,75,25', idx: 1000, train: [34.49203, 133.37499, 8] },
    { name: 'castle-before', photo: '34.48885,133.35827,4,70,160', idx: 2140, train: [34.48885, 133.35827, 8] },
  ],
  'crossing-fukuyama': [
    { name: 'fukuyama-after', photo: '34.49203,133.37499,4,75,25', idx: 1000, train: [34.49203, 133.37499, 8] },
    { name: 'castle-after', photo: '34.48885,133.35827,4,70,160', idx: 2140, train: [34.48885, 133.35827, 8] },
  ],
  'crossing-kure-old': [{ name: 'kure-before', photo: '34.24647,132.55222,9,24,60', idx: 690, train: [34.24648, 132.55225, 6] }],
  'crossing-kure': [{ name: 'kure-after', photo: '34.24647,132.55222,9,24,60', idx: 690, train: [34.24648, 132.55225, 6] }],
  'crossing-hiroshima-old': [
    { name: 'hakushima-before', photo: '34.40298,132.46221,2,60,345', idx: 2730, train: [34.40298, 132.46221, 12] },
    { name: 'futaba-before', idx: 3186 },
  ],
  'crossing-hiroshima': [
    { name: 'hakushima-after', photo: '34.40298,132.46221,2,60,345', idx: 2730 },
    { name: 'futaba-after', idx: 3186, train: [34.40337, 132.46906, 14] },
  ],
  'crossing-matsue': [{ name: 'matsue-now', photo: '35.45391,133.05131,2,60,250', idx: 3800, train: [35.45391, 133.05131, 10] }],
};

const [city, ...only] = process.argv.slice(2);
if (!SHOTS[city]) {
  console.error(`街の名前を渡してください: ${Object.keys(SHOTS).join(' / ')}`);
  process.exit(1);
}
const PORT = process.env.PORT ?? '5185';
const outDir = path.resolve(import.meta.dirname, '..', 'public/images', /^(water|crossing)-/.test(city) ? `making/${city.split('-')[0]}` : `guide/${city}`);
mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch({ args: ['--use-gl=angle', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', '--hide-scrollbars'] });
for (const shot of SHOTS[city].filter(s => !only.length || only.includes(s.name))) {
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 });
  const at = [shot.photo && `photo=${shot.photo}`, shot.idx && `idx=${shot.idx}`, shot.wp !== undefined && `wp=${shot.wp}`].filter(Boolean).join('&');
  if (shot.terrain) {
    const body = readFileSync(path.join(process.env.TERRAIN_DIR ?? '.', shot.terrain));
    await page.route(/\/data\/terrain\.bin/, r => r.fulfill({ body, contentType: 'application/octet-stream' }));
  }
  await page.goto(`http://localhost:${PORT}/?debug=1&${at}&cam=0&nofps=1&nohud=1&ahead=1&q=high&lang=ja`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__debug, null, { timeout: 300000 });
  if (shot.train) {
    const repo = city.split('-')[1] === 'hiroshima' ? 'mariokart-Hiroshima' : `kart-${city.split('-')[1]}`;
    const o = JSON.parse(readFileSync(path.resolve(import.meta.dirname, '../..', repo, 'data/course.json'), 'utf8')).origin;
    const [lat, lon, r] = shot.train;
    const came = await page.evaluate(([x, z, r]) => {
      const { rail } = window.__debug, step = rail.update.bind(rail);
      const trains = rail.group.children.filter(g => g.isGroup && g.children.length >= 2 && g.children.every(c => c.isGroup && c.children.length > 3));
      rail.update = () => {};
      for (let t = 0; t < 4000; t++) {
        step(0.1);
        if (trains.some(g => g.children.some(c => Math.hypot(c.position.x - x, c.position.z - z) < r))) return true;
      }
      return false;
    }, [(lon - o.lon) * 111320 * Math.cos(o.lat * Math.PI / 180), -(lat - o.lat) * 110950, r]);
    if (!came) console.error(`${shot.name}: 列車が来ませんでした`);
    // nohud が無い頃の版でも、画面の上の表示を消す
    await page.addStyleTag({ content: 'body > *:not(canvas):not(:has(canvas)), #hud, #hud *, #overlay, #touch { visibility: hidden !important; }' });
  }
  await page.waitForTimeout(2500);
  const png = path.join(outDir, `${shot.name}.png`);
  await page.screenshot({ path: png, timeout: 300000 });
  await page.close();
  spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', png, '-vf', 'scale=800:450:flags=lanczos', '-q:v', '4', path.join(outDir, `${shot.name}-game.jpg`)], { stdio: 'inherit' });
  rmSync(png);
  console.log(shot.name);
}
await browser.close();
