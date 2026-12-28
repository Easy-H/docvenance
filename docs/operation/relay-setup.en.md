# Running your own intake service

Needed only if you run the intake service with your own GitHub App and Cloudflare Worker. To just accept suggestions, [connect the running intake service](feedback.en.md#connecting-the-intake-service).

1. **Make docvenance public**: the workflow of the document repository downloads this repository, so it must be public. It contains no secrets.
2. **GitHub App**: Settings → Developer settings → GitHub Apps → New GitHub App.
   - The Homepage URL can be this repository's address. Turn off Webhook's Active.
   - Give only the Repository permission Issues: Read and write.
   - To accept from repositories of several accounts or organizations, set the installation scope to "Any account". "Only on this account" installs only on the app owner's repositories. With "Any account", others can install the app and use this intake service too. To prevent that, list only the accepted repositories in `ALLOWED_REPOS`.
   - After creating it, write the App ID in `GITHUB_APP_ID` of `relay/wrangler.toml`. It may be public.
   - Create a key under Private keys, download it and convert it to PKCS#8. Don't commit key files.

     ```sh
     openssl pkcs8 -topk8 -nocrypt -in downloaded-key.pem -out app-key.pem
     ```

   - Under Install App, install on each account and organization that has target repositories, choosing only those with Only select repositories.
   - To use a token instead of an app, leave `GITHUB_APP_ID` empty and put a fine-grained token (Issues: Read and write) in `GITHUB_TOKEN`. One token covers only the repositories of one account (or organization). The token is used only for repositories in `ALLOWED_REPOS`. If both exist, the app is used, and the token only when app authentication fails.
3. **Deploy the Cloudflare Worker** (the free tier is enough)
   - In the Cloudflare dashboard, go to Workers & Pages → Create → Import a repository and choose docvenance.
   - Name the Worker `research-site-relay`, the same as `name` in `relay/wrangler.toml`.
   - Build settings: Root directory `relay` (expand advanced settings if not shown), Deploy command `npx wrangler deploy`. If there are Build watch paths, set `relay/*`.
   - After deploying, under the Worker's Settings → Variables and Secrets, add `GITHUB_APP_PRIVATE_KEY` of type **Secret**. Its value is the whole content of the converted `app-key.pem`. Then delete the downloaded and converted key files.
   - Settings that may be public (`GITHUB_APP_ID`, `ALLOWED_REPOS`, `ALLOWED_ORIGINS`) and rate limits are in `relay/wrangler.toml`. To change them, edit the file and push.
   - The address is `https://research-site-relay.<account subdomain>.workers.dev`. `/health` should return `{"ok":true}`.
   - To use a terminal instead of the dashboard: `cd relay && npm install && npx wrangler login && npx wrangler deploy && npx wrangler secret put GITHUB_APP_PRIVATE_KEY < app-key.pem`.
4. **Set the intake address**: add `with: feedback_endpoint: <Worker address>` to the document repository's `site.yml` and push.

---

[← Feature list](../README.en.md#documents)
