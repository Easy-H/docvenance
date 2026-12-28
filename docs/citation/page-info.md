# 수정일, 인용, 저자 정보

## 수정일과 변경 이력

제목 아래에 최종 수정일, 변경 이력(GitHub), 원문 링크를 넣는다. 날짜는 그 문서가 마지막으로 바뀐 커밋의 날짜이고, 오타나 서식만 고친 커밋도 포함한다. 데이터 파일만 바뀐 것은 세지 않으며, 그 날짜는 [표](../visuals/csv-table.md)와 [그래프](../visuals/graph.md#데이터-수정일)에 따로 나온다. git 기록이 없거나 일부만 받은(shallow) 폴더에서 만들면 날짜와 변경 이력을 뺀다.

## 인용

제목 아래 「인용」을 누르면 인용문과 BibTeX가 모달로 뜨고 복사할 수 있다. 바깥을 누르거나 Esc로 닫는다. 문서는 계속 바뀌므로, 사이트 주소와 함께 인용한 판의 주소를 넣는다. [정식 판](archive.md)에서는 판 번호와 `<사이트>/v/<판>/` 주소가 들어간다. 첫 판을 발행하기 전과 `/beta/`에는 「인용」이 없다.

### 그림이나 표 하나 인용하기

그림, 표, 그래프에 마우스를 올리면 설명 끝에 「⋯」가 나온다(마우스가 없는 화면에서는 늘 보인다). 여기에 인용, 내려받기, 데이터 보기 같은 것이 모여 있고 인쇄물에는 찍히지 않는다. 「인용」을 누르면 그것 하나를 가리키는 인용문이 뜬다. 따로 적을 것은 없다.

```
홍길동. 「만주의 유적」, 표 2 「시기별 유적 수」. 『만주 연구』. 2026-12-27 수정. https://…/유적/#시기별-유적-수 (인용한 판: https://…/v/1.0/유적/#시기별-유적-수)
```

- 「주소」에는 인용한 판의 그 자리로 바로 가는 주소가 나온다. 
- BibTeX는 문서의 것이다. LaTeX에서는 `\cite[표 2]{키}`처럼 번호를 함께 적는다.
- 설명과 [이름](../writing/references.md#이름을-붙이는-곳)이 있는 것에만 나온다. `mermaid`에는 `id`와 `caption`을 적는다.

### 표의 행 하나 인용하기

[`datapackage.json`](../visuals/csv-table.md#열-설명)에 기본 키(`primaryKey`)를 적은 CSV 표에서는 행에 마우스를 올리면 왼쪽에 「#」이 나온다. 누르면 그 행을 가리키는 인용문과 주소가 뜬다. 키보드로는 Tab으로 표의 「#」에 간 뒤 위아래 화살표로 행을 고른다.

```
https://…/v/1.0/인구/#지역별-인구-row-A01-1900
```

- 주소에는 행 번호가 아니라 기본 키의 값(지역 코드와 연도)이 들어간다. 정렬하거나 다른 행이 늘어도 같은 행이 열린다. 값에 든 `-`와 `~`는 `~1`과 `~0`으로 적는다.
- 인용한 판의 주소는 그 판의 행을 가리킨다. 판 번호를 쓰기 전에 보관한 페이지에는 행 주소가 없을 수 있다.
- 기본 키가 없거나, 전체 자료에서 비었거나 겹치는 행이 하나라도 있으면 나오지 않는다. 이때는 표를 인용한다.
- 표에 보이는 행만 된다. `csv_row_limit`를 넘어 잘린 행은 인용할 수 없다.
- 주소가 가리키는 행이 없으면 다른 행으로 가지 않고 까닭을 알린다.

## 저자, DOI, 라이선스

저자(소속, ORCID), DOI, 라이선스를 `configure.yaml`에 적으면 제목 아래에 나오고, 검색 엔진과 Zotero가 읽는 정보(`citation_*`, JSON-LD)로도 들어간다. 이미 `CITATION.cff`가 있으면 따로 적지 않고 `metadata`에 경로를 적는다.

### CITATION.cff

`configure.yaml`에 `metadata: CITATION.cff`를 적으면 저자, DOI, 라이선스를 [`CITATION.cff`](https://citation-file-format.github.io)에서 읽는다. [판 번호](archive.md)도 그 파일에 있으면 거기서 읽는다. 경로는 문서 폴더에서 본 것이다. GitHub의 「Cite this repository」가 쓰는 파일이므로, 한 번만 적으면 GitHub와 사이트에 모두 나온다.

```yaml
cff-version: 1.2.0
message: 이 연구를 인용할 때는 아래 정보를 쓴다.
title: 만주계 정치체의 확장
authors:
  - family-names: 홍
    given-names: 길동
    orcid: https://orcid.org/0000-0002-1825-0097
    affiliation: ○○대학교
  - name: △△연구실        # 단체
doi: 10.5281/zenodo.1234567
license: CC-BY-4.0
```

- 문서의 머리말, `configure.yaml`, `CITATION.cff` 순서로 우선한다(판 번호인 `version`만 `CITATION.cff`가 우선한다). 항목마다 따로 정하므로 `configure.yaml`에 `license`만 적으면 저자와 DOI는 `CITATION.cff`의 것을 쓴다.
- 코드의 DOI나 라이선스가 적혀 있어 문서에 맞지 않으면 `configure.yaml`에 맞는 값을 적거나, `doi: false`, `license: false`, `authors: []`로 뺀다.
- 한글과 한자 이름은 「홍길동」처럼 성을 앞에 붙이고, 다른 이름은 「Gildong Hong」처럼 이름을 앞에 둔다. 다르게 적으려면 `configure.yaml`의 `authors`를 쓴다.
- `doi`가 없으면 `identifiers`의 첫 DOI를 쓴다. `title`과 `preferred-citation`(대신 인용할 논문)은 읽지 않는다.
- 잘못 적은 값은 빼고 빌드 기록에 알린다. 빌드는 막지 않는다.

### 문서마다 다르게 적기

문서 맨 위에 적는다. 적은 항목만 우선한다.

```markdown
---
authors:
  - {name: 홍길동, orcid: 0000-0002-1825-0097, affiliation: ○○대학교}
doi: 10.5281/zenodo.1234567
license: CC-BY-4.0
---

# 문서 제목
```

머리말에서는 `authors`, `doi`, `license`만 읽고 다른 항목은 무시한다. ORCID(검사 숫자까지)와 DOI의 형식이 틀리면 빌드가 실패한다.

---

[← 기능 차례](../../README.md#문서)
