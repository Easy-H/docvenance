# Maps

A paragraph containing only a link to a map file is expanded there into a map. On GitHub it shows as an ordinary link, and opening a GeoJSON or TopoJSON link shows GitHub's map.

```markdown
[Major sites](../data/sites.geojson)

In [Figure 1](#major-sites) …
```

Written as above, it appears as below. Names in the example data are in Korean.

[Major sites](../data/sites.geojson)

| File | When it fits |
| --- | --- |
| `.geojson` | Made by hand or converted from a table |
| `.topojson` | Many adjoining regions make GeoJSON large |
| `.kml` | Exported from Google Earth or My Maps. Compressed `.kmz` is not accepted, so save as KML |
| `.gpx` | Routes recorded by GPS |

- The link text becomes the caption and gets a number such as "Figure 1" automatically. The naming rule and the cases that are not expanded are the same as for [CSV tables](csv-table.en.md).
- As on GitHub, writing directly in a ```` ```geojson ```` block also makes a map. Such a map gets no caption or number.
- Points, lines and areas are all drawn. Longitude comes first in coordinates. Pressing a shape shows its `properties`.
- Colors and icons written in KML and GPX are not used. KML image overlays and links that load other files are not shown either.
- A file with broken JSON or XML stays a link and is reported in the build log. A broken `geojson` block fails the build. Out-of-range coordinates show an error where the map would be.
- There is no color coding, name labels or legend. If needed, draw it yourself with [a Vega-Lite chart or an HTML page](graph.en.md).

## Converting a table to GeoJSON

A CSV with longitude and latitude columns is converted to a GeoJSON file and committed.

```python
import json
import pandas as pd

rows = pd.read_csv('data/sites.csv').to_dict('records')
features = [{'type': 'Feature', 'geometry': {'type': 'Point', 'coordinates': [r.pop('lon'), r.pop('lat')]}, 'properties': r} for r in rows]
with open('data/sites.geojson', 'w', encoding='utf-8') as f:
    json.dump({'type': 'FeatureCollection', 'features': features}, f, ensure_ascii=False)
```

## Base map

- The base is [Natural Earth](https://www.naturalearthdata.com) 1:50m coastlines (public domain). It is built into the builder, so no outside map server is called. Small islands are missing, and at large zoom the coast may be off by a few km.
- There are no borders, rivers or terrain. If needed, add them as GeoJSON. This is to avoid mixing today's borders into historical maps.
- Ranges crossing the date line (longitude 180) can't be drawn continuously.

## What readers can do

- Drag to move; zoom with the buttons or a double press. The wheel zooms only after pressing the map once. On phones, move and zoom with two fingers.
- Press a point or area to see its properties. With the keyboard, Tab to it, open with Enter and close with Esc.
- Printing shows a static image of the initial view, not what the reader moved or zoomed to.
- Leaflet (1.9.4, jsDelivr CDN, with a pinned integrity hash) and the coastlines are downloaded only on pages with maps.

---

[← Feature list](../README.en.md#documents)
