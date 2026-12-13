// コースガイドに載せる、経由地ごとのゲーム画面を撮る — public/images/guide/<街>/<名前>-game.jpg
//   1) ../mariokart-Hiroshima で開発サーバーを立てる（例: npx vite --port 5185）
//   2) PORT=5185 node scripts/shot-places.mjs hiroshima [名前 ...]
//
// 名前を並べると、その地点だけ撮り直す。wp は各ゲームの data/course.json の経由地の番号（0 始まり）。
// playwright は広島版のものを借りる。HUD は消し、800x450（写真と同じ大きさ）で書き出す。
import { chromium } from 'file:///C:/projects/mariokart-Hiroshima/node_modules/playwright/index.mjs';
import { spawnSync } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';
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
    // 名所を全体が見える位置から撮る (photo = 緯度,経度,注視点の高さ,距離,方位。方位 0 が南、90 が東)
    { name: 'dome-wide', photo: '34.39549,132.45358,9,80,55' },
    { name: 'peacewing-wide', photo: '34.40167,132.45389,14,230,25' },
    { name: 'castle-wide', photo: '34.40180,132.45968,12,300,205' },
  ],
};

const [city, ...only] = process.argv.slice(2);
if (!SHOTS[city]) {
  console.error(`街の名前を渡してください: ${Object.keys(SHOTS).join(' / ')}`);
  process.exit(1);
}
const PORT = process.env.PORT ?? '5185';
const outDir = path.resolve(import.meta.dirname, '..', 'public/images/guide', city);
mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch({ args: ['--use-gl=angle', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', '--hide-scrollbars'] });
for (const shot of SHOTS[city].filter(s => !only.length || only.includes(s.name))) {
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 });
  const at = shot.photo ? `photo=${shot.photo}` : `wp=${shot.wp}`;
  await page.goto(`http://localhost:${PORT}/?debug=1&${at}&cam=0&nofps=1&nohud=1&ahead=1&q=high&lang=ja`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__debug, null, { timeout: 300000 });
  await page.waitForTimeout(2500);
  const png = path.join(outDir, `${shot.name}.png`);
  await page.screenshot({ path: png, timeout: 300000 });
  await page.close();
  spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', png, '-vf', 'scale=800:450:flags=lanczos', '-q:v', '4', path.join(outDir, `${shot.name}-game.jpg`)], { stdio: 'inherit' });
  rmSync(png);
  console.log(shot.name);
}
await browser.close();
