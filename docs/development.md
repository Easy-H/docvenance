# 로컬 확인과 빌더 구조

기능을 더하려면 먼저 [기능 추가 철칙](principles.md)을 확인한다.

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

## 테스트

```sh
pip install -r tests/requirements.txt   # Chrome도 필요하다
python3 -m pytest tests                 # 30초쯤 걸린다
python3 -m pytest tests -k search       # 이름에 search가 든 것만
```

- `tests/_docs/`의 예제 문서로 사이트를 한 번 만들어 두고 검사한다. `test_build.py`는 만든 파일을, `test_browser.py`는 Chrome에서 화면 동작을 본다. 기능을 더하면 예제 문서와 테스트도 더한다.
- `main`에 push하거나 PR을 열면 GitHub Actions(`.github/workflows/test.yml`)에서도 돈다. 이때 연구 저장소가 부르는 `build.yml`도 이 저장소의 문서로 배포 없이 돌려 본다.
- 바깥 주소는 막고 돌리지만, KaTeX와 Mermaid를 불러오는 테스트 하나는 인터넷을 쓴다. 이것만 실패하면 CDN이 잠시 멈춘 것일 수 있다.
- 연구 저장소는 `main`의 빌더를 바로 쓴다. 테스트가 실패해도 이미 push한 것은 되돌려지지 않으므로, 큰 변경은 PR로 확인한 뒤 합친다.

## 빌더 구조

사이트 생성기(MkDocs 등)를 쓰지 않고 `site/build.py`가 직접 만든다. 외부 패키지는 Markdown 변환용 `markdown-it-py`, 수식 문법용 `mdit-py-plugins`, 설정 파일용 `pyyaml`이다(`site/requirements.txt`).

- 디자인은 `site/assets/style.css` 맨 위의 변수(글꼴, 본문 폭, 색)에서 바꾼다. 화면 동작(테마, 검색, 목차·맨 위·맨 아래 버튼, 제안하기)은 `site/assets/site.js`에 있다.
- CSS·JS 주소에는 내용에 따라 바뀌는 `?v=` 값이 붙는다. GitHub Pages가 파일을 10분 동안 캐시해도 배포 직후 예전 CSS가 섞이지 않는다.

---

[← 기능 차례](../README.md#문서)
