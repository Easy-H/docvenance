# 設定(configure.yaml)

文書リポジトリの一番上に `configure.yaml` を置くと、ビルダーが読み込みます([文書フォルダー](getting-started.ja.md#1つのフォルダーだけをサイトにする)を指定した場合は、そのフォルダーに置きます)。ファイルや項目がなければ既定値を使います。このファイルはサイトに公開されません。

```yaml
title: 満洲系政治体の拡大          # サイト名。なければ README.md の H1
home: 満洲系政治体の拡大.md        # 最初の画面にする文書。なければ README.md(指定すると README は /readme/ になる)
version: 1.0                     # 版番号。新しい値に上げると正式版を出す。なし、または false なら新しい版を出さない(出した版は残る)
metadata: CITATION.cff           # 著者、DOI、ライセンスを読むファイル。version があれば上の値の代わりに使う
authors: [山田太郎, 佐藤花子]      # 著者。引用情報に使う。なければ著者を省く。団体名は "{○○研究室}" のように波括弧で囲む
# 著者を詳しく書くにはリストで: - {name: 山田太郎, orcid: 0000-0002-1825-0097, affiliation: ○○大学}
# authors、doi、license は書かなければ metadata のファイルから読む
doi: 10.5281/zenodo.1234567       # DOI
license: CC-BY-4.0                # CC-BY-4.0、CC0-1.0、MIT などの名前か {name: 名前, url: アドレス}
bibliography: refs.bib            # 参考文献の BibTeX ファイル。複数なら [a.bib, b.bib]
image: images/cover.png           # リンクのプレビューの共通画像。文書に画像があれば最初のものを使う。「リンクのプレビュー」
url: https://example.com/         # サイトの URL。なければ https://<所有者>.github.io/<リポジトリ>/
footer: |                         # すべてのページの下に付く Markdown。横に「Powered by outpost」が付く
  ○○大学△△研究室 · [ホームページ](https://example.com) · 連絡先 lab@example.com
language: ja                      # ko | en | ja。文書と画面の言語。下の「画面の言語」
theme:
  accent: "#3949ab"               # 強調色(リンク、ボタン、現在位置)
  accent_dark: "#8c9eff"          # ダークテーマの強調色。なければ accent
  font: sans                      # sans | serif(本文を明朝体に)
  content_width: 50rem            # 本文の幅
  default: auto                   # auto(端末の設定) | light | dark
  animation: true                 # false ならアニメーションを切る
  css: style/custom.css           # 基本デザインに追加する CSS ファイル。下の「CSSでデザインを直す」
exclude: [AGENTS.md, CLAUDE.md, drafts]   # サイトに入れないファイルやフォルダー。下の「サイトから除くもの」
nav:
  hide: [README.md]               # 目次から外す文書(ページは作る)
  folders:                        # README がないフォルダーの表示名
    cases: 事例
  order: [cases, sources]         # 節(フォルダー)の順序。書かなければ README.md のリンクの順(getting-started.ja.md の「目次の規則」)
backlinks: true                 # false なら「この文書に言及している文書」と同じ文献を引用した文書を表示しない
feedback:                       # 提案の受付。なければ「!」ボタンを付けない
  endpoint: https://research-site-relay.revulet.workers.dev   # 受付先の URL
  # mode: github-url            # 受付サービスを使わず、GitHub の新規 Issue 画面を開く
corrections: []                 # 訂正または撤回した文書。書き方は「訂正と撤回」
feed: true                      # false なら変更された文書とデータを知らせる Atom フィードを作らない
llms: true                      # false なら AI ツールが読む llms.txt と文書ごとの Markdown を作らない
search_aliases: names.csv       # 同じ対象の別表記を書いた CSV。検索で一緒に探す。なければ省く
csv_row_limit: 1000             # 展開した CSV の表に入れる最大行数(見出し行を除く)。false ならすべて入れる
number_captions: true             # キャプションの前に「表 1:」「グラフ 1:」「図 1:」を付ける。個別に決めるには {table: true, graph: false, figure: true}
number_sections: false            # true なら節の見出し(H2 から)に 1、1.1 のような番号を付ける
```

知らない設定や存在しない文書を書くと、ビルドは警告を出して失敗します。

## 画面の言語

`language: ja` と書くと、ボタン、検索、変更履歴、引用、版、訂正の告知、図や表の番号(図 1、表 1、グラフ 1)などの画面の文字が日本語になり、本文に日本語のフォントと改行の規則を使います。フィード、`llms.txt`、文書ごとの Markdown の案内も日本語です。`language: en` なら同じ文字が英語になります。

- `language` は文書を書いた言語です。ビルダーが文書を翻訳することはありません。ほかの言語でも見せるには、[翻訳文書](../writing/translation.ja.md)を追加します。
- リンクの文字に番号を書くと、日本語の表記(`表1`、`図2`、`グラフ3`、`式(1)`、`1.2節`)は実際の番号に置き換えられます。英語の表記は `Table 1`、`Figure 2`、`Chart 3`、`Eq. (1)`、`Section 1.2` です。
- ビルドの警告とコマンドの案内は韓国語です。
- 受付サービスを使うと、登録される Issue の項目名は韓国語です。`feedback.mode: github-url` なら日本語で書きます。
- 発行済みの版の画面は、その版を作ったときの言語のまま残ります。

## サイトから除くもの

| 設定 | ページとファイル | 目次、検索、フィード |
| --- | --- | --- |
| `nav.hide` | 作る。URL を知っていれば見られる | 除く |
| `exclude` | 作らない | 除く |

- `exclude` には文書フォルダーから見たパスを書きます。フォルダーを書くと中身をすべて除きます。`*` のようなパターンは使いません。
- 存在しないファイルを書いてもかまいません。除いたファイルを指すリンクは「見つからないリンク」になります。
- 版を管理するリポジトリでは、`/beta/` にはすぐ適用され、基本の URL には次の版から適用されます。保管済みの版には残ります。
- リポジトリが公開なら、除いたファイルも GitHub では見られます。

## CSSでデザインを直す

`theme` のほかの設定でできないことは、リポジトリに CSS ファイルを置いて `theme.css` に書きます。基本の CSS を置き換えるのではなく、その後に読み込むので、直すところだけを書きます。

```css
:root { --bg: #fffdf7; --content-width: 44rem; }

/* ダークテーマの色は別に書く。上は自分で選んだとき、下は端末の設定に従うとき */
:root[data-theme="dark"] { --bg: #14120e; }
@media (prefers-color-scheme: dark) {
  :root:not([data-theme="light"]) { --bg: #14120e; }
}
```

| 変数 | 決めるもの |
| --- | --- |
| `--bg`、`--bg-soft` | 背景色、表の見出しやコードのような薄い背景色 |
| `--fg`、`--fg-soft` | 文字色、日付や説明のような薄い文字色 |
| `--line` | 線 |
| `--accent`、`--accent-soft` | 強調色(リンク、ボタン、現在位置)、薄い強調色 |
| `--font-body`、`--font-mono` | 本文フォント、コードフォント |
| `--content-width`、`--sidebar-width`、`--toc-width` | 本文、左の目次、右の目次の幅 |

- これらの変数の名前と意味は維持します。`.topbar` などのクラスも使えますが、ビルダーが変わると変わることがあります。
- 色は `#fffdf7` のように6桁で書きます。ダークテーマから印刷するときに、グラフの色を変えるのに使います。
- ファイルは1つだけ書きます。フォントと画像はリポジトリに置き、`url(…)` には CSS ファイルを基準にしたパスを書きます。ファイルがないか外部の URL を書くと、ビルドが失敗します。`_` や `.` で始まるフォルダーには置きません。
- 印刷物はこれらの変数の色に従わず、白地に黒い文字で印刷します。
- [発行した版](../citation/archive.ja.md)には、その時点の CSS とフォントも含まれます。CSS だけの変更は次の版から反映されます。
- 文書に入れた[ウェブページ](../visuals/graph.ja.md#ウェブページ)には適用されません。

## 項目ごとの説明

[著者・DOI・ライセンス](../citation/page-info.ja.md)、[参考文献](../writing/bibliography.ja.md)、[別の表記で探す](search.ja.md#別の表記で探す)、[llms.txt](llms.ja.md)、[正式版とベータ版](../citation/archive.ja.md)、[訂正と撤回](../citation/corrections.ja.md)、[CSV の表の行数](../visuals/csv-table.ja.md)、[キャプションの番号と節番号](../writing/references.ja.md)

---

[← 機能の目次](../README.ja.md#文書)
