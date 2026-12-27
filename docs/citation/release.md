# 버전과 자료 묶음

연구에 `v1.0` 같은 태그를 올리면 GitHub Release를 만들고, 자료를 묶은 ZIP을 붙인다. 읽는 사람은 저장소를 통째로 받지 않고도 그 버전의 자료를 받아 다시 계산해 볼 수 있다. [Zenodo](https://zenodo.org)를 이으면 버전마다 DOI를 받는 데도 쓴다.

사이트를 배포할 때마다 만들지는 않는다. 어느 시점을 버전으로 알릴지는 태그로 사람이 정한다.

## 붙이기

연구 저장소에 `.github/workflows/release.yml`을 추가한다. 배포용 `site.yml`은 그대로 둔다.

```yaml
name: Release
on:
  push:
    tags: ['v*']
permissions:
  contents: write
jobs:
  release:
    uses: Easy-H/research-site-kit/.github/workflows/release.yml@main
```

그런 다음 태그를 올린다.

```bash
git tag v1.0
git push origin v1.0
```

- `site.yml`에서 `docs_dir`, `site_repository`, `site_ref`를 바꿨다면 여기에도 `with`로 같은 값을 적는다.
- 끊긴 링크처럼 배포를 막는 문제가 있으면 Release를 만들지 않는다. 고친 커밋에 새 태그를 붙인다.
- `v1.0-rc.1`처럼 `-`가 든 태그는 시험판(Pre-release)으로 표시한다.
- GitHub 화면에서 Release를 먼저 만들었으면 적어 둔 설명은 그대로 두고 자료만 붙인다.
- `with: { dry_run: true }`를 적으면 묶기만 하고 Release를 만들지 않는다. 만든 것은 실행 요약의 Artifacts에 `release`로 7일 동안 남는다.

## 묶음에 담기는 것

[`datapackage.json`](../visuals/csv-table.md#열-설명)의 `resources`에 적은 파일만 담는다. 문서에 썼지만 적지 않은 자료는 실행 기록에 알린다. 적은 자료가 없으면 ZIP 없이 Release만 만든다.

| 파일 | 내용 |
| --- | --- |
| `resources`의 파일 | 폴더 구조 그대로 |
| `datapackage.json`과 따로 둔 열 설명(`schema`) | 열의 뜻, 단위, 출처 |
| `LICENSE`, `CITATION.cff` | 문서 폴더에 라이선스가 없으면 저장소 맨 위의 것 |
| `MANIFEST.json` | 저장소, 버전, 커밋, 파일마다 크기와 SHA-256 |

- 태그가 가리키는 커밋의 내용을 담는다.
- 적은 파일이 저장소에 없거나 Git LFS에 있으면 실패한다. 인터넷 주소로 적은 자료는 담지 않고 알린다.
- 묶음은 공개된다. 공개하면 안 되는 자료는 `resources`에 적지 않는다.

## 사이트에는 넣지 않을 자료

전체 데이터셋이나 고해상도 원본처럼 내려받기만 하는 큰 자료는 `_raw/`처럼 `_`로 시작하는 폴더에 둔다. 이런 폴더는 사이트에 복사하지 않지만, `resources`에 적으면 묶음에는 들어간다.

```json
{ "name": "survey", "resources": [{ "name": "full", "path": "_raw/full.csv" }] }
```

- `datapackage.json`은 `_`로 시작하지 않는 폴더에 둔다.
- 문서에서는 이 파일을 직접 링크할 수 없다. `https://github.com/<주인>/<저장소>/releases/tag/v1.0`처럼 버전이 정해진 Release 주소를 적는다. `latest`가 든 주소는 새 버전이 나오면 다른 자료를 가리킨다.
- 본문의 표와 그래프가 읽는 자료는 옮기지 않는다. Release가 열리지 않아도 근거는 사이트에서 보여야 한다.
- 이미 사이트에 있던 파일을 옮기면 그 파일의 주소가 열리지 않는다.

## Release의 설명

앞 버전 뒤로 더하거나 고치거나 뺀 자료, [그 자료를 쓴 절](../setup/pull-request.md#바뀐-데이터를-쓴-절), 새 [정정과 철회](corrections.md)를 적고, 그 아래에 GitHub이 만드는 변경 목록을 붙인다. 만든 뒤 GitHub에서 고칠 수 있다.

## 내 컴퓨터에서 만들기

```bash
npx github:Easy-H/research-site-kit bundle --version v1.0
```

`_build/release`에 ZIP과 설명(`notes.md`)이 생긴다. 커밋하지 않은 것은 들어가지 않는다. Zenodo나 기관 저장소에 직접 올릴 때 쓴다.

## Zenodo로 DOI 받기

1. Zenodo에 GitHub 계정으로 들어가 이 저장소를 켠다. 저장소 주인이 직접 한 번 해야 한다.
2. 태그를 올려 Release를 만든다.
3. Zenodo에 기록이 생겼는지 확인한다. 액션이 만든 Release도 가져가는지는 아직 실제 저장소에서 확인하지 못했다. 기록이 없으면 GitHub 화면에서 Release를 직접 만들고, 액션으로는 자료만 붙인다.
4. DOI는 버전마다 하나씩과, 모든 버전을 대표하는 것 하나가 나온다. 대표 DOI를 [`CITATION.cff`](page-info.md#citationcff)의 `doi`에 적으면 사이트의 인용문에도 나온다. 버전을 새로 낼 때마다 고치지 않아도 된다.

Zenodo가 보관하는 것이 자료 ZIP인지 GitHub이 만드는 소스 ZIP인지도 첫 기록에서 확인한다. 소스 ZIP에서 뺄 파일은 `.gitattributes`에 적는다. 자료 ZIP에는 영향이 없다.

```gitattributes
drafts/ export-ignore
```

---

[← 기능 차례](../../README.md#문서)
