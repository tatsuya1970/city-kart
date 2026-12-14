# City Kart — シティカート

国土交通省 **PLATEAU** の 3D 都市モデルで実在の街を走るブラウザカートレース 5 作の入口ページです。

https://citykart.jp/

| ゲーム | コース | リポジトリ |
| --- | --- | --- |
| [広島グランプリ](https://hiroshima.citykart.jp/) | 1周 7.31 km × 2周 | [hiroshima-kart](https://github.com/tatsuya1970/hiroshima-kart) |
| [福山グランプリ](https://fukuyama.citykart.jp/) | 20.7 km ワンウェイ | [fukuyama-kart](https://github.com/tatsuya1970/fukuyama-kart) |
| [呉グランプリ](https://kure.citykart.jp/) | 12.8 km ワンウェイ | [kure-kart](https://github.com/tatsuya1970/kure-kart) |
| [三次グランプリ](https://miyoshi.citykart.jp/) | 1周 6.0 km × 2周 | [miyoshi-kart](https://github.com/tatsuya1970/miyoshi-kart) |
| [松江グランプリ](https://matsue.citykart.jp/) | 1周 9.6 km × 2周 | [matsue-kart](https://github.com/tatsuya1970/matsue-kart) |

## 構成

ビルドは Vite です（`npm run dev` → http://localhost:5190/）。

| ページ | ファイル |
| --- | --- |
| トップ（`/` と `/en/`） | `index.html` |
| コースガイド（`/courses/<街>/`） | `courses/<街>/index.html` |
| 運営者とサイトについて（`/about/`） | `about/index.html` |
| プライバシーポリシー（`/privacy/`） | `privacy/index.html` |

トップ以外は日本語だけです。共通の head・ヘッダー・フッターは `parts/` にあり、`<!-- PART:名前 -->` の所に差し込みます。お問い合わせ先の URL は `vite.config.ts` の `CONTACT_URL` だけを直せば全ページに効きます。見た目は `styles/page.css` です。
トップページの作りは [Web メタバース](https://github.com/tatsuya1970/hiroshima-metaverse) のトップページに合わせています。

- 日本語 / 英語の切替は右上。英語表記は各要素の `data-en` / `data-en-html` に持たせ、選んだ言語は localStorage の `lang` に残します。英語のときは各ゲームへのリンクも英語版（`/en/`）に張り替えます。
- ヒーローの背景動画は、PC に `videos/hero.mp4`（1920 幅）、スマホ（820px 以下）に `videos/hero-mobile.mp4`（854 幅）を出し分けます。`<source>` を書くとスマホでも重い方の取得が始まるので、src はスクリプトで入れています。
- ページ内のパスは根からの絶対（`/images/...`）です。`/en/` から見ても同じファイルを指すようにするためです。

## 素材を作り直す

背景動画・ポスター・カード画像は、隣に置いた各ゲームのリポジトリのプロモ素材から作ります。

```bash
# 1. 広島版でクリップを撮る（?rec=1 の録画モード。swiftshader で 15 分ほど）
#    ../mariokart-Hiroshima で開発サーバーを立ててから
PORT=5180 node tools/record_promo.mjs
node tools/clips_to_mp4.mjs videos/assets

# 2. このリポジトリで
npm run media                      # public/videos/hero*.mp4, images/hero-poster.jpg, card-matsue/fukuyama.jpg
PORT=5180 node scripts/shot-hiroshima.mjs   # images/card-hiroshima.jpg
```

動画の並びは `scripts/build-media.mjs` の `CLIPS` です。広島を主役に、福山・松江を 1 本ずつ挟んでいます。

## コースガイドを作る・直す

コースやゲームの数値（ドリフト、アイテムの確率、コインなど）を変えたら、ガイドの文も直してください。文中の距離と急カーブは `make-course-map.mjs` が画面に出す値、ゲームの数値は各ゲームの `src/kart.ts`・`src/items.ts`・`src/main.ts` の値です。

```bash
node scripts/make-course-map.mjs hiroshima          # images/guide/hiroshima/map.svg と、経由地・急カーブの距離
node scripts/make-course-map.mjs kure --stats       # 図は書かず、直線・道幅・アイテムの位置も含めた数字だけ出す
PORT=5185 node scripts/shot-places.mjs hiroshima    # images/guide/hiroshima/*-game.jpg（その街のゲームの開発サーバーが要る）
```

`*-photo.jpg` は各ゲームの `public/photos/` の写真（Wikimedia Commons）の写しです。撮影者とライセンスを写真の下に必ず書きます（元は各ゲームの DATA_LICENSE.md）。

## 制作記を作る・直す

`making/<話の名前>/index.html` に置きます。「5つの街に水を張る」の地図は、各ゲームの `data/dem_grid.bin`（地形データを 5m のマス目にした控え。git には入っていない）から描きます。水面の決め方を変えたら、図と文中の数字を作り直してください。

```bash
python scripts/make-water-maps.py                          # images/making/water/ の地図と、文中の数字（numpy・scipy・Pillow が要る）
python scripts/make-water-maps.py --terrain <フォルダ>      # 当時の決め方のままの terrain.bin
PORT=5411 TERRAIN_DIR=<フォルダ> node scripts/shot-places.mjs water-kure      # それに差し替えたゲーム画面
PORT=5412 TERRAIN_DIR=<フォルダ> node scripts/shot-places.mjs water-fukuyama
```

「無いはずの踏切」の断面図と地図は、`scripts/crossing-figures.json`（ゲームを動かして読み取った線路・道・地面の高さと、OpenStreetMap の線路と道路）から描きます。「直す前」の画面は、直すコミットの 1 つ前を別のフォルダに取り出し、ビルドして撮ります。福山は `7ee9027~1`、呉は `1e10637~1`、広島は `967ce34` です。

```bash
node scripts/make-crossing-figures.mjs                            # images/making/crossing/ の図
PORT=5431 node scripts/shot-places.mjs crossing-fukuyama-old      # 直す前の版。今の版は crossing-fukuyama
PORT=5432 node scripts/shot-places.mjs crossing-kure-old          # 同じく crossing-kure
PORT=5433 node scripts/shot-places.mjs crossing-hiroshima-old     # 同じく crossing-hiroshima
PORT=5424 node scripts/shot-places.mjs crossing-matsue
```

ページを足すときは、`vite.config.ts` の `PAGES`、`public/sitemap.xml`、`public/llms.txt`、トップの `#guides` にも足します。

## デプロイ

`main` に push すると GitHub Actions（`.github/workflows/deploy.yml`）がビルドして GitHub Pages に出します。

独自ドメイン **citykart.jp** で配信しています。`public/CNAME` がその設定で、DNS 側はドメイン（ムームードメイン）に次を置いています。

| サブドメイン | 種別 | 内容 |
| --- | --- | --- |
| （空欄） | A | `185.199.108.153` / `185.199.109.153` / `185.199.110.153` / `185.199.111.153` |
| `www` | CNAME | `tatsuya1970.github.io.` |

ページ内のパスは根からの絶対（`/images/...`）です。英語ページを `/en/` に置いているので、相対にすると `/en/images/...` を見に行って 404 になります。`https://<user>.github.io/city-kart/` に戻すときは `public/CNAME` を消し、ビルドに `BASE_PATH=/city-kart/` を渡します。

## ライセンス

3D 都市モデル: [国土交通省 Project PLATEAU](https://www.mlit.go.jp/plateau/)（各ゲームのリポジトリの DATA_LICENSE.md を参照）

コースガイドの写真（`public/images/guide/*/*-photo.jpg`）: Wikimedia Commons。撮影者とライセンス（CC0・CC BY・CC BY-SA）は各ガイドの写真の下に記載
