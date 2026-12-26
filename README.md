# research-site

연구 저장소의 Markdown 문서를 웹 사이트로 만들고, 사이트에서 받은 지적을 해당 저장소의 GitHub 이슈로 등록한다. 연구 저장소에는 문서와 짧은 호출 워크플로 하나만 둔다.

```
.github/workflows/build.yml  재사용 워크플로. 연구 저장소가 호출하면 사이트를 만들어 그 저장소의 GitHub Pages에 올린다
site/                        사이트 빌더(build.py, template.html, assets/). 목차 자동 생성, 검색, 오른쪽 아래 「!」 지적하기
relay/                       접수처(Cloudflare Worker). 폼 내용을 받아 이슈를 만든다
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
- 접수처 주소는 사이트에 그대로 드러난다. GitHub 토큰은 Cloudflare의 비밀 값에만 있다. 악용은 출처 확인, 저장소 허용 목록, 요청 수 제한(IP별 1분 5건, 전체 1분 30건), 숨김 칸으로 막는다.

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
3. 지적을 받으려면 `relay/wrangler.toml`의 `ALLOWED_REPOS`에 저장소를 추가해 push하고, GitHub 토큰의 대상 저장소에도 넣는다.

목차는 폴더 구조로 만든다. 폴더의 `README.md`가 그 폴더의 첫 페이지이고 H1이 절 이름이 된다. README가 없는 폴더는 `site/build.py`의 `FOLDER_NAMES`(cases→사례, sources→자료 등)를 쓴다. 페이지 이름은 문서의 H1이다.

## 사이트 빌더

- 사이트 생성기(MkDocs 등)를 쓰지 않고 `site/build.py`가 직접 만든다. 외부 패키지는 Markdown 변환용 `markdown-it-py` 하나다(`site/requirements.txt`).
- `markdown-it-py`는 GitHub과 같은 CommonMark 기준이라 2칸 들여쓴 하위 목록, 표, `\~`가 저장소 화면과 같게 나온다.
- 디자인은 `site/assets/style.css` 맨 위의 변수(글꼴, 본문 폭, 색)에서 바꾼다. 화면 동작(테마, 검색, 지적하기)은 `site/assets/site.js`에 있다.
- 지적하기 모달은 저장소의 「지적」 이슈를 GitHub API로 읽어, 이 문서에 들어온 지적을 보여 주고 버튼에 건수를 표시한다. 이슈 본문의 `<!-- doc: 경로 -->`(접수처가 넣는다)나 페이지 주소로 문서를 구분한다. 방문자마다 GitHub API를 시간당 60번까지 부를 수 있어 목록은 5분 동안 브라우저에 저장해 둔다.

## 처음 설정

1. **research-site 공개**: 연구 저장소의 워크플로가 이 저장소를 내려받으므로 공개 저장소여야 한다. 비밀 값은 들어 있지 않다.
2. **GitHub 토큰**: Settings → Developer settings → Fine-grained tokens. 대상 저장소만 고르고 권한은 Issues: Read and write.
3. **Cloudflare Worker 배포**(무료 등급으로 충분하다)
   - Cloudflare 대시보드 → Workers & Pages → Create → Import a repository에서 research-site를 고른다.
   - Worker 이름은 `relay/wrangler.toml`의 `name`과 같은 `research-site-relay`로 한다.
   - 빌드 설정: Root directory `relay`(화면에 바로 보이지 않으면 고급 설정을 펼친다), Deploy command `npx wrangler deploy`. Build watch paths가 있으면 `relay/*`로 둔다.
   - 배포 뒤 Worker의 Settings → Variables and Secrets에서 `GITHUB_TOKEN`을 **Secret** 유형으로 넣는다.
   - 공개돼도 되는 설정(`ALLOWED_REPOS`, `ALLOWED_ORIGIN`)과 요청 수 제한은 `relay/wrangler.toml`에 있다. 바꾸려면 이 파일을 고쳐 push한다.
   - 주소는 `https://research-site-relay.<계정 서브도메인>.workers.dev`다. `/health`가 `{"ok":true}`를 돌려주면 된다.
   - 대시보드 대신 터미널로 하려면 `cd relay && npm install && npx wrangler login && npx wrangler deploy && npx wrangler secret put GITHUB_TOKEN`.
4. **접수처 주소 넣기**: `.github/workflows/build.yml`의 `FEEDBACK_ENDPOINT`에 Worker 주소를 넣고 push한다. 비어 있으면 폼은 「준비 중」으로 보인다.
5. 연구 저장소의 Actions에서 「문서 사이트」를 다시 실행한다.

## 로컬에서 확인

```sh
# 사이트
pip install -r site/requirements.txt
python3 site/build.py --docs ../manchurian-expansion --repo Easy-H/manchurian-expansion
python3 -m http.server -d _build/site   # http://localhost:8000

# 접수처(이슈를 만들지 않고 만들 내용을 응답으로 돌려준다)
cd relay
npm install
npm run dev   # http://localhost:8787
```
