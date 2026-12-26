# js run과 js static

`js run`은 읽는 사람의 브라우저에서 실행하고, `js static`은 빌드할 때만 실행한다.

## js run

코드 블록에 ```` ```js run ````이라고 적으면 방문자의 브라우저에서 실행한다. 슬라이더처럼 읽는 사람이 값을 바꿔 보는 그림에 쓴다.

````markdown
```js run
import * as Plot from 'https://cdn.jsdelivr.net/npm/@observablehq/plot@0.6.19/+esm'

const rows = await csv('../data/bunt-by-ops.csv')
display(Plot.lineY(rows, { x: 'ops', y: 'actual_d_re', stroke: 'env' })
  .plot({ color: { range: theme.palette, legend: true } }))
```
````

- 코드는 모듈로 돌아 `import`(CDN 주소)와 `await`를 쓸 수 있다.
- 쓸 수 있는 값: `el`(결과가 들어갈 요소), `display(값)`(DOM 요소는 그대로, 객체 배열은 표, 문자열은 문단, 나머지는 JSON), `csv(경로)`·`json(경로)`·`text(경로)`(문서 기준 상대 경로, CSV는 숫자를 숫자로 바꾼다), `load(이름)`([Python 결과를 JavaScript로 넘기기](python-to-js.md)), `drawMap(데이터, 옵션)`([지도](map.md)), `theme`(`dark`, `palette`, `fg`, `soft`, `bg`, `line`, `accent`).
- 테마를 바꾸면 다시 실행한다. 오류는 그 자리에 「실행 오류」로 보인다(대체 그림이 있으면 그 그림과 함께).
- 빌드할 때도 Chrome으로 한 번 실행해, 그 결과(처음 화면)를 대기 그림으로 넣는다. 실행이 끝날 때까지, 그리고 스크립트가 꺼져 있거나 실패했을 때 보인다. 만들지 못하면 알리기만 하고 대기 그림 없이 배포한다. 따로 그린 그림을 쓰려면 [`fallback`](python-to-js.md)을 적는다.
- 코드는 사이트를 여는 사람의 브라우저에서 사이트 권한으로 돈다. 믿을 수 있는 주소의 라이브러리만 불러온다.

## js static

움직일 필요가 없는 그림을 JavaScript로 그리려면 ```` ```js static ````이라고 적는다. 빌드할 때만 실행하고, 읽는 사람에게는 결과만 보낸다.

````markdown
```js static id=fig-bunt caption="번트 기대 득점 변화"
import * as Plot from 'https://cdn.jsdelivr.net/npm/@observablehq/plot@0.6.19/+esm'

const rows = await csv('../data/bunt-by-ops.csv')
display(Plot.lineY(rows, { x: 'ops', y: 'actual_d_re', stroke: 'env' })
  .plot({ color: { range: theme.palette, legend: true } }))
```
````

- 쓸 수 있는 값은 `js run`과 같다. 옵션은 `id`와 `caption`이다. 오류가 나거나 결과가 없으면 빌드가 실패한다.
- `js static`의 결과와 `js run`의 대기 그림은 밝은·어두운 테마로 한 번씩 만든다. SVG, 표, 글은 그대로 넣고, 캔버스, 지도, iframe은 PNG로 찍는다. 슬라이더 같은 입력 칸은 누를 수 없는 상태로 들어간다.
- 결과 밖(`document.head` 등)에 넣은 스타일은 담기지 않는다. 필요한 `<style>`은 결과 안에 넣는다.
- 한 페이지의 블록이 60초 안에 끝나지 않으면 오류로 본다. 라이브러리 주소(CDN)가 응답하지 않을 때도 마찬가지다.
- 워크플로가 필요할 때만 `playwright`를 설치하고 GitHub Actions에 들어 있는 Chrome을 쓴다. 로컬에서는 Chrome이 있으면 `pip install playwright`만 하면 된다.
- 이 코드도 `python run`처럼 GitHub Actions에서 실행된다. 남이 보낸 PR의 코드를 합치기 전에 읽어 본다.

---

[← 기능 차례](../README.md#문서)
