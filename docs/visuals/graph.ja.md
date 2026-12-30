# グラフとウェブページ

グラフは、宣言型の可視化文法 [Vega-Lite](https://vega.github.io/vega-lite/) のファイルで書きます。描くコードではなく、どのデータをどの軸と色にするかだけを書きます。宣言で表せない画面には HTML ファイルを使います。どちらも、ファイルへのリンクだけを書いた段落がその場所に展開されます。GitHub では通常のリンクとして表示されます。

```markdown
[1試合あたりの得点](charts/runs.vl.json)

[しきい値を変えてみる](charts/threshold.html)

[グラフ1](#1試合あたりの得点)では……
```

リンクの文字がキャプションになり、「グラフ 1」のような番号が自動で付きます。名前の付け方と展開しない場合は、[CSV の表](csv-table.ja.md)と同じです。

## Vega-Lite のグラフ

ファイル名を `.vl.json` で終えます。データは、グラフファイルを基準にした相対パスで書きます。

```json
{
  "$schema": "https://vega.github.io/schema/vega-lite/v6.json",
  "data": {"url": "../data/runs.csv"},
  "mark": {"type": "line", "point": true, "tooltip": true},
  "encoding": {
    "x": {"field": "연도", "type": "ordinal"},
    "y": {"field": "득점", "type": "quantitative"},
    "color": {"field": "리그"}
  }
}
```

上のように書くと、次のように表示されます。値は説明のための架空のものです。この例のデータの列名は韓国語です:연도(年)、득점(得点)、리그(リーグ)。

[1試合あたりの得点](charts/runs.vl.json)

- 文字、軸、系列の色、フォントはサイトのテーマに合わせます。グラフファイルに `config` や色を書けば、それに従います。
- `width` がなければ本文の幅に合わせます。横に並べるグラフ(`hconcat` など)や値で分けるグラフ(`facet`)は、幅を自分で書きます。
- スライダー、選択、拡大は Vega-Lite の [`params`](https://vega.github.io/vega-lite/docs/parameter.html) で作ります。
- CSV は UTF-8 にします。データファイルがないとビルドが失敗します。壊れた JSON や Vega-Lite でないものはリンクのままになり、ビルドログに知らせます。
- Vega-Lite は、グラフのあるページだけで CDN(jsDelivr)から読み込みます。読み込みに失敗した場合は、ビルド時に描いた静止画像が残ります。

### データの更新日

グラフのキャプションの横の「⋯」には「データ更新 2026-12-20」が表示されます。グラフファイルではなく、グラフが読むデータファイルが最後に変わった日です。複数あれば最新の日、値をグラフファイルに直接書いた場合はグラフファイルの日です。リポジトリ外のデータを読むグラフには表示されません。正式版では、日付を押すと前の版から[変わった値](csv-table.ja.md#変わった値を見る)を表示します。それ以外は[CSV の表](csv-table.ja.md)と同じです。

### 列の説明

グラフが読むデータの列が `datapackage.json` で説明されていれば、キャプションの横の「⋯」に「列の説明」が表示されます([書き方](csv-table.ja.md#列の説明))。

### データを見る

グラフのキャプションの横の「⋯」で「データを表示」を押すと、グラフファイルが読むデータが表として展開されます。追加で書くことはありません。読者は値を確認し、並べ替えや絞り込みをし、データファイルをダウンロードできます。

- グラフファイルの `url` が指す CSV、TSV、JSON と、`values` に直接書いた値を表示します。複数あれば順にすべて表示します。地図の TopoJSON のような表でないものは表示しません。
- 表は計算前のデータです。`transform` や `aggregate` などで絞り込みや計算をしている場合は、表の上にその旨を表示します。
- [CSV の表](csv-table.ja.md)と同じく、`csv_row_limit` 行までだけ表示します。展開した状態で印刷すると表も含まれます。
- この機能より前の[保管済みの版](../citation/archive.ja.md)にはボタンがありません。

### Vega

Vega-Lite で描けないグラフは、より細かい [Vega](https://vega.github.io/vega/) で書き、ファイル名を `.vg.json` で終えます。色とフォントは同じくサイトに合わせます。幅は自動で合わせないので `width` を書きます。

### 凡例を押して系列を切り替える

読者が凡例の項目を押すと、その系列が消え、もう一度押すと戻ります。

```json
{
  "$schema": "https://vega.github.io/schema/vega-lite/v6.json",
  "data": {"url": "../data/runs.csv"},
  "params": [{
    "name": "shown",
    "select": {"type": "point", "fields": ["리그"], "toggle": "true", "clear": false},
    "bind": {"legend": "click[event.item && event.item.datum && (event.item.datum.value == 'MLB' || event.item.datum.value == 'KBO')]"},
    "value": [{"리그": "MLB"}, {"리그": "KBO"}]
  }],
  "transform": [{"filter": {"param": "shown", "empty": false}}],
  "mark": "line",
  "encoding": {
    "x": {"field": "연도", "type": "quantitative", "scale": {"domain": [1982, 2025]}, "axis": {"format": "d"}},
    "y": {"field": "득점", "type": "quantitative", "scale": {"domain": [0, 6]}},
    "color": {"field": "리그", "scale": {"domain": ["MLB", "KBO"]}}
  }
}
```

上のように書くと、次のように表示されます。値は説明のための架空のものです。

[1試合あたりの得点(凡例で切り替え)](charts/runs-legend.vl.json)

- 最初に表示するすべての項目を `value` に、同じ項目を `bind` の条件に書きます。`"bind": "legend"` と短く書くと、グラフの他の場所を押しても、最後に押した項目が切り替わります。
- 色と軸の `domain` を書きます。書かないと、消した項目が凡例からなくなって戻せず、軸も動きます。
- `layer` を使う場合は、凡例が最初に現れる layer に `params` を、切り替えるすべての layer に `filter` を書きます。
- テーマを変えるとグラフを描き直すので、すべて表示された最初の状態に戻ります。

### 不確かさを示す

誤差や推定の範囲は、下限と上限を先に計算してデータの列に入れ、棒や帯で描きます。

```csv
연도,추정,하한,상한
1900,120,100,150
1910,150,135,170
```

```json
{
  "$schema": "https://vega.github.io/schema/vega-lite/v6.json",
  "data": {"url": "../data/estimate.csv"},
  "encoding": {"x": {"field": "연도", "type": "ordinal"}},
  "layer": [
    {
      "mark": {"type": "errorbar", "ticks": {"size": 12}},
      "encoding": {
        "y": {"field": "하한", "type": "quantitative", "scale": {"zero": false}, "title": "人口(万人)。棒は資料ごとの範囲"},
        "y2": {"field": "상한"}
      }
    },
    {
      "mark": {"type": "point", "filled": true, "tooltip": {"content": "data"}},
      "encoding": {"y": {"field": "추정", "type": "quantitative"}}
    }
  ]
}
```

上のように書くと、次のように表示されます。値は説明のための架空のものです。列は 연도(年)、추정(推定)、하한(下限)、상한(上限)です。

[人口の推定値と範囲](charts/estimate.vl.json)

- 棒が何を表すかを、軸のタイトルかキャプションに必ず書きます。資料で食い違う値の最小・最大、95% 信頼区間、標準誤差は意味が違います。いくつかの文献から集めた範囲を信頼区間と呼ばないでください。
- 連続した推定値には、`errorbar` を `errorband` に変えて `ticks` を外します。
- `errorbar` に元データを渡して `extent` を書くと、Vega-Lite が範囲を計算します。方法が記録に残るように、[先に計算する](#計算は先に済ませる)ことをおすすめします。
- 色の濃淡だけで示さないでください。同じデータを[表](csv-table.ja.md)としても展開するか、[「データを表示」](#データを見る)で下限と上限を確認できるようにします。

## ウェブページ

[しきい値を変えてみる](charts/threshold.html)

上は `[しきい値を変えてみる](charts/threshold.html)` の1行です。値は説明のための架空のものです。

ブラウザーでそのまま開く完結した HTML ファイルなら何でもかまいません。このプロジェクト専用の関数はありません。データは `fetch('../data/runs.csv')` のように HTML ファイルを基準にして読みます。

- 枠の高さは内容に従います。画面に合わせたページ(`100vh`)なら 480px です。
- ダークテーマに合わせるには、`<meta name="color-scheme" content="light dark">` を追加し、`@media (prefers-color-scheme: dark)` で色を分けます。なければ背景は白です。テーマを変えてもページを開き直さないので、読者が変えた値は残ります。
- ページの余白をなくして本文にそろえるには、`body { margin: 0 }` と書きます。
- ビルド中にページで起きたエラーは、ビルドログに知らせます。

## 計算は先に済ませる

ビルダーは文書内のコードを実行しません。計算はリポジトリのスクリプトで先に行い、結果のファイルをコミットして文書からリンクします。

```python
# analysis/runs.py:実行したら data/runs.csv もコミットする
import pandas as pd

d = pd.read_csv('data/games.csv')
d.groupby(['연도', '리그'], as_index=False)['득점'].mean().to_csv('data/runs.csv', index=False)
```

| 結果 | 保存するファイル | 文書に書くもの |
| --- | --- | --- |
| 表 | `.csv` | [CSV のリンク](csv-table.ja.md) |
| グラフ | `.csv` と、それを読む `.vl.json` | グラフファイルへのリンク |
| 操作できる画面 | `.html` | ページへのリンク |
| 計算の過程 | `.ipynb` | [ノートブックのリンク](notebook.ja.md) |
| matplotlib などで描いた図 | `.svg`、`.png` | `![説明](figure.svg)`。色はテーマに従わない |

- グラフを描き直すには、データファイルを作り直すだけです。
- 読者が再計算できるように、どのスクリプトが結果を作ったかを文書に書きます。
- 以前の `python run`、`js run`、`js static` ブロックを書くとビルドが失敗します。実行しないコードは、```` ```python ```` のように言語名だけを書きます。

## 印刷と以前の版

- グラフは画面のとおりに印刷します。ウェブページは、読者が変えた値ではなく、最初の画面の静止画像を印刷します。
- [正式版](../citation/archive.ja.md)には、グラフとウェブページが使うデータ、スクリプト、画像も入ります。ファイルにそのまま書かれた相対パスだけを見つけるので、コードで組み立てたパスは保管できません。

---

[← 機能の目次](../README.ja.md#文書)
