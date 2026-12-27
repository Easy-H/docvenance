# 근거 자료와 출처

데이터를 쓴 문서 아래에 「근거 자료」가 자동으로 나온다. 어떤 데이터를 어느 표, 그래프, 절에 썼는지와, 같은 데이터를 쓴 다른 문서를 보인다. 읽는 사람은 수치에서 원자료까지 거슬러 갈 수 있다.

- 펼친 [표](csv-table.md), [그래프](graph.md), [지도](map.md), [노트북](notebook.md), [웹 페이지](graph.md#웹-페이지)가 읽는 데이터와, 글 속에서 데이터 파일을 가리킨 링크를 센다. 표에 붙는 내려받기 버튼은 세지 않는다.
- 웹 페이지는 파일 안에 글자로 적힌 상대 경로만 찾는다.
- `nav.hide`로 목차에서 뺀 문서는 다른 문서에 보이지 않는다. `backlinks: false`면 다른 문서를 모두 뺀다.
- 인쇄물과 [보관한 판](../citation/archive.md)에는 넣지 않는다. 다른 문서가 같은 데이터를 써도 새 판이 생기지 않는다.
- 데이터를 고친 PR에서는 [다시 읽을 절](../setup/pull-request.md#바뀐-데이터를-쓴-절)을 알려 준다.

## 출처 적기

데이터를 무엇으로 만들었는지는 [`datapackage.json`](csv-table.md#열-설명)의 `sources`에 적는다. [Data Package](https://datapackage.org) 규격에 있는 항목이다. 적은 것만 이어 보이고, 노트북이나 스크립트가 읽는 파일을 짐작하지 않는다.

```json
{
  "resources": [
    {"name": "population", "path": "data/population.csv", "sources": [{"title": "집계 노트북", "path": "analysis/count.ipynb"}]},
    {"name": "count", "path": "analysis/count.ipynb", "sources": [{"path": "data/raw.csv"}, {"title": "통계청", "path": "https://example.com/table"}]}
  ]
}
```

이렇게 적으면 `population.csv` 아래에 집계 노트북, 그 아래에 `raw.csv`와 통계청이 차례로 나온다.

- 경로는 `datapackage.json`이 있는 폴더부터 적고 그 위의 폴더(`..`)는 적지 못한다. 여러 폴더의 파일을 이으려면 저장소 맨 위에 둔다.
- 데이터에서 가까운 폴더의 것을 먼저 본다. `sources`만 적고 열(`schema`)은 적지 않아도 된다.

---

[← 기능 차례](../../README.md#문서)
