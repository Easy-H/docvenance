# Scores

A paragraph containing only a link to a score file is expanded there into a score. On GitHub it shows as an ordinary link.

```markdown
[Melody of verse 1](scores/song.abc)

In [Figure 1](#melody-of-verse-1) …
```

The link text becomes the caption and gets a number such as "Figure 1" automatically. The naming rule and the cases that are not expanded are the same as for [CSV tables](csv-table.en.md).

| File | Format | When it fits |
| --- | --- | --- |
| `.abc` | [ABC](https://abcnotation.com) | Writing short melodies directly as text |
| `.musicxml`, `.mxl` (compressed) | [MusicXML](https://www.w3.org/2021/06/musicxml40/) | Exported from notation programs such as MuseScore, Finale, Sibelius |

```
X:1
T:짧은 가락
M:3/4
L:1/8
K:G
G4 A2|B4 A2|G2 E2 D2|G6|
w: 가 나 다 라 마 바 사 아
```

Written as above, it appears as below. The title and lyrics of the example are Korean (짧은 가락, "a short melody").

[Melody of verse 1](scores/song.abc)

- ABC needs an `X:` (number) and a `K:` (key) line. Several tunes in one file appear in turn.
- Colors follow the site theme. On narrow screens, ABC scores are re-broken into measures so notes don't overlap.
- No sound is played.
- A malformed file stays a link, and wrongly written notes are reported in the build log.
- Libraries (abcjs, OpenSheetMusicDisplay) are loaded from a CDN (jsDelivr) only on pages with scores. If they fail to load, the static image drawn at build time remains. The MusicXML library is large at 1.5MB.

---

[← Feature list](../README.en.md#documents)
