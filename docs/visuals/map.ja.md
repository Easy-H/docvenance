# 地図

地図ファイルへのリンクだけを書いた段落は、その場所に地図として展開されます。GitHub では通常のリンクとして表示され、GeoJSON や TopoJSON のリンクを開くと GitHub の地図が表示されます。

```markdown
[主な遺跡](../data/sites.geojson)

[図1](#主な遺跡)では……
```

上のように書くと、次のように表示されます。例のデータの名称は韓国語です。

[主な遺跡](../data/sites.geojson)

| ファイル | 向いている場合 |
| --- | --- |
| `.geojson` | 手で作るか、表から変換したもの |
| `.topojson` | 隣り合う領域が多く、GeoJSON が大きくなる場合 |
| `.kml` | Google Earth やマイマップから書き出したもの。圧縮した `.kmz` は受け付けないので KML で保存する |
| `.gpx` | GPS で記録した経路 |

- リンクの文字がキャプションになり、「図 1」のような番号が自動で付きます。名前の付け方と展開しない場合は、[CSV の表](csv-table.ja.md)と同じです。
- GitHub と同じく、```` ```geojson ```` ブロックに直接書いても地図になります。この地図にはキャプションも番号も付きません。
- 点、線、面をすべて描きます。座標は経度が先です。図形を押すと `properties` を表示します。
- KML や GPX に書かれた色やアイコンは使いません。KML の画像オーバーレイと、他のファイルを読み込むリンクも表示しません。
- JSON や XML が壊れたファイルはリンクのままになり、ビルドログに知らせます。壊れた `geojson` ブロックはビルドを失敗させます。範囲外の座標は、地図の場所にエラーを表示します。
- 色分け、名前のラベル、凡例はありません。必要なら [Vega-Lite のグラフか HTML ページ](graph.ja.md)で自分で描きます。

## 表を GeoJSON に変換する

経度と緯度の列がある CSV は、GeoJSON ファイルに変換してコミットします。

```python
import json
import pandas as pd

rows = pd.read_csv('data/sites.csv').to_dict('records')
features = [{'type': 'Feature', 'geometry': {'type': 'Point', 'coordinates': [r.pop('lon'), r.pop('lat')]}, 'properties': r} for r in rows]
with open('data/sites.geojson', 'w', encoding='utf-8') as f:
    json.dump({'type': 'FeatureCollection', 'features': features}, f, ensure_ascii=False)
```

## 背景地図

- 背景は [Natural Earth](https://www.naturalearthdata.com) 1:50m の海岸線(パブリックドメイン)です。ビルダーに内蔵しているので、外部の地図サーバーは呼び出しません。小さな島は省かれ、大きく拡大すると海岸が数 km ずれることがあります。
- 国境、川、地形はありません。必要なら GeoJSON で追加します。歴史の地図に今の国境が混ざらないようにするためです。
- 日付変更線(経度 180)をまたぐ範囲は、連続して描けません。

## 読者ができること

- ドラッグで移動し、ボタンかダブルタップで拡大します。ホイールは、地図を一度押した後だけ拡大します。スマートフォンでは2本指で移動と拡大をします。
- 点や面を押すと属性が表示されます。キーボードでは Tab で移動し、Enter で開き、Esc で閉じます。
- 印刷では、読者が移動や拡大をした状態ではなく、最初の表示の静止画像を出力します。
- Leaflet(1.9.4、jsDelivr CDN、固定の完全性ハッシュ付き)と海岸線は、地図のあるページだけでダウンロードします。

---

[← 機能の目次](../README.ja.md#文書)
