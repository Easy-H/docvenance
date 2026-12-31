# outpost で作った文書

いま見ていたサイトは [outpost](https://github.com/chess-freak/outpost) で作られました。outpost は、Git リポジトリの Markdown 文書をウェブサイトにし、読者が「何を根拠に、いつ変わったのか」を確認できるようにするツールです。

## 読者が確認できること

- [文書が使うデータと出典](visuals/data-usage.ja.md)
- [文書の最終更新日と引用の方法](citation/page-info.ja.md)
- [正式版と版ごとの違い](citation/archive.ja.md)
- [訂正と撤回](citation/corrections.ja.md)
- [例の報告書で版の比較を試す](https://chess-freak.github.io/outpost/v/2026.12.7/ja/example/)

サイトに何が表示されるかは、書いた人がどの機能を使ったかによって変わります。

## outpostがなくても文書は残る

**outpost がなくなっても、あなたの文書は壊れません。文章はすべて標準の Markdown のまま残り、グラフや図(Vega-Lite、Mermaid)も標準の宣言形式で書かれているので、いつでも別のツールでそのまま開けます。**

- 本文はリポジトリの Markdown ファイルです。GitHub でそのまま読めます。
- Vega-Lite のグラフは別のファイル(`.vl.json`)で、Mermaid の図は文書内の `mermaid` ブロックです。
- 表のデータは CSV ファイルです。

別のツールでは次の点が異なります。

- グラフや表が展開されていた場所には、ファイルへのリンクが見えます。
- `{#名前}` や `[@名前]` のように番号を付ける[相互参照の記法](writing/references.ja.md)は、書いたまま表示されます。
- 版の比較、引用ボタン、検索など、サイトが追加する機能はありません。

## 自分の文書に使うには

[コードを知らなくてもはじめる](setup/without-code.ja.md)または[文書リポジトリにサイトを付ける](setup/getting-started.ja.md)から始めてください。すべての機能は[利用ガイド](guide.ja.md)にあります。
