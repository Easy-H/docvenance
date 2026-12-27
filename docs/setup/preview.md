# 내 컴퓨터에서 미리 보기

문서를 쓰면서 배포하지 않고 사이트로 본다. 파일을 저장할 때마다 다시 만들어 브라우저를 새로고침한다. 커밋하지 않은 내용도 보인다.

## 준비

[Node.js](https://nodejs.org/ko) 22 이상과 Git이 필요하다. 한 번만 설치한다.

```sh
npm install -g github:Easy-H/research-site-kit
```

연구 저장소에는 아무것도 더하지 않는다.

## 쓰기

연구 저장소 폴더에서 실행하면 브라우저가 열린다. 끝내려면 `Ctrl+C`를 누른다.

```sh
research-site preview
```

설치하지 않고 한 번만 볼 때는 `npx github:Easy-H/research-site-kit preview`를 쓴다.

| 옵션 | 뜻 |
| --- | --- |
| `문서 폴더` | 다른 폴더의 문서를 본다. 예: `research-site preview ../manchurian-expansion`. [폴더 하나만 배포](getting-started.md#폴더-하나만-사이트로-만들기)한다면 그 폴더를 적는다. 예: `research-site preview docs` |
| `--port 번호` | 기본값은 8000이다. 이미 쓰고 있으면 다음 번호를 쓴다 |
| `--no-open` | 브라우저를 열지 않고 주소만 알린다 |
| `--repo 주인/이름` | GitHub 저장소. 적지 않으면 git의 `origin` 주소에서 알아낸다 |
| `--endpoint 주소` | 제안 접수처. 적으면 제안하기 버튼도 보인다 |

- 끊긴 링크처럼 배포를 막는 문제는 명령을 실행한 창에 나온다. 화면은 그대로 볼 수 있다.
- 만든 사이트는 임시 폴더에 두고 끝낼 때 지운다. 연구 저장소에는 파일이 생기지 않는다.

## 배포본과 다른 점

- 인쇄용 정적 그림을 만들지 않는다. 지도나 그래프를 인쇄한 모습까지 보려면 아래처럼 만든다.
- 「최종 수정」은 커밋한 것까지만 나온다.
- [정식 판과 `/beta/`](../citation/archive.md)를 나누지 않고 작업 폴더 그대로를 보인다.

## 배포본과 똑같이 만들기

```sh
research-site build     # _build/site에 만든다. 정적 그림을 만들 때 Chrome이 필요하다
npx serve _build/site
```

`_build/`는 git이 저절로 무시하므로 `.gitignore`에 적지 않아도 된다. `--out 폴더`로 다른 곳에 만들 수도 있다. 그 폴더는 만들기 전에 비우고, git이 무시하게 하려면 직접 적어야 한다.

## 새 버전

배포는 늘 빌더의 최신 `main`을 쓰지만, 설치한 명령은 설치한 때에 머무른다. 배포본과 다르게 보이면 설치 명령을 다시 실행한다.

---

[← 기능 차례](../../README.md#문서)
