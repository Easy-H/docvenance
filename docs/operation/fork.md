# 포크해서 쓰기

research-site-kit을 포크하면 빌더와 접수처를 자기 것으로 쓸 수 있다. 접수처 주소는 research-site-kit이 아니라 각 연구 저장소의 `site.yml`에 있으므로, 포크에는 원래 저장소의 접수처가 따라가지 않는다.

1. research-site-kit을 포크하고 공개 저장소로 둔다.
2. 연구 저장소의 `site.yml`에서 `uses:`의 저장소를 포크로 바꾸고, `with:`에 `site_repository: <내 계정>/research-site-kit`를 넣는다(빌더 파일도 포크에서 가져오게).
3. 제안을 받지 않을 거면 `feedback_endpoint`를 넣지 않는다. 그러면 「!」 버튼이 나오지 않고, 접수처를 따로 만들 필요도 없다.
4. 제안을 받으려면 [접수처 직접 만들기](relay-setup.md)의 2\~3을 자기 계정으로 하고, `relay/wrangler.toml`의 `GITHUB_APP_ID`를 자기 앱으로 바꾼다. 사이트가 github.io에 있으면 `ALLOWED_ORIGINS`는 그대로 둬도 된다.

---

[← 기능 차례](../../README.md#문서)
