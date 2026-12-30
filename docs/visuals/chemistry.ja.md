# 化学式と構造式

## 化学式と反応式

LaTeX の [mhchem](https://mhchem.github.io/MathJax-mhchem/) の記法 `\ce{…}` を数式の中に書きます。単位の付いた量は `\pu{…}` と書きます。

```markdown
燃焼反応は $\ce{2H2 + O2 -> 2H2O}$ です。

$$
\ce{SO4^2- + Ba^2+ -> BaSO4 v}
$$ (eq-barium)
```

上のように書くと、次のように表示されます。

燃焼反応は $\ce{2H2 + O2 -> 2H2O}$ です。

$$
\ce{SO4^2- + Ba^2+ -> BaSO4 v}
$$ (eq-barium)

- GitHub でも化学式として表示されます。
- [数式](../writing/writing.ja.md#数式)でできることはすべてできます。名前を付けると「式 (1)」として参照できます。
- KaTeX の mhchem 拡張は、この記法があるページだけで読み込みます。

## 構造式

分子の構造は、[SMILES](http://opensmiles.org) を書いた `.smi` ファイルに置きます。ファイルへのリンクだけを書いた段落は、その場所に構造式として展開されます。

```markdown
[薬の構造](molecules/drugs.smi)
```

1行に1つの分子を書き、空白の後に名前を付けます。名前は省略できます。

```
CC(=O)Oc1ccccc1C(=O)O Aspirin
Cn1cnc2c1c(=O)n(C)c(=O)n2C Caffeine
```

上のように書くと、次のように表示されます。

[薬の構造](molecules/drugs.smi)

- リンクの文字がキャプションになり、「図 1」のような番号が自動で付きます。名前の付け方と展開しない場合は、[CSV の表](csv-table.ja.md)と同じです。
- 酸素、窒素、硫黄などの元素は色で区別します。色はサイトのテーマに従います。
- SMILES が読めない文字があるとリンクのままになり、括弧の不一致などの誤りはビルドログに知らせます。
- ライブラリ(SmilesDrawer)は、構造式のあるページだけで CDN(jsDelivr)から読み込みます。読み込みに失敗した場合は、ビルド時に描いた静止画像が残ります。

---

[← 機能の目次](../README.ja.md#文書)
