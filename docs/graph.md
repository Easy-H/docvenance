# 그래프와 웹 페이지

그래프는 [Vega-Lite](https://vega.github.io/vega-lite/) 파일로 그린다. 슬라이더와 계산을 직접 짜야 하면 HTML 파일을 쓴다. 둘 다 파일을 가리키는 링크만 한 문단에 적으면 그 자리에 펼쳐진다. GitHub에서는 보통 링크로 보인다.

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

- 글자, 축, 계열의 색과 글꼴은 사이트의 테마에 맞춘다. 그래프 파일에 `config`나 색을 적으면 그것을 따른다.
- `width`를 적지 않으면 본문 폭에 맞춘다. 여러 그래프를 나란히 놓거나(`hconcat` 등) 값별로 나눈(`facet`) 것은 폭을 직접 적는다.
- 슬라이더, 선택, 확대는 Vega-Lite의 [`params`](https://vega.github.io/vega-lite/docs/parameter.html)로 만든다.
- CSV는 UTF-8이어야 한다. 데이터 파일이 없으면 빌드가 실패한다. JSON이 깨졌거나 Vega-Lite가 아니면 링크로 두고 빌드 기록에 알린다.
- Vega-Lite는 그래프가 있는 페이지에서만 CDN(jsDelivr)에서 불러온다. 불러오지 못하면 빌드할 때 그린 정적 그림이 남는다.

## 웹 페이지

브라우저에서 그대로 열리는 완결된 HTML 파일이면 된다. 이 프로젝트에서만 쓰는 함수는 없다. 데이터는 `fetch('../data/runs.csv')`처럼 HTML 파일을 기준으로 읽는다.

- 틀의 높이는 내용에 맞춘다. 페이지의 높이를 화면에 맞췄으면(`100vh`) 480px로 둔다.
- 어두운 테마에 맞추려면 `<meta name="color-scheme" content="light dark">`를 넣고, 색은 `@media (prefers-color-scheme: dark)`로 나눈다. 이것이 없으면 흰 바탕으로 나온다. 읽는 사람이 테마를 바꿔도 페이지를 다시 열지 않으므로 바꾼 값이 남는다.
- 바탕의 여백을 없애 본문과 줄을 맞추려면 `body { margin: 0 }`을 적는다.
- 빌드 중에 페이지에서 오류가 나면 빌드 기록에 알린다.

## 인쇄와 이전 판

- 그래프는 화면에 보이는 그대로 찍는다. 웹 페이지는 읽는 사람이 바꾼 값 대신 처음 화면의 정적 그림을 찍는다.
- [판 보관](archive.md)에는 그래프와 웹 페이지가 쓰는 데이터, 스크립트, 이미지도 함께 담는다. 파일 안에 글자로 적힌 상대 경로만 찾으므로, 코드로 조합한 경로는 담지 못한다.
- [타임머신](time-machine.md)의 옛 판에서는 자리만 보인다.

---

[← 기능 차례](../README.md#문서)
