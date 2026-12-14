import { readFileSync } from 'node:fs';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';

const root = import.meta.dirname;

// お問い合わせ先。HTML の __CONTACT_URL__ がこれに置き換わる。フォームを変えるときはここだけ直す。
const CONTACT_URL = 'https://docs.google.com/forms/d/e/1FAIpQLSdVu7yz19gVsXH_bzIsvEeC-viMtCPM0s7hR5QV35tPc1pq-w/viewform';

// 読みもののページ。増やしたら public/sitemap.xml と public/llms.txt にも足すこと。
const PAGES = [
  'index.html',
  ...['hiroshima', 'fukuyama', 'kure', 'miyoshi', 'matsue'].map(city => `courses/${city}/index.html`),
  'making/water/index.html',
  'making/crossing/index.html',
  'about/index.html',
  'privacy/index.html',
];

// <!-- PART:名前 --> を parts/名前.html の中身に置き換える（ヘッダーやフッターを 1 か所で直せるように）。
function parts(): Plugin {
  return {
    name: 'site-parts',
    transformIndexHtml: {
      order: 'pre',
      handler: html =>
        html
          .replace(/<!-- PART:(\w+) -->/g, (_, name) => readFileSync(path.join(root, 'parts', `${name}.html`), 'utf8').trimEnd())
          .replaceAll('__CONTACT_URL__', CONTACT_URL),
    },
  };
}

// 独自ドメイン citykart.jp の直下で配信するので base は '/'。
// 英語ページを /en/ に置いている以上、ページ内のパスは根からの絶対 (/images/...) に
// しないといけない。相対にすると /en/ では /en/images/... を見に行って 404 になる。
// GitHub Pages のプロジェクトページ（/<repo>/ 配下）へ戻すときは BASE_PATH を渡す。
export default defineConfig({
  base: process.env.BASE_PATH || '/',
  server: { port: 5190 },
  plugins: [parts()],
  build: { rolldownOptions: { input: PAGES.map(p => path.join(root, p)) } },
});
