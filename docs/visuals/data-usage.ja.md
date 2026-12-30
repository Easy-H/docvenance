# 根拠資料と原資料

データを使う文書の下には、「根拠資料」が自動で表示されます。どのデータがどの表、グラフ、節で使われているか、同じデータを使う他の文書を示します。読者は図から元のデータまでたどれます。

- 数えるもの:展開した[表](csv-table.ja.md)、[グラフ](graph.ja.md)、[地図](map.ja.md)、[ノートブック](notebook.ja.md)、[ウェブページ](graph.ja.md#ウェブページ)が読むデータと、本文からデータファイルへのリンク。表のダウンロードボタンは数えません。
- ウェブページは、ファイルにそのまま書かれた相対パスだけを見つけます。
- `nav.hide` で目次から外した文書は、他の文書には表示しません。`backlinks: false` なら他の文書をすべて外します。
- 印刷はされません。[正式版](../citation/archive.ja.md)には、その版の文書が使ったものが入ります。
- データを変える PR では、[読み直すべき節](../setup/pull-request.ja.md#変更されたデータを使う節)が一覧されます。

## 原資料を書く

データが何から作られたかを、[`datapackage.json`](csv-table.ja.md#列の説明) の `sources` に書きます。[Data Package](https://datapackage.org) 標準の項目です。書いたものだけをつなぎ、ノートブックやスクリプトが読むファイルは推測しません。

```json
{
  "resources": [
    {"name": "population", "path": "data/population.csv", "sources": [{"title": "集計ノートブック", "path": "analysis/count.ipynb"}]},
    {"name": "count", "path": "analysis/count.ipynb", "sources": [{"path": "data/raw.csv"}, {"title": "統計局", "path": "https://example.com/table"}]}
  ]
}
```

こう書くと、`population.csv` の下に集計ノートブックが、その下に `raw.csv` と統計局が表示されます。

- パスは `datapackage.json` のフォルダーを基準に書きます。上のフォルダー(`..`)は書けません。複数のフォルダーのファイルをつなぐには、リポジトリの一番上に置きます。
- データに最も近いフォルダーのものを先に見ます。列(`schema`)なしで `sources` だけを書いてもかまいません。

---

[← 機能の目次](../README.ja.md#文書)
