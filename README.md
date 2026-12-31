# outpost

[English](README.en.md) · [日本語](README.ja.md)

<p>
  <a href="https://chess-freak.github.io/outpost/"><img src="docs/images/screenshot.png" width="76.04%" alt="PC에서 본 사용 설명서 첫 화면. 왼쪽에 문서 목차, 가운데에 본문과 최종 수정일·변경 이력·인용 버튼, 오른쪽에 이 문서의 목차가 있다"></a>
  <a href="https://chess-freak.github.io/outpost/"><img src="docs/images/screenshot-mobile.png" width="21.96%" alt="휴대폰에서 본 같은 화면. 목차는 위의 메뉴 버튼으로 열고 본문이 화면 너비를 채운다"></a>
</p>

**Markdown으로 문서를 쓰고, 독자가 근거 자료와 판마다 달라진 내용을 확인할 수 있는 정적 사이트를 만든다.** 문서가 쓰는 데이터와 출처, 바뀐 값, 정정과 철회, 인용할 수 있는 정식 판을 사이트에서 확인한다. 연구 기록, 보고서, 정책과 규격 문서처럼 「무엇을 근거로, 언제 바뀌었는가」가 중요한 글에 쓴다.

**[고친 것이 보이는 예시](https://chess-freak.github.io/outpost/v/2026.12.7/example/)**: 수치를 바로잡아 결론이 달라진 보고서를 앞 판과 비교해 본다.

문서 저장소의 Markdown 문서를 웹 사이트로 만들고, 사이트에서 받은 제안을 해당 저장소의 GitHub 이슈로 등록한다. 문서 저장소에는 문서와 짧은 호출 워크플로 하나만 둔다.

**그림은 코드가 아니라 선언으로 적는다.** 무엇을 어떻게 보일지 적은 파일을 저장소에 두고, 문서에서는 링크만 건다. 빌더가 그 자리에 그림을 펼친다. 그래프는 Vega-Lite, 순서도는 Mermaid 같은 선언적 시각화 문법을 쓴다.

**outpost가 사라져도 당신의 문서는 망가지지 않습니다.** 모든 글은 표준 Markdown으로 남고, 차트와 다이어그램(Vega-Lite, Mermaid)도 표준 선언 형식으로 적혀 있어 언제든 다른 도구에서 그대로 열 수 있습니다. [빌더가 없을 때 달라지는 것](docs/about.md#outpost가-없어도-문서는-남는다)

**[사용 설명서](https://chess-freak.github.io/outpost/)** — 이 저장소의 `docs/`를 outpost로 만든 사이트다. GitHub에서는 [문서 차례](docs/guide.md)부터 읽는다.

## 시작하기

코드를 다루지 않는다면 [코드를 몰라도 시작하기](docs/setup/without-code.md)를 따라 한다. 브라우저만으로도 시작할 수 있다.

처음이라면 [문서 저장소에 사이트 붙이기](docs/setup/getting-started.md)부터 읽는다. `site.yml` 하나를 추가하고 GitHub Pages를 켜면 된다.

`npx github:chess-freak/outpost#v2 init`을 실행하면 필요한 파일이 만들어진다.

배포하기 전에 내 컴퓨터에서 바로 볼 수도 있다. 문서 저장소 폴더에서 실행한다([자세히](docs/setup/preview.md)).

```sh
npx github:chess-freak/outpost#v2 preview
```

## 개발

```
.github/workflows/build.yml  재사용 워크플로. 문서 저장소가 호출하면 사이트를 만들어 그 저장소의 GitHub Pages에 올린다
site/                        사이트 빌더(명령 cli.js, 역할별 폴더의 모듈, template.html, assets/). 목차 자동 생성, 검색, 오른쪽 아래 「!」 제안하기
relay/                       접수처(Cloudflare Worker). 폼 내용을 받아 이슈를 만든다
docs/                        기능별 문서
  setup/                     시작과 설정
  writing/                   글쓰기
  visuals/                   그림과 데이터
  citation/                  인용과 판본
  operation/                 제안 받기와 운영
  development/               개발과 직접 운영
tests/                       빌더 테스트
```

- [로컬 확인과 빌더 구조](docs/development/builder.md): 빌더를 고치며 확인하기, 테스트, 빌더와 디자인 파일
- [기능 추가 철칙](docs/development/principles.md): 새 기능을 넣기 전에 확인할 기준
- [버전 관리](docs/development/versioning.md): 버전 번호, 빌더를 내보내는 순서, 설명 사이트의 판

## 라이선스

[MIT](LICENSE). 이 빌더로 만든 문서와 데이터에는 적용되지 않는다. 문서의 라이선스는 [`configure.yaml`](docs/citation/page-info.md)에 따로 적는다.

지도 바탕의 해안선(`site/assets/land.json`)은 퍼블릭 도메인인 [Natural Earth](https://www.naturalearthdata.com) 1:50m 자료다.
