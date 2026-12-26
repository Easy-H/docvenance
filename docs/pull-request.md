# PR 검증

PR을 합치기 전에 배포 없이 사이트를 만들어 본다. 찾을 수 없는 링크, 없는 인용 키, 실행 중 오류가 난 `python run` 블록처럼 배포를 막는 문제가 있으면 PR의 검사가 실패한다.

## 붙이기

연구 저장소에 `.github/workflows/check.yml`을 추가한다. 배포용 `site.yml`은 그대로 둔다.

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
    uses: Easy-H/research-site-kit/.github/workflows/build.yml@main
    with:
      deploy: false
```

- `site.yml`에 `pull_request`를 더하지 말고 파일을 나눈다. 같은 `concurrency` 그룹을 쓰면 PR이 진행 중인 배포를 취소할 수 있고, 검증에는 배포 권한이 필요 없다.
- `site.yml`에서 `site_repository`나 `site_ref`를 바꿨다면 여기에도 같은 값을 적는다.
- 검사를 통과해야만 합칠 수 있게 하려면 저장소 Settings의 브랜치 규칙에서 이 검사를 필수로 지정한다.

## 결과 보기

- 실패한 까닭은 검사의 실행 요약(Summary)에 문서 이름과 함께 오류로 나온다.
- 통과하면 실행 요약의 Artifacts에 `site-preview`가 7일 동안 남는다. 내려받아 압축을 풀고, 그 폴더에서 `python3 -m http.server`를 실행한 뒤 http://localhost:8000 을 연다.
- 미리보기에는 제안하기 버튼과 보관한 판(`v/`)이 없다. `archive_versions`를 함께 적어도 판을 저장하지 않는다.

## 외부에서 온 PR

검증은 PR에 들어 있는 `python run`, `js run`, `js static` 코드를 실행한다. 위 설정처럼 `pull_request`와 `contents: read`를 쓰면 저장소를 고칠 수 없는 권한으로 돈다. `pull_request_target`으로 바꾸거나 쓰기 권한, 비밀 값을 넘기지 않는다.

---

[← 기능 차례](../README.md#문서)
