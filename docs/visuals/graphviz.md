# 관계도(Graphviz)

[Graphviz](https://graphviz.org)의 DOT 파일(`.dot`, `.gv`)을 가리키는 링크만 한 문단에 적으면 그 자리에 그림으로 펼쳐진다. 가계도, 인물 관계, 인용 관계처럼 선이 많아 [Mermaid](mermaid.md)로는 엉키는 그림에 쓴다. GitHub에서는 보통 링크로 보인다.

```markdown
[누르하치의 가계](charts/family.dot)
```

```dot
digraph {
  rankdir=LR
  누르하치 -> 홍타이지 [label="여덟째 아들"]
  누르하치 -> 다이샨 [label="둘째 아들"]
  홍타이지 -> 순치제 [style=dashed]
  홍타이지 [style=filled, fillcolor="#fff2cc"]
}
```

위처럼 적으면 아래처럼 보인다.

[누르하치의 가계](charts/family.dot)

- 링크의 글이 설명이 되고 「그림 1」 같은 번호가 자동으로 붙는다. 이름을 정하는 규칙과 펼치지 않는 경우는 [CSV 표](csv-table.md)와 같다.
- 색을 정하지 않은 선과 글자는 사이트의 테마를 따른다. 색을 칠한 도형 안의 글은 읽히도록 검거나 희게 한다.
- 배치 방법은 파일에 `layout=neato`처럼 적는다.
- 글꼴은 사이트의 것을 쓴다. `image`로 넣은 그림은 보이지 않는다.
- `graph`나 `digraph`로 시작하지 않는 파일은 링크로 두고, 문법이 틀린 곳은 빌드 기록에 알린다.
- 라이브러리(Viz.js, 1.3MB)는 이 그림이 있는 페이지에서만 CDN(jsDelivr)에서 불러온다. 불러오지 못하면 빌드할 때 그린 정적 그림이 남는다.

---

[← 기능 차례](../README.md#문서)
