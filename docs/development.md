# 로컬 확인과 빌더 구조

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

## 빌더 구조

사이트 생성기(MkDocs 등)를 쓰지 않고 `site/build.py`가 직접 만든다. 외부 패키지는 Markdown 변환용 `markdown-it-py`, 수식 문법용 `mdit-py-plugins`, 설정 파일용 `pyyaml`이다(`site/requirements.txt`).

- 디자인은 `site/assets/style.css` 맨 위의 변수(글꼴, 본문 폭, 색)에서 바꾼다. 화면 동작(테마, 검색, 목차·맨 위·맨 아래 버튼, 제안하기)은 `site/assets/site.js`에 있다.
- CSS·JS 주소에는 내용에 따라 바뀌는 `?v=` 값이 붙는다. GitHub Pages가 파일을 10분 동안 캐시해도 배포 직후 예전 CSS가 섞이지 않는다.

---

[← 기능 차례](../README.md#문서)
