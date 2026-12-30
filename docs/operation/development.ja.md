# ローカルでの確認とビルダーの構成

機能を追加する前に、[機能追加の原則](principles.ja.md)を確認してください。

## ローカルで確認する

Node.js 22 以上と Chrome が必要です。

```sh
npm install

# 文書リポジトリの文書を見る。文書だけでなく、このリポジトリの site/ を直しても作り直して再読み込みする
node site/cli.js preview ../manchurian-expansion

# 公開されるサイトと同じように静止画像まで含めて作る(--endpoint がなければ提案ボタンなし)
node site/cli.js build ../manchurian-expansion --endpoint https://research-site-relay.revulet.workers.dev

# 受付サービス(Issue を作らず、作る内容を応答で返す)
cd relay
npm install
npm run dev   # http://localhost:8787
```

一度 `npm link` を実行すると、どのフォルダーからでも、直しているビルダーを `outpost` として呼び出せます。コマンドとオプションは[自分のコンピューターで確認する](../setup/preview.ja.md)にあります。

## テスト

```sh
npm test                                              # 4〜5分かかる
node --test tests/build.test.js                       # 1つのファイル
node --test --test-name-pattern=검색 tests/*.test.js   # 名前に 검색(検索)を含むものだけ
```

- テストは `tests/_docs/` の例の文書でサイトを作って確認します。機能を追加したら、例の文書とテストも追加します。

| ファイル | 確認するもの |
| --- | --- |
| `build.test.js` | 作られるファイルとコマンド |
| `embeds.test.js` | 展開するファイルと静止画像 |
| `browser.test.js`、`browser-embeds.test.js` | Chrome での画面の動作 |
| `editions.test.js`、`diff.test.js`、`archive.test.js`、`store.test.js` | 版とベータ版の発行、版の間で共有するファイル、サイトの容量、Release への保管 |
| `datadict.test.js`、`usage.test.js`、`data-feed.test.js`、`bundle.test.js` | データの検査、データの使用箇所、データフィード、データ一式 |
| `corrections.test.js`、`rows.test.js`、`aliases.test.js` | 訂正と撤回、表の行の引用、別の表記での検索 |
| `language.test.js`、`translations.test.js` | 画面の言語、翻訳文書 |
| `static.test.js` | 受付サービスや外部サービスがなくても動くこと、引用した版が残ること |
| `preview.test.js` | プレビュー |
| `llms.test.js`、`notebook.test.js`、`datadiff.test.js` | `llms.txt` と文書ごとの Markdown、Jupyter ノートブック、データの変わった値 |
| `feedback.test.js`、`report.test.js` | 提案の受け方、直す点を知らせる文章、`init` |

- `main` に push するか PR を開くと、GitHub Actions でも実行します。変わったファイルに必要なものだけを実行します。

| 変わったもの | テスト(`test.yml`) | ビルド確認(`build-check.yml`) |
| --- | --- | --- |
| `site/`、`package.json`、`build.yml` | 実行 | 実行 |
| `tests/` | 実行 | |
| `release.yml`、`docs/`、一番上の `*.md` | | 実行 |
| その他(`relay/`、画像など) | | |

- 「ビルド確認」(빌드 확인)は、文書リポジトリが呼び出す `build.yml` と `release.yml` を、このリポジトリの文書に対して公開せずに実行します。どちらも `gh workflow run 테스트 --ref <ブランチ>` のように手動で実行できます(테스트はテストのワークフロー名)。
- テスト中は外部の URL を遮断しますが、KaTeX、Vega、PDF、3D などのライブラリを読み込むテストはインターネットを使います。それらだけが失敗する場合は、CDN が一時的に止まっている可能性があります。
- `main` にマージしても、文書リポジトリにはすぐには届きません。既定では `v2` タグのビルダーを使うからです([リリース](#リリース))。`main` を指定したリポジトリ([ベータ版のビルダーを使う](../setup/getting-started.ja.md#ベータ版のビルダーを使う))にはすぐ届きます。

## リリース

文書リポジトリのワークフローは `build.yml@v2` を呼び出し、ビルダーも既定では `v2` から取得します(`site_ref`)。`v2` タグを移すと、それらのリポジトリは次の公開から新しいビルダーを使います。

リリースのたびに、移さないバージョンタグを付けて、`v2` を同じコミットに移します。バージョンタグは日付で付けます(`v2026.12`、同じ月にさらに出すときは `v2026.12.2` のようにします)。`v2` の 2 は、設定と URL に互換性があることを示します。

安定してリリースするときは、説明書の版も一緒に上げます。

1. `main` で「테스트」(テスト)と「빌드 확인」(ビルド確認)が通ったことを確認します。
2. `docs/configure.yaml` の `version` を上げて `main` にマージします。これで説明書の新しい版が発行されます([説明書サイトの版](#説明書サイトの版))。
3. マージしたコミットの検査が通ったら、バージョンタグを付けて `v2` を移します。

急ぎの不具合修正のように版を出すほどでない変更は、手順2を省いてタグだけを付けます。

```sh
git fetch origin
gh run list --branch main --limit 5   # 最後の「테스트」と「빌드 확인」が通ったことを確認
git tag v2026.12.5 origin/main            # 新しいバージョン。付けたバージョンタグは移さない
git tag -f v2 origin/main
git push origin refs/tags/v2026.12.5
git push -f origin refs/tags/v2
```

- タグを移すまで、修正は利用者に届きません。不具合を直したら、マージした後にタグも移します。
- 戻すには、`git tag -f v2 v2026.12.4` のように `v2` を前のバージョンタグに向けて、もう一度 push します。
- 設定や URL が互換性なく変わる場合は、`v2` はそのままにして新しいタグ(`v3`)を作ります。その際は `build.yml` と `release.yml` の `site_ref` の既定値、`site/init.js`、文書と `site/cli.js` の `@v2` と `#v2` も更新します。

### 説明書サイトの版

説明書サイト(`docs/`)も版を発行します。`docs/configure.yaml` の `version` を上げて `main` にマージすると、`edition/<版番号>` タグと「<版番号> 판」というタイトルの Release ができます。これは説明書の保管版です。ビルダーをリリースするときに上げますが([リリース](#リリース))、版を発行してもビルダーはリリースされません。ビルダーのバージョンは `v2026.12.4` のようなタグです。

- 版番号は、一緒にリリースするビルダーのタグに合わせます(タグが `v2026.12.4` なら `2026.12.4`)。版を出さずにタグだけに使った番号は空けておき、ほかには使いません。
- `version` を上げるまで、説明書の変更は `/beta/` にだけ表示されます。
- 版を取り消すには、Release とタグの両方を削除します。Release だけを削除すると次の公開が止まります。取り消した版を引用した URL は開かなくなります。

## 画面の文字

サイトに表示する文字は、`site/locales/ko.json`、`en.json`、`ja.json` に `"キー": "文字"` で書きます。文言を直すときは、これらのファイルだけを直します。

| 使う場所 | 呼び出し方 |
| --- | --- |
| ビルダー | `tr('cite.button')` |
| 画面のコード(`assets/`) | `rsT('cite.button')`。ビルドがその言語の文字を `assets/strings.js` に書き出す |
| テンプレート(`template.html`) | `{{cite.button}}` |

- 新しい文字は、すべてのファイルに同じキーで追加します。`{name}` のような埋め込み箇所は一致させます。
- `tests/language.test.js` が、欠けたキーや使われないキー、画面のコードに直接書かれた韓国語を検出します。
- ビルドの警告とコマンドの案内はここに置かず、コードに韓国語で書きます。

## ビルダーの構成

サイト生成ツールは使わず、`site/build/` がすべてを自分で作ります。外部パッケージは、Markdown の `markdown-it` と脚注拡張、設定ファイルの `yaml`、XML の検査の `saxes`、HTML の文字参照の `entities`、静止画像の `playwright-core` です。

`site/` の一番上には、コマンド(`cli.js`、`init.js`)、ワークフローが呼び出す `store.js`(Release への保管)、`template.html`、画面のコード `assets/`、画面の文字 `locales/` があり、残りは役割ごとのフォルダーにあります。

| フォルダー | 役割 |
| --- | --- |
| `build/` | サイトを1組作る。順序は `index.js` が決める。設定(`config.js`)、文書の収集(`project.js`、`sources.js`)、URL と目次(`site.js`)、本文(`documents.js`、`body.js`)、ページ(`template.js`、`pages.js`、`meta.js`、`backlinks.js`)、検索やフィードなどサイト全体のファイル(`outputs.js`)、外部ライブラリのタグ(`libs.js`)、静止画像の埋め込み(`snaps.js`)、翻訳(`translations.js`)、画面コードの結合(`screen.js`) |
| `markdown/` | `index.js` が文法を登録する。GitHub の文法(`github.js`)、コードと数式のブロック(`blocks.js`、`dollarmath.js`)、相互参照と番号(`refs.js`、`numbering.js`)、ファイルの展開(`embeds.js`、`check.js`、`files.js`、`notebook.js`)、文書間のリンク(`links.js`) |
| `data/` | CSV の表、列の説明と値の検査、データの変わった値、データの使用箇所と読み直す節、参考文献 |
| `editions/` | 版の発行(`publish.js`、`version.js`)、比較(`compare.js`、`diff.js`、`matcher.js`)、固定と保管(`freeze.js`、`archive.js`)、最後の版とベータ版の組み立て(`release.js`、`assemble.js`)、ブラウザーで過去の版と最後の版を比べるページ(`browser/`)、訂正と撤回(`corrections.js`) |
| `output/` | `llms.txt` と文書ごとの Markdown、サイトマップとフィード、著者と DOI、Release のデータ一式、サイトの容量 |
| `preview/` | プレビューとサーバー、展開するファイルの静止画像(Chrome) |
| `shared/` | 直す点を知らせる文章、文字列・URL・パスの関数、git の読み取り、画面の言語 |

- デザインは `site/assets/style.css` の一番上の変数(フォント、本文の幅、色)で変えます。文書リポジトリの [`theme.css`](../setup/configuration.ja.md#cssでデザインを直す) がこれらの変数を使うので、名前と意味は変えません。画面の動作(テーマ、検索、目次、上下のボタン、提案)のソースは `site/assets/site/` に機能ごとに分けてあり、ビルドがファイル名の順につないで `assets/site.js` 1つにします(`build/screen.js`)。ファイルごとに1つの関数で包み、共有するものは `window.rsUi`(画面の機能)と `window.rsKit`(展開したファイル)に置きます。ほかのファイルのものは先頭で取り出すので、定義するファイルの番号が前でなければなりません。
- CSS と JS の URL には、内容に応じて変わる `?v=` の値が付きます。GitHub Pages がファイルを10分キャッシュしても、公開直後に古い CSS が混ざりません。

---

[← 機能の目次](../README.ja.md#文書)
