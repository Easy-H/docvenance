# 문서 저장소에 사이트 붙이기

## 명령으로 만들기

문서 저장소 폴더에서 실행한다(Node.js 22 이상). 문서를 폴더 하나에만 두었으면 `init docs`처럼 폴더를 적는다.

```sh
npx github:chess-freak/outpost#v2 init
```

`.github/workflows/`의 `site.yml`(배포)과 `check.yml`([PR 검증](pull-request.md)), 에이전트 지침 파일만 [사이트에서 빼는](configuration.md#사이트에서-빼기) [`configure.yaml`](configuration.md)을 만들고, `README.md`가 없으면 첫 화면도 만든다. 이미 있는 파일은 고치지 않는다. 그다음 Settings → Pages에서 Source를 「GitHub Actions」로 고르고(무료 계정은 공개 저장소에서만 된다) push한다. 배포가 끝나면 `https://<주인>.github.io/<저장소>/`에서 본다. 진행 상황과 실패한 까닭은 저장소의 Actions 탭에 나온다.

## 직접 만들기

1. `.github/workflows/site.yml`을 추가한다.

   ```yaml
   name: 문서 사이트
   on:
     push:
       branches: [main]
     workflow_dispatch:
   permissions:
     contents: write       # 발행한 판을 저장한다
     pages: write
     id-token: write
   concurrency:
     group: pages
     cancel-in-progress: false
     queue: max
   jobs:
     site:
       uses: chess-freak/outpost/.github/workflows/build.yml@v2
       with:
         # 제안 접수처 주소. 이 줄이 없으면 제안하기(「!」) 버튼이 나오지 않는다.
         feedback_endpoint: https://research-site-relay.revulet.workers.dev
   ```

2. 배포하기 전에 문서 저장소 폴더에서 `npx github:chess-freak/outpost#v2 preview`를 실행해 사이트를 확인한다(Node.js 22 이상 필요, [자세히](preview.md)). 하지 않아도 배포된다.
3. 저장소 Settings → Pages에서 Source를 「GitHub Actions」로 고른다(무료 계정은 공개 저장소에서만 된다).
4. 제안을 받으려면 [접수용 GitHub App](https://github.com/apps/research-site-relay)을 그 저장소에 설치한다(이미 설치한 계정이면 앱의 Repository access에 저장소를 추가한다). 저장소에 「제안」 라벨도 만들어 둔다. 누구나 자기 저장소에 설치해 쓸 수 있고, 사이트는 `<주인>.github.io/<저장소>/`에 있어야 한다.

`configure.yaml`에 `version`을 적으면 [정식 판본](../citation/archive.md)이 발행되고, 그 뒤의 수정은 `/beta/`에 보인다. 적지 않으면 판을 관리하지 않고 최신 커밋을 보인다.

## 워크플로 입력값

| 입력 | 기본값 | 뜻 |
| --- | --- | --- |
| `feedback_endpoint` | 비어 있음 | 제안 접수처 주소. 비우면 [`configure.yaml`의 `feedback`](../operation/feedback.md)을 따른다 |
| `docs_dir` | 비어 있음 | 사이트로 만들 폴더. 비우면 저장소 전체([폴더 하나만 사이트로 만들기](#폴더-하나만-사이트로-만들기)) |
| `site_repository` | `chess-freak/outpost` | 빌더를 가져올 저장소. 포크했다면 포크한 저장소 |
| `site_ref` | `v2` | 빌더의 브랜치나 태그 |
| `notices_only` | `false` | 최신 원고를 빼고 정정과 철회만 반영한다([정식 판본](../citation/archive.md#정정과-철회)) |
| `deploy` | `true` | `false`면 배포와 판 저장 없이 빌드만 확인한다([PR 검증](pull-request.md)) |

## 베타 빌더 쓰기

아직 내보내지 않은 기능을 먼저 쓰려면 태그 `v2` 대신 `main` 브랜치를 쓴다. `uses`의 `@main`은 워크플로만 정하고 빌더는 `site_ref`가 정하므로 둘 다 적는다. 이미 `with`가 있으면 거기에 `site_ref: main` 줄을 더한다.

```yaml
jobs:
  site:
    uses: chess-freak/outpost/.github/workflows/build.yml@main
    with:
      site_ref: main
```

- 베타 빌더의 기능은 [베타 설명서](https://chess-freak.github.io/outpost/beta/)에서 본다. 설명 사이트의 첫 화면은 마지막으로 발행한 판이라 새 기능이 없을 수 있다.
- `release.yml`을 부른다면 그곳도 같이 바꾼다.
- 배포 전에 확인할 때는 `npx github:chess-freak/outpost#main preview`를 쓴다.
- `main`에 합친 변경은 다음 배포부터 바로 반영된다. 설정이나 동작이 예고 없이 바뀔 수 있다. 되돌리려면 `@v2`로 고치고 `site_ref` 줄을 지운다.

## 폴더 하나만 사이트로 만들기

코드와 문서가 함께 있는 저장소라면 문서 폴더만 고른다.

```yaml
    with:
      docs_dir: docs
```

- [설정](configuration.md) 파일 `configure.yaml`도 그 폴더에 두고, 설정 안의 경로는 그 폴더를 기준으로 적는다.
- 첫 화면은 그 폴더의 `README.md`다. 다른 문서로 하려면 `configure.yaml`의 `home`에 적는다.
- `../src/main.py`처럼 폴더 밖의 파일을 가리키는 링크는 GitHub의 그 파일로 이어진다. 밖의 파일은 [펼치거나](../visuals/graph.md) 미리 볼 수 없으므로, 그래프와 데이터는 문서 폴더 안에 둔다.
- `check.yml`([PR 검증](pull-request.md))에도 같은 값을 적는다.

## 목차 규칙

목차는 폴더 구조로 만든다. 폴더의 `README.md`가 그 폴더의 첫 페이지이고 H1이 절 이름이 된다. README가 없는 폴더는 [`configure.yaml`](configuration.md)의 `nav.folders`에 적은 이름을 쓴다. 적지 않으면 정해 둔 이름(cases→사례, sources→자료 등)이나 폴더 이름이 나온다. 페이지 이름은 문서의 H1이다.

목차의 순서는 `README.md`에 링크한 차례를 따른다. 파일 이름에 번호를 붙이지 않고, 읽히고 싶은 순서로 링크를 적으면 된다. GitHub에서 열어도 그 목록이 차례가 된다.

```markdown
- [준비](setup/install.md)
- [첫 글 쓰기](setup/first-page.md)
- [그림 넣기](visuals/images.md)
```

- 폴더 안의 순서는 그 폴더의 `README.md`를 따른다. 거기에 링크가 없으면 위 폴더의 `README.md`를 따른다.
- 폴더(절)의 순서는 그 안의 문서를 처음 링크한 자리로 정한다.
- 링크하지 않은 문서와 폴더는 뒤에 이름순으로 둔다. 한 폴더 안에서는 문서가 하위 폴더보다 먼저 온다.
- 소개하는 글 가운데 건 링크도 차례에 든다.
- 폴더 순서만 따로 정하려면 [`configure.yaml`](configuration.md)의 `nav.order`를 적는다. 링크한 차례보다 먼저다.

`notes.md`와 `notes/README.md`는 주소가 둘 다 `/notes/`라서 함께 둘 수 없다. `notes/index.html` 파일도 마찬가지다. 주소가 겹치면 빌드를 멈추고 겹친 파일을 알리므로, 하나의 이름을 바꾸거나 합친다.

## 배포 흐름

```
문서 저장소에 push
  → 문서 저장소의 site.yml이 build.yml 호출
  → 사이트 빌드, https://<주인>.github.io/<저장소>/ 에 배포
```

---

[← 기능 차례](../README.md#문서)
