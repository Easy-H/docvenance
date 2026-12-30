# Pull Request の検査

PR をマージする前に、公開せずにサイトをビルドします。見つからないリンク、存在しない引用キー、グラフが読むデータファイルの欠落など、公開を止める問題があれば、PR の検査が失敗します。

## 設定する

文書リポジトリに `.github/workflows/check.yml` を追加します。公開用の `site.yml` はそのままにします。

```yaml
name: 文書の検査
on:
  pull_request:
permissions:
  contents: read
concurrency:
  group: check-${{ github.ref }}
  cancel-in-progress: true
jobs:
  check:
    uses: chess-freak/outpost/.github/workflows/build.yml@v2
    with:
      deploy: false
```

- `site.yml` に `pull_request` を足さず、別のファイルにします。`concurrency` のグループを共有すると、PR が実行中の公開を取り消すことがあり、検査には公開の権限も要りません。
- `site.yml` で `docs_dir`、`site_repository`、`site_ref` を変えた場合は、ここにも同じ値を書きます。
- 検査が通ったときだけマージできるようにするには、リポジトリの Settings のブランチ規則で必須にします。

## 結果を見る

- 失敗の理由は、検査の実行サマリーにエラーとして、ファイル、行、直し方とともに表示されます。行がわかるエラーは、PR の「Files changed」のその行にも表示されます。
- 成功すると、実行サマリーの Artifacts に `site-preview` が7日間残ります。ダウンロードして展開し、そのフォルダーで `npx serve` を実行して表示された URL を開きます。
- プレビューには提案ボタンも正式版(`v/`)もなく、版の発行もしません。

## 変更されたデータを使う節

PR でデータが変わると、実行サマリーに読み直すべき節が表で表示されます。表の値を直して、本文に書き写した数値を直し忘れないためです。知らせるだけで、検査は失敗しません。設定は不要です。

| 変更されたデータ | 読み直す場所 | 使い方 |
| --- | --- | --- |
| data/population.csv | 地域別の人口 › 甲地域 | 本文のリンク、表 1 |
| data/population.csv | 人口の推移 › 流れ | グラフ 1 |

- 対象の数え方は[根拠資料](../visuals/data-usage.ja.md)と同じです。変更した資料を[原資料](../visuals/data-usage.ja.md#原資料を書く)に挙げているデータを使う節も表示されます。
- 同じ PR で表を外したりファイルを削除した場合は、「使われなくなった」「ファイル削除」と表示されます。新しく追加したファイルと、名前だけの変更は表示されません。
- リンクなしで文字として書き写しただけの数値は見つけられません。数値のある節に表へのリンクを張ると表示されます。
- 自分のコンピューターでは `outpost build --base main` で確認します。コミットしていない変更も比較します。

## 外部の人の PR

静止画像を作るために、検査は PR に含まれる HTML ページを Chrome で開きます。中のスクリプトも実行されます。上のように `pull_request` と `contents: read` を使えば、リポジトリを変更する権限なしで実行されます。`pull_request_target` に変えたり、書き込み権限や secrets を渡したりしないでください。

---

[← 機能の目次](../README.ja.md#文書)
