# outpost

**Markdown で文書を書き、読者が根拠となる資料と版ごとの違いを確認できる静的サイトを作ります。** 研究記録、報告書、方針や仕様の文書のように、「何を根拠に、いつ変わったのか」が重要な文章に向いています。

## 直したところが見える

報告書の数値を直したところ、結論が変わりました。読者は新しい版で「前の版と比較」を押して、削った文と加えた文を確認できます。以前に引用した版もそのまま開けます。

[![例の報告書](images/compare.ja.png)](https://chess-freak.github.io/outpost/v/2026.12.7/ja/example/)

[実際に試す](https://chess-freak.github.io/outpost/v/2026.12.7/ja/example/) · [例の報告書](example.ja.md)

## 読者が確認できること

- [文書が使うデータと出典](visuals/data-usage.ja.md)
- 版の間で変わった文と[変わった値](visuals/csv-table.ja.md#変わった値を見る)
- [訂正と撤回](citation/corrections.ja.md)
- [引用](citation/page-info.ja.md)した時点そのままの[正式版](citation/archive.ja.md)

## 文書は自分のもののまま

**outpost がなくなっても、あなたの文書は壊れません。** 文章はすべて標準の Markdown のまま残り、グラフや図(Vega-Lite、Mermaid)も標準の宣言形式で書かれているので、いつでも別のツールでそのまま開けます。[ビルダーがない場合に変わること](about.ja.md#outpostがなくても文書は残る)

## はじめる

[利用ガイド](guide.ja.md)から始めてください。コードを扱わない場合は[コードを知らなくてもはじめる](setup/without-code.ja.md)に沿って進めます。コードと Issue は [GitHub リポジトリ](https://github.com/chess-freak/outpost)にあります。
