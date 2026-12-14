"""制作記「5つの街に水を張る」の地図を作る — public/images/making/water/

  python scripts/make-water-maps.py            図を全部書き出し、記事に使う数字を出す
  python scripts/make-water-maps.py --terrain <書き出し先>
                                               まちがった判定のままの terrain.bin を作る（ゲーム画面の撮影用）

隣に置いた各ゲームのリポジトリの控え（data/dem_grid.bin。PLATEAU の地形を 5m の格子に落としたもの）に、
うまくいかなかった決め方と、今の決め方を当てて塗り分ける。dem_grid.bin は git に入っていないので、
無いときは各リポジトリで tools/convert_citygml.mjs を動かして作る。広島には控えが無いため図も無い。
決め方は各リポジトリの tools/convert_citygml.mjs と同じ。「正しい水面」は今のゲームの terrain.bin とする。

要るもの: numpy, scipy, Pillow
"""
import json
import math
import os
import subprocess
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage as nd

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'public/images/making/water')
REPO = {c: os.path.join(ROOT, '..', f'kart-{c}') for c in ('matsue', 'fukuyama', 'kure', 'miyoshi')}
CELL = 5
N4 = nd.generate_binary_structure(2, 1)
N8 = nd.generate_binary_structure(2, 2)

# 色はサイトの背景 (#0f2135) の上で見分けられることを確かめた組（水 = 青、まちがい = オレンジ）
WATER = np.array([0x2f, 0x8f, 0xd6], float)
WRONG = np.array([0xe5, 0x70, 0x2a], float)
LAND_LO, LAND_HI = np.array([0x1c, 0x2c, 0x3f], float), np.array([0x66, 0x76, 0x86], float)
FONT = 'C:/Windows/Fonts/BIZ-UDGothicB.ttc'


class City:
    def __init__(self, name):
        r = self.dir = REPO[name]
        self.name = name
        key = open(f'{r}/data/dem_grid.bin.key').read()
        self.w, self.h = map(int, key.split('@')[0].split('x'))
        self.x0, self.z0 = map(float, key.split('@')[1].split(','))
        n = self.w * self.h
        b = open(f'{r}/data/dem_grid.bin', 'rb').read()
        s = np.frombuffer(b, np.float32, n).reshape(self.h, self.w).astype(float)
        c = np.frombuffer(b, np.uint16, n, offset=n * 4).reshape(self.h, self.w)
        self.miss = c == 0
        self.raw = np.where(self.miss, np.nan, s / np.maximum(c, 1))
        self.bin = np.frombuffer(open(f'{r}/public/data/terrain.bin', 'rb').read(), np.int16).reshape(self.h, self.w)
        self.final = self.bin == -32768
        self.course = json.load(open(f'{r}/data/course.json', encoding='utf-8'))
        o = self.course['origin']
        self.lat0, self.lon0 = o['lat'], o['lon']
        self.mlon = 111320 * math.cos(math.radians(self.lat0))
        p = json.load(open(f'{r}/data/course_path.json', encoding='utf-8'))
        self.path = np.array(p['points'] if isinstance(p, dict) else p, float)[:, :2]

    def xz(self, lat, lon):
        return (lon - self.lon0) * self.mlon, -(lat - self.lat0) * 110950

    def cell(self, p):
        """点 (x, z) の並び → 範囲内のセルの (行, 列)"""
        i = np.floor((p[:, 0] - self.x0) / CELL + .5).astype(int)
        j = np.floor((p[:, 1] - self.z0) / CELL + .5).astype(int)
        ok = (i >= 0) & (j >= 0) & (i < self.w) & (j < self.h)
        return j[ok], i[ok]


def km2(m):
    return m.sum() * CELL * CELL / 1e6


# ---------- 街ごとの決め方 ----------
def by_height(c, sure_h, edge_h, reach):
    """標高 sure_h 未満は水。edge_h 未満は、水から reach セル以内だけ水 (松江・福山・呉)"""
    sure = c.miss | (c.raw < sure_h)
    edge = ~sure & (c.raw < edge_h)
    return sure | (nd.binary_dilation(sure, N8, iterations=reach, mask=sure | edge) & edge)


# 福山のゲームで水面の決め方を直す直前の版。それまでは by_height(.3, .6, 2) に川の輪郭を足していた
FUKUYAMA_BEFORE = '3edbe0c'


def fukuyama_before(c):
    """直す前に公開していた terrain.bin (git の履歴から取り出す)"""
    return subprocess.run(['git', '-C', c.dir, 'show', f'{FUKUYAMA_BEFORE}:public/data/terrain.bin'], capture_output=True, check=True).stdout


def hiroshima_rule(c):
    """0.4m 未満は水、1m 未満は水につながっていれば水、1.6m 未満は水から 40m 以内だけ水 (広島)"""
    cur = c.miss | (c.raw < 0.4)
    low = ~cur & (c.raw < 1.0)
    edge = ~cur & ~low & (c.raw < 1.6)
    while True:
        grown = nd.binary_dilation(cur, N8, iterations=7, mask=cur | low | edge)
        nxt = nd.binary_propagation(cur | (grown & low), N8, mask=cur | low)
        if (nxt == cur).all():
            return grown
        cur = nxt


def kure_regions(c):
    """海岸線で区切った領域と、領域ごとの「海」「陸」の標本の数"""
    coast = json.load(open(f'{c.dir}/data/water.json', encoding='utf-8'))['coastlines']
    lines = [np.array([c.xz(*q) for q in line]) for line in coast]
    wall = np.zeros((c.h, c.w), bool)
    for p in lines:
        for a, b in zip(p[:-1], p[1:]):
            m = max(1, math.ceil(math.hypot(*(b - a)) / (CELL / 4)))
            wall[c.cell(a + np.outer(np.arange(m + 1) / m, b - a))] = True
    comp, n = nd.label(~wall, N4)
    sea, land = np.zeros(n + 1), np.zeros(n + 1)
    seed = np.zeros((c.h, c.w), bool)
    for p in lines:
        for a, b in zip(p[:-1], p[1:]):
            d = b - a
            length = math.hypot(*d)
            if length < 1e-6:
                continue
            m = max(1, math.ceil(length / CELL))
            q = a + np.outer((np.arange(m) + .5) / m, d)
            r = np.array([-d[1], d[0]]) / length * CELL      # 線の進む向きの右 = 海
            seed[c.cell(q + r * 1.2)] = True
            for off in (1.2, 2.2):
                np.add.at(sea, comp[c.cell(q + r * off)], 1)
                np.add.at(land, comp[c.cell(q - r * off)], 1)
    sea[0] = land[0] = 0
    return wall, comp, n, sea, land, seed


def on_water(c, water):
    """水の上に乗っている、橋でない道路 (OSM) の長さ m と、ゲームに出している建物 (PLATEAU) の数"""
    road = 0
    for e in json.load(open(f'{c.dir}/data/osm/{c.name}.json', encoding='utf-8'))['elements']:
        t = e.get('tags') or {}
        if e['type'] != 'way' or 'highway' not in t or t.get('bridge') or t.get('tunnel') or 'geometry' not in e:
            continue
        g = np.array([c.xz(q['lat'], q['lon']) for q in e['geometry']])
        for a, b in zip(g[:-1], g[1:]):
            n = max(1, math.ceil(math.dist(a, b) / CELL))
            jj, ii = c.cell(a + np.outer((np.arange(n) + .5) / n, b - a))
            road += water[jj, ii].sum() * math.dist(a, b) / n
    items = json.load(open(f'{c.dir}/public/data/buildings.json'))
    items = items['items'] if isinstance(items, dict) else items
    mid = np.array([np.array(b[3:], float).reshape(-1, 2).mean(0) for b in items])
    return road, water[c.cell(mid)].sum(), len(items)


def miyoshi_rule(c, above):
    """川の中心線のまわりの一番低い所を水位とし、そこから水位 + above までのセルへ広げる"""
    raw = c.raw.copy()
    while np.isnan(raw).any():      # 範囲の縁の欠測は隣から埋める
        v = np.where(np.isnan(raw), 0, raw)
        k = nd.convolve((~np.isnan(raw)).astype(float), N4.astype(float), mode='constant')
        s = nd.convolve(v, N4.astype(float), mode='constant')
        raw = np.where(np.isnan(raw) & (k > 0), s / np.maximum(k, 1), raw)
    osm = json.load(open(f'{c.dir}/data/osm/miyoshi.json', encoding='utf-8'))['elements']
    water = np.zeros(raw.shape, bool)
    level = np.zeros(raw.shape)
    depth = np.zeros(raw.shape, int)
    queue, centre = [], []
    for e in osm:
        t = e.get('tags') or {}
        if e['type'] != 'way' or t.get('waterway') != 'river' or t.get('name') not in ('馬洗川', '西城川', '江の川', '神之瀬川'):
            continue
        g = [c.xz(q['lat'], q['lon']) for q in e['geometry']]
        for a, b in zip(g[:-1], g[1:]):
            m = max(1, math.ceil(math.dist(a, b) / CELL))
            for s in range(m):
                i = math.floor((a[0] + (b[0] - a[0]) * s / m - c.x0) / CELL + .5)
                j = math.floor((a[1] + (b[1] - a[1]) * s / m - c.z0) / CELL + .5)
                if not (0 <= i < c.w and 0 <= j < c.h):
                    continue
                lv = raw[max(0, j - 12):j + 13, max(0, i - 12):i + 13].min()
                centre.append((t['name'], i, j, lv))
                for jj in range(max(0, j - 3), min(c.h, j + 4)):
                    for ii in range(max(0, i - 3), min(c.w, i + 4)):
                        if water[jj, ii] or raw[jj, ii] > lv + 2.5:
                            continue
                        water[jj, ii], level[jj, ii] = True, lv
                        queue.append((jj, ii))
    for j, i in queue:
        if depth[j, i] >= 40:
            continue
        for jj, ii in ((j, i + 1), (j, i - 1), (j + 1, i), (j - 1, i)):
            if 0 <= ii < c.w and 0 <= jj < c.h and not water[jj, ii] and raw[jj, ii] <= level[j, i] + above:
                water[jj, ii], level[jj, ii], depth[jj, ii] = True, level[j, i], depth[j, i] + 1
                queue.append((jj, ii))
    return water, centre


# ---------- 図 ----------
def draw(c, name, water, wrong, box=None, labels=(), width=900, route=True):
    """box = (西, 北, 東, 南) の m。labels = [(文字, 緯度, 経度, 揃え)]"""
    z = np.where(c.miss, 0, c.raw)
    gy, gx = np.gradient(nd.gaussian_filter(z, 1), CELL)
    shade = np.clip(.42 + (gx + gy) * .55, 0, 1) if c.name != 'miyoshi' else np.clip(.42 + (gx + gy) * .7, 0, 1)
    img = LAND_LO + (LAND_HI - LAND_LO) * shade[..., None]
    img[water] = WATER
    img[wrong] = WRONG
    x1, z1 = c.x0 + c.w * CELL, c.z0 + c.h * CELL
    bx = box or (c.x0, c.z0, x1, z1)
    i0, i1 = round((bx[0] - c.x0) / CELL), round((bx[2] - c.x0) / CELL)
    j0, j1 = round((bx[1] - c.z0) / CELL), round((bx[3] - c.z0) / CELL)
    im = Image.fromarray(img[j0:j1, i0:i1].round().astype(np.uint8))
    ss = 2
    k = width * ss / (i1 - i0)
    im = im.resize((width * ss, round((j1 - j0) * k)), Image.LANCZOS)
    d = ImageDraw.Draw(im)
    at = lambda x, y: ((x - bx[0]) / CELL * k, (y - bx[1]) / CELL * k)
    if route:
        pts = [at(*p) for p in c.path]
        d.line(pts, fill=(0x0f, 0x21, 0x35), width=9 * ss, joint='curve')
        d.line(pts, fill=(0xee, 0xf1, 0xf4), width=4 * ss, joint='curve')
    im = im.resize((width, im.height // ss), Image.LANCZOS)
    d = ImageDraw.Draw(im)
    font = ImageFont.truetype(FONT, 31)
    for text, lat, lon, anchor in labels:
        x, y = at(*c.xz(lat, lon))
        d.text((x / ss, y / ss), text, font=font, anchor=anchor, fill=(0xee, 0xf1, 0xf4), stroke_width=5, stroke_fill=(0x0f, 0x21, 0x35))
    # 縮尺
    step = next(s for s in (2000, 1000, 500) if s / CELL * k / ss < width * .3)
    L = step / CELL * k / ss
    x, y = width - 28, im.height - 24
    for col, wd in (((0x0f, 0x21, 0x35), 9), ((0xee, 0xf1, 0xf4), 3)):
        d.line([(x - L, y), (x, y)], fill=col, width=wd)
    d.text((x - L / 2, y - 10), f'{step // 1000}km' if step >= 1000 else f'{step}m', font=ImageFont.truetype(FONT, 24), anchor='mb',
           fill=(0xee, 0xf1, 0xf4), stroke_width=4, stroke_fill=(0x0f, 0x21, 0x35))
    os.makedirs(OUT, exist_ok=True)
    im.save(os.path.join(OUT, f'{name}.jpg'), quality=86, optimize=True, progressive=True)
    print(f'  {name}.jpg {im.width}x{im.height}')


def write_terrain(c, water, dst):
    """水面の判定だけを water に替えた terrain.bin"""
    v = np.where(np.isnan(c.raw), 0, c.raw) - (c.course.get('baseElevation') or 0)
    t = np.where(water, -32768, np.round(v * 10)).astype(np.int16)
    open(dst, 'wb').write(t.tobytes())
    print('  書き出し', dst)


def main():
    if len(sys.argv) == 3 and sys.argv[1] == '--terrain':
        os.makedirs(sys.argv[2], exist_ok=True)
        c = City('kure')
        write_terrain(c, by_height(c, .3, .6, 2), os.path.join(sys.argv[2], 'kure.bin'))
        c = City('fukuyama')
        open(os.path.join(sys.argv[2], 'fukuyama.bin'), 'wb').write(fukuyama_before(c))
        print('  書き出し fukuyama.bin (git の', FUKUYAMA_BEFORE, 'から)')
        return

    c = City('matsue')
    a, b = hiroshima_rule(c), by_height(c, .3, .6, 2)
    print(f'松江 {c.w}x{c.h}  欠測 {c.miss.mean() * 100:.0f}%  今の水面 {km2(c.final):.2f}km2')
    print(f'  広島の決め方で沈む陸 {km2(a & ~c.final):.2f}km2  今の決め方 (0.3m) で違う所 {km2(b ^ c.final):.3f}km2')
    lab = [('宍道湖', 35.4625, 133.0395, 'mm'), ('松江城', 35.4752, 133.0512, 'mm'), ('松江駅', 35.4622, 133.0640, 'mm')]
    draw(c, 'matsue-1m', a, a & ~c.final, labels=lab)
    draw(c, 'matsue-now', c.final, np.zeros_like(a), labels=lab)

    c = City('fukuyama')
    a = by_height(c, .3, .6, 2)
    old = np.frombuffer(fukuyama_before(c), np.int16).reshape(c.h, c.w) == -32768
    river = old & ~a & ~nd.binary_dilation(a, N8)
    q = np.nanpercentile(c.raw[river], [10, 50, 90])
    print(f'福山 {c.w}x{c.h}  今の水面 {km2(c.final):.2f}km2')
    print(f'  0.3m の決め方で陸になる川 {km2(river):.2f}km2  標高 {q[0]:.2f} / {q[1]:.2f} / {q[2]:.2f}m (10・50・90%)')
    up = by_height(c, 2.1, 2.1, 1)
    print(f'  2.1m まで上げたとき 沈む陸 {km2(up & ~c.final):.2f}km2  残る川 {km2(river & ~up):.2f}km2')
    sunk, dry = old & ~c.final, c.final & ~old
    for name, m in (('海になっていた街', sunk), ('陸になっていた海', dry)):
        h = np.nanpercentile(c.raw[m], [10, 50, 90])
        print(f'  {name} {km2(m):.2f}km2  標高 {h[0]:.2f} / {h[1]:.2f} / {h[2]:.2f}m')
    for name, m in (('直す前', old), ('今', c.final)):
        road, nb, n = on_water(c, m)
        print(f'  {name}: 水の上の道路 {road / 1000:.1f}km、建物 {nb} / {n} 棟')
    low = ~c.final & ~c.miss & (c.raw < -.1)
    print(f'  -0.1m より低い陸 {km2(low):.2f}km2、ゲームの水面 (-0.4m) より低い陸 {km2(low & (c.raw < -.4)):.2f}km2')
    clean = lambda m: nd.binary_opening(m, N4)      # 水ぎわの 1 マスの違いは図から省く
    lab = [('福山駅', 34.4868, 133.3620, 'mt'), ('芦田川', 34.4640, 133.3665, 'mm'), ('芦田川大橋', 34.4475, 133.3930, 'lm'), ('水呑町', 34.4465, 133.3825, 'rm'), ('田尻町', 34.4215, 133.3815, 'rm')]
    w, n = c.xz(34.4975, 133.3440)
    e, s = c.xz(34.4170, 133.4070)
    e = min(e, c.x0 + c.w * CELL)
    draw(c, 'fukuyama-low', a, clean(a ^ c.final), (w, n, e, s), lab)
    draw(c, 'fukuyama-river', old, clean(old ^ c.final), (w, n, e, s), lab)
    draw(c, 'fukuyama-now', c.final, np.zeros_like(a), (w, n, e, s), lab)

    c = City('kure')
    a = by_height(c, .3, .6, 2)
    lost = c.final & ~a
    print(f'呉 {c.w}x{c.h}  欠測 {c.miss.mean() * 100:.0f}%  今の水面 {km2(c.final):.2f}km2')
    print(f'  0.3m の決め方で水になるのは {km2(a & c.final):.2f}km2 ({(a & c.final).sum() / c.final.sum() * 100:.0f}%)、陸になる海 {km2(lost):.2f}km2')
    wall, comp, n, sea, land, seed = kure_regions(c)
    is_sea = sea > land
    size = np.bincount(comp.ravel(), minlength=n + 1) * CELL * CELL / 1e6
    real = is_sea[comp] & ~wall
    print(f'  海の上に張られた面の標高 {np.round(np.nanpercentile(c.raw[real & ~c.miss], [25, 50, 75]), 1)}m (25・50・75%)')
    print(f'  海岸線で区切った領域 {n}、うち海 {is_sea.sum()}')
    for k in np.argsort(-size[1:])[:3] + 1:
        print(f'    {size[k]:.1f}km2  海 {sea[k]:.0f} 票 / 陸 {land[k]:.0f} 票 → {"海" if is_sea[k] else "陸"}  欠測 {(c.miss & (comp == k)).sum()} セル')
    m1 = np.isin(comp, np.unique(comp[c.miss & ~wall])) & ~wall
    m2 = np.isin(comp, np.unique(comp[seed & ~wall])) & ~wall
    print(f'  1つめ (欠測から塗る) で沈む陸 {km2(m1 & ~c.final):.1f}km2  2つめ (海岸線の右から塗る) で沈む陸 {km2(m2 & ~c.final):.1f}km2')
    lab = [('呉駅', 34.2478, 132.5580, 'mm'), ('呉湾', 34.2365, 132.5365, 'mm'), ('音戸大橋', 34.1962, 132.5412, 'lm')]
    draw(c, 'kure-low', a, lost, labels=lab)
    draw(c, 'kure-now', c.final, np.zeros_like(a), labels=lab)
    fill = lambda m: m | (wall & c.final)
    draw(c, 'kure-try1', fill(m1), m1 & ~c.final, labels=[('倉橋島', 34.1920, 132.5310, 'mm')])
    draw(c, 'kure-try2', fill(m2), m2 & ~c.final, labels=[('呉の街', 34.2440, 132.5680, 'mm'), ('倉橋島', 34.1920, 132.5310, 'mm')])

    c = City('miyoshi')
    print(f'三次 {c.w}x{c.h}  標高 {np.nanmin(c.raw):.1f}m から  今の水面 {km2(c.final):.2f}km2')
    print(f'  0.3m の決め方で水になる川 {km2(by_height(c, .3, .6, 2) & c.final & ~c.miss):.2f}km2')
    lo, centre = miyoshi_rule(c, .3)
    hi, _ = miyoshi_rule(c, .8)
    print(f'  水位+0.3m {km2(lo):.2f}km2  水位+0.8m {km2(hi):.2f}km2  今の水面との違い {km2(hi ^ c.final):.3f}km2')
    for r in ('西城川', '馬洗川', '江の川', '神之瀬川'):
        lv = [q[3] for q in centre if q[0] == r]
        if lv:
            print(f'  {r} の水位 {min(lv):.1f}〜{max(lv):.1f}m')
    for label, lat, lon in (('巴橋', 34.80736, 132.84827), ('祝橋', 34.81000, 132.84080), ('ことぶき橋', 34.80240, 132.83990)):
        x, z = c.xz(lat, lon)
        near = min(centre, key=lambda q: math.hypot(c.x0 + q[1] * CELL - x, c.z0 + q[2] * CELL - z))
        print(f'  {label} のあたりの水位 {near[3]:.1f}m ({near[0]})')
    print(f'  川の切れ目: +0.3m {nd.label(lo, N8)[1]} 個、+0.8m {nd.label(hi, N8)[1]} 個')
    lab = [('西城川', 34.8155, 132.8512, 'lm'), ('馬洗川', 34.8045, 132.8500, 'mm'), ('江の川', 34.8075, 132.8350, 'mm'), ('三次駅', 34.8015, 132.8560, 'mm')]
    draw(c, 'miyoshi-03', lo, c.final & ~lo, labels=lab)
    draw(c, 'miyoshi-now', c.final, np.zeros_like(lo), labels=lab)


main()
