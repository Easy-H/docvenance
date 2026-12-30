# 설정(configure.yaml)

문서 저장소 맨 위에 `configure.yaml`을 두면 빌더가 읽는다([문서 폴더](getting-started.md#폴더-하나만-사이트로-만들기)를 따로 정했으면 그 폴더에 둔다). 파일이 없거나 항목을 빼면 기본값을 쓴다. 이 파일은 사이트에 올라가지 않는다.

```yaml
title: 만주계 정치체의 확장        # 사이트 이름. 없으면 README.md의 H1
home: 만주계-정치체의-확장.md      # 첫 화면으로 쓸 문서. 없으면 README.md(지정하면 README는 /readme/로)
version: 1.0                     # 판 번호. 새 값으로 올리면 정식 판을 낸다. 없거나 false면 새 판을 내지 않는다(낸 판은 남는다)
metadata: CITATION.cff           # 저자, DOI, 라이선스를 읽을 파일. version이 있으면 위의 값 대신 쓴다
authors: [홍길동, 김철수]          # 저자. 인용 정보에 쓴다. 없으면 저자를 뺀다. 단체 이름은 "{○○ 연구실}"처럼 중괄호로 감싼다
# 저자를 자세히 적으려면 목록으로: - {name: 홍길동, orcid: 0000-0002-1825-0097, affiliation: ○○대학교}
# authors, doi, license는 적지 않으면 metadata의 파일에서 읽는다
doi: 10.5281/zenodo.1234567       # DOI
license: CC-BY-4.0                # CC-BY-4.0, CC0-1.0, MIT 같은 이름이나 {name: 이름, url: 주소}
bibliography: refs.bib            # 참고문헌 BibTeX 파일. 여럿이면 [a.bib, b.bib]
image: images/cover.png           # 링크 미리보기의 공통 그림. 문서에 그림이 있으면 그 첫 그림을 쓴다. 「링크 미리보기」
url: https://example.com/         # 사이트 주소. 없으면 https://<주인>.github.io/<저장소>/
footer: |                         # 모든 페이지 아래에 붙는 Markdown. 옆에 「Powered by outpost」가 붙는다
  ○○대학교 △△연구실 · [홈페이지](https://example.com) · 문의 lab@example.com
language: ko                      # ko | en | ja. 문서와 화면의 언어. 아래 「화면의 언어」
theme:
  accent: "#3949ab"               # 강조색(링크, 버튼, 현재 위치)
  accent_dark: "#8c9eff"          # 어두운 테마의 강조색. 없으면 accent
  font: sans                      # sans | serif(본문 명조체)
  content_width: 50rem            # 본문 폭
  default: auto                   # auto(기기 설정) | light | dark
  animation: true                 # false면 애니메이션을 끈다
  css: style/custom.css           # 기본 디자인에 덧붙일 CSS 파일. 아래 「CSS로 디자인 고치기」
exclude: [AGENTS.md, CLAUDE.md, drafts]   # 사이트에 넣지 않을 파일이나 폴더. 아래 「사이트에서 빼기」
nav:
  hide: [README.md]               # 목차에서 뺄 문서(페이지는 만든다)
  folders:                        # README 없는 폴더의 표시 이름.
    cases: 사례
  order: [cases, sources]         # 절(폴더) 순서. 적지 않으면 README.md에 링크한 차례(getting-started.md의 「목차 규칙」)
backlinks: true                 # false면 「이 문서를 언급한 문서」와 같은 문헌을 인용한 문서를 보이지 않는다
feedback:                       # 제안하기. 없으면 「!」 버튼을 넣지 않는다
  endpoint: https://research-site-relay.revulet.workers.dev   # 접수처 주소
  # mode: github-url            # 접수처 없이 GitHub의 새 이슈 화면을 연다
corrections: []                 # 정정하거나 철회한 문서. 쓰는 법은 「정정과 철회」
feed: true                      # false면 바뀐 문서와 데이터를 알리는 Atom 피드를 만들지 않는다
llms: true                      # false면 AI 도구가 읽는 llms.txt와 문서별 Markdown을 만들지 않는다
search_aliases: names.csv       # 같은 대상의 다른 표기를 적은 CSV. 검색에서 함께 찾는다. 없으면 뺀다
csv_row_limit: 1000             # 펼친 CSV 표에 넣을 최대 행 수(머리글 제외). false면 모두 넣는다
number_captions: true             # 캡션 앞에 「표 1:」, 「그래프 1:」, 「그림 1:」을 붙인다. 하나씩 정하려면 {table: true, graph: false, figure: true}
number_sections: false            # true면 절 제목(H2부터)에 1, 1.1 같은 번호를 붙인다
```

모르는 설정이나 없는 문서를 적으면 빌드가 경고를 내고 실패한다.

## 화면의 언어

`language: en`을 적으면 버튼, 검색, 변경 이력, 인용, 판본, 정정 안내, 그림과 표의 번호(Figure 1, Table 1, Chart 1) 같은 화면의 글이 영어가 된다. 피드, `llms.txt`, 문서별 Markdown의 안내도 영어다. `language: ja`를 적으면 같은 글이 일본어가 되고, 본문에 일본어 글꼴과 줄바꿈 규칙을 쓴다.

- `language`는 문서를 쓴 언어다. 빌더가 문서를 번역하지는 않는다. 다른 언어로도 보이려면 [번역 문서](../writing/translation.md)를 더한다.
- 링크의 글에 번호를 적었으면 영어 표기(`Table 1`, `Figure 2`, `Chart 3`, `Eq. (1)`, `Section 1.2`)를 실제 번호로 바꾼다. 일본어 표기는 `表1`, `図2`, `グラフ3`, `式(1)`, `1.2節`이다.
- 빌드 경고와 명령의 안내는 한국어다.
- 접수처를 쓰면 등록되는 이슈의 항목 이름은 한국어다. `feedback.mode: github-url`은 영어로 적는다.
- 이미 발행한 판의 화면은 그 판을 만들 때의 언어로 남는다.

## 사이트에서 빼기

| 설정 | 페이지와 파일 | 목차, 검색, 피드 |
| --- | --- | --- |
| `nav.hide` | 만든다. 주소를 알면 볼 수 있다 | 뺀다 |
| `exclude` | 만들지 않는다 | 뺀다 |

- `exclude`에는 문서 폴더에서 본 경로를 적는다. 폴더를 적으면 그 안의 것을 모두 뺀다. `*` 같은 무늬는 쓰지 않는다.
- 없는 파일을 적어도 된다. 뺀 파일을 가리키는 링크는 「찾을 수 없는 링크」가 된다.
- 판을 관리하는 저장소에서는 `/beta/`에 바로 적용되고 기본 주소에는 다음 판부터 적용된다. 이미 보관한 판에는 남는다.
- 저장소가 공개라면 뺀 파일도 GitHub에서는 볼 수 있다.

## CSS로 디자인 고치기

`theme`의 다른 설정으로 안 되는 것은 저장소에 CSS 파일을 두고 `theme.css`에 적는다. 기본 CSS를 바꿔치우지 않고 그 뒤에 불러오므로 고칠 것만 적는다.

```css
:root { --bg: #fffdf7; --content-width: 44rem; }

/* 어두운 테마의 색은 따로 적는다. 위는 직접 고른 때, 아래는 기기 설정을 따를 때 */
:root[data-theme="dark"] { --bg: #14120e; }
@media (prefers-color-scheme: dark) {
  :root:not([data-theme="light"]) { --bg: #14120e; }
}
```

| 변수 | 정하는 것 |
| --- | --- |
| `--bg`, `--bg-soft` | 바탕색, 표 머리글과 코드 같은 옅은 바탕색 |
| `--fg`, `--fg-soft` | 글자색, 날짜와 설명 같은 옅은 글자색 |
| `--line` | 선 |
| `--accent`, `--accent-soft` | 강조색(링크, 버튼, 현재 위치), 옅은 강조색 |
| `--font-body`, `--font-mono` | 본문 글꼴, 코드 글꼴 |
| `--content-width`, `--sidebar-width`, `--toc-width` | 본문, 왼쪽 목차, 오른쪽 목차의 폭 |

- 이 변수의 이름과 뜻은 유지한다. `.topbar` 같은 클래스도 쓸 수 있지만 빌더가 바뀌면 달라질 수 있다.
- 색은 `#fffdf7`처럼 여섯 자리로 적는다. 어두운 테마에서 인쇄할 때 그래프의 색을 바꾸는 데 쓴다.
- 파일은 하나만 적는다. 글꼴과 이미지는 저장소에 두고 `url(…)`에 CSS 파일을 기준으로 한 경로로 적는다. 파일이 없거나 바깥 주소를 적으면 빌드가 실패한다. `_`나 `.`으로 시작하는 폴더에는 두지 않는다.
- 인쇄물은 이 변수의 색을 따르지 않고 흰 바탕에 검은 글씨로 찍는다.
- [발행한 판](../citation/archive.md)에는 그때의 CSS와 글꼴도 함께 담는다. CSS만 고친 것은 다음 판부터 보인다.
- 문서에 넣은 [웹 페이지](../visuals/graph.md#웹-페이지)에는 적용하지 않는다.

## 항목별 설명

[저자·DOI·라이선스](../citation/page-info.md), [참고문헌](../writing/bibliography.md), [다른 표기로 찾기](search.md#다른-표기로-찾기), [llms.txt](llms.md), [정식 판본과 베타](../citation/archive.md), [정정과 철회](../citation/corrections.md), [CSV 표의 행 수](../visuals/csv-table.md), [캡션 번호와 절 번호](../writing/references.md)

---

[← 기능 차례](../README.md#문서)
