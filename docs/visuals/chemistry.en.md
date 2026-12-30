# Chemical and structural formulas

## Chemical formulas and equations

Write `\ce{…}`, the notation of LaTeX's [mhchem](https://mhchem.github.io/MathJax-mhchem/), inside math. Write quantities with units as `\pu{…}`.

```markdown
Combustion is $\ce{2H2 + O2 -> 2H2O}$.

$$
\ce{SO4^2- + Ba^2+ -> BaSO4 v}
$$ (eq-barium)
```

Written as above, it appears as below.

Combustion is $\ce{2H2 + O2 -> 2H2O}$.

$$
\ce{SO4^2- + Ba^2+ -> BaSO4 v}
$$ (eq-barium)

- It shows as a chemical formula on GitHub too.
- Everything that works in [math](../writing/writing.en.md#math) works. Give it a name and you can refer to it as "Eq. (1)".
- KaTeX's mhchem extension is loaded only on pages with this notation.

## Structural formulas

Keep molecular structures in `.smi` files containing [SMILES](http://opensmiles.org). A paragraph containing only a link to the file is expanded there into structural formulas.

```markdown
[Structures of drugs](molecules/drugs.en.smi)
```

Write one molecule per line, with its name after a space. The name is optional.

```
CC(=O)Oc1ccccc1C(=O)O Aspirin
Cn1cnc2c1c(=O)n(C)c(=O)n2C Caffeine
```

Written as above, it appears as below.

[Structures of drugs](molecules/drugs.en.smi)

- The link text becomes the caption and gets a number such as "Figure 1" automatically. The naming rule and the cases that are not expanded are the same as for [CSV tables](csv-table.en.md).
- Elements such as oxygen, nitrogen and sulfur are distinguished by color. Colors follow the site theme.
- If there are characters SMILES can't read, it stays a link; mistakes such as unmatched parentheses are reported in the build log.
- The library (SmilesDrawer) is loaded from a CDN (jsDelivr) only on pages with structural formulas. If it fails to load, the static image drawn at build time remains.

---

[← Feature list](../README.en.md#documents)
