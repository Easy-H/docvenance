# 受付サービスを自分で運用する

自分の GitHub App と Cloudflare Worker で受付サービスを運用する場合だけ必要です。提案を受け付けるだけなら、[動いている受付サービスをつなぎます](../operation/feedback.ja.md#受付サービスをつなぐ)。

1. **outpost を公開にする**:文書リポジトリのワークフローがこのリポジトリをダウンロードするので、公開である必要があります。秘密の情報は含まれません。
2. **GitHub App**:Settings → Developer settings → GitHub Apps → New GitHub App。
   - Homepage URL はこのリポジトリの URL でかまいません。Webhook の Active は切ります。
   - 権限は Repository permission の Issues: Read and write だけを与えます。
   - 複数のアカウントや組織のリポジトリで受け付けるには、インストール範囲を「Any account」にします。「Only on this account」では、アプリ所有者のリポジトリにしかインストールできません。「Any account」では、他の人もアプリをインストールしてこの受付サービスを使えます。それを防ぐには、`ALLOWED_REPOS` に受け付けるリポジトリだけを書きます。
   - 作成後、App ID を `relay/wrangler.toml` の `GITHUB_APP_ID` に書きます。公開してかまいません。
   - Private keys で鍵を作ってダウンロードし、PKCS#8 に変換します。鍵のファイルはコミットしないでください。

     ```sh
     openssl pkcs8 -topk8 -nocrypt -in downloaded-key.pem -out app-key.pem
     ```

   - Install App で、対象のリポジトリがある各アカウントと組織にインストールし、Only select repositories でそれらだけを選びます。
   - アプリの代わりにトークンを使うには、`GITHUB_APP_ID` を空にし、fine-grained token(Issues: Read and write)を `GITHUB_TOKEN` に入れます。1つのトークンで扱えるのは1つのアカウント(または組織)のリポジトリだけです。トークンは `ALLOWED_REPOS` のリポジトリだけに使います。両方ある場合はアプリを使い、アプリの認証が失敗したときだけトークンを使います。
3. **Cloudflare Worker をデプロイする**(無料枠で足ります)
   - Cloudflare のダッシュボードで Workers & Pages → Create → Import a repository を開き、outpost を選びます。
   - Worker の名前は、`relay/wrangler.toml` の `name` と同じ `research-site-relay` にします。
   - ビルド設定:Root directory は `relay`(表示されなければ詳細設定を開く)、Deploy command は `npx wrangler deploy`。Build watch paths があれば `relay/*` にします。
   - デプロイ後、Worker の Settings → Variables and Secrets に、種類 **Secret** の `GITHUB_APP_PRIVATE_KEY` を追加します。値は変換した `app-key.pem` の内容全体です。その後、ダウンロードした鍵と変換した鍵のファイルを削除します。
   - 公開してよい設定(`GITHUB_APP_ID`、`ALLOWED_REPOS`、`ALLOWED_ORIGINS`)と回数制限は `relay/wrangler.toml` にあります。変えるにはファイルを直して push します。
   - URL は `https://research-site-relay.<アカウントのサブドメイン>.workers.dev` です。`/health` が `{"ok":true}` を返せば正常です。
   - ダッシュボードの代わりにターミナルを使う場合:`cd relay && npm install && npx wrangler login && npx wrangler deploy && npx wrangler secret put GITHUB_APP_PRIVATE_KEY < app-key.pem`。
4. **受付先を設定する**:文書リポジトリの `site.yml` に `with: feedback_endpoint: <Worker の URL>` を追加して push します。

---

[← 開発](README.ja.md)
