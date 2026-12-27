# CSV 표

CSV 파일을 가리키는 링크만 한 문단에 적으면 그 자리에 표로 펼쳐진다. 머리글을 눌러 정렬하고, 낱말로 행을 거르고, 원본을 내려받을 수 있다. GitHub에서는 보통 링크로 보인다.

```markdown
[OPS별 번트 기대 득점](../data/bunt-by-ops.csv)

[표 1](#ops별-번트-기대-득점)을 보면 …
```

- 링크의 글이 설명이 되고 「표 1」 같은 번호가 자동으로 붙는다. 이름은 링크의 글을 제목 주소와 같은 규칙(소문자로 바꾸고, 문장 부호를 빼고, 빈칸은 `-`로)으로 바꾼 것이다. 같은 이름이 이미 있으면 `-1`이 붙는다. 링크의 글을 바꿔도 이름을 그대로 두려면 끝에 [`{#이름}`](../writing/references.md)을 적는다.
- 앞뒤에 글이 있거나(`자료: [번트 기록](…)`), 링크가 둘 이상이거나, 목록·인용문 안에 있으면 펼치지 않고 [미리보기](../writing/references.md#미리보기)만 뜬다.
- `.tsv`는 탭으로 나눈다. UTF-8과 CP949(한국어 엑셀)를 읽는다. 읽을 수 없는 파일은 링크로 두고 빌드 기록에 알린다.
- 1,000행까지만 페이지에 넣고 넘으면 그렇다고 표시한다(인쇄물에도 나온다). 정렬과 필터도 이 안에서만 하고, 거를 때 「처음 1,000행에서만 찾음」이라고 알린다. 모든 행은 내려받은 원본에 있다.
- 행 수는 [`configure.yaml`](../setup/configuration.md)의 `csv_row_limit`으로 바꾼다. `false`면 모두 넣는다. 사이트의 모든 CSV 표에 적용하며, 크게 하면 페이지, 인쇄물, [보관한 판](../citation/archive.md)이 함께 커진다.
- 표 설명 옆의 「⋯」에 「데이터 2026-12-20 수정」처럼 CSV 파일이 마지막으로 바뀐 커밋의 날짜가 나온다. 제목 아래의 「최종 수정」은 문서의 날짜라서, 데이터만 고치면 바뀌지 않는다. 날짜를 누르면 GitHub의 변경 이력으로 간다. git 기록이 없거나 일부만 받았으면 나오지 않는다.
- 표의 내용은 사이트 검색에 넣지 않는다.

## 바뀐 값 보기

[타임머신](../citation/time-machine.md)을 켜면(`time_machine.enabled`) 날짜를 눌렀을 때 GitHub 대신 커밋마다 바뀐 값이 뜬다. 바뀐 칸은 전과 후를 나란히, 더하고 뺀 행은 통째로 보인다. [그래프](graph.md)도 같다.

- [`datapackage.json`](#열-설명)에 기본 키(`primaryKey`)를 적었으면 그 열로 같은 행을 가린다. 순위처럼 자주 바뀌는 열이 맨 왼쪽에 있으면 적어 둔다. 키를 적기 전의 기록에도 쓰고, 키가 비었거나 겹치는 행은 더한 행과 뺀 행으로 보인다.
- 적지 않았으면 어느 행이 같은 행인지는 값이 겹치지 않는 열로 가린다. 맨 왼쪽 열부터 보고, 하나로 안 되면 「연도, 리그」처럼 왼쪽의 여러 열을 함께 본다. 가릴 수 없으면 바뀐 행을 뺀 행과 더한 행으로 보인다. 행마다 겹치지 않는 이름이나 번호를 맨 왼쪽에 두면 정확하다.
- 행의 순서만 바꾸거나 `1`을 `1.0`으로 적은 것은 바뀐 값으로 보지 않는다.
- 최근 10번까지, 한 번에 바뀐 값과 더하고 뺀 행은 저마다 100개까지 보인다. 2MB가 넘는 파일은 견주지 않는다. 나머지는 GitHub 변경 이력으로 간다.
- CSV, TSV, 그리고 `[{"이름": 값}, …]` 꼴의 JSON을 견준다.
- **지운 옛 값도 사이트에 올라간다.** 보이지 않게 하려면 그 값이 든 커밋을 모두 `time_machine.hide_commits`에 적는다. `time_machine.hide`에 적은 문서에서는 GitHub으로 간다.

## 열 설명

열의 뜻과 단위를 적어 두면 표 설명 옆의 「⋯」에 「열 설명」이 생기고, 누르면 표 아래에 펼쳐진다. 이 데이터를 읽는 [그래프](graph.md)에도 붙는다. 머리글에 마우스를 올려도 뜻이 뜨고, 펼쳐 둔 채 인쇄하면 함께 찍힌다. 데이터를 설명하는 공개 규격인 [Data Package](https://datapackage.org)를 쓰므로 다른 도구에서도 읽는다.

데이터가 있는 폴더나 그 위 폴더에 `datapackage.json`을 둔다. 파일의 경로는 `datapackage.json`이 있는 폴더부터 적는다.

```json
{
  "resources": [{
    "name": "teams",
    "path": "teams.csv",
    "schema": {
      "fields": [
        {"name": "팀", "type": "string", "description": "시즌이 끝났을 때의 이름"},
        {"name": "승률", "type": "number", "description": "승 ÷ (승 + 패). 무승부는 뺀다", "constraints": {"minimum": 0, "maximum": 1}}
      ],
      "primaryKey": ["팀"],
      "missingValues": ["", "NA"]
    }
  }]
}
```

- `title`이나 `description`을 적은 열이 하나라도 있어야 나온다. 자료형, 범위, 가능한 값(`enum`, `categories`)도 함께 보인다. 규격에 단위를 적는 자리가 없으므로 단위는 `description`에 적는다.
- `schema`에는 열을 적은 다른 JSON 파일의 경로를 적어도 된다. 열은 순서가 아니라 이름으로 찾는다.
- 설명은 사이트 검색에 넣는다. 설명을 고치면 그 표가 있는 문서의 [새 판](../citation/archive.md)이 생긴다.

### 값 검사

`datapackage.json`에 적은 CSV, TSV, JSON(`[{"이름": 값}, …]` 꼴)은 문서에서 링크하지 않았어도 빌드할 때마다 검사한다. 어긋난 값은 빌드 기록에 알리고, 빌드는 멈추지 않는다.

```
알림: data/teams.csv: 「승률」 열: 1보다 큰 값 1개(14행 5.49)
```

- 보는 것: 빠지거나 적지 않은 열, 자료형, `required`, `unique`, `minimum`, `maximum`, `exclusiveMinimum`, `exclusiveMaximum`, `enum`, `pattern`, `minLength`, `maxLength`, `categories`, `primaryKey`, `uniqueKeys`, [`foreignKeys`](#다른-데이터를-가리키는-열).
- 보지 않는 것: 따로 적은 날짜 꼴(`"format": "%d/%m/%Y"`), `email` 같은 글의 형식, 목록과 좌표, 쉼표 말고 다른 글자로 나눈 CSV, 20MB가 넘는 파일.
- 행 번호는 머리글을 1행으로 센다. 빈 줄은 세지 않는다. JSON은 첫 항목이 1행이다.

### 다른 데이터를 가리키는 열

인구표의 지역 코드가 지역 목록에 모두 있는지처럼, 한 데이터의 값이 다른 데이터에 있는지 본다. 가리킬 데이터에 `name`을 붙이고, 가리키는 쪽의 `schema`에 `foreignKeys`를 적는다.

```json
{
  "resources": [
    {"name": "regions", "path": "regions.csv", "schema": {"fields": [{"name": "코드"}, {"name": "이름"}]}},
    {
      "name": "population",
      "path": "population.csv",
      "schema": {
        "fields": [{"name": "지역"}, {"name": "연도", "type": "year"}, {"name": "인구", "type": "integer"}],
        "foreignKeys": [{"fields": ["지역"], "reference": {"resource": "regions", "fields": ["코드"]}}]
      }
    }
  ]
}
```

```
알림: data/population.csv: 「지역」: data/regions.csv의 「코드」에 없는 값 1개(3행 A09)
```

- 열을 여럿 적으면 값의 조합이 통째로 있어야 한다. 하나라도 빈 칸인 행은 보지 않는다.
- `resource`를 적지 않으면 같은 데이터 안에서 찾는다. 상위 지역의 코드를 적은 열에 쓴다.
- 가리킨 데이터나 열이 없거나 읽을 수 없으면 「검사하지 못했습니다」라고 까닭과 함께 알린다. 값이 틀렸다는 뜻은 아니다.

---

[← 기능 차례](../../README.md#문서)
