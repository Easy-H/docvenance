# Using a fork

Fork docvenance to use your own builder and intake service. The intake address is in the `site.yml` of each document repository, not in docvenance, so a fork does not carry the original intake service with it.

1. Fork docvenance and keep it public.
2. In `site.yml` of the document repository, change the repository in `uses:` to your fork, and add `site_repository: <your account>/docvenance` under `with:` (so the builder files also come from the fork).
3. If you won't accept suggestions, don't set `feedback_endpoint`. Then there is no "!" button and no need for an intake service.
4. To accept suggestions, do steps 2–3 of [Running your own intake service](relay-setup.en.md) with your own account, and change `GITHUB_APP_ID` in `relay/wrangler.toml` to your app. If the site is on github.io, you may leave `ALLOWED_ORIGINS` as it is.

---

[← Feature list](../README.en.md#documents)
