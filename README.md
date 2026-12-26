# research-site-kit

연구 저장소의 Markdown 문서를 웹 사이트로 만들고, 사이트에서 받은 제안을 해당 저장소의 GitHub 이슈로 등록한다. 연구 저장소에는 문서와 짧은 호출 워크플로 하나만 둔다.

```
.github/workflows/build.yml  재사용 워크플로. 연구 저장소가 호출하면 사이트를 만들어 그 저장소의 GitHub Pages에 올린다
site/                        사이트 빌더(build.py와 기능별 모듈, template.html, assets/). 목차 자동 생성, 검색, 오른쪽 아래 「!」 제안하기
relay/                       접수처(Cloudflare Worker). 폼 내용을 받아 이슈를 만든다
```

## 흐름

```
연구 저장소에 push
  → 연구 저장소의 site.yml이 build.yml 호출
  → 사이트 빌드, https://easy-h.github.io/<저장소>/ 에 배포

사이트의 제안하기 폼
  → relay(/submit): 저장소 허용 목록, 페이지 주소, 출처, 요청 수 확인
  → 그 저장소에 「제안」 라벨로 이슈 생성
```

- 폼은 페이지가 속한 저장소 이름을 함께 보낸다. relay는 그 저장소가 `ALLOWED_REPOS`에 있고, 요청 출처가 `ALLOWED_ORIGINS`에 맞고, 페이지 주소가 그 저장소의 사이트(`<출처>/<저장소>/`)일 때만 이슈를 만든다.
- `ALLOWED_ORIGINS`는 쉼표로 여러 개를 적고, 하위 도메인 자리에 `*`를 쓸 수 있다(`https://*.github.io`). github.io 사이트는 저장소 주인의 사이트(`https://<주인>.github.io`)에서 온 요청만 그 저장소에 접수한다.
- 연락처는 제출자가 「공개 이슈에 함께 올리는 데 동의」를 체크했을 때만 받고, 이슈 본문에 넣는다. 체크하지 않으면 보내지도 저장하지도 않는다.
- 접수처 주소는 사이트에 그대로 드러난다. GitHub App의 개인 키(또는 토큰)는 Cloudflare의 비밀 값에만 있다. 악용은 출처 확인, 앱 설치 여부, 요청 수 제한(1분에 IP별 5건, 저장소별 30건, 전체 120건), 숨김 칸으로 막는다.

## 연구 저장소에 사이트 붙이기

1. `.github/workflows/site.yml`을 추가한다.

   ```yaml
   name: 문서 사이트
   on:
     push:
       branches: [main]
     workflow_dispatch:
   permissions:
     contents: read
     pages: write
     id-token: write
   concurrency:
     group: pages
     cancel-in-progress: true
   jobs:
     site:
       uses: Easy-H/research-site-kit/.github/workflows/build.yml@main
       with:
         # 제안 접수처 주소. 이 줄이 없으면 제안하기(「!」) 버튼이 나오지 않는다.
         feedback_endpoint: https://research-site-relay.revulet.workers.dev
   ```

2. 저장소 Settings → Pages에서 Source를 「GitHub Actions」로 고른다(무료 계정은 공개 저장소에서만 된다).
3. 제안을 받으려면 [접수용 GitHub App](https://github.com/apps/research-site-relay)을 그 저장소에 설치한다(이미 설치한 계정이면 앱의 Repository access에 저장소를 추가한다). 저장소에 「제안」 라벨도 만들어 둔다. 누구나 자기 저장소에 설치해 쓸 수 있고, 사이트는 `<주인>.github.io/<저장소>/`에 있어야 한다.

워크플로 입력값

| 입력 | 기본값 | 뜻 |
| --- | --- | --- |
| `feedback_endpoint` | 비어 있음 | 제안 접수처 주소. 비우면 제안하기 버튼과 모달을 넣지 않는다 |
| `site_repository` | `Easy-H/research-site-kit` | 빌더를 가져올 저장소. 포크했다면 포크한 저장소 |
| `site_ref` | `main` | 빌더의 브랜치나 태그 |
| `archive_versions` | `false` | 인용한 시점의 페이지를 보관한다(아래 「판 보관」) |

목차는 폴더 구조로 만든다. 폴더의 `README.md`가 그 폴더의 첫 페이지이고 H1이 절 이름이 된다. README가 없는 폴더는 `site/build.py`의 `FOLDER_NAMES`(cases→사례, sources→자료 등)를 쓴다. 페이지 이름은 문서의 H1이다.

## 타임머신

`configure.yaml`에서 `time_machine.enabled`를 켜면 제목 아래에 「타임머신」 버튼이 생겨 문서의 이전 판을 보고 비교할 수 있다. Git 기록만 쓰므로 브랜치나 쓰기 권한이 필요 없고, 켜기 전의 판도 나온다.

- 이름이 바뀐 문서도 이어서 찾는다(`git log --follow`). 판이 하나뿐이면 버튼이 나오지 않는다. git 기록이 없거나 일부만 받은 폴더에서 만들 때도 마찬가지다.
- 「변경 내용 표시」를 켜면 바로 앞 판과 비교해 더한 글은 초록, 뺀 글은 취소선으로 보인다. 낱말의 절반 넘게 바뀐 판은 「크게 재구성됨」으로 적고 색칠하지 않는다. 바뀐 글자가 30자 이하면 「작은 수정」이다.
- 글, 표, 각주, 수식, Mermaid, `csv table`, 참고문헌은 그 커밋의 내용으로 보인다. 이미지와 `python run`, `js run`, `js static`은 자리만 보이고 GitHub의 그 판으로 연결한다. 옛 코드는 실행하지 않는다.
- 판마다 주소(`문서주소/?v=<커밋>`)가 있고 「인용」에 이 주소가 들어간다. 목록에는 최근 30개와 첫 판만 나오지만 나머지 판도 주소로는 열린다.
- 판 데이터는 버튼을 누르거나 `?v=` 주소로 들어왔을 때만 내려받고, 사이트 검색에는 넣지 않는다. 옛 판의 끊긴 링크는 GitHub의 그 커밋으로 잇고 경고로 세지 않는다.
- 문서에서 지운 내용도 이전 판에서 보인다. 보이지 않게 하려면 그 내용이 든 커밋을 모두 `hide_commits`에 적는다. 사이트에서만 빠지고 GitHub의 Git 기록에는 남는다.
- 옛 판도 지금 빌더로 만든다. 그때의 그림과 화면까지 그대로 남기려면 「판 보관」을 쓴다.
- `main`의 기록을 고쳐 쓰면(강제 푸시) 커밋이 바뀌어 전에 인용한 주소가 최신 판으로 열린다.

## 판 보관

문서가 바뀐 뒤에도 인용한 시점의 페이지를 그림과 실행 결과까지 그대로 열 수 있게 한다. 글만 남으면 되는 저장소는 타임머신으로 충분하다. 연구 저장소의 `site.yml`에서 권한과 입력값을 바꾼다.

```yaml
permissions:
  contents: write        # read에서 바꾼다. 판을 브랜치에 저장하는 데 쓴다
  pages: write
  id-token: write
jobs:
  site:
    uses: Easy-H/research-site-kit/.github/workflows/build.yml@main
    with:
      archive_versions: true
```

- 본문이나 본문이 쓰는 그림·데이터가 바뀐 채 배포될 때마다 그 페이지를 `<사이트>/v/<커밋>/<페이지>/`에 보관하고, 「인용」에 그 주소를 넣는다. 켜기 전의 판은 만들지 않는다.
- 보관한 페이지 위에는 언제의 판인지와 최신 판 링크가 나온다. 검색 엔진에는 나오지 않게 한다.
- 판은 연구 저장소의 `site-archive` 브랜치에 쌓인다. 이 브랜치를 지우면 인용한 주소가 열리지 않는다. 문서의 코드를 실행하는 작업에는 쓰기 권한을 주지 않고, 저장만 하는 작업이 따로 쓴다.
- 실행할 때마다 결과가 달라지는 코드(난수, 현재 시각)가 있으면 배포할 때마다 새 판이 생긴다. 난수의 시드를 고정한다.
- 바깥 주소에서 불러오는 것(CDN 라이브러리, 외부 이미지)은 보관하지 않는다. `js run` 코드가 읽는 데이터 파일은 경로를 글자 그대로 적었을 때만 함께 보관한다.
- GitHub Pages 사이트는 1GB까지다. 보관한 판이 700MB를 넘으면 빌드가 알린다.

## 설정(configure.yaml)

연구 저장소 맨 위에 `configure.yaml`을 두면 빌더가 읽는다. 파일이 없거나 항목을 빼면 기본값을 쓴다. 이 파일은 사이트에 올라가지 않는다.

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
number_sections: false            # true면 절 제목(H2부터)에 1, 1.1 같은 번호를 붙인다
python_requirements: analysis/requirements.txt  # ```python run 블록이 쓰는 추가 패키지
```

- 모르는 설정이나 없는 문서를 적으면 빌드가 경고를 내고 실패한다.

## 사이트 빌더

- 사이트 생성기(MkDocs 등)를 쓰지 않고 `site/build.py`가 직접 만든다. 외부 패키지는 Markdown 변환용 `markdown-it-py`, 수식 문법용 `mdit-py-plugins`, 설정 파일용 `pyyaml`이다(`site/requirements.txt`).
- `markdown-it-py`는 GitHub과 같은 CommonMark 기준이라 2칸 들여쓴 하위 목록, 표, `\~`가 저장소 화면과 같게 나온다.
- 수식(LaTeX)은 GitHub과 같은 문법을 받는다. 문장 안은 `$...$`, 따로 한 줄은 `$$...$$`, 코드 블록은 ```` ```math ````다. 브라우저에서 [KaTeX](https://katex.org)가 그리며, KaTeX(jsDelivr CDN, 버전과 무결성 해시 고정)는 수식이 있는 페이지에서만 불러온다. `$5`처럼 숫자에 붙은 `$`는 수식으로 보지 않는다. 문장에 `$`를 그대로 쓰려면 `\$`로 쓴다.
- 제목 아래에 최종 수정일, 변경 이력(GitHub), 원문 링크를 넣는다. 날짜는 그 문서가 마지막으로 바뀐 커밋의 날짜이고, 오타나 서식만 고친 커밋도 포함한다. git 기록이 없거나 일부만 받은(shallow) 폴더에서 만들면 날짜와 변경 이력을 뺀다.
- 제목 아래 「인용」을 누르면 인용문과 BibTeX가 나오고 복사할 수 있다. 문서는 계속 바뀌므로, 사이트 주소와 함께 인용한 판의 주소를 넣는다. 판을 보관하면 그때의 페이지, 타임머신을 켰으면 그 판을 여는 주소(`?v=<커밋>`), 둘 다 아니면 마지막으로 바뀐 커밋의 GitHub 원문이다.
- 저자(소속, ORCID), DOI, 라이선스를 `configure.yaml`에 적으면 제목 아래에 나오고, 검색 엔진과 Zotero가 읽는 정보(`citation_*`, JSON-LD)로도 들어간다. 문서마다 다르면 문서 맨 위에 적는다. 적은 항목만 `configure.yaml`보다 우선한다.

```markdown
---
authors:
  - {name: 홍길동, orcid: 0000-0002-1825-0097, affiliation: ○○대학교}
doi: 10.5281/zenodo.1234567
license: CC-BY-4.0
---

# 문서 제목
```

  - 머리말에서는 `authors`, `doi`, `license`만 읽고 다른 항목은 무시한다. ORCID(검사 숫자까지)와 DOI의 형식이 틀리면 빌드가 실패한다.
- 메신저나 SNS에 문서 주소를 붙이면 제목과 설명이 미리보기로 나온다. 설명은 문서 앞부분의 문단과 목록에서 150자까지 가져온다. 이미지는 넣지 않는다.
- 인쇄하거나 PDF로 저장하면 상단바, 목차, 버튼을 빼고 본문만 밝은 색으로 찍는다. 접어 둔 코드와 인용 정보는 빠지고, 펼쳐 두면 함께 찍힌다. `js run` 결과는 대체 그림(`fallback`)이 있으면 그 그림을, 없으면 읽는 사람이 바꾼 값 그대로 찍는다(아직 실행이 끝나지 않았거나 실패했으면 대기 그림). 어두운 테마에서는 글자·축·격자 같은 무채색만 밝은 바탕에 맞게 바꾸고 데이터 색은 그대로 둔다(캔버스에 그린 결과는 어두운 바탕째 찍는다).
- 각주는 GitHub과 같은 문법이다. 본문에 `[^이름]`을 달고 문서 아무 곳에나 `[^이름]: 내용`을 적으면, 번호는 나온 순서대로 붙고 내용은 문서 끝에 모인다. 내용 안에도 링크를 쓸 수 있다. 내용이 없는 각주가 있으면 빌드가 경고를 내고 실패한다. `[^이름]`을 글자 그대로 보이려면 코드(`` ` ``)로 감싼다.
- 그림, 표, 수식, 절에 이름을 붙이면 번호가 문서 순서대로 매겨지고, 본문에 `[@이름]`을 적으면 「그림 1」 같은 링크가 된다. 순서를 바꾸면 번호도 함께 바뀐다.

`````markdown
[@fig-map]과 [@tbl-ops]을 [@eq-re]로 비교한다. 자료는 [@sec-data]에 적었다.

![구장 위치](map.png){#fig-map}

| 팀 | OPS |
| --- | --- |
| 삼성 | .780 |

: 팀별 OPS {#tbl-ops}

$$
E = mc^2
$$ (eq-re)

## 자료 {#sec-data}

```js run id=fig-loss caption="학습 손실"
display('…')
```
`````

  - 이름을 붙이는 곳

    | 대상 | 쓰는 법 | 참조에 나오는 글 |
    | --- | --- | --- |
    | 이미지 | 이미지만 있는 문단 끝에 `{#이름}`. 대괄호 안의 글이 설명이 된다 | 그림 1 |
    | `python run`, `js run`, `js static`, `mermaid` | 머리글에 `id=이름 caption="설명"`. `caption`이 있어야 번호가 붙는다 | 그림 1. 이름이 `tbl-`로 시작하면 표 1 |
    | Markdown 표 | 표 다음에 한 줄을 비우고 `: 설명 {#이름}` | 표 1 |
    | 수식 | `$$ … $$ (이름)`이나 ```` ```math id=이름 ```` | 식 (1) |
    | 절(H2부터) | 제목 끝에 `{#이름}`. 이 이름이 절의 주소(`#이름`)가 된다 | 「절 제목」. `number_sections: true`면 1.2절 |

  - 이름에는 글자, 숫자, `_`, `-`를 쓴다. 없는 이름이나 번호가 없는 것을 참조하거나 이름이 겹치면 빌드가 실패한다. 번호와 참조는 한 문서 안에서만 통한다.
  - 조사는 바꾸지 않는다. 번호가 바뀌면 「그림 1을」이 「그림 2을」이 될 수 있으니 순서를 바꾼 뒤 확인한다.
  - 저장소 화면(GitHub)에서는 `[@이름]`과 `{#이름}`이 글자 그대로 보인다. `[@이름]`을 사이트에서도 그대로 보이려면 코드(`` ` ``)로 감싼다.
- 참고문헌은 BibTeX 파일에 모아 `configure.yaml`의 `bibliography`에 적고, 본문에서 `[@인용키]`로 인용한다. 인용한 문헌의 목록은 문서 끝에 자동으로 붙는다.

    | 쓰는 법 | 나오는 글 |
    | --- | --- |
    | `[@kim2024]` | (홍길동·김철수, 2024) |
    | `[@kim2024, 45쪽; @smith2001]` | (홍길동·김철수, 2024, 45쪽; Smith et al., 2001) |
    | `홍길동[-@kim2024]은` | 홍길동(2024)은 |

  - 목록은 한글·한자 문헌, 로마자 문헌 순서다. 저자와 연도가 같으면 2024a, 2024b로 나눈다. 문서 끝에 `## 참고문헌` 제목을 직접 적어 두면 그 아래에 붙는다.
  - 한글 저자는 `홍, 길동 and 김, 철수`나 `홍길동 and 김철수`로, 단체는 `{세계보건기구}`처럼 중괄호로 감싸 적는다.
  - 서식은 하나뿐이다(한글 문헌은 「논문」 『학술지』, 로마자 문헌은 APA와 비슷한 꼴). 학술지별 서식(CSL)은 지원하지 않는다.
  - 그림이나 표의 이름과 인용 키가 겹치거나, 없는 키를 인용하거나, `.bib`에 읽을 수 없는 항목이 있으면 빌드가 실패한다.
- CSV를 표로 보이려면 ```` ```csv table ````이라고 적는다. 머리글을 눌러 정렬하고, 낱말로 행을 거르고, 원본을 내려받을 수 있다.

````markdown
```csv table file=../data/bunt-by-ops.csv id=tbl-bunt caption="OPS별 번트 기대 득점"
```
````

  - `file`은 문서 기준 상대 경로다. `file` 없이 블록 안에 CSV를 직접 적어도 된다. `.tsv`는 탭으로 나눈다. UTF-8과 CP949(한국어 엑셀)를 읽는다.
  - 1,000행까지만 페이지에 넣고 넘으면 그렇다고 표시한다. 정렬과 필터도 이 안에서만 한다. 표의 내용은 사이트 검색에 넣지 않는다.
- 각주 번호나 `[@이름]` 링크에 마우스를 올리거나 키보드로 옮겨 가면 각주, 참고문헌, 그림, 표, 수식, 절의 첫 문단이 그 자리에 뜬다. 터치 화면에서는 한 번 누르면 미리보기가 뜨고 「본문에서 보기」로 이동한다. Esc로 닫는다. 동적 그림은 지금 화면에 보이는 모습 그대로 뜨지만 조작할 수는 없다.
- 본문 표는 머리글을 눌러 정렬한다. 누를 때마다 오름차순 → 내림차순 → 원래 순서다. 열의 값이 모두 숫자로 시작하면(`0.193`, `−0.267`, `9.65(이름)`) 숫자로, 아니면 한국어 순서로 비교하고, 빈 칸은 맨 뒤에 둔다. 따로 설정할 것은 없다.
- [Mermaid](https://mermaid.js.org) 블록(```` ```mermaid ````)을 그린다. 순서도·시퀀스 같은 다이어그램과 차트(`xychart`의 막대·꺾은선, `pie`)를 쓸 수 있다. Mermaid(13.0.0, jsDelivr CDN, 버전과 무결성 해시 고정)는 이 블록이 있는 페이지에서만 불러오고, 테마를 바꾸면 그 색으로 다시 그린다. 문법이 틀리면 그 자리에 Mermaid의 오류 문구가 보인다.

````markdown
```mermaid
xychart
    title "번트 기대 득점 변화"
    x-axis "현재 타자 OPS" [".000", ".351", ".724", "1.122", "1.552"]
    y-axis "번트 - 강공" -0.7 --> 0.5
    line "KBO 2025" [0.298, 0.097, -0.104, -0.307, -0.511]
    line "MLB 2025" [0.282, 0.089, -0.105, -0.300, -0.495]
```
````

  - 계열마다 `line "이름" [...]`, `bar "이름" [...]`처럼 이름을 붙이면 범례가 생긴다. 계열 색은 정해진 순서의 8색이다(색각 이상에서도 이웃한 계열이 구분되도록 고른 순서, 어두운 테마 색 따로).
  - `bar` 계열이 여럿이면 나란히 놓이지 않고 겹쳐 그려진다. 막대는 한 계열만 쓰고, 여러 계열은 `line`이나 표로 보인다.
  - 한글이나 기호가 든 항목은 `"삼성"`처럼 따옴표로 감싼다.
  - 값은 블록 안에 직접 적는다(CSV를 읽지 않는다). GitHub에서도 Mermaid를 그리지만 GitHub의 Mermaid 판에 따라 `xychart`의 계열 이름 같은 새 문법은 안 될 수 있다.
- 코드 블록에 ```` ```python run ````이라고 적으면 빌드할 때 실행해 결과를 그 자리에 넣는다. 그냥 ```` ```python ````은 실행하지 않는다.

````markdown
```python run
import pandas as pd
import matplotlib.pyplot as plt

d = pd.read_csv('../data/bunt-by-ops.csv')
for env, g in d.groupby('env'):
    plt.plot(g['ops'], g['actual_d_re'], marker='o', label=env)
plt.axhline(0, linewidth=1)
plt.legend()
display(d.head())
```
````

  - 작업 폴더는 그 문서가 있는 폴더라서 저장소 안의 CSV를 상대 경로로 읽는다.
  - 한 문서의 블록은 차례로 같은 이름 공간에서 돈다. 앞 블록에서 만든 변수를 뒤 블록에서 쓸 수 있다.
  - `print`는 글로, `display(값)`은 표(DataFrame·Series)나 글로 넣는다. matplotlib 그림은 `plt.show()` 자리나 블록 끝에서 SVG로 저장한다. 글자는 SVG의 글자로 남아 본문 글꼴로 보인다.
  - 같은 코드를 밝은·어두운 테마로 두 번 그려(색, 글자색, 격자) 테마를 바꾸면 그림도 바뀐다. 계열 색은 Mermaid와 같은 8색 순서다.
  - 결과 아래 「코드 보기」를 누르면 코드가 보인다.
  - 오류가 나면 빌드가 실패하고 어느 문서 몇 행의 블록인지와 오류 내용을 보여 준다.
  - 워크플로는 문서에 이 블록이 있을 때만 matplotlib·pandas·numpy와 한글 글꼴(Noto Sans CJK)을 설치한다. 다른 패키지가 필요하면 `configure.yaml`의 `python_requirements`에 requirements 파일 경로를 적는다. 로컬에서는 같은 패키지를 직접 설치한다.
  - 코드는 GitHub Actions에서 push할 때마다 저장소 권한으로 실행된다. 저장소에 쓸 수 있는 사람만 넣을 수 있지만, 남이 보낸 PR의 코드를 합치기 전에 읽어 본다.
- 코드 블록에 ```` ```js run ````이라고 적으면 방문자의 브라우저에서 실행한다. 슬라이더처럼 읽는 사람이 값을 바꿔 보는 그림에 쓴다.

````markdown
```js run
import * as Plot from 'https://cdn.jsdelivr.net/npm/@observablehq/plot@0.6.19/+esm'

const rows = await csv('../data/bunt-by-ops.csv')
display(Plot.lineY(rows, { x: 'ops', y: 'actual_d_re', stroke: 'env' })
  .plot({ color: { range: theme.palette, legend: true } }))
```
````

  - 코드는 모듈로 돌아 `import`(CDN 주소)와 `await`를 쓸 수 있다.
  - 쓸 수 있는 값: `el`(결과가 들어갈 요소), `display(값)`(DOM 요소는 그대로, 객체 배열은 표, 문자열은 문단, 나머지는 JSON), `csv(경로)`·`json(경로)`·`text(경로)`(문서 기준 상대 경로, CSV는 숫자를 숫자로 바꾼다), `load(이름)`(아래), `theme`(`dark`, `palette`, `fg`, `soft`, `bg`, `line`, `accent`).
  - 테마를 바꾸면 다시 실행한다. 오류는 그 자리에 「실행 오류」로 보인다(대체 그림이 있으면 그 그림과 함께).
  - 빌드할 때도 Chrome으로 한 번 실행해, 그 결과(처음 화면)를 대기 그림으로 넣는다. 실행이 끝날 때까지, 그리고 스크립트가 꺼져 있거나 실패했을 때 보인다. 만들지 못하면 알리기만 하고 대기 그림 없이 배포한다. 따로 그린 그림을 쓰려면 아래 `fallback`을 적는다.
  - 코드는 사이트를 여는 사람의 브라우저에서 사이트 권한으로 돈다. 믿을 수 있는 주소의 라이브러리만 불러온다.
- 움직일 필요가 없는 그림을 JavaScript로 그리려면 ```` ```js static ````이라고 적는다. 빌드할 때만 실행하고, 읽는 사람에게는 결과만 보낸다.

````markdown
```js static id=fig-bunt caption="번트 기대 득점 변화"
import * as Plot from 'https://cdn.jsdelivr.net/npm/@observablehq/plot@0.6.19/+esm'

const rows = await csv('../data/bunt-by-ops.csv')
display(Plot.lineY(rows, { x: 'ops', y: 'actual_d_re', stroke: 'env' })
  .plot({ color: { range: theme.palette, legend: true } }))
```
````

  - 쓸 수 있는 값은 `js run`과 같다. 옵션은 `id`와 `caption`이다. 오류가 나거나 결과가 없으면 빌드가 실패한다.
  - `js static`의 결과와 `js run`의 대기 그림은 밝은·어두운 테마로 한 번씩 만든다. SVG, 표, 글은 그대로 넣고, 캔버스와 iframe은 PNG로 찍는다. 슬라이더 같은 입력 칸은 누를 수 없는 상태로 들어간다.
  - 결과 밖(`document.head` 등)에 넣은 스타일은 담기지 않는다. 필요한 `<style>`은 결과 안에 넣는다.
  - 한 페이지의 블록이 60초 안에 끝나지 않으면 오류로 본다. 라이브러리 주소(CDN)가 응답하지 않을 때도 마찬가지다.
  - 워크플로가 필요할 때만 `playwright`를 설치하고 GitHub Actions에 들어 있는 Chrome을 쓴다. 로컬에서는 Chrome이 있으면 `pip install playwright`만 하면 된다.
  - 이 코드도 `python run`처럼 GitHub Actions에서 실행된다. 남이 보낸 PR의 코드를 합치기 전에 읽어 본다.
- Python 계산 결과를 JavaScript 그림에 넘기고, 같은 데이터로 그린 정적 그림을 대체 그림으로 둘 수 있다.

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
- 디자인은 `site/assets/style.css` 맨 위의 변수(글꼴, 본문 폭, 색)에서 바꾼다. 화면 동작(테마, 검색, 목차·맨 위·맨 아래 버튼, 제안하기)은 `site/assets/site.js`에 있다.
- CSS·JS 주소에는 내용에 따라 바뀌는 `?v=` 값이 붙는다. GitHub Pages가 파일을 10분 동안 캐시해도 배포 직후 예전 CSS가 섞이지 않는다.
- 제안하기 모달은 저장소의 「제안」 이슈를 GitHub API로 읽어, 이 문서에 들어온 제안을 보여 주고 버튼에 건수를 표시한다. 이슈 본문의 `<!-- doc: 경로 -->`(접수처가 넣는다)나 페이지 주소로 문서를 구분한다. 방문자마다 GitHub API를 시간당 60번까지 부를 수 있어 목록은 5분 동안 브라우저에 저장해 둔다.

## 처음 설정

1. **research-site-kit 공개**: 연구 저장소의 워크플로가 이 저장소를 내려받으므로 공개 저장소여야 한다. 비밀 값은 들어 있지 않다.
2. **GitHub App**: Settings → Developer settings → GitHub Apps → New GitHub App.
   - Homepage URL은 이 저장소 주소면 된다. Webhook의 Active는 끈다.
   - 권한은 Repository permissions의 Issues: Read and write만 준다.
   - 여러 계정이나 조직의 저장소에서 받으려면 설치 범위를 「Any account」로 한다. 「Only on this account」는 앱 주인의 저장소에만 설치된다. 이때 남도 앱을 설치해 이 접수처를 쓸 수 있다. 막으려면 `ALLOWED_REPOS`에 받을 저장소만 적는다.
   - 만든 뒤 App ID를 `relay/wrangler.toml`의 `GITHUB_APP_ID`에 적는다. 공개돼도 되는 값이다.
   - Private keys에서 키를 만들어 내려받고 PKCS#8로 변환한다. 키 파일은 저장소에 넣지 않는다.

     ```sh
     openssl pkcs8 -topk8 -nocrypt -in 내려받은-키.pem -out app-key.pem
     ```

   - Install App에서 대상 저장소가 있는 계정과 조직마다 설치하고, Only select repositories로 대상 저장소만 고른다.
   - 앱 대신 토큰을 쓰려면 `GITHUB_APP_ID`를 비워 두고 fine-grained 토큰(Issues: Read and write)을 `GITHUB_TOKEN`으로 넣는다. 토큰 하나로는 한 계정(또는 조직)의 저장소만 받을 수 있다. 토큰은 `ALLOWED_REPOS`에 적은 저장소에만 쓴다. 둘 다 있으면 앱을 쓰고, 앱 인증이 실패할 때만 토큰을 쓴다.
3. **Cloudflare Worker 배포**(무료 등급으로 충분하다)
   - Cloudflare 대시보드 → Workers & Pages → Create → Import a repository에서 research-site-kit을 고른다.
   - Worker 이름은 `relay/wrangler.toml`의 `name`과 같은 `research-site-relay`로 한다.
   - 빌드 설정: Root directory `relay`(화면에 바로 보이지 않으면 고급 설정을 펼친다), Deploy command `npx wrangler deploy`. Build watch paths가 있으면 `relay/*`로 둔다.
   - 배포 뒤 Worker의 Settings → Variables and Secrets에서 `GITHUB_APP_PRIVATE_KEY`를 **Secret** 유형으로 넣는다. 값은 변환한 `app-key.pem`의 내용 전체다. 넣은 뒤 내려받은 키와 변환한 키 파일은 지운다.
   - 공개돼도 되는 설정(`GITHUB_APP_ID`, `ALLOWED_REPOS`, `ALLOWED_ORIGINS`)과 요청 수 제한은 `relay/wrangler.toml`에 있다. 바꾸려면 이 파일을 고쳐 push한다.
   - 주소는 `https://research-site-relay.<계정 서브도메인>.workers.dev`다. `/health`가 `{"ok":true}`를 돌려주면 된다.
   - 대시보드 대신 터미널로 하려면 `cd relay && npm install && npx wrangler login && npx wrangler deploy && npx wrangler secret put GITHUB_APP_PRIVATE_KEY < app-key.pem`.
4. **접수처 주소 넣기**: 연구 저장소의 `site.yml`에 `with: feedback_endpoint: <Worker 주소>`를 넣고 push한다.

## 포크해서 쓰기

research-site-kit을 포크하면 빌더와 접수처를 자기 것으로 쓸 수 있다. 접수처 주소는 research-site-kit이 아니라 각 연구 저장소의 `site.yml`에 있으므로, 포크에는 원래 저장소의 접수처가 따라가지 않는다.

1. research-site-kit을 포크하고 공개 저장소로 둔다.
2. 연구 저장소의 `site.yml`에서 `uses:`의 저장소를 포크로 바꾸고, `with:`에 `site_repository: <내 계정>/research-site-kit`를 넣는다(빌더 파일도 포크에서 가져오게).
3. 제안을 받지 않을 거면 `feedback_endpoint`를 넣지 않는다. 그러면 「!」 버튼이 나오지 않고, 접수처를 따로 만들 필요도 없다.
4. 제안을 받으려면 위 「처음 설정」의 2\~3을 자기 계정으로 하고, `relay/wrangler.toml`의 `GITHUB_APP_ID`를 자기 앱으로 바꾼다. 사이트가 github.io에 있으면 `ALLOWED_ORIGINS`는 그대로 둬도 된다.

## 로컬에서 확인

```sh
# 사이트(--endpoint를 빼면 제안하기 버튼 없이 만든다)
pip install -r site/requirements.txt
pip install matplotlib pandas numpy   # ```python run 블록이 있을 때
pip install playwright                # ```js run, ```js static 블록이 있을 때(Chrome 필요)
python3 site/build.py --docs ../manchurian-expansion --repo Easy-H/manchurian-expansion --endpoint https://research-site-relay.revulet.workers.dev
python3 -m http.server -d _build/site   # http://localhost:8000

# 접수처(이슈를 만들지 않고 만들 내용을 응답으로 돌려준다)
cd relay
npm install
npm run dev   # http://localhost:8787
```
