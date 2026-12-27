# 지도

지도 파일을 가리키는 링크만 한 문단에 적으면 그 자리에 지도로 펼쳐진다. GitHub에서는 보통 링크로 보이고, GeoJSON과 TopoJSON은 링크를 열면 GitHub의 지도가 나온다.

```markdown
[주요 유적](../data/sites.geojson)

[그림 1](#주요-유적)에서 …
```

| 파일 | 알맞은 때 |
| --- | --- |
| `.geojson` | 직접 만들거나 표에서 바꿀 때 |
| `.topojson` | 경계선이 맞닿은 구역이 많아 GeoJSON이 클 때 |
| `.kml` | Google 어스나 내 지도에서 내보낼 때. 압축한 `.kmz`는 받지 않으므로 KML로 저장한다 |
| `.gpx` | GPS로 기록한 길 |

- 링크의 글이 설명이 되고 「그림 1」 같은 번호가 자동으로 붙는다. 이름을 정하는 규칙과 펼치지 않는 경우는 [CSV 표](csv-table.md)와 같다.
- GitHub처럼 ```` ```geojson ```` 블록에 직접 적어도 지도가 된다. 이 지도에는 설명과 번호가 붙지 않는다.
- 점, 선, 면을 모두 그린다. 좌표는 경도가 먼저다. 도형을 누르면 속성(`properties`)이 뜬다.
- KML과 GPX에 적힌 색과 아이콘은 쓰지 않는다. KML의 이미지 덮어쓰기와 다른 파일을 불러오는 링크도 보이지 않는다.
- JSON이나 XML이 깨진 파일은 링크로 두고 빌드 기록에 알린다. `geojson` 블록이 깨졌으면 빌드가 실패한다. 좌표가 범위를 벗어났으면 지도 자리에 오류가 나온다.
- 색 구분, 이름 표시, 범례는 없다. 필요하면 [Vega-Lite 그래프나 HTML 페이지](graph.md)로 직접 그린다.

## 표를 GeoJSON으로 바꾸기

경도와 위도 열이 있는 CSV는 GeoJSON 파일로 바꿔 저장소에 넣는다.

```python
import json
import pandas as pd

rows = pd.read_csv('data/sites.csv').to_dict('records')
features = [{'type': 'Feature', 'geometry': {'type': 'Point', 'coordinates': [r.pop('lon'), r.pop('lat')]}, 'properties': r} for r in rows]
with open('data/sites.geojson', 'w', encoding='utf-8') as f:
    json.dump({'type': 'FeatureCollection', 'features': features}, f, ensure_ascii=False)
```

## 바탕 지도

- 바탕은 [Natural Earth](https://www.naturalearthdata.com) 1:50m 해안선이다(퍼블릭 도메인). 빌더에 들어 있어 외부 지도 서버를 부르지 않는다. 작은 섬은 빠져 있고, 크게 확대하면 해안에서 몇 km쯤 어긋날 수 있다.
- 국경, 강, 지형은 없다. 필요하면 GeoJSON으로 직접 넣는다. 지금의 국경이 옛 지도에 섞이지 않게 하려는 것이다.
- 날짜 변경선(경도 180도)을 넘는 범위는 이어서 그리지 못한다.

## 읽는 사람의 조작

- 끌어서 옮기고, 단추나 두 번 누르기로 키운다. 휠은 지도를 한 번 누른 뒤에만 지도를 키운다. 휴대폰에서는 두 손가락으로 옮기고 키운다.
- 점이나 면을 누르면 속성이 뜬다. 키보드로는 Tab으로 옮겨 가 Enter로 열고 Esc로 닫는다.
- 인쇄하면 처음 화면의 정적 그림이 찍힌다. 읽는 사람이 옮기거나 키운 모습은 찍지 않는다.
- 지도가 있는 페이지에서만 Leaflet(1.9.4, jsDelivr CDN, 무결성 해시 고정)과 해안선을 내려받는다. [타임머신](../citation/time-machine.md)의 옛 판에서는 지도 자리만 보인다.

---

[← 기능 차례](../../README.md#문서)
