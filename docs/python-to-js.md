# Python 결과를 JavaScript로 넘기기

Python 계산 결과를 JavaScript 그림에 넘기고, 같은 데이터로 그린 정적 그림을 대체 그림으로 둘 수 있다.

`````markdown
```python run id=fig-loss-static
import pandas as pd

df = pd.DataFrame({'epoch': [1, 2, 3, 4], 'loss': [0.9, 0.5, 0.35, 0.3]})
export('loss', df)
df.plot(x='epoch', y='loss')
```

```js run id=fig-loss caption="학습 손실" fallback=fig-loss-static
import * as Plot from 'https://cdn.jsdelivr.net/npm/@observablehq/plot@0.6.19/+esm'

const loss = await load('loss')
display(Plot.lineY(loss, { x: 'epoch', y: 'loss', stroke: theme.palette[0] }).plot())
```
`````

- `export(이름, 값)`은 빌드할 때 값을 JSON으로 저장하고, `await load(이름)`은 그 값을 읽는다. 같은 문서 안에서만 통하고, 한 문서에서 같은 이름을 두 번 내보내면 빌드가 실패한다.
- DataFrame과 Series는 행마다 객체 하나인 배열이 된다. 이름 붙은 인덱스는 열로 편다. 숫자, 글, 목록, dict, numpy 배열도 된다. 날짜는 ISO 형식의 글이 되고, 빈 값(NaN)과 무한대는 `null`이 된다.
- 내보낸 데이터는 사이트에 공개된다.
- `fallback=<python run 블록의 id>`를 적으면 그 블록의 그림이 제자리 대신 `js run` 자리에 들어간다. 실행이 끝날 때까지 보이다가 동적 그림으로 바뀌고, 실행에 실패하거나 스크립트가 꺼져 있거나 인쇄할 때는 정적 그림이 나온다. 그 블록의 글과 표는 제자리에 남는다.
- `id`는 링크(`#fig-loss`)로도 쓴다. 글자, 숫자, `_`, `-`만 쓸 수 있다. `caption`은 번호와 함께 붙는 설명이고, 빈칸이 있으면 따옴표로 감싼다. `id`와 `caption`은 `python run`에도 쓸 수 있다.
- 모르는 옵션, 겹치는 `id`, 없는 `fallback`, 그림이 없는 대체 블록은 빌드가 경고를 내고 실패한다.

---

[← 기능 차례](../README.md#문서)
