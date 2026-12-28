# 브라우저만으로 시작하기

프로그램을 설치하거나 명령어를 치지 않고, GitHub 웹 화면에서 문서를 써서 사이트를 만든다. [Markdown](https://docs.github.com/ko/get-started/writing-on-github/getting-started-with-writing-and-formatting-on-github/basic-writing-and-formatting-syntax)으로 글을 쓰면 되고, 처음 설정은 한 번만 한다.

알아 둘 말은 세 가지다.

| 말 | 뜻 |
| --- | --- |
| 저장소(repository) | 문서와 그림을 담아 두는 폴더. 고친 이력이 함께 남는다 |
| 커밋(commit) | 고친 것을 저장하는 일. 저장하면 사이트에도 반영된다 |
| Actions | 저장할 때마다 사이트를 만드는 GitHub의 자동 작업 |

## 처음 한 번

### 1. 저장소 만들기

1. [GitHub](https://github.com)에 가입하고 로그인한다.
2. [새 저장소 만들기](https://github.com/new)에서 이름을 적는다. 이름은 사이트 주소에 들어가므로 영문으로 짧게 적는다.
3. **Public**을 고르고, README를 추가하는 항목(Add a README file)을 켠 뒤 만든다.

> [!IMPORTANT]
> 무료 계정은 공개 저장소에서만 사이트를 만들 수 있다. 공개 저장소의 글은 누구나 읽을 수 있으므로, 알려지면 안 되는 것은 올리지 않는다.

### 2. 사이트 켜기

저장소의 **Settings → Pages**에서 **Source**를 **GitHub Actions**로 고른다. 다음 단계보다 먼저 해야 한다.

### 3. 사이트를 만드는 파일 넣기

1. 저장소 첫 화면에서 **Add file → Create new file**을 누른다.
2. 파일 이름 칸에 `.github/workflows/site.yml`을 그대로 적는다. `/`를 적으면 폴더가 만들어진다.
3. 아래 내용을 그대로 붙여 넣는다. 들여쓴 칸 수도 바꾸지 않는다.

   ```yaml
   name: 문서 사이트
   on:
     push:
       branches: [main]
     workflow_dispatch:
   permissions:
     contents: write
     pages: write
     id-token: write
   concurrency:
     group: pages
     cancel-in-progress: false
     queue: max
   jobs:
     site:
       uses: Easy-H/docvenance/.github/workflows/build.yml@v2
   ```

4. **Commit changes**를 누른다.

몇 분 뒤 `https://<내 GitHub 이름>.github.io/<저장소 이름>/`에서 사이트가 열린다. 첫 화면은 `README.md`의 내용이다.

## 글 쓰기

| 하려는 일 | 방법 |
| --- | --- |
| 글 고치기 | 파일을 열고 연필 모양 버튼을 누른다. 고친 뒤 **Commit changes** |
| 새 문서 | **Add file → Create new file**. 이름은 `회의록.md`처럼 `.md`로 끝낸다. 첫 줄의 `# 제목`이 문서 이름이 된다 |
| 문서 묶기 | 이름을 `사례/첫번째.md`처럼 적으면 `사례` 폴더가 생기고, 목차에서도 묶인다 |
| 다른 문서로 잇기 | `[회의록](회의록.md)` |
| 그림 넣기 | **Add file → Upload files**로 올린 뒤 `![지도 설명](map.png)` |
| 표 파일 보이기 | CSV 파일을 올리고 한 줄에 `[지역별 인구](population.csv)`만 적는다 |

파일 이름에는 띄어쓰기를 넣지 않는 것이 편하다. 링크가 띄어쓰기에서 끊긴다.

저장하기 전에 편집 화면의 **Preview**를 눌러 모양을 볼 수 있다. 표 파일처럼 사이트에서만 펼쳐지는 것은 Preview에 링크로 보인다.

## 사이트에 반영됐는지 보기

저장소의 **Actions** 탭에 작업이 하나씩 생긴다.

- **초록 표시:** 사이트에 반영됐다. 보이지 않으면 새로고침한다.
- **빨간 표시:** 반영되지 않았고, 사이트에는 전의 내용이 남아 있다. 작업을 눌러 들어가면 어느 파일의 몇 행이 잘못됐고 어떻게 고치는지 적혀 있다. 없는 파일을 가리키는 링크가 흔한 원인이다. 고쳐서 저장하면 다시 만든다.

`site.yml`을 넣은 뒤에 2단계를 했다면 첫 작업이 빨갛게 끝난다. Actions 탭에서 「문서 사이트」를 고르고 **Run workflow**를 누른다.

## 더 해 보기

저장소 맨 위에 `configure.yaml` 파일을 만들어 적는다. 모두 선택이다.

```yaml
title: 우리 모임 기록        # 사이트 이름
feedback:
  mode: github-url           # 읽는 사람이 GitHub 이슈로 의견을 남기는 「!」 버튼
```

- 읽는 사람이 인용할 판을 고정하려면 [정식 판본](../citation/archive.md)을 본다.
- 알린 내용을 고치거나 거둘 때는 [정정과 철회](../citation/corrections.md)를 본다.
- 그 밖의 설정은 [설정](configuration.md)에 있다.

---

[← 기능 차례](../README.md#문서)
