# 코드를 몰라도 시작하기

프로그램을 짜지 않고 문서를 써서 사이트를 만든다. [Markdown](https://docs.github.com/ko/get-started/writing-on-github/getting-started-with-writing-and-formatting-on-github/basic-writing-and-formatting-syntax)으로 글을 쓰면 되고, 처음 설정은 브라우저에서 한 번만 한다.

그다음 글을 쓰는 방법은 두 가지다.

| 방법 | 준비 | 맞는 경우 |
| --- | --- | --- |
| **GitHub Desktop + VS Code**(권장) | 두 프로그램 설치 | 꾸준히 쓰거나, 긴 글과 파일 여러 개를 다룰 때 |
| 브라우저 | 없음 | 먼저 써 보거나, 오타를 바로 고칠 때 |

알아 둘 말은 네 가지다.

| 말 | 뜻 |
| --- | --- |
| 저장소(repository) | 문서와 그림을 담아 두는 폴더. 고친 이력이 함께 남는다 |
| 커밋(commit) | 고친 것을 이력에 남기는 일. 브라우저에서는 커밋하면 사이트에 반영된다 |
| 푸시(push) | 내 컴퓨터의 커밋을 GitHub에 올리는 일. 올려야 사이트에 반영된다 |
| Actions | 저장할 때마다 사이트를 만드는 GitHub의 자동 작업 |

## AI에게 맡기기

글은 AI에게 맡기고 파일만 직접 올려도 된다. 순서는 이렇다.

1. [처음 한 번](#처음-한-번)을 따라 저장소와 사이트를 만든다.
2. 아래를 복사해 AI 대화창에 붙여 넣고, 마지막 줄에 쓰고 싶은 내용을 적는다. 상자 오른쪽 위의 버튼으로 복사한다.
3. 받은 글을 [브라우저에서 쓰기](#브라우저에서-쓰기)의 **Add file → Create new file**에 붙여 넣는다.

```text
Markdown 문서를 써 줘. 이 문서는 outpost(https://chess-freak.github.io/outpost/llms.txt)로 웹 사이트가 돼.

- 보통 Markdown만 써. 새로운 표기를 만들지 마.
- 첫 줄은 "# 제목"이야. 이것이 문서 이름이 돼.
- 파일 이름은 띄어쓰기 없이 .md로 끝나게 하고, 무엇으로 할지 알려 줘.
- 다른 문서는 [글](파일이름.md), 그림은 ![설명](파일이름.png)로 적어.
- CSV 표 파일은 [표 설명](파일이름.csv)만 한 줄에 따로 적으면 표로 보여.
- 내가 올리겠다고 한 파일만 링크해. 없는 파일을 가리키면 사이트가 만들어지지 않아.
- 수치와 출처를 지어내지 마. 모르면 나에게 물어.

쓰고 싶은 내용: 
```

Actions에 빨간 표시가 뜨면 오류 글을 그대로 AI에게 붙여 넣고 고쳐 달라고 한다. AI가 주소를 열지 못해도 위의 안내만으로 쓸 수 있다. 공개하면 안 되는 내용은 AI에게도 저장소에도 넣지 않는다.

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
       uses: chess-freak/outpost/.github/workflows/build.yml@v2
   ```

4. **Commit changes**를 누른다.

몇 분 뒤 `https://<내 GitHub 이름>.github.io/<저장소 이름>/`에서 사이트가 열린다. 첫 화면은 `README.md`의 내용이다.

## 내 컴퓨터에서 쓰기(권장)

### 설치

1. [GitHub Desktop](https://desktop.github.com): 문서를 내려받고 올린다. 설치한 뒤 GitHub 계정으로 로그인한다.
2. [Visual Studio Code](https://code.visualstudio.com): 글을 쓰는 편집기다.

### 쓰고 올리기

1. GitHub Desktop에서 **File → Clone repository**를 누르고 만든 저장소를 고른다. 문서 폴더가 내 컴퓨터에 생긴다.
2. **Open in Visual Studio Code**를 눌러 문서를 고치고 저장한다. 글 모양은 ⌘⇧V(Windows는 Ctrl+Shift+V)로 본다.
3. GitHub Desktop으로 돌아와 왼쪽 아래 **Summary**에 무엇을 고쳤는지 적고 **Commit to main**을 누른다.
4. **Push origin**을 누른다. 여기까지 해야 사이트에 반영된다.

다른 곳에서도 고쳤다면(브라우저나 다른 컴퓨터) 쓰기 전에 **Fetch origin**을 누르고, **Pull origin**이 나오면 누른다.

### 올리기 전에 사이트 모양 보기

VS Code의 글 미리 보기에는 펼친 표, 그래프, 목차가 나오지 않는다. 올리기 전에 사이트 그대로 보려면 **Node.js와 Git이 필요하다.** 글만 쓰고 올릴 것이라면 설치하지 않아도 된다.

1. [Node.js](https://nodejs.org/ko)의 LTS 버전(22 이상)을 설치한다.
2. [Git](https://git-scm.com/downloads)을 설치한다. GitHub Desktop 안의 Git은 아래 명령에서 쓰지 못한다. Mac은 처음 `git`을 쓸 때 뜨는 설치 창을 따라도 된다.
3. VS Code를 다시 켜고 **Terminal → New Terminal**을 누른 뒤 아래를 붙여 넣고 Enter를 누른다. `Ok to proceed?`라고 물으면 `y`를 누른다.

   ```sh
   npx github:chess-freak/outpost#v2 preview
   ```

4. 브라우저에 사이트가 열린다. 파일을 저장할 때마다 새로고침된다. 끝내려면 터미널에서 `Ctrl+C`를 누른다.

> [!TIP]
> Windows에서 `npx.ps1`을 실행할 수 없다고 나오면, 터미널 창 오른쪽 위 `+` 옆의 화살표를 눌러 **Command Prompt**를 고르고 다시 실행한다.

자세한 것은 [내 컴퓨터에서 미리 보기](preview.md)에 있다.

## 브라우저에서 쓰기

| 하려는 일 | 방법 |
| --- | --- |
| 글 고치기 | 파일을 열고 연필 모양 버튼을 누른다. 고친 뒤 **Commit changes** |
| 새 문서 | **Add file → Create new file**. 이름은 `회의록.md`처럼 `.md`로 끝낸다. 첫 줄의 `# 제목`이 문서 이름이 된다 |
| 문서 묶기 | 이름을 `사례/첫번째.md`처럼 적으면 `사례` 폴더가 생기고, 목차에서도 묶인다 |
| 다른 문서로 잇기 | `[회의록](회의록.md)` |
| 그림 넣기 | **Add file → Upload files**로 올린 뒤 `![지도 설명](map.png)` |
| 표 파일 보이기 | CSV 파일을 올리고 한 줄에 `[지역별 인구](population.csv)`만 적는다 |

내 컴퓨터에서 쓸 때도 파일 이름과 링크를 적는 법은 같다. 파일은 폴더에 만들거나 옮겨 넣으면 된다. 파일 이름에는 띄어쓰기를 넣지 않는 것이 편하다. 링크가 띄어쓰기에서 끊긴다.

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
