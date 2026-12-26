"""python run 블록의 geojson()과 draw_map(). 데이터와 옵션(label, color, size, bounds, land)은 js run의 drawMap(assets/map.js)과 같다.

지도는 웹 메르카토르 비율로 그려 동적 지도와 모양이 같다. 바탕의 해안선(assets/land.json)은 Natural Earth 1:50m이다."""
from __future__ import annotations

import json
import math
from pathlib import Path

LON, LAT = ('lon', 'lng', 'longitude', '경도'), ('lat', 'latitude', '위도')
LAND = Path(__file__).resolve().parent / 'assets' / 'land.json'


def geojson(data, lon: str | None = None, lat: str | None = None) -> dict:
    """DataFrame(경도·위도 열), GeoDataFrame, GeoJSON 값을 FeatureCollection으로 만든다."""
    if hasattr(data, 'to_crs'):  # GeoDataFrame
        if data.crs is None:
            raise ValueError('geojson: GeoDataFrame의 좌표계(crs)를 정하세요')
        return json.loads(data.to_crs(4326).to_json(drop_id=True))
    if hasattr(data, 'to_dict') and hasattr(data, 'columns'):  # DataFrame
        pick = lambda names: next((c for c in data.columns if str(c).lower() in names), None)
        x, y = lon or pick(LON), lat or pick(LAT)
        if x not in data.columns or y not in data.columns:
            raise ValueError(f'geojson: 경도(lon)와 위도(lat) 열이 없습니다: {list(data.columns)}')
        empty = int(data[[x, y]].isna().any(axis=1).sum())
        if empty:
            raise ValueError(f'geojson: 좌표가 빈 행이 {empty}개 있습니다. dropna(subset=[{x!r}, {y!r}])로 빼거나 채우세요')
        rest = [c for c in data.columns if c not in (x, y)]
        return {'type': 'FeatureCollection', 'features': [
            {'type': 'Feature', 'properties': {str(c): r[c] for c in rest}, 'geometry': {'type': 'Point', 'coordinates': [float(r[x]), float(r[y])]}}
            for r in data.to_dict('records')]}
    if isinstance(data, (list, tuple)):
        return {'type': 'FeatureCollection', 'features': [f for d in data for f in geojson(d, lon, lat)['features']]}
    if isinstance(data, dict):
        if data.get('type') == 'FeatureCollection':
            return data
        if data.get('type') == 'Feature':
            return {'type': 'FeatureCollection', 'features': [data]}
        if 'coordinates' in data or 'geometries' in data:
            return {'type': 'FeatureCollection', 'features': [{'type': 'Feature', 'properties': {}, 'geometry': data}]}
    raise TypeError(f'geojson: {type(data).__name__} 값은 지도에 그릴 수 없습니다. GeoJSON이나 경도·위도 열이 있는 표를 넣으세요')


def mercator(lat: float) -> float:
    return math.degrees(math.log(math.tan(math.pi / 4 + math.radians(lat) / 2)))


def simple(geometry: dict) -> list[tuple[str, list]]:
    """Multi…와 GeometryCollection을 풀어 (Point|LineString|Polygon, 좌표) 목록으로 만든다."""
    kind = geometry['type']
    if kind == 'GeometryCollection':
        return [s for g in geometry['geometries'] for s in simple(g)]
    if kind.startswith('Multi'):
        return [(kind[5:], c) for c in geometry['coordinates']]
    return [(kind, geometry['coordinates'])]


def clip(ring: list, box: tuple) -> list:
    """다각형의 한 고리를 상자 안으로 자른다(Sutherland–Hodgman). 전 세계 해안선이 그림 파일에 들어가지 않게 한다."""
    w, s, e, n = box
    for axis, limit, sign in ((0, w, 1), (0, e, -1), (1, s, 1), (1, n, -1)):
        out = []
        for a, b in zip(ring[-1:] + ring[:-1], ring):
            ina, inb = (a[axis] - limit) * sign >= 0, (b[axis] - limit) * sign >= 0
            if ina != inb:
                t = (limit - a[axis]) / (b[axis] - a[axis])
                out.append([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])])
            if inb:
                out.append(b)
        if not out:
            return []
        ring = out
    return ring


def draw_map(theme: dict, data, *, label=None, color=None, size=5, bounds=None, land=True, lon=None, lat=None):
    """정적 지도를 그리고 축(ax)을 돌려준다. 축의 좌표는 경도와 위도라서 ax.plot(경도, 위도)로 더 그릴 수 있다."""
    import matplotlib.pyplot as plt
    from matplotlib.patches import PathPatch, Rectangle
    from matplotlib.path import Path as Shape

    features = [f for f in geojson(data, lon, lat)['features'] if f.get('geometry')]
    if not features:
        raise ValueError('draw_map: 데이터가 비어 있습니다')
    shapes = [(f.get('properties') or {}, kind, c) for f in features for kind, c in simple(f['geometry'])]
    points = [p for _, kind, c in shapes for p in ([c] if kind == 'Point' else c if kind == 'LineString' else [q for r in c for q in r])]
    for p in points:
        if not (abs(p[0]) <= 180 and abs(p[1]) <= 85):
            raise ValueError(f'draw_map: 좌표가 범위를 벗어났습니다(경도 -180~180, 위도 -85~85, 경도가 먼저): {p[0]}, {p[1]}')
    has = lambda props, k: props.get(k) is not None and props[k] == props[k] and props[k] != ''
    for option, name in (('label', label), ('color', color)):
        if name and not any(has(p, name) for p, _, _ in shapes):
            raise ValueError(f'draw_map: {option}에 적은 속성이 데이터에 없습니다: {name}')
    kinds = list(dict.fromkeys(str(p[color]) for p, _, _ in shapes if has(p, color))) if color else []
    palette = theme['palette']
    if len(kinds) > len(palette):
        raise ValueError(f'draw_map: color의 갈래는 {len(palette)}개까지입니다({len(kinds)}개)')
    paint = lambda p: palette[0] if not color else palette[kinds.index(str(p[color]))] if has(p, color) else theme['soft']

    if bounds:
        w, s, e, n = bounds
    else:
        xs, ys = [p[0] for p in points], [p[1] for p in points]
        w, s, e, n = min(xs), min(ys), max(xs), max(ys)
        dx, dy = max(1 - (e - w), 0) / 2 + (e - w) * .08, max(1 - (n - s), 0) / 2 + (n - s) * .08
        w, s, e, n = max(w - dx, -180), max(s - dy, -85), min(e + dx, 180), min(n + dy, 85)
        # 너무 길쭉하면 좁은 쪽을 넓힌다.
        tall, wide = mercator(n) - mercator(s), e - w
        if tall > wide:
            w, e = w - (tall - wide) / 2, e + (tall - wide) / 2
        elif wide > tall * 2.5:
            pad = (wide / 2.5 - tall) / 2
            back = lambda y: math.degrees(2 * math.atan(math.exp(math.radians(y))) - math.pi / 2)
            s, n = back(mercator(s) - pad), back(mercator(n) + pad)
    ratio = (mercator(n) - mercator(s)) / (e - w)

    import numpy as np
    fig, ax = plt.subplots(figsize=(7, min(7 * ratio, 9)))
    top = mercator(85)
    ax.set_yscale('function', functions=(
        lambda y: np.degrees(np.log(np.tan(np.pi / 4 + np.radians(np.clip(y, -85, 85)) / 2))),
        lambda y: np.degrees(2 * np.arctan(np.exp(np.radians(np.clip(y, -top, top)))) - np.pi / 2)))
    ax.set(xlim=(w, e), ylim=(s, n), xticks=[], yticks=[])
    # 저장할 때 축의 배경은 투명해지므로 바다는 따로 칠한다.
    ax.add_patch(Rectangle((0, 0), 1, 1, transform=ax.transAxes, facecolor=theme['sea'], zorder=.1))
    ax.minorticks_off()
    ax.set_box_aspect(ratio)
    ax.grid(False)
    ax.spines[:].set(visible=True, color=theme['coast'], linewidth=.8)

    def polygon(rings, **style):
        if not rings:
            return
        verts = [q[:2] for r in rings for q in r + r[:1]]
        codes = [c for r in rings for c in [Shape.MOVETO] + [Shape.LINETO] * (len(r) - 1) + [Shape.CLOSEPOLY]]
        ax.add_patch(PathPatch(Shape(verts, codes), **style))

    if land:
        # 자른 자리의 선이 보이지 않게 화면보다 조금 넓게 자른다.
        mx, my = (e - w) * .05, (n - s) * .05
        box = (w - mx, s - my, e + mx, n + my)
        for part in json.loads(LAND.read_text(encoding='utf-8'))['coordinates']:
            polygon([r for ring in part if (r := clip(ring, box))], facecolor=theme['land'], edgecolor=theme['coast'], linewidth=.8, zorder=.5)
        ax.annotate('해안선: Natural Earth', (1, 0), xycoords='axes fraction', xytext=(-4, 4), textcoords='offset points', ha='right', fontsize=7, color=theme['soft'], zorder=5)
    names, named = [], set()
    for p, kind, c in sorted(shapes, key=lambda x: ('Polygon', 'LineString', 'Point').index(x[1])):
        tone = paint(p)
        if kind == 'Polygon':
            polygon([[list(q) for q in r] for r in c], facecolor=tone + '40', edgecolor=tone, linewidth=1.5, zorder=2)
            xs, ys = [q[0] for q in c[0]], [q[1] for q in c[0]]
            at = (min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2
        elif kind == 'LineString':
            ax.plot([q[0] for q in c], [q[1] for q in c], color=tone, linewidth=1.5, zorder=3)
            at = c[len(c) // 2]
        else:
            ax.plot(c[0], c[1], 'o', color=tone, markersize=size * 1.5, markeredgecolor=theme['land'], markeredgewidth=.8, zorder=4)
            at = c
        key = (id(p), label)
        if label and has(p, label) and key not in named and w <= at[0] <= e and s <= at[1] <= n:
            named.add(key)
            names.append((kind, str(p[label]), at[:2]))
    if kinds:
        dots = [plt.Line2D([], [], marker='o', linestyle='', markersize=7, color=palette[i]) for i in range(len(kinds))]
        ax.legend(dots, kinds, loc='upper left', bbox_to_anchor=(0, -.01), ncol=len(kinds) if sum(map(len, kinds)) + 3 * len(kinds) <= 55 else 4, borderaxespad=0, handletextpad=.2, columnspacing=1.2, fontsize=9)
    ax.set(xlim=(w, e), ylim=(s, n))
    place(ax, names, [c[:2] for _, kind, c in shapes if kind == 'Point'], size, theme['fg'])
    return ax


def place(ax, names: list, points: list, size: float, fg: str) -> None:
    """이름을 점의 오른쪽, 왼쪽, 위, 아래 가운데 다른 이름과 점을 가리지 않는 첫 자리에 적는다. 없으면 오른쪽에 둔다."""
    from matplotlib.transforms import Bbox
    fig = ax.figure
    fig.canvas.draw()  # 자리를 재려면 축의 크기가 정해져야 한다
    draw, frame = fig.canvas.get_renderer(), ax.get_window_extent()
    r = size * fig.dpi / 72 * .75 + 4
    dots = [Bbox.from_extents(x - r, y - r, x + r, y + r) for x, y in (ax.transData.transform(p) for p in points)]
    gap, used = size + 2, []
    sides = [('left', 'center', gap, 0), ('right', 'center', -gap, 0), ('center', 'bottom', 0, gap - 1), ('center', 'top', 0, 1 - gap)]
    for kind, text, at in sorted(names, key=lambda x: x[0] != 'Point'):
        first = None
        for ha, va, dx, dy in sides if kind == 'Point' else [('center', 'center', 0, 0)] + sides[2:]:
            note = ax.annotate(text, at, xytext=(dx, dy), textcoords='offset points', ha=ha, va=va, fontsize=9, color=fg, zorder=5)
            box = note.get_window_extent(draw)
            if not any(box.overlaps(o) for o in used + dots) and box.x0 >= frame.x0 and box.x1 <= frame.x1:
                if first:
                    first[0].remove()
                first = (note, box)
                break
            if first:
                note.remove()
            else:
                first = (note, box)
        used.append(first[1])
