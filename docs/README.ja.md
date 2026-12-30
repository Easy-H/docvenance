# outpost

**Markdown で文書を書くと、読者が根拠資料と版ごとの違いを確認できる静的サイトができます。** 文書が使うデータと出典、変わった値、訂正と撤回、引用できる正式版をサイトで確認できます。研究記録、報告書、政策や仕様の文書のように「何を根拠に、いつ変わったのか」が重要な文章に向いています。

文書リポジトリの Markdown 文書をウェブサイトにし、サイトで受け付けた提案をそのリポジトリの GitHub Issue として登録します。文書リポジトリに置くのは、文書と短い呼び出し用ワークフロー1つだけです。

**図はコードではなく宣言で書きます。** 何をどう見せるかを書いたファイルをリポジトリに置き、文書からはリンクするだけです。ビルダーがその場所に図を展開します。グラフは Vega-Lite、フローチャートは Mermaid のような宣言型の可視化記法を使います。

**outpost がなくなっても、あなたの文書は壊れません。** 文章はすべて標準の Markdown のまま残り、グラフや図(Vega-Lite、Mermaid)も標準の宣言形式で書かれているので、いつでも別のツールでそのまま開けます。[ビルダーがない場合に変わること](about.ja.md#outpostがなくても文書は残る)

コードと Issue は [GitHub リポジトリ](https://github.com/chess-freak/outpost)にあります。

## はじめる

コードを扱わない方は、[コードを知らなくてもはじめる](setup/without-code.ja.md)の手順に沿ってください。ブラウザーだけで始められます。

初めての方は、[文書リポジトリにサイトを付ける](setup/getting-started.ja.md)から読んでください。`site.yml` を1つ追加して GitHub Pages を有効にするだけです。

`npx github:chess-freak/outpost#v2 init` を実行すると、必要なファイルが作られます。

公開する前に自分のコンピューターで確認することもできます。文書リポジトリのフォルダーで実行します([詳しくは](setup/preview.ja.md))。

```sh
npx github:chess-freak/outpost#v2 preview
```

## 文書

### はじめ方と設定

| 文書 | 内容 |
| --- | --- |
| [コードを知らなくてもはじめる](setup/without-code.ja.md) | GitHub のウェブ画面でサイトを作り、GitHub Desktop と VS Code で書く |
| [文書リポジトリにサイトを付ける](setup/getting-started.ja.md) | `site.yml`、ワークフローの入力値、目次の規則 |
| [設定(configure.yaml)](setup/configuration.ja.md) | サイト名、最初の画面、色とフォント、CSS、目次の順序 |
| [自分のコンピューターで確認する](setup/preview.ja.md) | 保存するたびに再読み込みされるサイトを見ながら書く |
| [Pull Request の検査](setup/pull-request.ja.md) | マージ前に公開せずにビルドを検査し、プレビューを受け取る |
| [検索](setup/search.ja.md) | 節ごとの検索、ハイライト、キーボード操作 |
| [サイトマップとフィード](setup/feed.ja.md) | `sitemap.xml` と変更された文書の Atom フィード |

### 文章の書き方

| 文書 | 内容 |
| --- | --- |
| [数式、脚注、表、注記、チェックリスト](writing/writing.ja.md) | LaTeX の数式、脚注、表の並べ替え、`> [!NOTE]`、`- [x]` |
| [相互参照とプレビュー](writing/references.ja.md) | 図・表・式・節の番号、`[@名前]`、他の文書への参照、この文書に言及している文書、リンク先の文書やファイルのプレビュー |
| [参考文献](writing/bibliography.ja.md) | BibTeX、`[@引用キー]`、参考文献一覧 |
| [主張と根拠の比較](writing/claims.ja.md) | 資料ごとの主張と研究の判断を表にする |
| [翻訳文書](writing/translation.ja.md) | `a.md` の翻訳 `a.ja.md`、言語の選択リスト、欠けた翻訳と古くなった翻訳 |

### 図とデータ

宣言形式のファイルをリポジトリに置いて文書からリンクすると、その場所に展開されます。音声と動画を除き、印刷時とスクリプトを切った画面のためにビルド時に静止画像も作ります。

| 見せたいもの | 形式 | 文書に書くもの |
| --- | --- | --- |
| [表](visuals/csv-table.ja.md) | CSV(`.csv`)。並べ替え、絞り込み、ダウンロードが付き、`datapackage.json` の列の説明を表示する | 単独の行のリンク |
| [グラフ](visuals/graph.ja.md) | [Vega-Lite](https://vega.github.io/vega-lite/)(`.vl.json`)、Vega(`.vg.json`) | 単独の行のリンク |
| [楽譜](visuals/score.ja.md) | ABC(`.abc`)、MusicXML(`.musicxml`、`.mxl`) | 単独の行のリンク |
| [化学式](visuals/chemistry.ja.md) | mhchem | 数式の中の `\ce{…}` |
| [分子の構造式](visuals/chemistry.ja.md#構造式) | SMILES(`.smi`) | 単独の行のリンク |
| [関係のグラフ](visuals/graphviz.ja.md) | Graphviz(`.dot`、`.gv`) | 単独の行のリンク |
| [3D モデルと分子の立体構造](visuals/model.ja.md) | glTF(`.glb`)、STL(`.stl`)、PDB(`.pdb`) | 単独の行のリンク |
| [Jupyter ノートブック](visuals/notebook.ja.md) | `.ipynb`。保存された出力を表示し、実行はしない | 単独の行のリンク |
| [PDF、音声、動画](visuals/media.ja.md) | `.pdf`、`.mp3`、`.mp4` など | 単独の行のリンク |
| [地図](visuals/map.ja.md) | GeoJSON(`.geojson`)、TopoJSON、KML、GPX | 単独の行のリンク、または `geojson` ブロック |
| [フローチャートと簡単なグラフ](visuals/mermaid.ja.md) | [Mermaid](https://mermaid.js.org) | `mermaid` ブロック |
| [宣言で表せない画面](visuals/graph.ja.md#ウェブページ) | HTML(`.html`) | 単独の行のリンク |

データを使う文書の下には[根拠資料](visuals/data-usage.ja.md)が付きます。

### 引用と版

| 文書 | 内容 |
| --- | --- |
| [日付、引用、著者](citation/page-info.ja.md) | 「引用」ボタン、著者、ORCID、DOI、ライセンス、`metadata` で読む `CITATION.cff` |
| [正式版とベータ版](citation/archive.ja.md) | `version` で版を固定し、前の版と比較する |
| [AI ツール向け](setup/llms.ja.md) | 自動で作る `llms.txt` と文書ごとの Markdown |
| [訂正と撤回](citation/corrections.ja.md) | 訂正や撤回をした結果を、文書とまとめページで告知する |
| [バージョンとデータ一式](citation/release.ja.md) | タグを push して GitHub Release にデータの ZIP を添付し、Zenodo で DOI を取得する |
| [印刷とリンクのプレビュー](citation/print.ja.md) | 「印刷・PDF」ボタン、保存した PDF の形、メッセンジャーのプレビュー |

### 提案の受付と運用

| 文書 | 内容 |
| --- | --- |
| [提案する](operation/feedback.ja.md) | 提案が Issue になる流れ、連絡先、悪用の防止 |
| [受付サービスをつなぐ ↗](https://github.com/apps/research-site-relay) | GitHub App のページに移動します。「Install」を押して、提案を受け付けるリポジトリを選びます。残りの2段階は[提案する](operation/feedback.ja.md#受付サービスをつなぐ)にあります |
| [受付サービスを自分で運用する](operation/relay-setup.ja.md) | 自分の GitHub App と Cloudflare Worker で運用する場合だけ |
| [フォークして使う](operation/fork.ja.md) | 自分のビルダーと受付サービスを使う |
| [外部リンクの検査](operation/link-check.ja.md) | 必要なときに他のサイトの壊れた URL を探す |
