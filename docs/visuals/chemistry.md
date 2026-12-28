# 화학식과 구조식

## 화학식과 반응식

수식 안에 LaTeX의 [mhchem](https://mhchem.github.io/MathJax-mhchem/) 표기인 `\ce{…}`를 적는다. 단위가 붙은 양은 `\pu{…}`로 적는다.

```markdown
연소는 $\ce{2H2 + O2 -> 2H2O}$이다.

$$
\ce{SO4^2- + Ba^2+ -> BaSO4 v}
$$ (eq-barium)
```

위처럼 적으면 아래처럼 보인다.

연소는 $\ce{2H2 + O2 -> 2H2O}$이다.

$$
\ce{SO4^2- + Ba^2+ -> BaSO4 v}
$$ (eq-barium)

- GitHub에서도 화학식으로 보인다.
- [수식](../writing/writing.md#수식)에 되는 것은 모두 된다. 이름을 붙이면 「식 (1)」로 가리킬 수 있다.
- KaTeX의 mhchem 확장은 이 표기가 있는 페이지에서만 불러온다.

## 구조식

분자 구조는 [SMILES](http://opensmiles.org)를 적은 `.smi` 파일로 둔다. 파일을 가리키는 링크만 한 문단에 적으면 그 자리에 구조식으로 펼쳐진다.

```markdown
[약의 구조](molecules/drugs.smi)
```

한 줄에 분자 하나를 적고, 빈칸 뒤에 이름을 적는다. 이름은 없어도 된다.

```
CC(=O)Oc1ccccc1C(=O)O 아스피린
Cn1cnc2c1c(=O)n(C)c(=O)n2C 카페인
```

위처럼 적으면 아래처럼 보인다.

[약의 구조](molecules/drugs.smi)

- 링크의 글이 설명이 되고 「그림 1」 같은 번호가 자동으로 붙는다. 이름을 정하는 규칙과 펼치지 않는 경우는 [CSV 표](csv-table.md)와 같다.
- 산소, 질소, 황 같은 원소는 색으로 구별한다. 색은 사이트의 테마를 따른다.
- SMILES로 읽을 수 없는 글자가 있으면 링크로 두고, 괄호가 맞지 않는 것 같은 잘못은 빌드 기록에 알린다.
- 라이브러리(SmilesDrawer)는 구조식이 있는 페이지에서만 CDN(jsDelivr)에서 불러온다. 불러오지 못하면 빌드할 때 그린 정적 그림이 남는다.

---

[← 기능 차례](../README.md#문서)
