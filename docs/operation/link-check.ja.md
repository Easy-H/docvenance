# 外部リンクの検査

リポジトリ内の壊れたリンクは、ビルドのたびに見つかります。他のサイトの URL は、結果が相手のサーバーの状態に左右されるため、ビルドでは検査しません。必要なときに [lychee](https://github.com/lycheeverse/lychee) で自分で検査します。

文書リポジトリに `.github/workflows/links.yml` を追加します。検査するには、リポジトリの Actions で「外部リンク」を選び、「Run workflow」を押します。

```yaml
name: 外部リンク
on: workflow_dispatch
permissions:
  contents: read
jobs:
  links:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: lycheeverse/lychee-action@v2
        with:
          args: --scheme https --scheme http --max-concurrency 4 --timeout 20 --no-progress './**/*.md' './**/*.bib'
          fail: false
```

結果は実行サマリーに表で表示されます。検査が失敗しても公開には影響しません。

## 結果の読み方

| 結果 | 意味 | 対応 |
| --- | --- | --- |
| 404、410 | ページがない | ブラウザーで確認して URL を直す |
| 403、429 | 自動検査が拒否された | 壊れていない可能性がある。ブラウザーで確認する |
| 5xx、タイムアウト | サーバーが一時的に止まっている可能性がある | 数日後にもう一度検査する |

- 消えたページは、[Internet Archive](https://web.archive.org) で以前の版を探し、その URL を使います。引用するページを事前に保存しておくと、消えても確認できます。
- 論文は、ウェブの URL より DOI のほうが長く残ります。
- 定期実行はしません([原則6](https://github.com/chess-freak/outpost/blob/main/docs/development/principles.ja.md#6-中核機能は静的ホスティングだけで動く))。

---

[← 機能の目次](../README.ja.md#文書)
