# 외부 링크 검사

저장소 안의 끊긴 링크는 빌드할 때마다 찾는다. 바깥 사이트의 주소는 상대 서버의 사정에 따라 결과가 달라지므로 빌드에서 검사하지 않는다. 필요할 때 [lychee](https://github.com/lycheeverse/lychee)로 직접 확인한다.

문서 저장소에 `.github/workflows/links.yml`을 추가하고, 확인할 때 저장소의 Actions에서 「외부 링크」를 골라 「Run workflow」를 누른다.

```yaml
name: 외부 링크
on: workflow_dispatch
permissions:
  contents: read
jobs:
  links:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: lycheeverse/lychee-action@v2
        with:
          args: --scheme https --scheme http --max-concurrency 4 --timeout 20 --no-progress './**/*.md' './**/*.bib'
          fail: false
```

결과는 실행 요약(Summary)에 표로 나온다. 검사가 실패해도 배포에는 영향이 없다.

## 결과 읽기

| 결과 | 뜻 | 할 일 |
| --- | --- | --- |
| 404, 410 | 페이지가 없다 | 브라우저로 확인하고 주소를 고친다 |
| 403, 429 | 자동 검사를 막았다 | 끊긴 것이 아닐 수 있다. 브라우저로 확인한다 |
| 5xx, 시간 초과 | 서버가 잠시 멈췄을 수 있다 | 며칠 뒤에 다시 검사한다 |

- 사라진 페이지는 [Internet Archive](https://web.archive.org)에서 옛 모습을 찾아 그 주소로 바꾼다. 앞으로 인용할 페이지도 여기에 저장해 두면 사라져도 확인할 수 있다.
- 논문은 웹 주소보다 DOI로 적는 편이 오래간다.
- 정해진 시각마다 돌리지 않는다([철칙 6번](https://github.com/chess-freak/outpost/blob/main/docs/development/principles.md#6-핵심-기능은-정적-호스팅만으로-동작한다)).

---

[← 기능 차례](../README.md#문서)
