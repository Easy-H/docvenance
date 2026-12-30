# 文書リポジトリにサイトを付ける

## コマンドで作る

文書リポジトリのフォルダーで実行します(Node.js 22 以上)。文書が1つのフォルダーだけにある場合は、`init docs` のようにフォルダーを指定します。

```sh
npx github:chess-freak/outpost#v2 init
```

`.github/workflows/` に `site.yml`(公開)と `check.yml`([PR の検査](pull-request.ja.md))、[エージェント向けの指示ファイルをサイトから除く](configuration.ja.md#サイトから除くもの) [`configure.yaml`](configuration.ja.md)、そして `README.md` がない場合は最初のページを作ります。既にあるファイルは変更しません。続いて Settings → Pages の Source を「GitHub Actions」にして(無料アカウントは公開リポジトリが必要)push します。公開が終わると `https://<所有者>.github.io/<リポジトリ>/` で確認できます。進行状況と失敗の理由は、リポジトリの Actions タブに表示されます。

## 自分で作る

1. `.github/workflows/site.yml` を追加します。

   ```yaml
   name: 文書サイト
   on:
     push:
       branches: [main]
     workflow_dispatch:
   permissions:
     contents: write       # 発行した版を保管する
     pages: write
     id-token: write
   concurrency:
     group: pages
     cancel-in-progress: false
     queue: max
   jobs:
     site:
       uses: chess-freak/outpost/.github/workflows/build.yml@v2
       with:
         # 提案の受付先。この行がなければ提案(「!」)ボタンは付かない。
         feedback_endpoint: https://research-site-relay.revulet.workers.dev
   ```

2. 公開する前に、文書リポジトリのフォルダーで `npx github:chess-freak/outpost#v2 preview` を実行してサイトを確認します(Node.js 22 以上が必要、[詳しくは](preview.ja.md))。省いても公開には支障ありません。
3. リポジトリの Settings → Pages で、Source を「GitHub Actions」にします(無料アカウントは公開リポジトリが必要)。
4. 提案を受け付けるには、そのリポジトリに[受付用の GitHub App](https://github.com/apps/research-site-relay) をインストールします(自分のアカウントにインストール済みなら、アプリ設定の Repository access にリポジトリを追加します)。あわせて、リポジトリに `제안` というラベルを作ります。誰でも自分のリポジトリにインストールでき、サイトは `<所有者>.github.io/<リポジトリ>/` にある必要があります。

`configure.yaml` に `version` を書くと[版](../citation/archive.ja.md)を発行し、その後の修正は `/beta/` に表示されます。書かなければ版は管理せず、最新のコミットを表示します。

## ワークフローの入力値

| 入力値 | 既定値 | 意味 |
| --- | --- | --- |
| `feedback_endpoint` | 空 | 提案の受付先。空なら [`configure.yaml` の `feedback`](../operation/feedback.ja.md) に従う |
| `docs_dir` | 空 | サイトにするフォルダー。空ならリポジトリ全体([1つのフォルダーだけをサイトにする](#1つのフォルダーだけをサイトにする)) |
| `site_repository` | `chess-freak/outpost` | ビルダーを取得するリポジトリ。フォークした場合は自分のフォーク |
| `site_ref` | `v2` | ビルダーのブランチまたはタグ |
| `notices_only` | `false` | 最新の本文を外し、訂正と撤回だけを反映する([正式版](../citation/archive.ja.md#訂正と撤回)) |
| `deploy` | `true` | `false` なら公開も版の保管もせず、ビルドの検査だけをする([PR の検査](pull-request.ja.md)) |

## ベータ版のビルダーを使う

まだ正式に出ていない機能を先に使うには、`v2` タグの代わりに `main` ブランチを使います。`uses` の `@main` はワークフローだけを選び、ビルダーは `site_ref` で選ぶので、両方を書きます。`with` が既にある場合は、そこに `site_ref: main` の行を足します。

```yaml
jobs:
  site:
    uses: chess-freak/outpost/.github/workflows/build.yml@main
    with:
      site_ref: main
```

- ベータ版ビルダーの機能は[ベータ版の説明書](https://chess-freak.github.io/outpost/beta/ja/)にあります。説明書サイトの最初の画面は最後に出した正式版なので、載っていないことがあります。
- `release.yml` も呼び出している場合は同じように変えます。
- 公開前の確認は `npx github:chess-freak/outpost#main preview` で行います。
- `main` に入った変更は、次の公開から反映されます。予告なく設定や動作が変わることがあります。戻すには `@v2` に書き直し、`site_ref` の行を消します。

## 1つのフォルダーだけをサイトにする

コードと文書が同じリポジトリにある場合は、文書フォルダーだけを指定します。

```yaml
    with:
      docs_dir: docs
```

- [設定](configuration.ja.md)ファイル `configure.yaml` もそのフォルダーに置き、その中のパスはそのフォルダーを基準にします。
- 最初の画面はそのフォルダーの `README.md` です。別の文書にするには `configure.yaml` の `home` に書きます。
- `../src/main.py` のようにフォルダーの外のファイルへ向けたリンクは、GitHub のそのファイルに移動します。外のファイルは[展開](../visuals/graph.ja.md)もプレビューもできないので、グラフやデータは文書フォルダーの中に置きます。
- `check.yml`([PR の検査](pull-request.ja.md))にも同じ値を書きます。

## 目次の規則

目次はフォルダー構成に従います。フォルダーの `README.md` がそのフォルダーの最初のページになり、H1 が節の名前になります。README がないフォルダーは、[`configure.yaml`](configuration.ja.md) の `nav.folders` に書いた名前を使います。それもなければ、組み込みの名前(cases、sources など)かフォルダー名が表示されます。ページ名は文書の H1 です。

目次の順序は、`README.md` に張ったリンクの順に従います。ファイル名に番号を付ける必要はなく、読ませたい順にリンクを並べます。GitHub で開いても、その一覧がそのまま順序になります。

```markdown
- [準備](setup/install.md)
- [最初の文書を書く](setup/first-page.md)
- [画像を入れる](visuals/images.md)
```

- フォルダー内の順序は、そのフォルダーの `README.md` に従います。そこにリンクがなければ、上のフォルダーの `README.md` に従います。
- フォルダー(節)の順序は、中の文書が最初にリンクされた位置で決まります。
- リンクしていない文書やフォルダーは、その後ろに名前順で並びます。同じフォルダーでは、文書が下位フォルダーより先です。
- 紹介文の中のリンクも数えます。
- フォルダーの順序だけを別に決めるには、[`configure.yaml`](configuration.ja.md) の `nav.order` に書きます。リンクの順より優先されます。

`notes.md` と `notes/README.md` はどちらも URL が `/notes/` になるため、同時には置けません。`notes/index.html` ファイルも同じです。URL が重なるとビルドが止まってファイル名を知らせるので、片方の名前を変えるか1つにまとめます。

## 公開の流れ

```
文書リポジトリに push
  → そのリポジトリの site.yml が build.yml を呼び出す
  → サイトを作って https://<所有者>.github.io/<リポジトリ>/ に公開
```

---

[← 機能の目次](../README.ja.md#文書)
