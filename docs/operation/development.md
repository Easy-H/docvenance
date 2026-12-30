# 로컬 확인과 빌더 구조

기능을 더하려면 먼저 [기능 추가 철칙](principles.md)을 확인한다.

## 로컬에서 확인

Node.js 22 이상과 Chrome이 필요하다.

```sh
npm install

# 문서 저장소의 문서로 본다. 문서뿐 아니라 이 저장소의 site/를 고쳐도 다시 만들어 새로고침한다
node site/cli.js preview ../manchurian-expansion

# 정적 그림까지 배포본과 똑같이 만든다(--endpoint를 빼면 제안하기 버튼 없이 만든다)
node site/cli.js build ../manchurian-expansion --endpoint https://research-site-relay.revulet.workers.dev

# 접수처(이슈를 만들지 않고 만들 내용을 응답으로 돌려준다)
cd relay
npm install
npm run dev   # http://localhost:8787
```

`npm link`를 한 번 실행하면 어느 폴더에서나 고치고 있는 빌더를 `outpost`로 부를 수 있다. 명령과 옵션은 [내 컴퓨터에서 미리 보기](../setup/preview.md)에 있다.

## 테스트

```sh
npm test                                              # 4~5분 걸린다
node --test tests/build.test.js                       # 파일 하나
node --test --test-name-pattern=검색 tests/*.test.js   # 이름에 검색이 든 것만
```

- `tests/_docs/`의 예제 문서로 사이트를 만들어 두고 검사한다. 기능을 더하면 예제 문서와 테스트도 더한다.

| 파일 | 보는 것 |
| --- | --- |
| `build.test.js` | 만든 파일과 명령 |
| `embeds.test.js` | 펼친 파일과 정적 그림 |
| `browser.test.js`, `browser-embeds.test.js` | Chrome에서 본 화면 동작 |
| `editions.test.js`, `diff.test.js`, `archive.test.js`, `store.test.js` | 판본 발행과 베타, 판이 함께 쓰는 파일, 사이트 크기, Release에 저장하기 |
| `datadict.test.js`, `usage.test.js`, `data-feed.test.js`, `bundle.test.js` | 데이터 검사, 데이터가 쓰인 곳, 데이터 피드, 자료 묶음 |
| `corrections.test.js`, `rows.test.js`, `aliases.test.js` | 정정과 철회, 표의 행 인용, 다른 표기 검색 |
| `language.test.js`, `translations.test.js` | 화면의 언어, 번역 문서 |
| `static.test.js` | 접수처와 외부 서비스 없이 되는지, 인용한 판이 남는지 |
| `preview.test.js` | 미리보기 |
| `llms.test.js`, `notebook.test.js`, `datadiff.test.js` | `llms.txt`와 문서별 Markdown, Jupyter 노트북, 데이터에서 바뀐 값 |
| `feedback.test.js`, `report.test.js` | 제안을 받는 방법, 고칠 곳을 알리는 글과 `init` |

- `main`에 push하거나 PR을 열면 GitHub Actions에서도 돈다. 바뀐 파일에 따라 필요한 것만 돈다.

| 바꾼 것 | 테스트(`test.yml`) | 빌드 확인(`build-check.yml`) |
| --- | --- | --- |
| `site/`, `package.json`, `build.yml` | 돈다 | 돈다 |
| `tests/` | 돈다 | |
| `release.yml`, `docs/`, 맨 위의 `*.md` | | 돈다 |
| 그 밖(`relay/`, 그림 등) | | |

- 「빌드 확인」은 문서 저장소가 부르는 `build.yml`과 `release.yml`을 이 저장소의 문서로 배포 없이 돌려 본다. 어느 것이든 `gh workflow run 테스트 --ref <브랜치>`처럼 직접 실행할 수 있다.
- 바깥 주소는 막고 돌리지만, KaTeX, Vega, PDF, 3D 같은 라이브러리를 불러오는 테스트는 인터넷을 쓴다. 이것들만 실패하면 CDN이 잠시 멈춘 것일 수 있다.
- `main`에 합쳐도 문서 저장소에는 바로 반영되지 않는다. 문서 저장소는 기본으로 `v2` 태그의 빌더를 쓴다([내보내기](#내보내기)). `main`을 골라 쓰는 저장소([베타 빌더 쓰기](../setup/getting-started.md#베타-빌더-쓰기))에는 바로 반영된다.

## 내보내기

문서 저장소의 워크플로는 `build.yml@v2`를 부르고, 빌더도 기본으로 `v2`에서 가져온다(`site_ref`). `v2` 태그를 옮기면 그 저장소들은 다음 배포부터 새 빌더를 쓴다.

내보낼 때마다 옮기지 않는 버전 태그를 달고 `v2`를 같은 커밋으로 옮긴다. 버전 태그는 날짜로 매긴다(`v2026.12`, 같은 달에 더 내면 `v2026.12.2`처럼 붙인다). `v2`의 2는 설정과 주소가 호환된다는 표시다.

버전이 안정되어 내보낼 때는 설명 사이트의 판도 함께 올린다.

1. `main`의 「테스트」와 「빌드 확인」이 통과했는지 본다.
2. `docs/configure.yaml`의 `version`을 올려 `main`에 합친다. 설명 사이트의 새 판이 발행된다([설명 사이트의 판](#설명-사이트의-판)).
3. 합친 커밋의 확인이 통과하면 버전 태그를 달고 `v2`를 옮긴다.

급한 오류 수정처럼 판을 낼 만하지 않으면 2번을 건너뛰고 태그만 단다.

```sh
git fetch origin
gh run list --branch main --limit 5   # 마지막 「테스트」와 「빌드 확인」이 통과했는지 본다
git tag v2026.12.5 origin/main            # 새 버전. 이미 단 버전 태그는 옮기지 않는다
git tag -f v2 origin/main
git push origin refs/tags/v2026.12.5
git push -f origin refs/tags/v2
```

- 태그를 옮기기 전에는 고친 것이 쓰는 사람에게 가지 않는다. 오류를 고쳤으면 병합한 뒤 태그까지 옮긴다.
- 되돌릴 때는 `git tag -f v2 v2026.12.4`처럼 직전 버전 태그를 가리키게 하고 `v2`를 다시 올린다.
- 설정이나 주소가 호환되지 않게 바뀌면 `v2`는 그대로 두고 새 태그(`v3`)를 만든다. 이때 `build.yml`과 `release.yml`의 `site_ref` 기본값, `site/init.js`, 문서와 `site/cli.js`의 `@v2`, `#v2`를 함께 고친다.

### 설명 사이트의 판

설명 사이트(`docs/`)도 판본을 낸다. `docs/configure.yaml`의 `version`을 올려 `main`에 합치면 `edition/<판>` 태그와 「<판> 판」 Release가 생긴다. 이것은 설명서의 보관본이다. 빌더를 내보낼 때 함께 올리지만([내보내기](#내보내기)), 판을 낸다고 빌더가 내보내지지는 않는다. 빌더의 버전은 `v2026.12.4` 같은 태그다.

- 판 번호는 함께 내는 빌더의 태그와 맞춘다(태그 `v2026.12.4`면 `2026.12.4`). 판 없이 태그만 단 번호는 비워 두고 다른 것에 다시 쓰지 않는다.
- `version`을 올리기 전까지 고친 설명서는 `/beta/`에만 보인다.
- 판을 버리려면 Release와 태그를 둘 다 지운다. Release만 지우면 다음 배포가 멈춘다. 지운 판을 인용한 주소는 열리지 않는다.

## 화면의 글

사이트에 보이는 글은 `site/locales/ko.json`, `en.json`, `ja.json`에 `"키": "글"`로 적는다. 문구를 고칠 때는 이 파일만 고친다.

| 쓰는 곳 | 부르는 법 |
| --- | --- |
| 빌더 | `tr('cite.button')` |
| 화면 코드(`assets/`) | `rsT('cite.button')`. 빌드가 그 언어의 글을 `assets/strings.js`로 만든다 |
| 틀(`template.html`) | `{{cite.button}}` |

- 새 글은 모든 파일에 같은 키로 더한다. `{name}` 같은 자리도 같아야 한다.
- 빠지거나 남은 키, 화면 코드에 바로 적은 한국어는 `tests/language.test.js`가 잡는다.
- 빌드 경고와 명령의 안내는 여기에 두지 않고 코드에 한국어로 적는다.

## 빌더 구조

사이트 생성기를 쓰지 않고 `site/build/`가 직접 만든다. 외부 패키지는 Markdown 변환용 `markdown-it`과 각주 확장, 설정 파일용 `yaml`, XML 검사용 `saxes`, HTML 글자 참조용 `entities`, 정적 그림용 `playwright-core`다.

`site/` 맨 위에는 명령(`cli.js`, `init.js`), 워크플로가 부르는 `store.js`(Release에 저장하기), `template.html`, 화면 코드 `assets/`, 화면의 글 `locales/`가 있고, 나머지는 역할별 폴더에 있다.

| 폴더 | 하는 일 |
| --- | --- |
| `build/` | 사이트 한 벌 만들기. `index.js`가 순서를 정한다. 설정(`config.js`), 문서 모으기(`project.js`, `sources.js`), 주소와 목차(`site.js`), 본문(`documents.js`, `body.js`), 페이지(`template.js`, `pages.js`, `meta.js`, `backlinks.js`), 검색·피드 같은 전체 파일(`outputs.js`), 외부 라이브러리 태그(`libs.js`), 정적 그림 채우기(`snaps.js`), 번역 문서(`translations.js`), 화면 코드 잇기(`screen.js`) |
| `markdown/` | `index.js`가 문법을 등록한다. GitHub 문법(`github.js`), 코드·수식 블록(`blocks.js`, `dollarmath.js`), 상호 참조와 번호(`refs.js`, `numbering.js`), 파일 펼치기(`embeds.js`, `check.js`, `files.js`, `notebook.js`), 문서 사이의 링크(`links.js`) |
| `data/` | CSV 표, 열 설명과 값 검사, 데이터에서 바뀐 값, 데이터가 쓰인 곳과 다시 읽을 절, 참고문헌 |
| `editions/` | 판 발행(`publish.js`, `version.js`), 비교(`compare.js`, `diff.js`, `matcher.js`), 고정과 보관(`freeze.js`, `archive.js`), 마지막 판과 베타 모으기(`release.js`, `assemble.js`), 지난 판과 마지막 판을 브라우저에서 견주는 화면(`browser/`), 정정과 철회(`corrections.js`) |
| `output/` | `llms.txt`와 문서별 Markdown, 사이트맵과 피드, 저자와 DOI, Release의 자료 묶음, 사이트 크기 |
| `preview/` | 미리보기와 서버, 펼친 파일의 정적 그림(Chrome) |
| `shared/` | 고칠 곳을 알리는 글, 글·주소·경로 함수, git 읽기, 화면의 언어 |

- 디자인은 `site/assets/style.css` 맨 위의 변수(글꼴, 본문 폭, 색)에서 바꾼다. 문서 저장소의 [`theme.css`](../setup/configuration.md#css로-디자인-고치기)가 이 변수를 쓰므로 이름과 뜻은 바꾸지 않는다. 화면 동작(테마, 검색, 목차·맨 위·맨 아래 버튼, 제안하기)의 원본은 `site/assets/site/`에 기능별로 나눠 있고, 빌드가 파일 이름 순서대로 이어 `assets/site.js` 하나로 만든다(`build/screen.js`). 파일마다 함수 하나로 감싸고, 함께 쓰는 것은 `window.rsUi`(화면 기능)와 `window.rsKit`(펼친 파일)에 둔다. 다른 파일의 것은 첫머리에서 꺼내 쓰므로 정의하는 파일의 번호가 더 앞이어야 한다.
- CSS·JS 주소에는 내용에 따라 바뀌는 `?v=` 값이 붙는다. GitHub Pages가 파일을 10분 동안 캐시해도 배포 직후 예전 CSS가 섞이지 않는다.

---

[← 기능 차례](../README.md#문서)
