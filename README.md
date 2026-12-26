# research-site-kit

연구 저장소의 Markdown 문서를 웹 사이트로 만들고, 사이트에서 받은 제안을 해당 저장소의 GitHub 이슈로 등록한다. 연구 저장소에는 문서와 짧은 호출 워크플로 하나만 둔다.

```
.github/workflows/build.yml  재사용 워크플로. 연구 저장소가 호출하면 사이트를 만들어 그 저장소의 GitHub Pages에 올린다
site/                        사이트 빌더(build.py와 기능별 모듈, template.html, assets/). 목차 자동 생성, 검색, 오른쪽 아래 「!」 제안하기
relay/                       접수처(Cloudflare Worker). 폼 내용을 받아 이슈를 만든다
docs/                        기능별 문서
tests/                       빌더 테스트
```

처음이라면 [연구 저장소에 사이트 붙이기](docs/getting-started.md)부터 읽는다. `site.yml` 하나를 추가하고 GitHub Pages를 켜면 된다.

## 문서

### 시작과 설정

| 문서 | 내용 |
| --- | --- |
| [연구 저장소에 사이트 붙이기](docs/getting-started.md) | `site.yml`, 워크플로 입력값, 목차 규칙 |
| [설정(configure.yaml)](docs/configuration.md) | 사이트 이름, 첫 화면, 색과 글꼴, 목차 순서 |
| [PR 검증](docs/pull-request.md) | 합치기 전에 배포 없이 빌드를 확인하고 미리보기 받기 |
| [검색](docs/search.md) | 절 단위 검색, 찾은 말 칠하기, 키보드 조작 |
| [사이트맵과 피드](docs/feed.md) | `sitemap.xml`, 바뀐 문서를 알리는 Atom 피드 |

### 글쓰기

| 문서 | 내용 |
| --- | --- |
| [수식, 각주, 표, 알림 상자, 체크리스트](docs/writing.md) | LaTeX 수식, 각주, 표 정렬, `> [!NOTE]`, `- [x]` |
| [상호 참조와 미리보기](docs/references.md) | 그림·표·수식·절 번호, `[@이름]`, 다른 문서 참조, 이 문서를 언급한 문서, 링크가 가리키는 문서와 파일의 미리보기 |
| [참고문헌](docs/bibliography.md) | BibTeX, `[@인용키]`, 문헌 목록 |

### 그림과 데이터

| 문서 | 내용 | 실행하는 때 |
| --- | --- | --- |
| [CSV 표](docs/csv-table.md) | 한 줄로 적은 CSV 링크를 표로 펼치기. 정렬, 필터, 내려받기 | 실행할 코드 없음 |
| [그래프와 웹 페이지](docs/graph.md) | 한 줄로 적은 Vega-Lite(`.vl.json`)와 HTML 링크를 펼치기 | 브라우저. 인쇄용 정적 그림은 빌드 |
| [Mermaid 다이어그램과 차트](docs/mermaid.md) | `mermaid`. 순서도, 막대·꺾은선 | 읽는 사람의 브라우저 |
| [python run](docs/python-run.md) | Python으로 계산하고 그린 정적 그림과 표 | 빌드 |
| [js run과 js static](docs/js.md) | JavaScript로 그린 움직이는 그림과 정적 그림 | `js run`은 브라우저(대기 그림은 빌드), `js static`은 빌드 |
| [Python 결과를 JavaScript로 넘기기](docs/python-to-js.md) | `export`, `load`, 대체 그림(`fallback`) | 빌드와 브라우저 |
| [지도](docs/map.md) | 한 줄로 적은 GeoJSON 링크와 `geojson` 블록을 지도로 펼치기 | 브라우저. 인쇄용 정적 그림은 빌드 |

### 인용과 이전 판

| 문서 | 내용 |
| --- | --- |
| [수정일, 인용, 저자 정보](docs/page-info.md) | 「인용」 버튼, 저자·ORCID·DOI·라이선스 |
| [타임머신](docs/time-machine.md) | Git 기록으로 이전 판 보기와 비교 |
| [판 보관](docs/archive.md) | 인용한 시점의 페이지를 그림까지 그대로 보관 |
| [인쇄와 링크 미리보기](docs/print.md) | 「인쇄·PDF」 버튼, PDF로 저장할 때의 모습, 메신저 미리보기 |

### 제안 받기와 운영

| 문서 | 내용 |
| --- | --- |
| [제안하기](docs/feedback.md) | 제안이 이슈가 되는 흐름, 연락처 처리, 악용 방지 |
| [접수처 붙이기 ↗](https://github.com/apps/research-site-relay) | GitHub 앱 페이지로 이동한다. 「Install」을 눌러 제안을 받을 저장소를 고른다. 나머지 두 단계는 [제안하기](docs/feedback.md#접수처-붙이기)에 있다 |
| [접수처 직접 만들기](docs/relay-setup.md) | 자기 GitHub App과 Cloudflare Worker로 운영할 때만 |
| [포크해서 쓰기](docs/fork.md) | 빌더와 접수처를 자기 것으로 쓰기 |
| [기능 추가 철칙](docs/principles.md) | 새 기능을 넣기 전에 확인할 기준 |
| [로컬 확인과 빌더 구조](docs/development.md) | 로컬에서 빌드하기, 테스트, 빌더와 디자인 파일 |
