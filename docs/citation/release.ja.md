# バージョンとデータ一式

`v1.0` のようなタグをリポジトリに push すると、GitHub Release を作り、データの ZIP を添付します。読者はリポジトリ全体をダウンロードせずに、そのバージョンのデータを取得して再計算できます。[Zenodo](https://zenodo.org) と連携すれば、バージョンごとの DOI も得られます。

サイトを公開するたびには行いません。どの時点をバージョンとして公表するかは、人がタグで決めます。

## 設定する

文書リポジトリに `.github/workflows/release.yml` を追加します。公開用の `site.yml` はそのままにします。

```yaml
name: Release
on:
  push:
    tags: ['v*']
permissions:
  contents: write
jobs:
  release:
    uses: chess-freak/outpost/.github/workflows/release.yml@v2
```

次にタグを push します。

```bash
git tag v1.0
git push origin v1.0
```

- `site.yml` で `docs_dir`、`site_repository`、`site_ref` を変えた場合は、ここにも `with` に同じ値を書きます。
- リンク切れのように公開を止める問題があると、Release は作りません。直したコミットに新しいタグを付けます。
- `v1.0-rc.1` のように `-` を含むタグは、プレリリースになります。
- GitHub で先に Release を作った場合は、その説明を保ってデータだけを添付します。
- `with: { dry_run: true }` にすると、まとめるだけで Release は作りません。結果は実行の Artifacts に `release` として7日間残ります。

## 一式に入るもの

[`datapackage.json`](../visuals/csv-table.ja.md#列の説明) の `resources` に挙げたファイルだけです。文書で使っているのに挙げていないデータは、実行ログで知らせます。何も挙げていなければ、ZIP なしで Release を作ります。

| ファイル | 内容 |
| --- | --- |
| `resources` のファイル | フォルダー構成を保ったまま |
| `datapackage.json` と別ファイルの列の説明(`schema`) | 列の意味、単位、出典 |
| `LICENSE`、`CITATION.cff` | 文書フォルダーにライセンスがなければリポジトリの一番上から |
| `MANIFEST.json` | リポジトリ、バージョン、コミット、各ファイルのサイズと SHA-256 |

- タグが指すコミットの内容をまとめます。
- 挙げたファイルがリポジトリにないか Git LFS にあると失敗します。インターネットの URL で指定したデータは含まず、その旨を知らせます。
- 一式は公開されます。公開できないデータは `resources` に挙げないでください。

## サイトに置かない資料

全データや高解像度の原本のような、ダウンロードだけに使う大きな資料は、`_raw/` のように `_` で始まるフォルダーに置きます。そのフォルダーはサイトにコピーされませんが、`resources` に挙げたファイルは一式に入ります。

```json
{ "name": "survey", "resources": [{ "name": "full", "path": "_raw/full.csv" }] }
```

- `datapackage.json` は `_` で始まらないフォルダーに置きます。
- 文書からこれらのファイルに直接リンクすることはできません。`https://github.com/<所有者>/<リポジトリ>/releases/tag/v1.0` のように、バージョンを固定した Release の URL を書きます。`latest` を含む URL は、新しいバージョンが出ると別のデータを指します。
- 本文の表やグラフが読むデータは移さないでください。Release が開かなくても、根拠はサイトで見える必要があります。
- サイトに既にあったファイルを移すと、その URL は開かなくなります。

## Release の説明

前のバージョンから追加、変更、削除されたデータ、[そのデータを使う節](../setup/pull-request.ja.md#変更されたデータを使う節)、新しい[訂正と撤回](corrections.ja.md)を並べ、その後に GitHub が生成する変更一覧が続きます。後から GitHub で編集できます。

## 自分のコンピューターで作る

```bash
npx github:chess-freak/outpost#v2 bundle --version v1.0
```

`_build/release` に ZIP と説明(`notes.md`)を作ります。コミットしていない内容は含みません。Zenodo や機関リポジトリに自分でアップロードするときに使います。

## Zenodo で DOI を取得する

1. GitHub アカウントで Zenodo にログインし、このリポジトリを有効にします。リポジトリの所有者が一度だけ行います。
2. タグを push して Release を作ります。
3. Zenodo にレコードができたことを確認します。アクションが作った Release も Zenodo が取り込むかは、実際のリポジトリではまだ確認していません。レコードがなければ、GitHub の画面で Release を作り、アクションはデータの添付だけに使います。
4. DOI はバージョンごとに1つと、全バージョンを代表する1つがあります。代表の DOI を [`CITATION.cff`](page-info.ja.md#citationcff) の `doi` に書くと、サイトの引用にも表示されます。新しいバージョンのたびに変える必要はありません。

最初のレコードでは、Zenodo がデータの ZIP と GitHub が作るソース ZIP のどちらを保管したかも確認してください。ソース ZIP から外したいファイルは `.gitattributes` に書きます。データの ZIP には影響しません。

```gitattributes
drafts/ export-ignore
```

---

[← 機能の目次](../README.ja.md#文書)
