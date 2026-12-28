# 그래프와 웹 페이지

그래프는 선언적 시각화 문법인 [Vega-Lite](https://vega.github.io/vega-lite/) 파일로 적는다. 그리는 코드 대신 어떤 데이터를 어느 축과 색에 놓을지만 적으면 된다. 선언으로 안 되는 화면은 HTML 파일을 쓴다. 둘 다 파일을 가리키는 링크만 한 문단에 적으면 그 자리에 펼쳐진다. GitHub에서는 보통 링크로 보인다.

```markdown
[경기당 득점](charts/runs.vl.json)

[기준을 바꿔 보기](charts/threshold.html)

[그래프 1](#경기당-득점)에서 …
```

링크의 글이 설명이 되고 「그래프 1」 같은 번호가 자동으로 붙는다. 이름을 정하는 규칙과 펼치지 않는 경우는 [CSV 표](csv-table.md)와 같다.

## Vega-Lite 그래프

파일 이름을 `.vl.json`으로 끝낸다. 데이터는 그래프 파일을 기준으로 한 상대 경로로 적는다.

```json
{
  "$schema": "https://vega.github.io/schema/vega-lite/v6.json",
  "data": {"url": "../data/runs.csv"},
  "mark": {"type": "line", "point": true, "tooltip": true},
  "encoding": {
    "x": {"field": "연도", "type": "ordinal"},
    "y": {"field": "득점", "type": "quantitative"},
    "color": {"field": "리그"}
  }
}
```

위처럼 적으면 아래처럼 보인다. 값은 보기를 위해 만든 것이다.

[경기당 득점](charts/runs.vl.json)

- 글자, 축, 계열의 색과 글꼴은 사이트의 테마에 맞춘다. 그래프 파일에 `config`나 색을 적으면 그것을 따른다.
- `width`를 적지 않으면 본문 폭에 맞춘다. 여러 그래프를 나란히 놓거나(`hconcat` 등) 값별로 나눈(`facet`) 것은 폭을 직접 적는다.
- 슬라이더, 선택, 확대는 Vega-Lite의 [`params`](https://vega.github.io/vega-lite/docs/parameter.html)로 만든다.
- CSV는 UTF-8이어야 한다. 데이터 파일이 없으면 빌드가 실패한다. JSON이 깨졌거나 Vega-Lite가 아니면 링크로 두고 빌드 기록에 알린다.
- Vega-Lite는 그래프가 있는 페이지에서만 CDN(jsDelivr)에서 불러온다. 불러오지 못하면 빌드할 때 그린 정적 그림이 남는다.

### 데이터 수정일

그래프 설명 옆의 「⋯」에 「데이터 2026-12-20 수정」이 나온다. 그래프 파일이 아니라 그래프가 읽는 데이터 파일이 마지막으로 바뀐 날짜다. 여러 파일을 읽으면 가장 늦은 것이고, 값을 그래프 파일에 직접 적었으면 그래프 파일의 날짜다. 저장소 밖의 데이터를 읽는 그래프에는 나오지 않는다. 정식 판에서는 날짜를 눌러 앞 판에서 [바뀐 값](csv-table.md#바뀐-값-보기)을 본다. 나머지는 [CSV 표](csv-table.md)와 같다.

### 열 설명

그래프가 읽는 데이터의 열을 `datapackage.json`에 적어 두면 그래프 설명 옆의 「⋯」에 「열 설명」이 생긴다([쓰는 법](csv-table.md#열-설명)).

### 데이터 보기

그래프 설명 옆의 「⋯」에서 「데이터 보기」를 누르면 그래프 파일이 읽는 데이터가 표로 펼쳐진다. 따로 적을 것은 없다. 읽는 사람은 값을 확인하고, 정렬하거나 거르고, 데이터 파일을 내려받을 수 있다.

- 그래프 파일의 `url`이 가리키는 CSV·TSV·JSON과 `values`에 직접 적은 값을 보인다. 여럿이면 차례로 모두 보인다. 지도의 TopoJSON처럼 표가 아닌 것은 보이지 않는다.
- 표는 계산하기 전의 데이터다. 그래프가 `transform`이나 `aggregate` 등으로 거르거나 계산하면 그렇다고 표 위에 알린다.
- 행 수는 [CSV 표](csv-table.md)와 같이 `csv_row_limit`까지만 보인다. 펼쳐 둔 채 인쇄하면 표도 함께 찍힌다.
- 이 기능이 생기기 전에 [보관한 판](../citation/archive.md)에는 단추가 없다.

### Vega

Vega-Lite로 안 되는 그래프는 더 자세히 적는 [Vega](https://vega.github.io/vega/)로 적고 파일 이름을 `.vg.json`으로 끝낸다. 색과 글꼴은 똑같이 사이트에 맞춘다. 폭은 자동으로 맞추지 않으므로 `width`를 적는다.

### 범례를 눌러 끄고 켜기

읽는 사람이 범례의 항목을 누르면 그 계열이 사라지고, 다시 누르면 나타난다.

```json
{
  "$schema": "https://vega.github.io/schema/vega-lite/v6.json",
  "data": {"url": "../data/runs.csv"},
  "params": [{
    "name": "shown",
    "select": {"type": "point", "fields": ["리그"], "toggle": "true", "clear": false},
    "bind": {"legend": "click[event.item && event.item.datum && (event.item.datum.value == 'MLB' || event.item.datum.value == 'KBO')]"},
    "value": [{"리그": "MLB"}, {"리그": "KBO"}]
  }],
  "transform": [{"filter": {"param": "shown", "empty": false}}],
  "mark": "line",
  "encoding": {
    "x": {"field": "연도", "type": "quantitative", "scale": {"domain": [1982, 2025]}, "axis": {"format": "d"}},
    "y": {"field": "득점", "type": "quantitative", "scale": {"domain": [0, 6]}},
    "color": {"field": "리그", "scale": {"domain": ["MLB", "KBO"]}}
  }
}
```

위처럼 적으면 아래처럼 보인다. 값은 보기를 위해 만든 것이다.

[범례를 눌러 보는 경기당 득점](charts/runs-legend.vl.json)

- `value`에는 처음에 보일 항목을 모두 적고, `bind`의 조건에도 같은 항목을 적는다. `"bind": "legend"`로 줄이면 그래프의 다른 곳을 눌러도 직전에 누른 항목이 뒤집힌다.
- 색과 축의 `domain`을 적어 둔다. 없으면 끈 항목이 범례에서 사라져 다시 켤 수 없고, 축도 움직인다.
- `layer`를 쓰면 `params`는 그 범례가 처음 나오는 층에, `filter`는 끄고 켤 층마다 적는다.
- 테마를 바꾸면 그래프를 다시 그리므로 모두 켜진 처음 모습으로 돌아간다.

### 불확실성 보이기

오차나 추정 범위는 하한과 상한을 미리 계산해 데이터에 열로 넣고, 막대나 띠로 그린다.

```csv
연도,추정,하한,상한
1900,120,100,150
1910,150,135,170
```

```json
{
  "$schema": "https://vega.github.io/schema/vega-lite/v6.json",
  "data": {"url": "../data/estimate.csv"},
  "encoding": {"x": {"field": "연도", "type": "ordinal"}},
  "layer": [
    {
      "mark": {"type": "errorbar", "ticks": {"size": 12}},
      "encoding": {
        "y": {"field": "하한", "type": "quantitative", "scale": {"zero": false}, "title": "인구(만 명), 막대는 사료의 최솟값~최댓값"},
        "y2": {"field": "상한"}
      }
    },
    {
      "mark": {"type": "point", "filled": true, "tooltip": {"content": "data"}},
      "encoding": {"y": {"field": "추정", "type": "quantitative"}}
    }
  ]
}
```

위처럼 적으면 아래처럼 보인다. 값은 보기를 위해 만든 것이다.

[추정 인구와 범위](charts/estimate.vl.json)

- 막대가 무엇인지 축 제목이나 설명에 꼭 적는다. 사료마다 다른 값의 최솟값과 최댓값, 95% 신뢰 구간, 표준 오차는 뜻이 다르다. 문헌 몇 개의 값을 모은 범위를 신뢰 구간이라고 적지 않는다.
- 이어지는 추정은 `errorbar`를 `errorband`로 바꾸고 `ticks`를 뺀다.
- `errorbar`에 원자료를 주고 `extent`를 적으면 Vega-Lite가 범위를 계산한다. 어떻게 계산했는지 남도록 [미리 계산해](#계산은-미리-한다) 넣는 쪽을 권한다.
- 색의 짙기만으로 나타내지 않는다. 같은 데이터를 [표](csv-table.md)로도 펼치거나, 읽는 사람이 [「데이터 보기」](#데이터-보기)로 하한과 상한을 확인하게 한다.

## 웹 페이지

[기준을 바꿔 보기](charts/threshold.html)

위는 `[기준을 바꿔 보기](charts/threshold.html)` 한 줄을 적은 것이다. 값은 보기를 위해 만든 것이다.

브라우저에서 그대로 열리는 완결된 HTML 파일이면 된다. 이 프로젝트에서만 쓰는 함수는 없다. 데이터는 `fetch('../data/runs.csv')`처럼 HTML 파일을 기준으로 읽는다.

- 틀의 높이는 내용에 맞춘다. 페이지의 높이를 화면에 맞췄으면(`100vh`) 480px로 둔다.
- 어두운 테마에 맞추려면 `<meta name="color-scheme" content="light dark">`를 넣고, 색은 `@media (prefers-color-scheme: dark)`로 나눈다. 이것이 없으면 흰 바탕으로 나온다. 읽는 사람이 테마를 바꿔도 페이지를 다시 열지 않으므로 바꾼 값이 남는다.
- 바탕의 여백을 없애 본문과 줄을 맞추려면 `body { margin: 0 }`을 적는다.
- 빌드 중에 페이지에서 오류가 나면 빌드 기록에 알린다.

## 계산은 미리 한다

빌더는 문서 안의 코드를 실행하지 않는다. 계산은 저장소의 스크립트로 미리 하고, 결과 파일을 저장소에 올린 뒤 문서에서 링크한다.

```python
# analysis/runs.py: 실행한 뒤 data/runs.csv를 함께 커밋한다
import pandas as pd

d = pd.read_csv('data/games.csv')
d.groupby(['연도', '리그'], as_index=False)['득점'].mean().to_csv('data/runs.csv', index=False)
```

| 결과 | 저장하는 파일 | 문서에 적는 것 |
| --- | --- | --- |
| 표 | `.csv` | [CSV 링크](csv-table.md) |
| 그래프 | `.csv`와 그것을 읽는 `.vl.json` | 그래프 파일 링크 |
| 조작하는 화면 | `.html` | 페이지 링크 |
| 계산 과정 | `.ipynb` | [노트북 링크](notebook.md) |
| matplotlib 등으로 그린 그림 | `.svg`, `.png` | `![설명](그림.svg)`. 테마를 따라 색이 바뀌지는 않는다 |

- 그래프를 새로 그릴 때는 데이터 파일만 다시 만들면 된다.
- 문서에 어떤 스크립트로 만든 결과인지 적어 두면 읽는 사람이 다시 계산해 볼 수 있다.
- 예전에 있던 `python run`, `js run`, `js static` 블록을 적으면 빌드가 실패한다. 실행하지 않는 코드는 ```` ```python ````처럼 언어 이름만 적는다.

## 인쇄와 이전 판

- 그래프는 화면에 보이는 그대로 찍는다. 웹 페이지는 읽는 사람이 바꾼 값 대신 처음 화면의 정적 그림을 찍는다.
- [발행한 판](../citation/archive.md)에는 그래프와 웹 페이지가 쓰는 데이터, 스크립트, 이미지도 함께 담는다. 파일 안에 글자로 적힌 상대 경로만 찾으므로, 코드로 조합한 경로는 담지 못한다.

---

[← 기능 차례](../README.md#문서)
