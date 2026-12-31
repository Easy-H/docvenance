# コードを知らなくてもはじめる

プログラミングをせずに、文書を書くだけでサイトを作ります。文章は [Markdown](https://docs.github.com/ja/get-started/writing-on-github/getting-started-with-writing-and-formatting-on-github/basic-writing-and-formatting-syntax) で書き、最初の設定はブラウザーで一度だけ行います。

その後の書き方は2つあります。

| 方法 | 準備 | 向いていること |
| --- | --- | --- |
| **GitHub Desktop + VS Code**(おすすめ) | プログラムを2つインストール | こまめに書く場合、長い文章や複数のファイルを扱う場合 |
| ブラウザー | なし | まず試してみる場合、誤字をすぐ直す場合 |

知っておく言葉は4つです。

| 言葉 | 意味 |
| --- | --- |
| リポジトリ(Repository) | 文書と画像を入れるフォルダー。変更の履歴も一緒に残る |
| コミット(Commit) | 変更内容を履歴に記録すること。ブラウザーではコミットするとサイトに反映される |
| プッシュ(Push) | コンピューターでしたコミットを GitHub に送ること。これをして初めてサイトに反映される |
| Actions | 保存するたびにサイトを作る GitHub の自動処理 |

## AI に任せる

文章は AI に任せて、ファイルのアップロードだけを自分で行うこともできます。下の文章をコピーして対話欄に貼り付け、最後の行に書きたい内容を記します。枠の右上のボタンでコピーできます。 サイトがまだない場合は、先に[最初に一度だけすること](#最初に一度だけすること)を行ってください。

```text
Markdown の文書を書いてください。この文書は outpost(https://chess-freak.github.io/outpost/llms.txt)でウェブサイトになります。

- 普通の Markdown だけを使ってください。新しい記法を作らないでください。
- 最初の行は「# タイトル」です。これが文書の名前になります。
- ファイル名は空白を入れず .md で終わるようにし、何という名前にするか教えてください。
- ほかの文書は [テキスト](ファイル名.md)、画像は ![説明](ファイル名.png) と書いてください。
- CSV ファイルは、[表の説明](ファイル名.csv) だけを一行に書くと表になります。
- 私がアップロードすると言ったファイルだけにリンクしてください。存在しないファイルを指すとサイトが作られません。
- 数値や出典を作り上げないでください。分からなければ私に聞いてください。

書きたい内容: 
```

受け取った文章は、[ブラウザーで書く](#ブラウザーで書く)の **Add file → Create new file** に貼り付けます。Actions に赤い印が出たら、エラーの文章をそのまま AI に貼り付けて直してもらいます。AI がアドレスを開けなくても、上の指示だけで書けます。公開できない内容は、AI にもリポジトリにも入れないでください。

## 最初に一度だけすること

### 1. リポジトリを作る

1. [GitHub](https://github.com) に登録してログインします。
2. [新しいリポジトリの作成](https://github.com/new)で名前を入力します。サイトの URL に入るので、英字で短くするのがおすすめです。
3. **Public** を選び、README の追加(Add a README file)を有効にして作成します。

> [!IMPORTANT]
> 無料アカウントは、公開リポジトリからしかサイトを作れません。公開リポジトリの文章は誰でも読めるので、知られて困る内容は載せないでください。

### 2. サイトを有効にする

リポジトリの **Settings → Pages** で、**Source** に **GitHub Actions** を選びます。次の手順より先に行います。

### 3. サイトを作るファイルを追加する

1. リポジトリの最初の画面で **Add file → Create new file** を押します。
2. ファイル名の欄に `.github/workflows/site.yml` とそのまま入力します。`/` を入力するとフォルダーができます。
3. 次の内容をそのまま貼り付けます。字下げは変えないでください。

   ```yaml
   name: 文書サイト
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

4. **Commit changes** を押します。

数分後、`https://<自分の GitHub の名前>.github.io/<リポジトリ名>/` でサイトが開きます。最初の画面は `README.md` の内容です。

## コンピューターで書く(おすすめ)

### インストール

1. [GitHub Desktop](https://desktop.github.com):文書を取得して送ります。インストール後、GitHub アカウントでログインします。
2. [Visual Studio Code](https://code.visualstudio.com):文章を書くエディターです。

### 書いて反映する

1. GitHub Desktop で **File → Clone repository** を押し、自分のリポジトリを選びます。コンピューターに文書フォルダーができます。
2. **Open in Visual Studio Code** を押し、文書を直して保存します。⌘⇧V(Windows は Ctrl+Shift+V)で文章の見え方を確認できます。
3. GitHub Desktop に戻り、左下の **Summary** に直した内容を書いて **Commit to main** を押します。
4. **Push origin** を押します。これでサイトに反映されます。

別の場所(ブラウザーや他のコンピューター)でも直した場合は、書く前に **Fetch origin** を押し、**Pull origin** が表示されたら押します。

### 反映する前にサイトを見る

VS Code の Markdown プレビューでは、展開された表やグラフ、目次は見えません。反映前にサイトそのままの形を確認するには、**Node.js と Git が必要です。** 書いて反映するだけなら、インストールしなくてもかまいません。

1. [Node.js](https://nodejs.org) の LTS 版(22 以上)をインストールします。
2. [Git](https://git-scm.com/downloads) をインストールします。GitHub Desktop に含まれる Git は、下のコマンドでは使えません。Mac では、`git` を初めて使うときに出るインストール画面に従ってもかまいません。
3. VS Code を再起動し、**Terminal → New Terminal** を押して、次の行を貼り付けて Enter を押します。`Ok to proceed?` と聞かれたら `y` を押します。

   ```sh
   npx github:chess-freak/outpost#v2 preview
   ```

4. ブラウザーでサイトが開きます。保存するたびに再読み込みされます。終了するにはターミナルで `Ctrl+C` を押します。

> [!TIP]
> Windows で `npx.ps1` を実行できないと表示されたら、ターミナル右上の `+` の横の矢印を押して **Command Prompt** を選び、もう一度実行します。

詳しい内容は[自分のコンピューターで確認する](preview.ja.md)にあります。

## ブラウザーで書く

| やりたいこと | 方法 |
| --- | --- |
| 文章を直す | ファイルを開いて鉛筆ボタンを押し、直して **Commit changes** |
| 新しい文書 | **Add file → Create new file**。名前は `議事録.md` のように `.md` で終える。1行目の `# タイトル` が文書名になる |
| 文書をまとめる | 名前を `事例/最初の事例.md` のように入力すると `事例` フォルダーができ、目次でもまとまる |
| 他の文書へのリンク | `[議事録](議事録.md)` |
| 画像を入れる | **Add file → Upload files** でアップロードしてから `![地図の説明](地図.png)` |
| 表のファイルを見せる | CSV ファイルをアップロードし、単独の行に `[地域別の人口](人口.csv)` と書く |

コンピューターで書く場合も、ファイル名とリンクの書き方は同じです。ファイルはフォルダー内で作るか移動します。ファイル名に空白を使わないと扱いやすくなります。空白があるとリンクが切れます。

保存前に編集画面の **Preview** を押すと、見た目を確認できます。表のファイルのようにサイトでだけ展開されるものは、Preview ではリンクとして表示されます。

## 反映されたか確認する

リポジトリの **Actions** タブに、変更ごとに処理が1つずつ追加されます。

- **緑のマーク:** サイトに反映されました。表示されなければ再読み込みします。
- **赤のマーク:** 反映されず、サイトは前の内容のままです。その処理を開くと、どのファイルの何行目が誤りで、どう直すかが書かれています。存在しないファイルへのリンクがよくある原因です。直して保存すると、もう一度作られます。

`site.yml` を追加してから手順2をした場合は、最初の処理が赤で終わります。Actions タブで「文書サイト」を選び、**Run workflow** を押します。

## さらに整える

リポジトリの一番上に `configure.yaml` ファイルを作ります。すべて任意です。

```yaml
title: 私たちの研究会の記録   # サイト名
language: ja                  # 画面の言語
feedback:
  mode: github-url            # 読者が意見を GitHub Issue として残す「!」ボタン
```

- 引用できる版を固定するには、[正式版](../citation/archive.ja.md)を参照してください。
- 公表した内容を訂正・撤回するには、[訂正と撤回](../citation/corrections.ja.md)を参照してください。
- その他の設定は[設定](configuration.ja.md)にあります。

---

[← 機能の目次](../README.ja.md#文書)
