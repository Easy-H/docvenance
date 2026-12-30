# Version management

The rules for releasing the builder and editions of the manual site. How to change and check the builder is in the [development document](README.en.md).

## Numbers

| Name | Meaning | Moves? |
| --- | --- | --- |
| `v2026.12.4` | The builder as released then | Never |
| `edition/2026.12.4` | The manual edition with the same number (made by the deployment) | Never |
| `v2` | The latest builder with compatible settings and addresses. Document repositories use it by default | On every release |

## Releasing

The workflow of a document repository calls `build.yml@v2`, and the builder is also fetched from `v2` by default (`site_ref`). Moving the `v2` tag makes those repositories use the new builder from their next deployment.

For every release, add a version tag that never moves and move `v2` to the same commit. Version tags are numbered by date (`v2026.12`, then `v2026.12.2` and so on within the same month). The 2 in `v2` means that settings and addresses stay compatible.

When a version is stable and you release it, raise the manual's edition with it.

1. Check that "테스트" (tests) and "빌드 확인" (build check) passed on `main`.
2. Raise `version` in `docs/configure.yaml` and merge to `main`. This releases a new edition of the manual ([Editions of the manual site](#editions-of-the-manual-site)).
3. Once the checks on the merged commit pass, add the version tag and move `v2`.

For changes that do not warrant an edition, such as an urgent bug fix, skip step 2 and only tag.

```sh
git fetch origin
gh run list --branch main --limit 5   # check that the last "테스트" (tests) and "빌드 확인" (build check) passed
git tag v2026.12.5 origin/main        # the new version. Never move an existing version tag
git tag -f v2 origin/main
git push origin refs/tags/v2026.12.5
git push -f origin refs/tags/v2
```

- Until the tag is moved, fixes do not reach users. After fixing a bug, merge and then move the tag too.
- To roll back, point `v2` at the previous version tag, as in `git tag -f v2 v2026.12.4`, and push `v2` again.
- If settings or addresses change incompatibly, leave `v2` and make a new tag (`v3`). Then also update the `site_ref` defaults of `build.yml` and `release.yml`, `site/init.js`, and `@v2` and `#v2` in the documents and `site/cli.js`.

## Editions of the manual site

The manual site (`docs/`) releases editions too. Raising `version` in `docs/configure.yaml` and merging to `main` creates an `edition/<edition>` tag and a Release titled "<edition> 판". It is an archived copy of the manual. It is raised when the builder is released ([Releasing](#releasing)), but releasing an edition does not release the builder. The builder's version is a tag such as `v2026.12.4`.

- The edition number matches the tag of the builder released with it (`2026.12.4` for the tag `v2026.12.4`). A number used only for a tag, without an edition, stays empty and is not reused for anything else.
- Until `version` is raised, changes to the manual appear only at `/beta/`.
- To discard an edition, delete both the Release and the tag. Deleting only the Release stops the next deployment. Addresses that cite a discarded edition no longer open.

---

[← Feature list](../README.en.md#documents)
