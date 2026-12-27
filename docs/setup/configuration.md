# 설정(configure.yaml)

연구 저장소 맨 위에 `configure.yaml`을 두면 빌더가 읽는다([문서 폴더](getting-started.md#폴더-하나만-사이트로-만들기)를 따로 정했으면 그 폴더에 둔다). 파일이 없거나 항목을 빼면 기본값을 쓴다. 이 파일은 사이트에 올라가지 않는다.

```yaml
title: 만주계 정치체의 확장        # 사이트 이름. 없으면 README.md의 H1
home: 만주계-정치체의-확장.md      # 첫 화면으로 쓸 문서. 없으면 README.md(지정하면 README는 /readme/로)
authors: [홍길동, 김철수]          # 저자. 인용 정보에 쓴다. 없으면 저자를 뺀다. 단체 이름은 "{○○ 연구실}"처럼 중괄호로 감싼다
# 저자를 자세히 적으려면 목록으로: - {name: 홍길동, orcid: 0000-0002-1825-0097, affiliation: ○○대학교}
doi: 10.5281/zenodo.1234567       # DOI
license: CC-BY-4.0                # CC-BY-4.0, CC0-1.0, MIT 같은 이름이나 {name: 이름, url: 주소}
bibliography: refs.bib            # 참고문헌 BibTeX 파일. 여럿이면 [a.bib, b.bib]
url: https://example.com/         # 사이트 주소. 없으면 https://<주인>.github.io/<저장소>/
footer: |                         # 모든 페이지 아래에 붙는 Markdown. 옆에 「Powered by research-site-kit」이 붙는다
  ○○대학교 △△연구실 · [홈페이지](https://example.com) · 문의 lab@example.com
theme:
  accent: "#3949ab"               # 강조색(링크, 버튼, 현재 위치)
  accent_dark: "#8c9eff"          # 어두운 테마의 강조색. 없으면 accent
  font: sans                      # sans | serif(본문 명조체)
  content_width: 50rem            # 본문 폭
  default: auto                   # auto(기기 설정) | light | dark
  animation: true                 # false면 애니메이션을 끈다
nav:
  hide: [README.md]               # 목차에서 뺄 문서(페이지는 만든다)
  folders:                        # README 없는 폴더의 표시 이름
    cases: 사례
  order: [cases, sources]         # 절(폴더) 순서. 적지 않은 폴더는 뒤에 이름순
time_machine:
  enabled: false                  # true면 문서의 이전 판을 사이트에서 볼 수 있다
  hide: [README.md]               # 타임머신을 만들지 않을 문서
  hide_commits: ["1a2b3c4"]       # 보이지 않을 판. 커밋 해시 앞 7자 이상을 따옴표로 감싼다
backlinks: true                 # false면 「이 문서를 언급한 문서」와 같은 문헌을 인용한 문서를 보이지 않는다
feed: true                      # false면 바뀐 문서를 알리는 Atom 피드를 만들지 않는다
csv_row_limit: 1000             # 펼친 CSV 표에 넣을 최대 행 수(머리글 제외). false면 모두 넣는다
number_captions: true             # 캡션 앞에 「표 1:」, 「그래프 1:」, 「그림 1:」을 붙인다. 하나씩 정하려면 {table: true, graph: false, figure: true}
number_sections: false            # true면 절 제목(H2부터)에 1, 1.1 같은 번호를 붙인다
```

모르는 설정이나 없는 문서를 적으면 빌드가 경고를 내고 실패한다.

항목별 설명: [저자·DOI·라이선스](../citation/page-info.md), [참고문헌](../writing/bibliography.md), [타임머신](../citation/time-machine.md), [CSV 표의 행 수](../visuals/csv-table.md), [캡션 번호와 절 번호](../writing/references.md)

---

[← 기능 차례](../../README.md#문서)
