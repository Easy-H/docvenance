# 사이트맵과 피드

배포할 때마다 자동으로 만든다. 설정할 것은 없다.

## 사이트맵

`sitemap.xml`에는 문서마다 주소와 최종 수정일이 들어간다. 검색 엔진이 새 문서를 빨리 찾게 하려면 [Google Search Console](https://search.google.com/search-console)이나 [네이버 서치어드바이저](https://searchadvisor.naver.com)에 사이트를 등록하고 이 파일의 주소(`https://<주인>.github.io/<저장소>/sitemap.xml`)를 제출한다. 제출해도 검색에 나온다는 보장은 없다.

## Atom 피드

`feed.xml`에는 최근에 바뀐 문서 30개가 제목, 앞부분 글, 수정 시각과 함께 들어간다. 독자는 페이지 맨 아래의 「Atom 피드」 주소를 피드 리더에 넣어 새 문서와 수정 소식을 받는다. 사이트 주소만 넣어도 대부분의 리더가 피드를 찾는다.

- 문서를 고치면 피드 리더에 새 글로 뜬다. 같은 날 여러 번 고쳐도 한 번만 뜬다.
- 피드를 만들지 않으려면 `configure.yaml`에 `feed: false`를 적는다. git 기록이 없거나 일부만 받았으면 수정 시각을 알 수 없어 만들지 않는다.

## 넣지 않는 것

`nav.hide`로 목차에서 뺀 문서와 [보관한 판](../citation/archive.md)은 둘 다에 넣지 않는다. 연구 저장소 맨 위에 `sitemap.xml`이나 `feed.xml`을 직접 두면 그 파일을 그대로 쓴다.

---

[← 기능 차례](../../README.md#문서)
