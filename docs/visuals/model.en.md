# 3D models

A paragraph containing only a link to a 3D file lets readers rotate it there. On GitHub it shows as an ordinary link. Opening an `.stl` link shows 3D on GitHub too.

```markdown
[Square pyramid](models/pyramid.glb)

[Helix structure](molecules/helix.pdb)
```

Written as above, it appears as below.

[Square pyramid](models/pyramid.glb)

[Helix structure](molecules/helix.pdb)

| File | Format | When it fits |
| --- | --- | --- |
| `.glb` | glTF | Models with color and texture, such as scans of artifacts |
| `.stl` | STL | Models for 3D printing. No color. The z axis is up |
| `.pdb` | [PDB](https://www.rcsb.org) | Spatial structures of molecules such as proteins and nucleic acids. Write flat structural formulas with [SMILES](chemistry.en.md#structural-formulas) |

- The link text becomes the caption and gets a number such as "Figure 1" automatically. The naming rule and the cases that are not expanded are the same as for [CSV tables](csv-table.en.md).
- Drag to rotate. The wheel zooms only after pressing the model once. With the keyboard, Tab to it, rotate with arrows and zoom with `+` and `-`. On phones, swiping up and down scrolls the page.
- Models over 5MB show a static image first and load only when "Rotate in 3D" is pressed.
- Proteins and nucleic acids are drawn as ribbons, other molecules as sticks. Water is left out.
- `.glb` compressed with Draco or meshopt can't be opened. Animations are not played. Use a single `.glb` instead of a split `.gltf`.
- Printing shows a static image of the initial view.
- Libraries (three.js, 3Dmol.js) are loaded from a CDN (jsDelivr) only on pages with 3D. If they fail to load, the static image taken at build time remains.

---

[← Feature list](../README.en.md#documents)
