# docvenance

**Markdown으로 문서를 쓰고, 독자가 근거 자료와 판마다 달라진 내용을 확인할 수 있는 정적 사이트를 만든다.** 문서가 쓰는 데이터와 출처, 바뀐 값, 정정과 철회, 인용할 수 있는 정식 판을 사이트에서 확인한다. 연구 기록, 보고서, 정책과 규격 문서처럼 「무엇을 근거로, 언제 바뀌었는가」가 중요한 글에 쓴다.

문서 저장소의 Markdown 문서를 웹 사이트로 만들고, 사이트에서 받은 제안을 해당 저장소의 GitHub 이슈로 등록한다. 문서 저장소에는 문서와 짧은 호출 워크플로 하나만 둔다.

**그림은 코드가 아니라 선언으로 적는다.** 무엇을 어떻게 보일지 적은 파일을 저장소에 두고, 문서에서는 링크만 건다. 빌더가 그 자리에 그림을 펼친다. 그래프는 Vega-Lite, 순서도는 Mermaid 같은 선언적 시각화 문법을 쓴다.

**docvenance가 사라져도 당신의 문서는 망가지지 않습니다.** 모든 글은 표준 Markdown으로 남고, 차트와 다이어그램(Vega-Lite, Mermaid)도 표준 선언 형식으로 적혀 있어 언제든 다른 도구에서 그대로 열 수 있습니다. [빌더가 없을 때 달라지는 것](about.md#docvenance가-없어도-문서는-남는다)

코드와 이슈는 [GitHub 저장소](https://github.com/Easy-H/docvenance)에 있다.

## 시작하기

코드를 다루지 않는다면 [코드를 몰라도 시작하기](setup/without-code.md)를 따라 한다. 브라우저만으로도 시작할 수 있다.

처음이라면 [문서 저장소에 사이트 붙이기](setup/getting-started.md)부터 읽는다. `site.yml` 하나를 추가하고 GitHub Pages를 켜면 된다.

`npx github:Easy-H/docvenance#v2 init`을 실행하면 필요한 파일이 만들어진다.

배포하기 전에 내 컴퓨터에서 바로 볼 수도 있다. 문서 저장소 폴더에서 실행한다([자세히](setup/preview.md)).

```sh
npx github:Easy-H/docvenance#v2 preview
```

## 문서

### 시작과 설정

| 문서 | 내용 |
| --- | --- |
| [코드를 몰라도 시작하기](setup/without-code.md) | GitHub 웹 화면에서 사이트를 만들고, GitHub Desktop과 VS Code로 글쓰기 |
| [문서 저장소에 사이트 붙이기](setup/getting-started.md) | `site.yml`, 워크플로 입력값, 목차 규칙 |
| [설정(configure.yaml)](setup/configuration.md) | 사이트 이름, 첫 화면, 색과 글꼴, CSS, 목차 순서 |
| [내 컴퓨터에서 미리 보기](setup/preview.md) | 저장할 때마다 새로고침되는 사이트로 보며 글쓰기 |
| [PR 검증](setup/pull-request.md) | 합치기 전에 배포 없이 빌드를 확인하고 미리보기 받기 |
| [검색](setup/search.md) | 절 단위 검색, 찾은 말 칠하기, 키보드 조작 |
| [사이트맵과 피드](setup/feed.md) | `sitemap.xml`, 바뀐 문서를 알리는 Atom 피드 |

### 글쓰기

| 문서 | 내용 |
| --- | --- |
| [수식, 각주, 표, 알림 상자, 체크리스트](writing/writing.md) | LaTeX 수식, 각주, 표 정렬, `> [!NOTE]`, `- [x]` |
| [상호 참조와 미리보기](writing/references.md) | 그림·표·수식·절 번호, `[@이름]`, 다른 문서 참조, 이 문서를 언급한 문서, 링크가 가리키는 문서와 파일의 미리보기 |
| [참고문헌](writing/bibliography.md) | BibTeX, `[@인용키]`, 문헌 목록 |
| [주장과 근거 비교](writing/claims.md) | 문헌마다 다른 주장과 이 연구의 판단을 표로 보이기 |
| [번역 문서](writing/translation.md) | `a.md`의 번역 `a.en.md`, 언어 고르기, 빠졌거나 오래된 번역 |

### 그림과 데이터

선언한 파일을 저장소에 두고 문서에서 링크하면 그 자리에 펼쳐진다. 소리와 영상을 뺀 나머지는 인쇄하거나 스크립트가 꺼졌을 때 쓸 정적 그림도 빌드할 때 만든다.

| 보일 것 | 적는 형식 | 문서에 적는 것 |
| --- | --- | --- |
| [표](visuals/csv-table.md) | CSV(`.csv`). 정렬, 필터, 내려받기가 붙고, `datapackage.json`에 적은 열 설명을 보인다 | 한 줄 링크 |
| [그래프](visuals/graph.md) | [Vega-Lite](https://vega.github.io/vega-lite/)(`.vl.json`), Vega(`.vg.json`) | 한 줄 링크 |
| [악보](visuals/score.md) | ABC(`.abc`), MusicXML(`.musicxml`, `.mxl`) | 한 줄 링크 |
| [화학식](visuals/chemistry.md) | mhchem | 수식 안의 `\ce{…}` |
| [분자 구조식](visuals/chemistry.md#구조식) | SMILES(`.smi`) | 한 줄 링크 |
| [관계도](visuals/graphviz.md) | Graphviz(`.dot`, `.gv`) | 한 줄 링크 |
| [3D 모델과 분자의 입체 구조](visuals/model.md) | glTF(`.glb`), STL(`.stl`), PDB(`.pdb`) | 한 줄 링크 |
| [Jupyter 노트북](visuals/notebook.md) | `.ipynb`. 저장된 출력을 보이고 실행하지 않는다 | 한 줄 링크 |
| [PDF, 소리, 영상](visuals/media.md) | `.pdf`, `.mp3`, `.mp4` 등 | 한 줄 링크 |
| [지도](visuals/map.md) | GeoJSON(`.geojson`), TopoJSON, KML, GPX | 한 줄 링크나 `geojson` 블록 |
| [순서도와 간단한 차트](visuals/mermaid.md) | [Mermaid](https://mermaid.js.org) | `mermaid` 블록 |
| [선언으로 안 되는 화면](visuals/graph.md#웹-페이지) | HTML(`.html`) | 한 줄 링크 |

데이터를 쓴 문서 아래에는 [근거 자료와 출처](visuals/data-usage.md)가 나온다.

### 인용과 판본

| 문서 | 내용 |
| --- | --- |
| [수정일, 인용, 저자 정보](citation/page-info.md) | 「인용」 버튼, 저자·ORCID·DOI·라이선스, `metadata`로 읽는 `CITATION.cff` |
| [정식 판본과 베타](citation/archive.md) | `version`으로 판을 고정하고, 앞 판과 비교하기 |
| [AI 도구용 안내](setup/llms.md) | `llms.txt`와 문서별 Markdown을 자동으로 만들기 |
| [정정과 철회](citation/corrections.md) | 고치거나 거둔 결과를 문서 위와 모은 페이지에 알리기 |
| [버전과 자료 묶음](citation/release.md) | 태그를 올리면 GitHub Release에 자료 ZIP을 붙이기, Zenodo로 DOI 받기 |
| [인쇄와 링크 미리보기](citation/print.md) | 「인쇄·PDF」 버튼, PDF로 저장할 때의 모습, 메신저 미리보기 |

### 제안 받기와 운영

| 문서 | 내용 |
| --- | --- |
| [제안하기](operation/feedback.md) | 제안이 이슈가 되는 흐름, 연락처 처리, 악용 방지 |
| [접수처 붙이기 ↗](https://github.com/apps/research-site-relay) | GitHub 앱 페이지로 이동한다. 「Install」을 눌러 제안을 받을 저장소를 고른다. 나머지 두 단계는 [제안하기](operation/feedback.md#접수처-붙이기)에 있다 |
| [접수처 직접 만들기](operation/relay-setup.md) | 자기 GitHub App과 Cloudflare Worker로 운영할 때만 |
| [포크해서 쓰기](operation/fork.md) | 빌더와 접수처를 자기 것으로 쓰기 |
| [외부 링크 검사](operation/link-check.md) | 바깥 사이트의 끊긴 주소를 필요할 때 찾기 |
