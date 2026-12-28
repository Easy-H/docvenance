# PR 검증

PR을 합치기 전에 배포 없이 사이트를 만들어 본다. 찾을 수 없는 링크, 없는 인용 키, 그래프가 읽는 데이터 파일이 없는 것처럼 배포를 막는 문제가 있으면 PR의 검사가 실패한다.

## 붙이기

문서 저장소에 `.github/workflows/check.yml`을 추가한다. 배포용 `site.yml`은 그대로 둔다.

```yaml
name: 문서 검증
on:
  pull_request:
permissions:
  contents: read
concurrency:
  group: check-${{ github.ref }}
  cancel-in-progress: true
jobs:
  check:
    uses: Easy-H/docvenance/.github/workflows/build.yml@v2
    with:
      deploy: false
```

- `site.yml`에 `pull_request`를 더하지 말고 파일을 나눈다. 같은 `concurrency` 그룹을 쓰면 PR이 진행 중인 배포를 취소할 수 있고, 검증에는 배포 권한이 필요 없다.
- `site.yml`에서 `docs_dir`, `site_repository`, `site_ref`를 바꿨다면 여기에도 같은 값을 적는다.
- 검사를 통과해야만 합칠 수 있게 하려면 저장소 Settings의 브랜치 규칙에서 이 검사를 필수로 지정한다.

## 결과 보기

- 실패한 까닭은 검사의 실행 요약(Summary)에 파일, 행, 고치는 법과 함께 오류로 나온다. 행을 아는 오류는 PR의 「Files changed」에서 그 줄에도 표시된다.
- 통과하면 실행 요약의 Artifacts에 `site-preview`가 7일 동안 남는다. 내려받아 압축을 풀고, 그 폴더에서 `npx serve`를 실행한 뒤 나오는 주소를 연다.
- 미리보기에는 제안하기 버튼과 발행한 판(`v/`)이 없고, 판을 발행하지 않는다.

## 바뀐 데이터를 쓴 절

PR에서 데이터를 고치면 실행 요약에 다시 읽을 절이 표로 나온다. 표의 값만 고치고 본문에 옮겨 적은 수치를 잊는 일을 막으려는 것이다. 알리기만 하고 검사를 실패시키지 않는다. 설정할 것은 없다.

| 바뀐 자료 | 다시 읽을 곳 | 쓰인 모습 |
| --- | --- | --- |
| data/population.csv | 지역별 인구 › 가 지역 | 글 속의 링크, 표 1 |
| data/population.csv | 인구 추이 › 흐름 | 그래프 1 |

- 세는 것은 [「근거 자료」](../visuals/data-usage.md)와 같다. 고친 자료를 [출처](../visuals/data-usage.md#출처-적기)로 적은 데이터를 쓴 절도 나온다.
- 같은 PR에서 표를 빼거나 파일을 지웠으면 「이제 이 자료를 쓰지 않음」, 「파일을 지움」이라고 나온다. 새로 더한 파일과 이름만 바꾼 파일은 나오지 않는다.
- 링크 없이 글로만 옮겨 적은 수치는 찾지 못한다. 수치를 적은 절에 표를 가리키는 링크를 두면 함께 나온다.
- 내 컴퓨터에서는 `docvenance build --base main`으로 본다. 커밋하지 않은 것도 견준다.

## 외부에서 온 PR

검증은 정적 그림을 만들려고 PR에 들어 있는 HTML 페이지를 Chrome에서 연다. 그 안의 스크립트도 실행된다. 위 설정처럼 `pull_request`와 `contents: read`를 쓰면 저장소를 고칠 수 없는 권한으로 돈다. `pull_request_target`으로 바꾸거나 쓰기 권한, 비밀 값을 넘기지 않는다.

---

[← 기능 차례](../../README.md#문서)
