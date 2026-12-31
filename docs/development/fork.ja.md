# フォークして使う

自分のビルダーと受付サービスを使うには、outpost をフォークします。受付先の URL は outpost ではなく各文書リポジトリの `site.yml` にあるので、フォークしても元の受付サービスは付いてきません。

1. outpost をフォークし、公開のままにします。
2. 文書リポジトリの `site.yml` で、`uses:` のリポジトリを自分のフォークに変え、`with:` に `site_repository: <自分のアカウント>/outpost` を追加します(ビルダーのファイルもフォークから取得するため)。
3. 提案を受け付けない場合は、`feedback_endpoint` を指定しません。「!」ボタンは表示されず、受付サービスも不要です。
4. 提案を受け付けるには、[受付サービスを自分で運用する](relay-setup.ja.md)の手順2〜3を自分のアカウントで行い、`relay/wrangler.toml` の `GITHUB_APP_ID` を自分のアプリに変えます。サイトが github.io にあれば、`ALLOWED_ORIGINS` はそのままでかまいません。

---

[← 開発](README.ja.md)
