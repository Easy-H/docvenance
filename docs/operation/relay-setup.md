# 접수처 직접 만들기

자기 GitHub App과 Cloudflare Worker로 접수처를 운영할 때만 필요하다. 제안만 받으려면 [운영 중인 접수처를 붙인다](feedback.md#접수처-붙이기).

1. **research-site-kit 공개**: 연구 저장소의 워크플로가 이 저장소를 내려받으므로 공개 저장소여야 한다. 비밀 값은 들어 있지 않다.
2. **GitHub App**: Settings → Developer settings → GitHub Apps → New GitHub App.
   - Homepage URL은 이 저장소 주소면 된다. Webhook의 Active는 끈다.
   - 권한은 Repository permissions의 Issues: Read and write만 준다.
   - 여러 계정이나 조직의 저장소에서 받으려면 설치 범위를 「Any account」로 한다. 「Only on this account」는 앱 주인의 저장소에만 설치된다. 이때 남도 앱을 설치해 이 접수처를 쓸 수 있다. 막으려면 `ALLOWED_REPOS`에 받을 저장소만 적는다.
   - 만든 뒤 App ID를 `relay/wrangler.toml`의 `GITHUB_APP_ID`에 적는다. 공개돼도 되는 값이다.
   - Private keys에서 키를 만들어 내려받고 PKCS#8로 변환한다. 키 파일은 저장소에 넣지 않는다.

     ```sh
     openssl pkcs8 -topk8 -nocrypt -in 내려받은-키.pem -out app-key.pem
     ```

   - Install App에서 대상 저장소가 있는 계정과 조직마다 설치하고, Only select repositories로 대상 저장소만 고른다.
   - 앱 대신 토큰을 쓰려면 `GITHUB_APP_ID`를 비워 두고 fine-grained 토큰(Issues: Read and write)을 `GITHUB_TOKEN`으로 넣는다. 토큰 하나로는 한 계정(또는 조직)의 저장소만 받을 수 있다. 토큰은 `ALLOWED_REPOS`에 적은 저장소에만 쓴다. 둘 다 있으면 앱을 쓰고, 앱 인증이 실패할 때만 토큰을 쓴다.
3. **Cloudflare Worker 배포**(무료 등급으로 충분하다)
   - Cloudflare 대시보드 → Workers & Pages → Create → Import a repository에서 research-site-kit을 고른다.
   - Worker 이름은 `relay/wrangler.toml`의 `name`과 같은 `research-site-relay`로 한다.
   - 빌드 설정: Root directory `relay`(화면에 바로 보이지 않으면 고급 설정을 펼친다), Deploy command `npx wrangler deploy`. Build watch paths가 있으면 `relay/*`로 둔다.
   - 배포 뒤 Worker의 Settings → Variables and Secrets에서 `GITHUB_APP_PRIVATE_KEY`를 **Secret** 유형으로 넣는다. 값은 변환한 `app-key.pem`의 내용 전체다. 넣은 뒤 내려받은 키와 변환한 키 파일은 지운다.
   - 공개돼도 되는 설정(`GITHUB_APP_ID`, `ALLOWED_REPOS`, `ALLOWED_ORIGINS`)과 요청 수 제한은 `relay/wrangler.toml`에 있다. 바꾸려면 이 파일을 고쳐 push한다.
   - 주소는 `https://research-site-relay.<계정 서브도메인>.workers.dev`다. `/health`가 `{"ok":true}`를 돌려주면 된다.
   - 대시보드 대신 터미널로 하려면 `cd relay && npm install && npx wrangler login && npx wrangler deploy && npx wrangler secret put GITHUB_APP_PRIVATE_KEY < app-key.pem`.
4. **접수처 주소 넣기**: 연구 저장소의 `site.yml`에 `with: feedback_endpoint: <Worker 주소>`를 넣고 push한다.

---

[← 기능 차례](../../README.md#문서)
