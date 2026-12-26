# research-site

연구 저장소의 Markdown 문서를 웹 사이트로 만들고, 사이트에서 받은 지적을 해당 저장소의 GitHub 이슈로 등록한다. 연구 저장소에는 문서와 짧은 호출 워크플로 하나만 둔다.

```
.github/workflows/build.yml  재사용 워크플로. 연구 저장소가 호출하면 사이트를 만들어 그 저장소의 GitHub Pages에 올린다
site/                        MkDocs Material 빌더. 목차 자동 생성, 페이지마다 「이 문서에 지적하기」 폼
relay/                       접수처 서버(Railway). 폼 내용을 받아 이슈를 만든다
```

## 흐름

```
연구 저장소에 push
  → 연구 저장소의 site.yml이 build.yml 호출
  → 사이트 빌드, https://easy-h.github.io/<저장소>/ 에 배포

사이트의 지적하기 폼
  → relay(/submit): 저장소 허용 목록, 페이지 주소, 출처, 요청 수 확인
  → 그 저장소에 「지적」 라벨로 이슈 생성
```

- 폼은 페이지가 속한 저장소 이름을 함께 보낸다. relay는 그 저장소가 `ALLOWED_REPOS`에 있고, 페이지 주소가 그 저장소의 사이트(`https://easy-h.github.io/<저장소>/`)일 때만 이슈를 만든다.
- 연락처는 제출자가 「공개 이슈에 함께 올리는 데 동의」를 체크했을 때만 받고, 이슈 본문에 넣는다. 체크하지 않으면 보내지도 저장하지도 않는다.
- 접수처 주소는 사이트에 그대로 드러난다. GitHub 토큰은 Railway 환경 변수에만 있다. 악용은 출처 확인, 저장소 허용 목록, IP별 요청 수 제한(10분 5건, 전체 1시간 60건), 숨김 칸으로 막는다.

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
       uses: Easy-H/research-site/.github/workflows/build.yml@main
   ```

2. 저장소 Settings → Pages에서 Source를 「GitHub Actions」로 고른다(무료 계정은 공개 저장소에서만 된다).
3. 지적을 받으려면 Railway의 `ALLOWED_REPOS`에 저장소를 추가하고, GitHub 토큰의 대상 저장소에도 넣는다.

목차는 폴더 구조로 만든다. 폴더의 `README.md`가 그 폴더의 첫 페이지이고 H1이 절 이름이 된다. README가 없는 폴더는 `site/build.py`의 `FOLDER_NAMES`(cases→사례, sources→자료 등)를 쓴다. 페이지 이름은 문서의 H1이다.

## 처음 설정

1. **research-site 공개**: 연구 저장소의 워크플로가 이 저장소를 내려받으므로 공개 저장소여야 한다. 비밀 값은 들어 있지 않다.
2. **GitHub 토큰**: Settings → Developer settings → Fine-grained tokens. 대상 저장소만 고르고 권한은 Issues: Read and write.
3. **Railway**
   - GitHub 저장소 research-site로 새 프로젝트를 만든다.
   - Settings: Root Directory `relay`, Watch Paths `relay/**`
   - Variables:

     | 이름 | 값 |
     | --- | --- |
     | `GITHUB_TOKEN` | 2의 토큰 |
     | `ALLOWED_REPOS` | `Easy-H/manchurian-expansion` (여러 개면 쉼표로 구분) |
     | `ALLOWED_ORIGIN` | `https://easy-h.github.io` |

   - Networking → Generate Domain으로 주소를 만든다.
   - `https://<주소>/health`가 `{"ok":true}`를 돌려주면 된다.
4. **접수처 주소 넣기**: `.github/workflows/build.yml`의 `FEEDBACK_ENDPOINT`에 Railway 주소를 넣고 push한다. 비어 있으면 폼은 「준비 중」으로 보인다.
5. 연구 저장소의 Actions에서 「문서 사이트」를 다시 실행한다.

## 로컬에서 확인

```sh
# 사이트
pip install -r site/requirements.txt
python site/build.py --docs ../manchurian-expansion --repo Easy-H/manchurian-expansion --serve

# 접수처(이슈를 만들지 않고 만들 내용을 응답으로 돌려준다)
cd relay
DRY_RUN=1 ALLOWED_REPOS=Easy-H/manchurian-expansion ALLOWED_ORIGIN=https://easy-h.github.io node server.js
```
