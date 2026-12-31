# outpost

**Markdown으로 문서를 쓰고, 독자가 근거 자료와 판마다 달라진 내용을 확인할 수 있는 정적 사이트를 만든다.** 연구 기록, 보고서, 정책과 규격 문서처럼 「무엇을 근거로, 언제 바뀌었는가」가 중요한 글에 쓴다.

## 고친 것이 보인다

보고서의 수치를 바로잡아 결론이 달라졌다. 읽는 사람은 새 판에서 「앞 판과 비교」를 눌러 뺀 글과 더한 글을 확인하고, 앞서 인용한 판도 그대로 열 수 있다.

[![예시 보고서](images/compare.png)](https://chess-freak.github.io/outpost/v/2026.12.7/example/)

[직접 눌러 보기](https://chess-freak.github.io/outpost/v/2026.12.7/example/) · [예시 보고서](example.md)

## 읽는 사람이 확인할 수 있는 것

- [문서가 쓴 데이터와 출처](visuals/data-usage.md)
- 판 사이에 달라진 글과 [바뀐 값](visuals/csv-table.md#바뀐-값-보기)
- [정정과 철회](citation/corrections.md)
- [인용](citation/page-info.md)한 때 그대로의 [정식 판](citation/archive.md)

## 문서는 내 것으로 남는다

**outpost가 사라져도 당신의 문서는 망가지지 않습니다.** 모든 글은 표준 Markdown으로 남고, 차트와 다이어그램(Vega-Lite, Mermaid)도 표준 선언 형식으로 적혀 있어 언제든 다른 도구에서 그대로 열 수 있습니다. [빌더가 없을 때 달라지는 것](about.md#outpost가-없어도-문서는-남는다)

## 시작하기

[사용 가이드](guide.md)에서 시작한다. 코드를 다루지 않는다면 [코드를 몰라도 시작하기](setup/without-code.md)를 따라 한다. 코드와 이슈는 [GitHub 저장소](https://github.com/chess-freak/outpost)에 있다.
