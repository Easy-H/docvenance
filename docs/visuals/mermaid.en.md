# Mermaid diagrams and charts

[Mermaid](https://mermaid.js.org) blocks (```` ```mermaid ````) are drawn. You can use diagrams such as flowcharts and sequences, and charts (`xychart` bars and lines, `pie`). Mermaid (13.0.0, jsDelivr CDN, pinned version and integrity hash) is loaded only on pages with such a block, and redraws in the new colors when the theme changes. On a syntax error, Mermaid's error message shows there.

````markdown
```mermaid
xychart
    title "Change in expected runs of a bunt"
    x-axis "OPS of current batter" [".000", ".351", ".724", "1.122", "1.552"]
    y-axis "Bunt - swing" -0.7 --> 0.5
    line "KBO 2025" [0.298, 0.097, -0.104, -0.307, -0.511]
    line "MLB 2025" [0.282, 0.089, -0.105, -0.300, -0.495]
```
````

Written as above, it appears as below. The values are made up for illustration.

```mermaid
xychart
    title "Change in expected runs of a bunt"
    x-axis "OPS of current batter" [".000", ".351", ".724", "1.122", "1.552"]
    y-axis "Bunt - swing" -0.7 --> 0.5
    line "KBO 2025" [0.298, 0.097, -0.104, -0.307, -0.511]
    line "MLB 2025" [0.282, 0.089, -0.105, -0.300, -0.495]
```

- Naming each series, as in `line "name" [...]` or `bar "name" [...]`, creates a legend. Series colors are 8 colors in a fixed order (an order chosen so neighbors are distinguishable with color vision deficiency; separate dark theme colors).
- Several `bar` series are drawn overlapping rather than side by side. Use bars for one series only; show several with `line` or a table.
- Wrap items containing Korean or symbols in quotes, as in `"Samsung"`.
- Values are written inside the block (no CSV is read). GitHub draws Mermaid too, but newer syntax such as series names in `xychart` may not work depending on GitHub's Mermaid version.

---

[← Feature list](../README.en.md#documents)
