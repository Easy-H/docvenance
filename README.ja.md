# outpost

[한국어](README.md) · [English](README.en.md)

<p>
  <a href="https://chess-freak.github.io/outpost/ja/"><img src="docs/images/screenshot.ja.png" width="76.04%" alt="PC で見た利用ガイドの最初の画面。左に文書一覧、中央に本文と最終更新日・変更履歴・引用ボタン、右にこのページの目次がある"></a>
  <a href="https://chess-freak.github.io/outpost/ja/"><img src="docs/images/screenshot-mobile.ja.png" width="21.96%" alt="スマートフォンで見た同じ画面。文書一覧は上のメニューボタンで開き、本文が画面の幅いっぱいになる"></a>
</p>

**Markdown で文書を書くと、読者が根拠資料と版ごとの違いを確認できる静的サイトができます。** 文書が使うデータと出典、変わった値、訂正と撤回、引用できる正式版をサイトで確認できます。研究記録、報告書、政策や仕様の文書のように「何を根拠に、いつ変わったのか」が重要な文章に向いています。

**[版の比較の例](https://chess-freak.github.io/outpost/v/2026.12.7/ja/example/)**:数値を直して結論が変わった報告書を、前の版と比較します。

文書リポジトリの Markdown 文書をウェブサイトにし、サイトで受け付けた提案をそのリポジトリの GitHub Issue として登録します。文書リポジトリに置くのは、文書と短い呼び出し用ワークフロー1つだけです。

**図はコードではなく宣言で書きます。** 何をどう見せるかを書いたファイルをリポジトリに置き、文書からはリンクするだけです。ビルダーがその場所に図を展開します。グラフは Vega-Lite、フローチャートは Mermaid のような宣言型の可視化記法を使います。

**outpost がなくなっても、あなたの文書は壊れません。** 文章はすべて標準の Markdown のまま残り、グラフや図(Vega-Lite、Mermaid)も標準の宣言形式で書かれているので、いつでも別のツールでそのまま開けます。[ビルダーがない場合に変わること](docs/about.ja.md#outpostがなくても文書は残る)

**[利用ガイド](https://chess-freak.github.io/outpost/ja/)** — このリポジトリの `docs/` を outpost で作ったサイトです。GitHub では[文書の目次](docs/guide.ja.md)から読んでください。

## はじめる

コードを扱わない方は、[コードを知らなくてもはじめる](docs/setup/without-code.ja.md)の手順に沿ってください。ブラウザーだけで始められます。

初めての方は、[文書リポジトリにサイトを付ける](docs/setup/getting-started.ja.md)から読んでください。`site.yml` を1つ追加して GitHub Pages を有効にするだけです。

`npx github:chess-freak/outpost#v2 init` を実行すると、必要なファイルが作られます。

公開する前に自分のコンピューターで確認することもできます。文書リポジトリのフォルダーで実行します([詳しくは](docs/setup/preview.ja.md))。

```sh
npx github:chess-freak/outpost#v2 preview
```

## 開発

```
.github/workflows/build.yml  再利用ワークフロー。文書リポジトリが呼び出すと、サイトを作ってそのリポジトリの GitHub Pages に公開する
site/                        サイトビルダー(コマンドは cli.js、役割ごとのフォルダーのモジュール、template.html、assets/)。目次の自動生成、検索、右下の「!」提案ボタン
relay/                       受付サービス(Cloudflare Worker)。フォームの内容を受け取って Issue を作る
docs/                        機能ごとの文書
  setup/                     はじめ方と設定
  writing/                   文章の書き方
  visuals/                   図とデータ
  citation/                  引用と版
  operation/                 提案の受付と運用
  development/               開発と自前運用
tests/                       ビルダーのテスト
```

- [ローカルでの確認とビルダーの構成](docs/development/builder.ja.md):ビルダーを直しながらの確認、テスト、ビルダーとデザインのファイル
- [機能追加の原則](docs/development/principles.ja.md):新しい機能を入れる前に確認する基準
- [バージョン管理](docs/development/versioning.ja.md):バージョン番号、リリースの手順、説明書サイトの版

## ライセンス

[MIT](LICENSE)。このビルダーで作った文書やデータには適用されません。文書のライセンスは [`configure.yaml`](docs/citation/page-info.ja.md) に別に書きます。

地図の背景の海岸線(`site/assets/land.json`)は、パブリックドメインの [Natural Earth](https://www.naturalearthdata.com) 1:50m データです。
