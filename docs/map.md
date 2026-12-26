# 지도

경도·위도가 있는 표나 GeoJSON을 지도에 그린다. 정적 지도는 `python run`의 `draw_map`, 옮기고 키울 수 있는 동적 지도는 `js run`의 `drawMap`이 그린다. 두 함수는 데이터와 옵션이 같다.

## JavaScript만으로 그리기

`lon`, `lat` 열이 있는 CSV면 이것으로 된다. 인쇄할 때와 스크립트가 꺼졌을 때 나올 정적 그림은 빌드가 만든다.

````markdown
```js run id=fig-sites caption="주요 유적"
drawMap(await csv('../data/sites.csv'), { label: 'name', color: 'kind' })
```
````

움직일 필요가 없으면 `js run` 대신 `js static`으로 적는다.

## Python과 함께 그리기

Python에서 계산한 결과를 그릴 때 쓴다. `geojson(표)`로 만든 데이터를 정적 지도와 동적 지도가 함께 쓰고, 인쇄본에는 Python이 그린 SVG 지도가 나온다.

`````markdown
```python run id=fig-sites-static
import pandas as pd

places = geojson(pd.read_csv('../data/sites.csv'))
export('places', places)
draw_map(places, label='name', color='kind')
```

```js run id=fig-sites caption="주요 유적" fallback=fig-sites-static
drawMap(await load('places'), { label: 'name', color: 'kind' })
```
`````

## 데이터

- 표: 경도 열(`lon`, `lng`, `longitude`, `경도`)과 위도 열(`lat`, `latitude`, `위도`)이 있어야 한다. 나머지 열은 점의 속성이 된다. Python에서 열 이름이 다르면 `geojson(표, lon='x', lat='y')`로 적는다.
- GeoJSON: 점, 선, 면을 모두 그린다. 좌표는 경도가 먼저다. 동적 지도에서 파일을 읽으려면 `await json('../data/area.geojson')`으로 적는다.
- GeoDataFrame: `geojson`, `draw_map`, `export`에 그대로 넣는다. 좌표계는 경도·위도로 바꿔 준다. geopandas는 [`python_requirements`](configuration.md)에 적어 설치한다.
- 여럿을 함께 그리려면 목록으로 넣는다: `draw_map([area, places])`, `drawMap([area, places])`.

## 옵션

| 옵션 | 기본값 | 뜻 |
| --- | --- | --- |
| `label` | 없음 | 지도에 이름으로 적을 속성 |
| `color` | 없음 | 색으로 나눌 속성. 갈래마다 색이 다르고 범례가 붙는다. 8갈래까지. 값이 빈 것은 회색 |
| `size` | `5` | 점의 크기 |
| `bounds` | 데이터에 맞춤 | 처음 보일 범위. `[서쪽, 남쪽, 동쪽, 북쪽]` |
| `land` | 켜짐 | Python은 `land=False`, JavaScript는 `land: false`면 해안선을 그리지 않는다 |
| `popup` | 모든 속성 | `drawMap`만. 눌렀을 때 보일 속성의 목록. `false`면 띄우지 않는다 |
| `height` | `420` | `drawMap`만. 높이(px) |

- 이름이 겹치면 점의 왼쪽, 위, 아래로 옮긴다. 그래도 자리가 없으면 동적 지도에서는 숨겼다가 키우면 보이고, 정적 지도에서는 겹친 채로 둔다.
- 없는 속성, 범위를 벗어난 좌표, 빈 좌표가 있으면 오류가 난다. `python run`과 `js static`은 빌드가 실패한다. `js run`은 그 자리에 오류를 보이고, 빌드는 알리기만 한다.
- 값의 크기에 따라 짙어지는 색(단계 구분도)은 지원하지 않는다.
- `draw_map`은 matplotlib 축을 돌려준다. 좌표가 경도와 위도라서 `ax.plot(경도, 위도)`나 `ax.set_title(…)`로 더 그릴 수 있다. `await drawMap(…)`은 [Leaflet](https://leafletjs.com) 지도를 돌려준다.

## 바탕 지도

- 바탕은 [Natural Earth](https://www.naturalearthdata.com) 1:50m 해안선이다(퍼블릭 도메인). 빌더에 들어 있어 외부 지도 서버를 부르지 않는다. 작은 섬은 빠져 있고, 크게 확대하면 해안에서 몇 km쯤 어긋날 수 있다.
- 국경, 강, 지형은 없다. 필요하면 GeoJSON으로 직접 넣는다. 지금의 국경이 옛 지도에 섞이지 않게 하려는 것이다.
- 날짜 변경선(경도 180도)을 넘는 범위는 이어서 그리지 못한다.

## 읽는 사람의 조작

- 끌어서 옮기고, 단추나 두 번 누르기로 키운다. 휠은 지도를 한 번 누른 뒤에만 지도를 키운다. 휴대폰에서는 두 손가락으로 옮기고 키운다.
- 점이나 면을 누르면 속성이 뜬다. 키보드로는 Tab으로 옮겨 가 Enter로 열고 Esc로 닫는다.
- 인쇄하면 처음 화면의 정적 그림이 찍힌다. 읽는 사람이 옮기거나 키운 모습은 찍지 않는다.
- 지도가 있는 페이지에서만 Leaflet(1.9.4, jsDelivr CDN, 무결성 해시 고정)과 해안선을 내려받는다. [타임머신](time-machine.md)의 옛 판에서는 지도 자리만 보인다.

---

[← 기능 차례](../README.md#문서)
