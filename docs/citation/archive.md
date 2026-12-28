# 정식 판본과 베타

`configure.yaml`의 `version`을 새 값으로 올려 배포하면 그때의 사이트를 정식 판본으로 고정한다. 인용한 주소는 뒤에 문서를 고쳐도 그대로 열리고, 그 뒤의 수정은 `/beta/`에 따로 보인다.

```yaml
version: 1.0          # 이 값을 바꾸면 새 판이 나온다. false면 판을 관리하지 않는다
```

`CITATION.cff`에서 번호를 관리하려면 그 경로를 `metadata`에 적는다. 그 파일에 `version`이 있으면 `configure.yaml`의 `version`보다 우선한다.

```yaml
metadata: CITATION.cff
```

`site.yml`에는 판을 저장할 권한과 배포가 겹치지 않게 하는 설정을 적는다.

```yaml
permissions:
  contents: write        # 발행한 판을 Release에 저장한다
  pages: write
  id-token: write
concurrency:
  group: pages
  cancel-in-progress: false   # 판을 저장하는 배포를 중간에 끊지 않는다
  queue: max
jobs:
  site:
    uses: Easy-H/docvenance/.github/workflows/build.yml@v2
```

## 주소

| 주소 | 내용 |
| --- | --- |
| `<사이트>/` | 마지막으로 발행한 판. 그 커밋의 원고를 지금 빌더로 다시 만든다 |
| `<사이트>/beta/` | 가장 최근 커밋. 검색 엔진에는 나오지 않는다 |
| `<사이트>/v/<판>/` | 발행한 때 그대로의 사이트 한 벌. 다시 만들지 않는다 |
| `<사이트>/versions/` | 판본 목록과, 판마다 앞 판과 달라진 내용 |

**판 번호는 있는데 첫 판을 아직 발행하지 못했으면**(권한이 없거나 원고에 잘못이 있을 때) 가장 최근 커밋을 `<사이트>/`에 보이고 「베타 · 아직 정식 판본이 없습니다」라고 적는다. 이때는 「인용」이 없다. 「베타 링크 복사」는 처음부터 `/beta/` 주소를 복사하므로, 발행한 뒤에도 그 링크는 최신 작업본을 가리킨다.

## 판이 나오는 때

| 판 번호 | 하는 일 |
| --- | --- |
| 처음 쓰는 값 | 그 값이 처음 적힌 커밋을 새 판으로 발행한다. 빌드에 잘못이 있으면 그 뒤에 처음 성공하는 커밋을 쓴다. 첫 판도 같다 |
| 마지막 판과 같음, 전에 쓴 값 | 새 판을 내지 않고 지금의 정식 판을 그대로 둔다 |
| `metadata`의 파일이 없거나 읽을 수 없음 | 위와 같다. 까닭은 빌드 기록에 적는다 |
| 없음, `version: false` | 판을 관리하지 않는다. 이미 낸 판이 있으면 새 판만 내지 않고 그대로 둔다 |

**판을 관리하지 않으면**(기본값) 가장 최근 커밋을 `<사이트>/`에 보이고, 「인용」에는 그 커밋의 주소가 들어간다. 「베타」 표시, `/beta/`, `/versions/`는 없다.

- `version: false`는 `metadata`의 `version`보다 우선한다.
- `metadata`의 경로는 문서 폴더에서 본 것이다. 저장소 맨 위의 파일은 `../CITATION.cff`처럼 적는다.
- `cff-version`, `preferred-citation`, DOI, git 태그는 판 번호로 보지 않는다.
- 판 번호를 올린 커밋과 그 뒤의 수정을 한꺼번에 올려도, 뒤의 수정은 그 판에 섞이지 않고 `/beta/`에만 보인다.
- 발행할 커밋에 끊긴 링크 같은 잘못이 있으면 발행하지 않는다. 고쳐서 올리면 그 판 번호로 발행한다.
- 워크플로에 `contents: write`가 없으면 배포는 하되 새 판을 내지 않고 알린다.

## 인용과 비교

- 정식 판의 「인용」에는 판 번호와 `<사이트>/v/<판>/…` 주소가 들어간다.
- 「앞 판과 비교」를 누르면 본문에서 더한 글과 뺀 글이 보이고, 이전·다음으로 옮겨 다닌다. 비교는 발행할 때 한 번만 만든다.
- 표와 그래프의 데이터 수정일을 누르면 앞 판에서 [바뀐 값](../visuals/csv-table.md#바뀐-값-보기)이 뜬다.
- 판 안의 링크와 검색은 그 판 안에 머문다.

## 정정과 철회

[정정과 철회](corrections.md)는 판 번호를 올리지 않아도 반영한다. 보관한 원문은 고치지 않고, 배포할 때마다 영향받은 판의 화면에 안내를 덧붙인다.

최신 원고에 잘못이 있어 배포가 막혔는데 공지를 먼저 내야 하면, `site.yml`에 수동 실행 입력을 더해 `notices_only`로 넘긴다. `/beta/`는 마지막으로 성공한 커밋에 두고 지금의 정정과 철회만 반영한다.

```yaml
on:
  push:
    branches: [main]
  workflow_dispatch:
    inputs:
      notices_only:
        description: 정정과 철회만 반영
        type: boolean
        default: false
jobs:
  site:
    uses: Easy-H/docvenance/.github/workflows/build.yml@v2
    with:
      notices_only: ${{ inputs.notices_only || false }}
```

## 저장

발행한 판은 문서 저장소의 GitHub Release에 저장한다. 직접 만들거나 올릴 것은 없다.

- 새 판을 발행하면 `edition/<판>` 태그의 Release(「1.0 판」)가 생기고 `site-archive-<판 수>.zip`이 붙는다. ZIP 하나에 지금까지의 모든 판이 담겨, 배포할 때는 가장 최근의 것만 받는다. 일반 수정 배포는 Release를 만들지 않는다.
- 이 Release와 `edition/` 태그는 지우지 않는다. 지우면 인용한 주소가 열리지 않는다. 태그는 있는데 판을 찾을 수 없거나 Release 목록을 읽지 못하면 배포하지 않는다.
- 초안에 ZIP을 다 올린 뒤 공개하므로, 저장소 설정에서 [Release 변경 방지](https://docs.github.com/en/code-security/concepts/supply-chain-security/immutable-releases)를 켜 둘 수 있다.
- ZIP은 판을 낼 때마다 커진다. Release의 첨부파일은 하나에 2GiB까지인데, 그 전에 Pages의 1GB에 걸린다.
- 문서의 HTML을 여는 작업에는 쓰기 권한을 주지 않고, 저장만 하는 작업이 따로 쓴다.
- `main`의 기록을 고쳐 써도 `edition/` 태그가 있어 발행한 커밋이 남는다.
- 여러 판이 똑같이 쓰는 파일(CSV·TSV, PDF, 이미지, 사이트의 CSS·JS·지도 바탕)은 `v/_objects/<내용 해시>/<파일 이름>`에 한 번만 둔다. SVG와, 그래프·웹 페이지·`theme.css`가 읽는 파일은 판마다 원래 경로대로 담는다.
- 빌드할 때마다 함께 쓰는 파일이 모두 있고 내용이 그대로인지 확인한다. 빠졌거나 달라졌으면 배포하지 않는다.
- 바깥 주소에서 불러오는 것(CDN 라이브러리, 외부 이미지)은 보관하지 않는다.

## 전에 쓰던 방식에서 옮기기

- `CITATION.cff`만 두던 저장소는 `configure.yaml`에 `metadata: CITATION.cff`를 적는다. 적지 않으면 판 번호, 저자, DOI, 라이선스를 읽지 않고 빌드 기록에 알린다. 적기 전에 낸 판은 그때처럼 `CITATION.cff`를 읽어 다시 만든다.
- `archive_versions` 입력은 없어졌다. `site.yml`에 적혀 있으면 지운다.
- 전에 보관한 `<사이트>/v/<커밋>/` 페이지는 그대로 열린다. `site-archive` 브랜치에 있던 것은 첫 판을 발행할 때 ZIP에 함께 담는다. 더는 브랜치에 쓰지 않으므로, 첫 판의 Release가 생기고 옛 주소가 열리는 것을 확인한 뒤에는 브랜치를 지워도 된다.
- 타임머신은 없어졌다. `configure.yaml`의 `time_machine`은 있어도 빌드가 실패하지 않는다. 타임머신으로 복사한 `?v=<커밋>` 주소는 최신 정식 판을 열고, 그 판이 아니라는 것과 GitHub의 그 커밋을 알린다.

## 용량이 모자랄 때

GitHub Pages 사이트는 1GB까지다. 빌드할 때마다 실행 요약에 전체 크기를 최신 사이트와 보관한 판으로 나누어 적는다. 700MB부터는 큰 파일과 내용이 같은 파일을 함께 알리고, 1GB를 넘으면 배포하지 않는다. 그때는 직전에 배포한 사이트가 그대로 남는다.

1. [내려받기만 하는 자료를 Release로 옮긴다](release.md#사이트에는-넣지-않을-자료).
2. 그래도 모자라면 이 저장소의 사이트를 그대로 두고, 새 저장소에서 연구를 이어 간다. 인용한 주소가 바뀌지 않는다.

---

[← 기능 차례](../../README.md#문서)
