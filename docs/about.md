# outpost로 만든 문서

지금 읽던 사이트는 [outpost](https://github.com/chess-freak/outpost)로 만든 것이다. outpost는 Git 저장소의 Markdown 문서를 웹 사이트로 만드는 도구로, 「무엇을 근거로, 언제 바뀌었는가」를 읽는 사람이 확인할 수 있게 한다.

## 읽는 사람이 확인할 수 있는 것

- [문서가 쓴 데이터와 출처](visuals/data-usage.md)
- [문서가 마지막으로 바뀐 날과 인용 정보](citation/page-info.md)
- [정식 판과 판 사이에 달라진 내용](citation/archive.md)
- [정정과 철회](citation/corrections.md)
- [예시 보고서로 판 비교 해 보기](https://chess-freak.github.io/outpost/v/2026.12.7/example/)

글쓴이가 쓰는 기능에 따라 사이트마다 보이는 것이 다르다.

## outpost가 없어도 문서는 남는다

**outpost가 사라져도 당신의 문서는 망가지지 않습니다. 모든 글은 표준 Markdown으로 남고, 차트와 다이어그램(Vega-Lite, Mermaid)도 표준 선언 형식으로 적혀 있어 언제든 다른 도구에서 그대로 열 수 있습니다.**

- 글은 저장소의 Markdown 파일이다. GitHub에서 바로 읽을 수 있다.
- Vega-Lite 그래프는 문서와 따로 둔 파일(`.vl.json`)이고, Mermaid 다이어그램은 문서 안의 `mermaid` 블록이다.
- 표의 데이터는 CSV 파일이다.

다른 도구에서는 다음이 달라진다.

- 그래프와 표를 펼치던 자리는 파일을 가리키는 링크로 보인다.
- 번호를 매기는 `{#이름}`과 `[@이름]` 같은 [상호 참조 표기](writing/references.md)는 글자 그대로 보인다.
- 판 비교, 인용 버튼, 검색처럼 사이트가 더하는 기능은 없다.

## 내 문서에도 쓰기

[코드를 몰라도 시작하기](setup/without-code.md)나 [문서 저장소에 사이트 붙이기](setup/getting-started.md)부터 읽는다. 전체 기능은 [사용 설명서](guide.md)에 있다.
