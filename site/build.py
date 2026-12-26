"""연구 저장소의 Markdown 문서로 정적 사이트를 만든다.

Markdown 변환은 markdown-it-py(CommonMark + GFM 표·취소선·자동 링크)로 한다. GitHub과 같은 표준이라
2칸 들여쓴 하위 목록, 표, 이스케이프한 물결표가 저장소 화면과 같게 나온다. 템플릿, 목차, 검색,
제안하기 모달은 이 폴더의 template.html과 assets/에 있다.

    pip install -r site/requirements.txt
    python3 site/build.py --docs ../manchurian-expansion --repo Easy-H/manchurian-expansion \
        [--endpoint https://….workers.dev] [--out _build/site]

주소 규칙(MkDocs 때와 같다)
- README.md        → 그 폴더/index.html
- 폴더/문서.md      → 폴더/문서/index.html

목차
- 폴더 구조를 따른다. 폴더의 README.md가 그 폴더의 첫 페이지이고, README의 H1이 절 이름이 된다.
- README가 없는 폴더는 FOLDER_NAMES의 이름을, 거기에도 없으면 폴더 이름을 쓴다.
- 페이지 이름은 문서의 H1이다. 저장소 맨 위 README는 「소개」로 둔다.
"""

from __future__ import annotations

import argparse
import hashlib
import html
import json
import os
import posixpath
import re
import shlex
import shutil
import subprocess
import sys
import tempfile
import unicodedata
import urllib.parse
from pathlib import Path, PurePosixPath
from string import Template

import archive
import bib
import csvtable
import feed
import jssnap
import paper
import timemachine
import yaml
from markdown_it import MarkdownIt
from markdown_it.token import Token
from mdit_py_plugins.dollarmath import dollarmath_plugin
from mdit_py_plugins.footnote import footnote_plugin

HERE = Path(__file__).resolve().parent

FOLDER_NAMES = {
    'cases': '사례',
    'sources': '자료',
    'primary': '1차 사료',
    'literature': '연구 문헌',
    'data': '데이터',
    'analysis': '분석',
    'fetch': '수집',
}

SKIP = {'.git', '.github', 'node_modules', '__pycache__', '.venv', '_build', 'site', 'configure.yaml'}

# 연구 저장소 맨 위의 configure.yaml에서 읽는 설정(없으면 기본값)
CONFIG_KEYS = {
    'title': None,            # 사이트 이름. 없으면 README.md의 H1
    'home': None,             # 첫 화면으로 쓸 문서. 없으면 README.md
    'authors': [],            # 저자. 이름이나 {name, orcid, affiliation}. 비우면 저자를 뺀다
    'doi': None,              # DOI. 문서 머리말에서 바꿀 수 있다(authors, license도)
    'license': None,          # CC-BY-4.0 같은 이름이나 {name, url}
    'bibliography': [],       # 참고문헌 BibTeX 파일
    'url': None,              # 사이트 주소. 없으면 https://<주인>.github.io/<저장소>/
    'footer': None,           # 모든 페이지 아래에 붙는 Markdown
    'theme': {
        'accent': None,       # 강조색(링크, 버튼, 현재 위치). 예: "#3949ab"
        'accent_dark': None,  # 어두운 테마의 강조색. 없으면 accent
        'font': 'sans',       # sans | serif
        'content_width': None,  # 본문 폭. 예: 50rem
        'default': 'auto',    # auto | light | dark
        'animation': True,    # false면 애니메이션을 끈다
    },
    'nav': {
        'hide': [],           # 목차에서 뺄 문서(페이지는 만든다)
        'folders': {},        # README 없는 폴더의 표시 이름
        'order': [],          # 절(폴더) 순서. 적지 않은 폴더는 뒤에 이름순
    },
    'time_machine': {
        'enabled': False,     # true면 문서의 이전 판을 사이트에서 볼 수 있다
        'hide': [],           # 타임머신을 만들지 않을 문서
        'hide_commits': [],   # 보이지 않을 판(커밋 해시 앞 7자 이상, 따옴표로 감싼다)
    },
    'backlinks': True,        # false면 이 문서를 언급한 문서와 같은 문헌을 인용한 문서를 보이지 않는다
    'feed': True,             # false면 바뀐 문서를 알리는 Atom 피드(feed.xml)를 만들지 않는다
    'number_captions': {      # 캡션 앞의 번호(표 1:, 그래프 1:, 그림 1:). true나 false 하나로 적으면 모두에 적용한다
        'table': True,        # 펼친 CSV, Markdown 표, id가 tbl-로 시작하는 블록
        'graph': True,        # python run, js run, js static, 차트를 그리는 mermaid
        'figure': True,       # 이미지, 지도, 그 밖의 mermaid
    },
    'number_sections': False,  # true면 절 제목(H2부터)에 1, 1.1 같은 번호를 붙인다
    'python_requirements': None,  # ```python run 블록이 쓰는 패키지 목록 파일(예: analysis/requirements.txt). 빌드 워크플로가 설치한다
}

FONTS = {
    'sans': None,
    'serif': '"Noto Serif KR", "Nanum Myeongjo", AppleMyungjo, "Batang", serif',
}

HOME: PurePosixPath | None = None

# 수식: GitHub과 같이 $...$(문장 안), $$...$$(따로 한 줄), ```math 블록을 받는다.
# 빌더는 TeX를 그대로 span/div.math에 담고, 브라우저에서 KaTeX가 그린다(수식이 있는 페이지만 KaTeX를 불러온다).
# $5 같은 금액이 수식으로 읽히지 않게, 숫자에 붙은 $는 수식으로 보지 않는다.
MD = MarkdownIt('gfm-like').use(dollarmath_plugin, allow_digits=False, double_inline=True)
# 각주: GitHub과 같이 [^이름]과 [^이름]: 내용만 받는다(GitHub에 없는 ^[내용]은 받지 않는다).
MD.use(footnote_plugin, inline=False)
_fence = MD.renderer.rules['fence']


def _math_fence(self, tokens, idx, options, env):
    token = tokens[idx]
    run, opts, _ = run_info(token.info)
    label = token.meta.get('label')
    if run == 'math':
        return equation(token.content, opts.get('id'), label)
    if run in ('python', 'js', 'static') and 'old' in env:
        return gone_box(token, run, opts, env, label)
    if run == 'python':
        # 빌드할 때 미리 실행한 결과(run_python)를 넣는다.
        if token.map[0] not in env.get('py', {}):
            return ''
        # 대체 그림으로 쓰는 블록은 그림이 js run 자리로 갔으므로 설명도 붙이지 않는다.
        caption = None if opts.get('id') in env['static'] else opts.get('caption')
        return run_box('py-run', opts, '', env['py'][token.map[0]], caption, label) + run_code(token.content, 'python')
    if run == 'js' or (run == 'static' and 'snaps' in env):
        return js_box(token.content, opts, env, run == 'static', token.map[0] + 1, label)
    if run == 'mermaid':
        # Mermaid(순서도, xychart 등): 원문을 pre.mermaid에 담고 브라우저에서 Mermaid가 그린다.
        pre = f'<pre class="mermaid">{html.escape(token.content)}</pre>'
        return run_box('fig', opts, '', pre, opts.get('caption'), label) if opts else pre + '\n'
    if token.info.strip().lower() == 'geojson' and 'xref' in env:
        # GitHub과 같이 블록에 적은 GeoJSON을 지도로 그린다.
        why = geojson_error(token.content)
        if not why:
            return embed_box(env, 'map', token.map[0] + 1, None, token.content)
        env.get('warn', lambda _: None)(f'{env.get("md")}: geojson 블록({token.map[0] + 1}행): {why}')
    return _fence(tokens, idx, options, env)


MD.add_render_rule('fence', _math_fence)


def _footnote_ref(self, tokens, idx, options, env):
    n, sub = tokens[idx].meta['id'] + 1, tokens[idx].meta.get('subId', 0)
    return (f'<sup class="footnote-ref"><a href="#fn{n}" id="fnref{n}{f"-{sub + 1}" if sub else ""}" '
            f'aria-label="각주 {n}">{n}</a></sup>')


def _footnote_anchor(self, tokens, idx, options, env):
    # 같은 각주를 여러 번 달았으면 되돌아가는 링크도 그만큼 나온다. 뒤의 글자는 iOS가 이모지로 바꾸지 않게 한다.
    n, sub = tokens[idx].meta['id'] + 1, tokens[idx].meta.get('subId', 0)
    nth = f'<sup>{sub + 1}</sup>' if sub else ''
    return (f' <a href="#fnref{n}{f"-{sub + 1}" if sub else ""}" class="footnote-backref" '
            f'aria-label="각주 {n}을 단 곳으로 돌아가기">\u21a9\ufe0e{nth}</a>')


MD.add_render_rule('footnote_ref', _footnote_ref)
MD.add_render_rule('footnote_anchor', _footnote_anchor)
MD.add_render_rule('footnote_block_open', lambda self, tokens, idx, options, env:
                   '<section class="footnotes" aria-label="각주">\n<ol>\n')


# 알림 상자: GitHub과 같이 첫 줄이 > [!NOTE]인 인용문. 다른 요소 안에 있거나 내용이 없으면 보통 인용문으로 둔다.
ALERTS = {'NOTE': '참고', 'TIP': '도움말', 'IMPORTANT': '중요', 'WARNING': '주의', 'CAUTION': '경고'}


def _alert(state) -> None:
    tokens = state.tokens
    for i in range(len(tokens) - 3, -1, -1):
        start, inline = tokens[i], tokens[i + 2]
        if start.type != 'blockquote_open' or start.level or inline.type != 'inline':
            continue
        m = re.fullmatch(r'\[!(\w+)\][ \t]*', inline.content.split('\n')[0])
        kind = m[1].upper() if m else ''
        alone = '\n' not in inline.content  # 첫 문단이 [!NOTE]뿐이면 그 문단을 없앤다
        if kind not in ALERTS or alone and tokens[i + 4].type == 'blockquote_close':
            continue
        end = next(t for t in tokens[i:] if t.type == 'blockquote_close' and t.level == start.level)
        start.tag = end.tag = 'div'
        start.attrSet('class', f'alert alert-{kind.lower()}')
        title = Token('html_block', '', 0, content=f'<p class="alert-title">{ALERTS[kind]}</p>\n', block=True, level=start.level + 1)
        if alone:
            tokens[i + 1:i + 4] = [title]
            continue
        cut = next(n for n, t in enumerate(inline.children) if t.type in ('softbreak', 'hardbreak'))
        inline.children = inline.children[cut + 1:]
        inline.content = inline.content.split('\n', 1)[1]
        tokens.insert(i + 1, title)


# 체크리스트: GitHub과 같이 - [ ]와 - [x]로 시작하는 목록 항목. 읽는 사람이 바꿀 수는 없다.
def _task(state) -> None:
    tokens = state.tokens
    for i, t in enumerate(tokens):
        if t.type == 'list_item_open' and i + 2 < len(tokens) and tokens[i + 2].type == 'inline' and tokens[i + 1].type == 'paragraph_open':
            inline = tokens[i + 2]
            m = re.match(r'\[([ xX])\][ \t]+(?=\S)', inline.content)
            if not m or inline.children[0].type != 'text' or not inline.children[0].content.startswith(m[0].rstrip()):
                continue
            done = m[1] != ' '
            box = Token('html_inline', '', 0, content=f'<input type="checkbox" disabled{" checked" if done else ""} aria-label="{"완료" if done else "미완료"}"> ')
            inline.children[0].content = inline.children[0].content[3:].lstrip()
            inline.children.insert(0, box)
            t.attrSet('class', 'task')


# 상호 참조: 이름을 붙인 그림, 표, 수식, 절에 문서 순서대로 번호를 매기고, 본문의 [@이름]을 「그림 1」 같은 링크로 바꾼다.
#   ![설명](그림.png){#fig-map}      표 다음 문단의 ": 설명 {#tbl-a}"      $$ … $$ (eq-a)      ## 제목 {#sec-a}
#   실행 블록과 mermaid의 id=… caption="…", ```math id=…
# 같은 [@키]가 참고문헌(configure.yaml의 bibliography)에 있으면 (홍길동, 2024) 같은 인용이 되고, 인용한 문헌의 목록이 문서 끝에 붙는다.
#   [@kim2024]   [@kim2024, 12쪽; @lee2023]   홍길동[-@kim2024](연도만)
# 다른 문서의 것은 보통 링크([그림 1](문서.md#이름))로 가리킨다(resolve_links).
# env에 xref가 있을 때(문서 본문을 만들 때)만 동작한다.
MARK = re.compile(r'\s*\{#([\w-]+)\}\s*$')


def _xref_inline(state, silent):
    m = re.compile(r'\[(-?@[^\[\]\n]+)\](?!\()').match(state.src, state.pos)
    if not m or 'xref' not in state.env:
        return False
    parts = [re.fullmatch(r'\s*(-?)@(\w[\w:./+-]*)\s*(?:,\s*(.+?))?\s*', p) for p in m.group(1).split(';')]
    if not all(parts):
        return False
    if not silent:
        state.push('xref', '', 0).meta = {'src': m.group(0), 'items': [(p[2], bool(p[1]), p[3]) for p in parts]}
    state.pos = m.end()
    return True


def _xref_render(self, tokens, idx, options, env):
    meta = tokens[idx].meta
    if meta.get('mode') == 'ref':
        name = meta['items'][0][0]
        text = env['xref'][name]['text']
        return f'<a class="xref{" xref-title" if text.startswith("「") else ""}" href="#{html.escape(name)}">{html.escape(text)}</a>'
    if meta.get('mode') == 'cite':
        out = []
        for key, only_year, at in meta['items']:
            e = env['bib'][key]
            text = ('' if only_year else bib.short(e) + ', ') + bib.year(e) + env['suffix'].get(key, '') + (f', {at}' if at else '')
            out.append(f'<a class="ref-cite" href="#ref-{html.escape(key)}">{html.escape(text)}</a>')
        return f'({"; ".join(out)})'
    return html.escape(meta['src'])


def take_mark(inline: Token) -> str | None:
    """글 끝의 {#이름}을 떼어 내고 이름을 돌려준다."""
    last = inline.children[-1] if inline.children else None
    m = MARK.search(last.content) if last and last.type == 'text' else None
    if not m:
        return None
    last.content = last.content[:m.start()]
    if not last.content:
        inline.children.pop()
    return m.group(1)


def caption_label(label: str | None) -> str:
    return f'<strong class="cap-n">{label}:</strong> ' if label else ''


def caption_tokens(children: list[Token], label: str | None) -> list[Token]:
    children = [Token('html_inline', '', 0, content=caption_label(label))] + children
    return [Token('figcaption_open', 'figcaption', 1, block=True),
            Token('inline', '', 0, content='', children=children, block=True),
            Token('figcaption_close', 'figcaption', -1, block=True)]


def figure_open(name: str | None, kind: str = 'fig') -> Token:
    return Token('figure_open', 'figure', 1, attrs={'class': kind, **({'id': name} if name else {})}, block=True)


# 파일 펼치기: 문단에 저장소 안의 CSV(TSV), GeoJSON, Vega-Lite(.vl.json), HTML을 가리키는 링크만 있으면 그 자리에 표, 지도, 그래프, 웹 페이지로 보인다.
# 링크의 글이 설명이 되고 번호가 붙는다. 이름은 링크의 글로 만들며, 끝에 {#이름}을 적으면 그것을 쓴다.
# 글과 함께 있거나 목록, 인용문 안에 있는 링크는 그대로 둔다.
def sole_link(inline: Token) -> Token | None:
    """문단에 링크 하나만 있으면(끝의 {#이름}은 있어도 된다) 그 링크."""
    kids = [c for c in inline.children if c.type != 'text' or c.content.strip()]
    if kids and kids[-1].type == 'text' and MARK.fullmatch(kids[-1].content):
        kids.pop()
    if len(kids) < 3 or kids[0].type != 'link_open' or kids[-1].type != 'link_close':
        return None
    return kids[0] if not any(c.type in ('link_open', 'image') for c in kids[1:]) else None


def geojson_error(text: str) -> str | None:
    try:
        data = json.loads(text)
    except ValueError as e:
        return f'JSON이 아닙니다: {e}'
    return None if isinstance(data, dict) and any(k in data for k in ('features', 'geometry', 'coordinates', 'geometries')) else 'GeoJSON이 아닙니다'


# 펼칠 수 있는 파일. 종류 → (캡션의 종류, 알림에 쓸 이름, 파일 링크의 글)
EMBEDS = {'csv': ('표', '표', ''), 'map': ('그림', '지도', 'GeoJSON 내려받기'),
          'graph': ('그래프', '그래프', '그래프 파일(Vega-Lite) 내려받기'), 'page': ('그래프', '웹 페이지', '따로 열기')}


def file_kind(path: PurePosixPath) -> str | None:
    """미리보기의 종류(data-preview). 없으면 None."""
    return 'graph' if path.name.lower().endswith('.vl.json') else PREVIEWS.get(path.suffix.lower())


def urls_in(value) -> list[str]:
    """JSON 안의 "url" 값(Vega-Lite의 데이터와 이미지)."""
    if isinstance(value, list):
        return [u for v in value for u in urls_in(v)]
    if isinstance(value, dict):
        return [u for k, v in value.items() for u in ([v] if k == 'url' and isinstance(v, str) else urls_in(v))]
    return []


def check_graph(text: str, path: PurePosixPath, env: dict) -> None:
    try:
        spec = json.loads(text)
    except ValueError as e:
        raise ValueError(f'JSON이 아닙니다: {e}') from None
    if not isinstance(spec, dict) or not {'$schema', 'mark', 'layer', 'facet', 'repeat', 'concat', 'hconcat', 'vconcat', 'spec'} & spec.keys():
        raise ValueError('Vega-Lite 그래프가 아닙니다')
    for url in urls_in(spec):
        found = link_target(url, path)
        if found and env['read'](found[0]) is None:
            env.get('warn', lambda _: None)(f'{env["md"]}: {path}: 데이터 파일이 없습니다: {url}')


def open_file(inline: Token, line: int, env: dict) -> tuple[str, Token] | None:
    """펼칠 파일을 가리키는 문단이면 (캡션의 종류, 내용). 읽을 수 없는 파일은 알리고 링크로 둔다."""
    link = sole_link(inline) if 'read' in env else None
    found = link_target(link.attrGet('href'), env['md']) if link else None
    kind = file_kind(found[0]) if found else None
    if kind not in EMBEDS:
        return None
    path, href = found[0], link.attrGet('href')
    data = env['read'](path)
    if data is None:
        return None  # 없는 파일은 rewrite_links가 알린다
    try:
        if kind == 'csv':
            shown = csvtable.render(data, path.name, env['file_link'](path) if 'file_link' in env else href)
            return '표', Token('html_block', '', 0, content=shown, block=True)
        if kind == 'map' and (why := geojson_error(data.decode('utf-8-sig'))):
            raise ValueError(why)
        if kind == 'graph':
            check_graph(data.decode('utf-8-sig'), path, env)
        return EMBEDS[kind][0], Token('embed', '', 0, meta={'kind': kind, 'href': href, 'line': line}, block=True)
    except ValueError as e:
        env.get('notice', lambda _: None)(f'{env["md"]}: {line}행: {path}을(를) 펼치지 못해 링크로 둡니다: {e}')
        return None


def embed_box(env: dict, kind: str, line: int, href: str | None, text: str = '') -> str:
    """지도, 그래프, 웹 페이지. 브라우저에서 보이고(site.js의 EMBEDS), 인쇄와 스크립트가 없을 때 쓸 그림은 js run처럼 빌드가 만든다."""
    if 'old' in env:
        return gone(env['old']['url']) + '\n'
    attrs, inner = f' data-preview="{kind}"', '<div class="run-out"></div>'
    if not href:
        attrs += f' data-geojson="{html.escape(text)}"'
    if 'snaps' in env:
        n = len(env['snaps'])
        env['snaps'].append({'page': env['page'], 'md': env['md'], 'line': line, 'static': False, 'what': EMBEDS[kind][1]})
        attrs += f' data-snap="{n}"'
        inner += f'<!--rs-snap:{n}--><!--/rs-snap:{n}-->'
    if href:
        how = 'target="_blank" rel="noopener"' if kind == 'page' else 'download'
        inner += f'<div class="file-tools"><a href="{html.escape(href)}" {how}>{EMBEDS[kind][2]}</a></div>'
    return f'<div class="js-run"{attrs}>{inner}</div>\n'


MD.add_render_rule('embed', lambda self, tokens, idx, options, env:
                   embed_box(env, *(tokens[idx].meta[k] for k in ('kind', 'line', 'href'))))


def heading_slugs(tokens: list[Token], env: dict) -> set[str]:
    """절 제목이 쓸 주소(add_heading_ids와 같은 규칙)."""
    seen: dict[str, int] = {}
    slugs = set()
    for t, inline in zip(tokens, tokens[1:]):
        if t.type == 'heading_open' and not t.attrGet('data-id'):
            base = github_slug(strip_tags(strip_footnote_marks(MD.renderer.renderInline(inline.children, MD.options, env))))
            n = seen[base] = seen.get(base, -1) + 1
            slugs.add(f'{base}-{n}' if n else base)
    return slugs


def chart(code: str) -> bool:
    """mermaid 원문이 순서도 같은 그림이 아니라 수치를 그리는 차트인가. 앞의 설정(---)과 주석(%%)은 건너뛴다."""
    code = re.sub(r'\A\s*---\n.*?\n---[ \t]*\n', '', code, flags=re.S)
    first = next((line.strip() for line in code.splitlines() if line.strip() and not line.strip().startswith('%%')), '')
    return re.match(r'(xychart|pie)\b', first) is not None


def plain(children: list[Token]) -> str:
    return ' '.join(''.join(c.content or (' ' if c.type == 'softbreak' else '') for c in children).split())


def _number(state):
    env = state.env
    if 'xref' not in env:
        return
    xref, warn, static = env['xref'], env.get('warn', lambda _: None), env.get('static', {})
    counts = {'그림': 0, '그래프': 0, '표': 0, '식': 0}
    numbered = env.get('number_captions', {})  # 번호를 끈 종류는 False
    sections = [0] * 5  # H2~H6
    titles: dict[str, Token] = {}  # 번호 대신 제목으로 가리키는 절

    def place(kind, label, caption):
        """참조에 나올 글. 번호를 끈 종류(off)는 절처럼 설명으로 가리킨다."""
        return {'text': label or f'「{caption}」', 'why': '', 'off': '' if label else kind}

    def add(name, kind, line, why='', caption=''):
        """이름을 등록하고 번호를 매긴다. kind가 None이면 가리킬 수 없고, why는 그 까닭이다."""
        label = None
        if kind and numbered.get(kind, True):
            counts[kind] += 1
            label = f'식 ({counts[kind]})' if kind == '식' else f'{kind} {counts[kind]}'
        if name in xref:
            warn(f'{env.get("md")}: {line}행: 이미 쓴 이름 {name}')
        elif name:
            xref[name] = place(kind, label, caption) if kind else {'text': None, 'why': why}
        return label

    out: list[Token] = []
    unnamed: list[tuple[Token, str, str, str | None]] = []  # 펼친 파일과 이미지 가운데 이름을 적지 않은 것: (figure, 종류, 설명, 번호)
    tokens, i, table = state.tokens, 0, 0
    while i < len(tokens):
        t = tokens[i]
        line = t.map[0] + 1 if t.map else 0
        nxt = tokens[i + 1] if i + 1 < len(tokens) else None
        if t.type == 'fence':
            lang, opts, _ = run_info(t.info)
            name = opts.get('id')
            if lang == 'math' and name:
                t.meta['label'] = add(name, '식', line)
            elif lang == 'python' and name in static:
                add(name, None, line, '대체 그림으로 쓰는 블록입니다. js run 블록의 id를 적으세요')
            elif lang and lang != 'math':
                caption = opts.get('caption') or static.get(opts.get('fallback'), {}).get('caption')
                if caption:
                    kind = '표' if (name or '').startswith('tbl-') else '그림' if lang == 'mermaid' and not chart(t.content) else '그래프'
                    t.meta['label'] = add(name, kind, line, caption=caption)
                elif name:
                    add(name, None, line, 'caption이 없어 번호가 없습니다')
        elif t.type == 'math_block_label':
            if re.fullmatch(r'[\w-]+', t.info):
                t.meta['label'] = add(t.info, '식', line)
            else:
                warn(f'{env.get("md")}: {line}행: 수식 이름에는 글자, 숫자, _, -만 쓸 수 있습니다: {t.info}')
        elif t.type == 'heading_open' and t.tag != 'h1':
            depth = int(t.tag[1]) - 2
            sections[depth] += 1
            sections[depth + 1:] = [0] * (4 - depth)
            number = '.'.join(map(str, sections[:depth + 1])) if env.get('number_sections') else ''
            if number:
                t.attrSet('data-n', number)
            name = take_mark(nxt)
            if name:
                t.attrSet('data-id', name)
                add(name, None, line)
                xref[name]['text'] = f'{number}절' if number else '절'
                if not number:
                    titles[name] = nxt
        elif t.type == 'table_open':
            table = len(out)
        elif t.type == 'table_close' and nxt and nxt.type == 'paragraph_open':
            # 표 바로 다음 문단이 ": 설명 {#이름}"이면 그 표의 설명이다. 표의 설명은 위에 둔다.
            inline = tokens[i + 2]
            first = inline.children[0] if inline.children else None
            if first and first.type == 'text' and first.content.startswith(':') and (name := take_mark(inline)):
                first.content = first.content[1:].lstrip()
                label = add(name, '표', nxt.map[0] + 1, caption=plain(inline.children))
                out[table:table] = [figure_open(name)] + caption_tokens(inline.children, label)
                out += [t, Token('figure_close', 'figure', -1, block=True)]
                i += 4
                continue
        elif t.type == 'paragraph_open' and not t.level and nxt.children and (opened := open_file(nxt, line, env)):
            kind, inside = opened
            name = take_mark(nxt)
            words = [c for c in nxt.children if c.type not in ('link_open', 'link_close')]
            label = add(name, kind, line, caption=plain(words))
            caption, box = caption_tokens(words, label), figure_open(name, 'csv-table' if kind == '표' else 'fig')
            if not name:
                unnamed.append((box, kind, plain(words), label))
            out += [box, *(caption + [inside] if kind == '표' else [inside] + caption), Token('figure_close', 'figure', -1, block=True)]
            i += 3
            continue
        elif t.type == 'paragraph_open' and nxt.children:
            # 이미지 하나만 있는 문단은 대괄호 안의 글을 설명으로 단다. 끝에 {#이름}을 적으면 그 이름을 쓴다.
            # 글이 없는 이미지, 링크를 건 이미지(배지 등), 목록이나 인용문 안의 이미지는 {#이름}이 있을 때만 그렇게 한다.
            rest = [c for c in nxt.children if c.type != 'image' and not c.type.startswith('link_') and c.content.strip()]
            images = [c for c in nxt.children if c.type == 'image']
            marked = len(rest) == 1 and rest[0] is nxt.children[-1] and MARK.fullmatch(rest[0].content)
            alone = not rest and not t.level and not any(c.type == 'link_open' for c in nxt.children)
            if len(images) == 1 and (marked or alone and plain(images[0].children or [])):
                name, words = take_mark(nxt) if marked else None, list(images[0].children or [])
                label, box = add(name, '그림', line, caption=plain(words)), figure_open(name)
                if not name:
                    unnamed.append((box, '그림', plain(words), label))
                out += [box, nxt, *caption_tokens(words, label), Token('figure_close', 'figure', -1, block=True)]
                i += 3
                continue
        out.append(t)
        i += 1
    state.tokens = out
    taken = heading_slugs(out, env) if unnamed else set()
    for box, kind, words, label in unnamed:
        base, n = github_slug(words) or github_slug(label or kind), 0
        while (name := f'{base}-{n}' if n else base) in taken or name in xref:
            n += 1
        box.attrSet('id', name)
        xref[name] = place(kind, label, words)
    refs, cited = env.get('bib', {}), []
    for t in out:
        for c in (t.children or []) if t.type == 'inline' else []:
            if c.type != 'xref':
                continue
            keys = [k for k, _, _ in c.meta['items']]
            where = f'{t.map[0] + 1}행: ' if t.map else ''
            say = lambda why: warn(f'{env.get("md")}: {where}참조 {c.meta["src"]}: {why}')
            both = [k for k in keys if k in xref and k in refs]
            missing = [k for k in keys if k not in xref and k not in refs]
            if both:
                say(f'{both[0]}이라는 이름이 문서와 참고문헌에 모두 있습니다')
            elif missing:
                say(f'{missing[0]}: 그런 이름이나 참고문헌이 없습니다')
            elif all(k in refs for k in keys):
                c.meta['mode'] = 'cite'
                cited += keys
            elif len(keys) > 1 or c.meta['items'][0][1:] != (False, None):
                say('그림, 표, 수식, 절은 하나씩 이름만 적습니다')
            elif not xref[keys[0]]['text']:
                say(xref[keys[0]]['why'])
            else:
                c.meta['mode'] = 'ref'
    if cited:
        env['suffix'] = bib.suffixes(refs, cited)
    for name, inline in titles.items():  # 제목 안의 참조까지 정해진 뒤에 글로 만든다
        title = strip_tags(strip_footnote_marks(state.md.renderer.renderInline(inline.children, state.md.options, env))).strip()
        xref[name]['text'] = f'「{title}」'
    if cited:
        rows = ''.join(f'<li id="ref-{html.escape(k)}">{bib.full(refs[k], env["suffix"].get(k, ""))}</li>\n' for k in bib.sort(refs, cited))
        # 저자가 문서 끝에 「참고문헌」 제목을 적어 두었으면 그 아래에, 없으면 제목을 만들어 넣는다.
        last = next((out[k + 1].content.strip() for k in range(len(out) - 1, -1, -1) if out[k].type == 'heading_open'), '')
        title = '' if re.fullmatch(r'참고\s?(문헌|자료)|references|bibliography', MARK.sub('', last), re.I) else '<h2>참고문헌</h2>\n'
        at = next((k for k, t in enumerate(out) if t.type == 'footnote_block_open'), len(out))
        out.insert(at, Token('html_block', '', 0, content=f'{title}<ul class="references">\n{rows}</ul>\n', block=True))


MD.inline.ruler.before('link', 'xref', _xref_inline)
MD.core.ruler.push('alert', _alert)
MD.core.ruler.push('task', _task)
MD.core.ruler.push('number', _number)
MD.add_render_rule('xref', _xref_render)


# 링크: 저장소 안의 문서나 파일을 가리키는 보통 링크에 미리보기의 종류(data-preview)를 붙인다. 내용은 site.js가 띄운다.
# 글이 [그림 1](문서.md#fig-map)처럼 번호로 끝나고 번호 붙은 것을 가리키면 실제 번호로 바꾼다.
# 다른 문서의 번호를 알아야 하므로 모든 문서를 읽은 뒤(env의 docs)에 부른다.
PREVIEWS = {**dict.fromkeys(('.csv', '.tsv'), 'csv'), '.geojson': 'map', '.html': 'page', '.htm': 'page',
            **dict.fromkeys(('.png', '.jpg', '.jpeg', '.gif', '.svg', '.webp', '.avif'), 'image'),
            **dict.fromkeys(('.txt', '.json', '.py', '.r', '.js', '.ts', '.css', '.sh', '.sql', '.yaml', '.yml', '.toml', '.bib', '.tex', '.log', '.xml'), 'text')}
NUMBERED = r'(?:(?:그림|그래프|표) ?\d+|식 ?\(?\d+\)?|\d+(?:\.\d+)*절)'


def link_target(href: str, md: PurePosixPath) -> tuple[PurePosixPath, str] | None:
    """문서에 적은 상대 링크 → (저장소 맨 위에서 본 경로, # 뒤의 이름). 바깥 주소면 None."""
    if not href or re.match(r'[a-z][a-z0-9+.-]*:|/', href, re.I):
        return None
    path, _, name = href.partition('#')
    rel = posixpath.normpath(posixpath.join(md.parent.as_posix(), urllib.parse.unquote(path))) if path else md.as_posix()
    return PurePosixPath(rel), urllib.parse.unquote(name)


def resolve_links(tokens: list[Token], env: dict) -> None:
    for t in tokens:
        kids = t.children or [] if t.type == 'inline' else []
        for k, c in enumerate(kids):
            found = link_target(c.attrGet('href'), env['md']) if c.type == 'link_open' else None
            if not found:
                continue
            path, name = found
            md = path if path in env['docs'] else path / 'README.md'
            if md not in env['docs']:
                if file_kind(path):
                    c.attrSet('data-preview', file_kind(path))
                continue
            c.attrSet('data-preview', 'doc')
            if not name:
                continue
            where = f'{env["md"]}: {t.map[0] + 1}행: ' if t.map else f'{env["md"]}: '
            env.setdefault('places', []).append((md, name, where))
            to = env['docs'][md]['xref'].get(name, {})
            real = to.get('text') or ''
            word = kids[k + 1]
            written = re.search(NUMBERED + r'\s*$', word.content) if word.type == 'text' and kids[k + 2].type == 'link_close' else None
            if written and to.get('off'):
                env.get('notice', lambda _: None)(f'{where}{written[0].strip()}이라고 적은 링크가 번호를 끈 {to["off"]}을(를) 가리킵니다: {real}')
                if md == env['md']:
                    c.attrSet('class', 'xref xref-title')
                continue
            if not written or not re.fullmatch(NUMBERED, real):
                continue
            if md == env['md']:
                c.attrSet('class', 'xref')
            if re.sub(r'[\s()]', '', written[0]) != re.sub(r'[\s()]', '', real):
                env.get('notice', lambda _: None)(f'{where}{written[0].strip()}이라고 적은 링크를 실제 번호인 {real}(으)로 바꿨습니다')
            word.content = word.content[:written.start()] + real


def equation(tex: str, name: str | None, label: str | None) -> str:
    math = f'<div class="math block">\n{html.escape(tex)}</div>'
    if not label:
        return math + '\n'
    return f'<div class="eq" id="{html.escape(name)}">{math}<span class="eq-n">{label.removeprefix("식 ")}</span></div>\n'


MD.add_render_rule('math_block_label', lambda self, tokens, idx, options, env:
                   equation(tokens[idx].content, tokens[idx].info, tokens[idx].meta.get('label')))


def missing_footnotes(source: str) -> list[str]:
    """내용([^이름]: …)이 없는 각주 표시. 코드 안의 것은 세지 않는다."""
    return [m for t in MD.parse(source) if t.type == 'inline'
            for c in t.children if c.type == 'text' for m in re.findall(r'\[\^[^\]\s]+\]', c.content)]

KATEX = 'https://cdn.jsdelivr.net/npm/katex@0.19.2/dist'
MATH_CSS = (f'<link rel="stylesheet" href="{KATEX}/katex.min.css" '
            'integrity="sha384-pHXqrv3W6LFGpC4ffQEL90CJmTBI3rdcCWFOTfFiHrD3lMEY5zC3v4hYBhS2YGIi" crossorigin="anonymous">')
MATH_JS = (f'<script src="{KATEX}/katex.min.js" '
           'integrity="sha384-e3vlPAvhDRdkx+oYeJja1PD+npQ2/+zdMck4nH0/fqHOCK2iDt9S3/RYjeuZwKFJ" crossorigin="anonymous"></script>\n'
           '<script>window.rsRenderMath && window.rsRenderMath();</script>')
MERMAID = 'https://cdn.jsdelivr.net/npm/mermaid@13.0.0/dist/mermaid.min.js'
MERMAID_JS = (f'<script src="{MERMAID}" '
              'integrity="sha384-TxQHtmX41zT7+Usuq2Lc2q3Scx8O5jnvSSzQp9Gc4i6ikEsihcZ8gi3eLehP3b5F" crossorigin="anonymous"></script>\n'
              '<script>window.rsRenderMermaid && window.rsRenderMermaid();</script>\n'
              )


# 실행 블록: ```python run은 빌드할 때(pyrun.py), ```js run은 브라우저에서 실행한다.
# js run의 대기 그림과 ```js static의 결과는 빌드할 때 Chrome으로 만든다(jssnap.py). 결과 아래에 코드를 접어 둔다.
RUN_OPTIONS = {'python': {'id', 'caption'}, 'js': {'id', 'caption', 'fallback'}, 'static': {'id', 'caption'},
               'mermaid': {'id', 'caption'}, 'math': {'id'}}
RUN_NAMES = {'python': 'python run', 'js': 'js run', 'static': 'js static', 'mermaid': 'mermaid', 'math': 'math'}


def run_info(info: str) -> tuple[str | None, dict[str, str], list[str]]:
    """코드 블록 머리글(python run id=… caption="…")을 (RUN_NAMES의 열쇠, 옵션, 잘못된 점)으로 읽는다. 해당하는 블록이 아니면 첫 값이 None이다."""
    m = re.fullmatch(r'(python\s+run|js\s+run|js\s+static|mermaid|math)(?:\s+(.*))?', info.strip(), re.I)
    if not m:
        return None, {}, []
    kind = ' '.join(m.group(1).lower().split())
    lang, opts, errors = next(k for k, v in RUN_NAMES.items() if v == kind), {}, []
    try:
        words = shlex.split(m.group(2) or '')
    except ValueError:
        return lang, {}, ['따옴표가 닫히지 않았습니다']
    for word in words:
        key, eq, value = word.partition('=')
        if not eq or key not in RUN_OPTIONS[lang]:
            errors.append(f'모르는 옵션 {word}')
        elif key in opts:
            errors.append(f'{key}를 두 번 적었습니다')
        elif not value or (key != 'caption' and not re.fullmatch(r'[\w-]+', value)):
            errors.append(f'{key}의 값이 잘못되었습니다: {value!r}')
        else:
            opts[key] = value
    return lang, opts, errors


META_MARK = '<!--rs-meta-->'
JS_RUN_START = '<script>window.rsJsRun && window.rsJsRun();</script>'


def run_box(kind: str, opts: dict, attrs: str, inner: str, caption: str | None, label: str | None = None) -> str:
    tag = 'figure' if caption else 'div'
    ident = f' id="{html.escape(opts["id"])}"' if 'id' in opts else ''
    note = f'<figcaption>{caption_label(label)}{html.escape(caption)}</figcaption>' if caption else ''
    # 표의 설명은 위에, 그림의 설명은 아래에 둔다.
    content = note + inner if opts.get('id', '').startswith('tbl-') else inner + note
    return f'<{tag} class="{kind}"{ident}{attrs}>{content}</{tag}>\n'


def js_box(code: str, opts: dict, env: dict, is_static: bool, line: int, label: str | None) -> str:
    """js run, js static 블록. 브라우저에서 실행한다(site.js의 rsJsRun).

    base는 이 문서가 있는 폴더의 주소로, csv() 같은 상대 경로의 기준이다. exports는 load()가 읽는 이름 → 주소다.
    대체 그림은 처음부터 보이게 두고 실행이 끝나면 숨긴다. 스크립트가 전혀 돌지 않아도 그림이 남는다.
    fallback이 없으면 자리 표시(rs-snap)를 넣어 두고, 사이트를 다 만든 뒤 fill_snaps가 Chrome으로 만든 그림으로 바꾼다."""
    static = env.get('static', {}).get(opts.get('fallback'))
    caption = opts.get('caption') or (static or {}).get('caption')
    attrs = f' data-base="{html.escape(env.get("base", "./"))}" data-code="{html.escape(code)}"'
    if env.get('exports'):
        attrs += f' data-exports="{html.escape(json.dumps(env["exports"], ensure_ascii=False))}"'
    inner = '<div class="run-out"></div>'
    if static and static['figs']:
        inner += f'<div class="run-fallback">{fig_html(static["figs"], caption)}</div>'
    elif 'snaps' in env and 'fallback' not in opts:
        n = len(env['snaps'])
        env['snaps'].append({'page': env['page'], 'md': env['md'], 'line': line, 'static': is_static, 'what': 'js static 블록' if is_static else 'js run 블록',
                             'opts': opts, 'label': label})
        attrs += f' data-snap="{n}"'
        if is_static:
            box = run_box('js-run', opts, attrs, inner, caption, label)
            return f'<!--rs-snap:{n}-->{box}<!--/rs-snap:{n}-->' + run_code(code, 'js')
        inner += f'<!--rs-snap:{n}--><!--/rs-snap:{n}-->'
    return run_box('js-run', opts, attrs, inner, caption, label) + run_code(code, 'js')


def fill_snaps(out: Path, repo: str, snaps: list[dict], warn, notice) -> None:
    """js run의 대기 그림과 js static의 결과를 Chrome으로 만들어, 이미 써 둔 페이지의 자리 표시와 바꾼다."""
    if not snaps:
        return
    pages: dict[str, list[int]] = {}
    for n, s in enumerate(snaps):
        pages.setdefault(s['page'], []).append(n)
    results = jssnap.take(out, pages, repo)
    for page, numbers in pages.items():
        dest = out / page / 'index.html'
        text = dest.read_text(encoding='utf-8')
        for n in numbers:
            s, r = snaps[n], results[n]
            where = f'{s["md"]}: {s["what"]}({s["line"]}행)'
            error = r.get('error')
            if r.get('note'):
                notice(f'{where}에서 오류가 났습니다: {r["note"]}')
            if error:
                if s['static']:
                    warn(f'{where}에서 오류: {error}')
                else:
                    notice(f'{where}의 대기 그림을 만들지 못했습니다: {error}')
                shown = f'<pre class="run-error">실행 오류: {html.escape(error)}</pre>' if s['static'] else ''
            else:
                shown = (f'<div class="js-snap run-light">{r["light"]}</div>'
                         f'<div class="js-snap run-dark">{r["dark"]}</div>')
                if s['static']:
                    # 표와 글은 검색되게 한다. 그림 안의 눈금 같은 글자는 뺀다.
                    s['words'] = strip_tags(re.sub(r'<(svg|style)\b.*?</\1>', ' ', r['light'], flags=re.S).replace('<', ' <'))
            if s['static']:
                shown = run_box('js-static', s['opts'], '', shown, s['opts'].get('caption'), s['label'])
            elif shown:
                shown = f'<div class="run-fallback run-auto">{shown}</div>'
            text = re.sub(f'<!--rs-snap:{n}-->.*?<!--/rs-snap:{n}-->', lambda _: shown, text, count=1, flags=re.S)
            text = text.replace(f' data-snap="{n}"', '', 1)
        if 'class="js-run"' not in text:
            text = text.replace(JS_RUN_START, '')
        dest.write_text(text, encoding='utf-8')


def fig_html(figs: list[tuple[str, str, int]], caption: str | None) -> str:
    out = []
    for light, dark, n in figs:
        alt = html.escape(caption or f'그림 {n}')
        out.append(f'<img class="run-fig run-light" data-run-img="_run/{light}" alt="{alt}">'
                   f'<img class="run-fig run-dark" data-run-img="_run/{dark}" alt="{alt}">')
    return ''.join(out)


def run_code(code: str, lang: str) -> str:
    return (f'<details class="run-code"><summary>코드 보기</summary><pre><code class="language-{lang}">'
            f'{html.escape(code)}</code></pre></details>\n')


def run_python(md: PurePosixPath, source: str, docs: Path, fig_dir: Path, warn) -> dict:
    """문서의 ```python run 블록을 light, dark 테마로 한 번씩 실행한다. 돌려주는 값은 렌더링할 때 쓰는 env의 항목이다.

    py: 블록 시작 줄 → 결과 HTML, static: 블록 id → 대체 그림, exports: export한 이름 → 주소"""
    blocks, ids, fallbacks = [], {}, []
    for t in MD.parse(source):
        lang, opts, errors = run_info(t.info) if t.type == 'fence' else (None, {}, [])
        if not lang:
            continue
        where = f'{md}: {RUN_NAMES[lang]} 블록({t.map[0] + 1}행)'
        for e in errors:
            warn(f'{where}: {e}')
        if 'id' in opts:
            ids.setdefault(opts['id'], lang)  # 겹치는 이름은 번호를 매길 때(_number) 잡는다
        if 'fallback' in opts:
            fallbacks.append((where, opts['fallback']))
        if lang == 'python':
            blocks.append(t)
    for where, name in fallbacks:
        if ids.get(name) != 'python':
            warn(f'{where}: fallback={name}인 python run 블록이 없습니다')
    if not blocks:
        return {}
    used = {name for _, name in fallbacks}
    fig_dir.mkdir(parents=True, exist_ok=True)
    passes = {}
    for theme in ('light', 'dark'):
        with tempfile.NamedTemporaryFile('w', suffix='.json', delete=False, encoding='utf-8') as f:
            json.dump({'blocks': [t.content for t in blocks], 'cwd': str((docs / md).parent), 'theme': theme,
                       'out': str(fig_dir), 'prefix': ''}, f, ensure_ascii=False)
        try:
            proc = subprocess.run([sys.executable, str(HERE / 'pyrun.py'), f.name], capture_output=True, text=True, timeout=600)
        except subprocess.TimeoutExpired:
            warn(f'{md}: python run 블록이 10분 안에 끝나지 않았습니다')
            return {}
        finally:
            Path(f.name).unlink(missing_ok=True)
        if proc.returncode != 0:
            warn(f'{md}: python run 실행기가 멈췄습니다: {proc.stderr.strip().splitlines()[-1:]}')
            return {}
        passes[theme] = json.loads(proc.stdout)
    light, dark = passes['light'], passes['dark']
    if light['error']:
        i = light['error']['block']
        last = light['error']['traceback'].strip().splitlines()[-1]
        warn(f'{md}: python run 블록({blocks[i].map[0] + 1}행)에서 오류: {last}')
    out, static = {}, {}
    for i, t in enumerate(blocks):
        opts = run_info(t.info)[1]
        # 대체 그림으로 쓰는 블록의 그림은 제자리 대신 js run 자리에 나온다. 글과 표는 제자리에 둔다.
        moved = opts.get('id') in used
        parts, figs = [], []
        items_l = light['results'][i] if i < len(light['results']) else []
        items_d = dark['results'][i] if i < len(dark['results']) else []
        for j, item in enumerate(items_l):
            if item['type'] == 'img':
                d = items_d[j] if j < len(items_d) and items_d[j]['type'] == 'img' else item
                fig = (item['file'], d['file'], item['n'])
                figs.append(fig)
                if not moved:
                    parts.append(fig_html([fig], opts.get('caption')))
            elif item['type'] == 'html':
                parts.append(item['html'])
            elif item['type'] == 'error':
                parts.append(f'<pre class="run-error">{html.escape(item["text"])}</pre>')
            else:
                parts.append(f'<pre class="run-text"><code>{html.escape(item["text"])}</code></pre>')
        if moved:
            static.setdefault(opts['id'], {'figs': figs, 'caption': opts.get('caption')})
            if not figs and not light['error']:
                warn(f'{md}: python run 블록({t.map[0] + 1}행): 대체 그림으로 쓰이지만 그림이 없습니다')
        out[t.map[0]] = ''.join(parts)
    # 내용이 바뀌면 주소도 바뀌게 해서, 배포 직후 브라우저가 예전 데이터를 쓰지 않게 한다.
    exports = {name: f'_run/{urllib.parse.quote(file)}?v={hashlib.sha256((fig_dir / file).read_bytes()).hexdigest()[:10]}'
               for name, file in light['exports'].items() if (fig_dir / file).exists()}
    return {'py': out, 'static': static, 'exports': exports}


# ---------------------------------------------------------------- 이전 판

def gone(url: str, changed: bool = False, tag: str = 'div', alt: str = '') -> str:
    """이전 판의 그림 자리. 옛 코드는 실행하지 않고 그림도 싣지 않는다."""
    name = f' 「{alt}」' if alt else ''
    return (f'<{tag} class="tm-gone">이 자리에 그림이 있었음{name} · <a href="{html.escape(url)}">이 판을 GitHub에서 보기</a>'
            + (' · <strong>그림 코드가 바뀜</strong>' if changed else '') + f'</{tag}>')


def gone_box(token: Token, run: str, opts: dict, env: dict, label: str | None) -> str:
    old = env['old']
    if run == 'python' and opts.get('id') in env['static']:
        return ''  # 대체 그림의 자리는 js run 쪽에 있다
    caption = opts.get('caption') or env['static'].get(opts.get('fallback'), {}).get('caption')
    changed = old['before'] is not None and token.content not in old['before']
    return run_box('tm-fig', opts, '', gone(old['url'], changed), caption, label)


def old_versions(md: PurePosixPath, docs: Path, cfg: dict, repo: str, md_set: set, files: set, dirs: set, seen: set[str], tables: dict) -> list[dict]:
    """문서의 판을 최신부터 렌더링한다. 판이 하나뿐이면 비어 있다. seen에는 본 커밋을 모은다."""
    versions = timemachine.history(docs, unicodedata.normalize('NFC', md.as_posix()))
    seen |= {v['sha'] for v in versions}
    hidden = tuple(str(c).lower() for c in cfg['time_machine']['hide_commits'])
    versions = versions[:1] + [v for v in versions[1:] if not (hidden and v['sha'].startswith(hidden))]
    if len(versions) < 2:
        return []
    before = None
    for v in reversed(versions):
        sha, path = v['sha'], PurePosixPath(v['path'])
        blob = lambda p, kind='blob': f'https://github.com/{repo}/{kind}/{sha}/{urllib.parse.quote(str(p))}'
        text = paper.front_matter(v['source'])[1]
        refs = {}
        for f in [cfg['bibliography']] if isinstance(cfg['bibliography'], str) else cfg['bibliography']:
            refs = bib.parse((timemachine.show(docs, sha, f) or b'').decode('utf-8-sig', 'replace'))[0] | refs
        runs = [(t, *run_info(t.info)[:2]) for t in MD.parse(text) if t.type == 'fence' and run_info(t.info)[0] in ('python', 'js', 'static')]
        used = {o['fallback'] for _, _, o in runs if 'fallback' in o}
        codes = [t.content for t, _, _ in runs]
        env = {'xref': {}, 'number_sections': cfg['number_sections'], 'number_captions': caption_kinds(cfg), 'warn': lambda w: None, 'bib': refs, 'md': path, 'docs': tables,
               'static': {o['id']: o for _, lang, o in runs if lang == 'python' and o.get('id') in used},
               'read': lambda rel: timemachine.show(docs, sha, rel.as_posix()), 'file_link': lambda rel: blob(rel, 'raw'),
               'old': {'url': blob(path), 'before': before}}
        tokens = MD.parse(text, env)
        resolve_links(tokens, env)
        body = add_heading_ids(MD.renderer.render(tokens, MD.options, env))[0]

        def image(m: re.Match) -> str:
            alt = re.search(r'\balt="([^"]*)"', m[0])
            return gone(blob(path), tag='span', alt=html.unescape(alt[1]).strip() if alt else '')
        body = re.sub(r'<img\b[^>]*>', image, body)
        v['html'] = rewrite_links(body, path, md_set, files, dirs, repo, lambda w: None, out_dir(md), blob)
        v['codes'] = before = codes
    return versions


def tag_urls(tags: str) -> dict[str, str]:
    """<link>, <script> 태그의 주소 → 무결성 해시."""
    return dict(re.findall(r'(?:href|src)="([^"]+)"\s+integrity="([^"]+)"', tags))


# ---------------------------------------------------------------- 문서 모으기

def visible(rel: PurePosixPath) -> bool:
    return not any(part in SKIP or part.startswith(('.', '_')) for part in rel.parts)


def collect(docs: Path) -> tuple[list[PurePosixPath], list[PurePosixPath]]:
    md, other = [], []
    for p in sorted(docs.rglob('*')):
        if not p.is_file():
            continue
        rel = PurePosixPath(p.relative_to(docs).as_posix())
        if visible(rel):
            (md if rel.suffix == '.md' else other).append(rel)
    return md, other


def last_commits(docs: Path) -> dict[str, tuple[str, str, str]]:
    """파일마다 마지막으로 바뀐 커밋: {경로: (커밋 해시, 날짜, 시각)}. git 기록이 없거나 일부만 받았으면 비어 있다."""
    def git(*args: str) -> str:
        return subprocess.run(['git', '-C', str(docs), '-c', 'core.quotepath=off', *args],
                              capture_output=True, text=True, encoding='utf-8', check=True).stdout

    try:
        # 일부만 받은 기록(shallow)에서는 모든 파일이 마지막 커밋에 바뀐 것처럼 나오므로 쓰지 않는다.
        if git('rev-parse', '--is-shallow-repository').strip() != 'false':
            return {}
        log = git('log', '--relative', '--name-only', '--format=%x01%H %cs %cI')
    except (OSError, subprocess.CalledProcessError):
        return {}
    out: dict[str, tuple[str, str, str]] = {}
    for commit in log.split('\x01')[1:]:
        head, *names = commit.splitlines()
        sha, date, time = head.split()
        for name in filter(None, names):
            out.setdefault(unicodedata.normalize('NFC', name), (sha, date, time))
    return out


def head_commit(docs: Path) -> tuple[str, str] | None:
    """지금 커밋의 (해시, 날짜)."""
    try:
        done = subprocess.run(['git', '-C', str(docs), 'log', '-1', '--format=%H %cs'], capture_output=True, text=True, check=True)
        sha, date = done.stdout.split()
        return sha, date
    except (OSError, ValueError, subprocess.CalledProcessError):
        return None


def load_bibliography(paths: str | list, docs: Path, warn) -> dict[str, dict]:
    refs: dict[str, dict] = {}
    for path in [paths] if isinstance(paths, str) else paths:
        f = docs / path
        if not f.is_file():
            warn(f'configure.yaml: bibliography 파일 {path}가 없습니다')
            continue
        entries, errors = bib.parse(f.read_text(encoding='utf-8-sig'))
        for e in errors + [f'다른 파일에도 있는 인용 키 {k}' for k in entries.keys() & refs.keys()]:
            warn(f'{path}: {e}')
        refs = entries | refs
    return refs


def data_files(md: PurePosixPath, source: str) -> set[str]:
    """js run, js static 코드에 글자로 적힌 상대 경로. 판을 보관할 때 데이터 파일을 함께 담는 데 쓴다."""
    code = [t.content for t in MD.parse(source) if t.type == 'fence' and run_info(t.info)[0] in ('js', 'static')]
    return {posixpath.normpath(posixpath.join(md.parent.as_posix(), p)) for c in code for _, p in re.findall(r'([\'"`])([^\'"`\n]+)\1', c)}


def linked_files(md: PurePosixPath, source: str, docs: Path, files: set[PurePosixPath]) -> set[str]:
    """문서가 링크한 그래프와 웹 페이지가 쓰는 저장소 안의 파일. 판을 보관할 때 함께 담는다."""
    links = [link_target(c.attrGet('href'), md) for t in MD.parse(source) if t.type == 'inline' for c in t.children if c.type == 'link_open']
    queue, seen = [p for p, _ in filter(None, links) if file_kind(p) in ('graph', 'page')], set()
    while queue:
        path = queue.pop()
        if path in seen or path not in files:
            continue
        seen.add(path)
        if path.suffix.lower() not in ('.html', '.htm', '.js', '.mjs', '.css', '.json'):
            continue
        text = (docs / path).read_bytes().decode('utf-8-sig', 'replace')
        if file_kind(path) == 'graph':
            try:
                found = urls_in(json.loads(text))
            except ValueError:
                continue
        else:
            found = [p for _, p in re.findall(r'([\'"`])([^\'"`\n]+)\1', text)] + re.findall(r'url\(\s*([^\'"\s)]+)', text)
        queue += [t[0] for u in found if (t := link_target(re.split(r'[?#]', html.unescape(u))[0], path))]
    return {p.as_posix() for p in seen}


def site_url(cfg: dict, repo: str) -> str:
    """사이트의 절대 주소. 끝에 /를 붙인다."""
    if cfg['url']:
        return cfg['url'].rstrip('/') + '/'
    owner, name = repo.split('/')
    host = f'{owner.lower()}.github.io'
    return f'https://{host}/' if name.lower() == host else f'https://{host}/{name}/'


def readable_url(url: str) -> str:
    """사람이 읽을 인용문에 쓰는 주소. 한글은 그대로 두고 공백, 괄호처럼 주소를 끊는 글자만 바꾼다."""
    return ''.join(c if ord(c) > 127 else urllib.parse.quote(c, safe=":/?=-._~") for c in url)


def description(source: str, env: dict, limit: int = 150) -> str:
    """문서 앞부분의 문단과 목록 글. 제목, 표, 코드, 각주는 뺀다."""
    text, skip = '', 0
    tokens = MD.parse(source, env)
    for prev, t in zip(tokens, tokens[1:]):
        if t.type in ('table_open', 'footnote_block_open'):
            skip += 1
        elif t.type in ('table_close', 'footnote_block_close'):
            skip -= 1
        elif t.type == 'inline' and prev.type == 'paragraph_open' and not skip:
            part = strip_tags(strip_footnote_marks(MD.renderer.renderInline(t.children, MD.options, env)))
            text = f'{text} {" ".join(part.split())}'.strip()
            if len(text) > limit:
                return text[:limit].rstrip() + '…'
    return text


def link_preview(title: str, site_name: str, desc: str, url: str) -> str:
    """메신저와 SNS에 주소를 붙였을 때 나오는 제목과 설명."""
    tags = [('property', 'og:type', 'article'), ('property', 'og:locale', 'ko_KR'), ('property', 'og:site_name', site_name),
            ('property', 'og:title', title), ('property', 'og:url', url), ('name', 'twitter:card', 'summary')]
    if desc:
        tags += [('name', 'description', desc), ('property', 'og:description', desc)]
    return '\n'.join(f'<meta {kind}="{key}" content="{html.escape(value)}">' for kind, key, value in tags)


def page_url(md: PurePosixPath, base: str) -> str:
    page = out_dir(md).as_posix()
    return base + ('' if page == '.' else page + '/')


def tex_escape(s: str) -> str:
    special = {'\\': r'\textbackslash{}', '~': r'\textasciitilde{}', '^': r'\textasciicircum{}'}
    return ''.join(special.get(c, '\\' + c if c in '&%$#_{}' else c) for c in s)


def citation(md: PurePosixPath, title: str, site_name: str, authors: list[str], base: str, repo: str,
             commit: tuple[str, str, str] | None, doi: str = '', version: str = '') -> tuple[str, str]:
    """(인용문, BibTeX). 문서는 계속 바뀌므로 지금 판을 가리키는 주소도 넣는다. 보관한 판(version)이 없으면 GitHub의 원문이다."""
    url = page_url(md, base)
    version = version or (f'https://github.com/{repo}/blob/{commit[0]}/{md.as_posix()}' if commit else '')
    parts = [', '.join(a.strip('{}') for a in authors)] if authors else []
    parts.append(f'「{title}」')
    if site_name != title:
        parts.append(f'『{site_name}』')
    if commit:
        parts.append(f'{commit[1]} 수정')
    text = '. '.join(parts) + (f'. https://doi.org/{doi}' if doi else '') + f'. {readable_url(url)}' + (f' (인용한 판: {readable_url(version)})' if version else '')

    # LaTeX에서 한글 주소가 깨지지 않게 BibTeX에는 %로 바꾼 주소를 넣는다.
    quoted = lambda u: urllib.parse.quote(u, safe=':/?=')
    fields = [('author', '{' + ' and '.join(authors) + '}')] if authors else []
    fields.append(('title', '{{' + tex_escape(title) + '}}'))
    if site_name != title:
        fields.append(('howpublished', '{' + tex_escape(site_name) + '}'))
    if commit:
        year, month, _ = commit[1].split('-')
        fields += [('year', '{' + year + '}'), ('month', 'jan feb mar apr may jun jul aug sep oct nov dec'.split()[int(month) - 1])]
    if doi:
        fields.append(('doi', '{' + doi + '}'))
    fields.append(('url', '{' + quoted(url) + '}'))
    if version:
        fields.append(('note', r'{Version: \url{' + quoted(version) + '}}'))
    # 같은 저장소의 문서끼리 겹치지 않게 경로로 만든 값을 붙인다.
    key = '-'.join([repo.split('/')[1]] + ([commit[1][:4]] if commit else []) + [hashlib.sha256(md.as_posix().encode()).hexdigest()[:6]])
    return text, '@misc{' + key + ',\n' + ',\n'.join(f'  {k} = {v}' for k, v in fields) + '\n}'


def page_meta(md: PurePosixPath, repo: str, commit: tuple[str, str, str] | None, cite: tuple[str, str], info: dict,
              history: str = '', version: tuple[str, str] = ('', '')) -> str:
    """제목 아래에 놓는 저자, 최종 수정일, 변경 이력, 원문 링크, 인용 정보, 인쇄 버튼. version은 지금 판의 (이름, 주소)다."""
    link = lambda kind, text: (f'<a href="{html.escape(f"https://github.com/{repo}/{kind}/main/{urllib.parse.quote(md.as_posix())}")}" '
                               f'target="_blank" rel="noopener">{text}</a>')
    items = [link('blob', '원문 보기')]
    if commit:
        date = commit[1]
        items = [f'<span>최종 수정 <time datetime="{date}">{date}</time></span>', link('commits', '변경 이력')] + items
    if history:
        items.insert(2 if commit else 0, f'<button type="button" aria-haspopup="dialog" data-tm="{history}">타임머신</button>')
    items += paper.items(info)
    items.append('<button type="button" aria-haspopup="dialog" data-cite>인용</button>')
    items.append('<button type="button" data-print>인쇄·PDF</button>')
    copy = '<button type="button" data-copy>복사</button>'
    close = ('<button class="icon-btn" type="button" aria-label="닫기" data-close><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M6 6l12 12M18 6L6 18"/></svg></button>')
    return (paper.byline(info) + f'<div class="page-meta" data-version="{html.escape(version[0])}" data-version-url="{html.escape(version[1])}">{"".join(items)}</div>\n'
            f'<dialog class="fb cite" id="cite" aria-labelledby="cite-title"><div class="fb-head"><strong id="cite-title">이 문서 인용하기</strong>{close}</div>'
            f'<div><strong>인용문</strong>{copy.replace(" data-copy", " data-copy autofocus")}<p>{html.escape(cite[0])}</p></div>'
            f'<div><strong>BibTeX</strong>{copy}<pre>{html.escape(cite[1])}</pre></div></dialog>\n')


def out_dir(md: PurePosixPath) -> PurePosixPath:
    if HOME is not None:
        if md == HOME:
            return PurePosixPath('.')
        if md == PurePosixPath('README.md'):
            return PurePosixPath('readme')
    return md.parent if md.name == 'README.md' else md.parent / md.stem


def load_config(docs: Path, warn) -> dict:
    """configure.yaml을 읽어 기본값과 합친다. 모르는 키는 경고만 한다."""
    path = docs / 'configure.yaml'
    raw = yaml.safe_load(path.read_text(encoding='utf-8')) if path.exists() else {}
    raw = raw or {}
    if isinstance(raw.get('time_machine'), bool):
        raw['time_machine'] = {'enabled': raw['time_machine']}
    kinds, given = CONFIG_KEYS['number_captions'], raw.get('number_captions')
    if isinstance(given, bool):
        raw['number_captions'] = dict.fromkeys(kinds, given)
    elif given is not None and not (isinstance(given, dict) and all(isinstance(v, bool) for v in given.values())):
        warn(f'configure.yaml: number_captions에는 true나 false, 또는 {", ".join(kinds)}별로 true나 false를 적습니다')
        del raw['number_captions']

    def merge(defaults: dict, given: dict, where: str) -> dict:
        out = {}
        for k, v in given.items():
            if k not in defaults:
                warn(f'configure.yaml: 알 수 없는 설정 {where}{k}')
        for k, d in defaults.items():
            v = given.get(k, d) if isinstance(given, dict) else d
            out[k] = merge(d, v or {}, f'{where}{k}.') if isinstance(d, dict) and k != 'folders' else (d if v is None else v)
        return out

    return merge(CONFIG_KEYS, raw, '')


def caption_kinds(cfg: dict) -> dict[str, bool]:
    given = cfg['number_captions']
    return {'표': given['table'], '그래프': given['graph'], '그림': given['figure']}


def theme_style(theme: dict) -> str:
    rules, dark = [], []
    if theme['accent']:
        rules += [f'--accent: {theme["accent"]}', f'--accent-soft: color-mix(in srgb, {theme["accent"]} 14%, #ffffff)']
    accent_dark = theme['accent_dark'] or theme['accent']
    if accent_dark:
        dark += [f'--accent: {accent_dark}', f'--accent-soft: color-mix(in srgb, {accent_dark} 22%, #0f1117)']
    if FONTS.get(theme['font']):
        rules.append(f'--font-body: {FONTS[theme["font"]]}')
    if theme['content_width']:
        rules.append(f'--content-width: {theme["content_width"]}')
    css = ''
    if rules:
        css += ':root { ' + '; '.join(rules) + '; }\n'
    if dark:
        d = '; '.join(dark) + ';'
        css += f':root[data-theme="dark"] {{ {d} }}\n@media (prefers-color-scheme: dark) {{ :root:not([data-theme="light"]) {{ {d} }} }}\n'
    return f'<style>\n{css}</style>' if css else ''


def h1(text: str) -> str | None:
    for line in text.splitlines():
        if line.startswith('# '):
            return re.sub(r'\[\^[^\]\s]+\]', '', line[2:]).strip()
    return None


def rel_url(dest: PurePosixPath, page: PurePosixPath) -> str:
    """page 폴더에서 dest 폴더로 가는 상대 주소(끝에 /)."""
    r = posixpath.relpath(dest.as_posix(), page.as_posix())
    return './' if r == '.' else r + '/'


# ---------------------------------------------------------------- 본문 다듬기

def strip_footnote_marks(s: str) -> str:
    """각주 번호와 되돌아가는 링크를 뺀다(목차, 제목 앵커, 검색에 섞이지 않게)."""
    return re.sub(r'<sup class="footnote-ref">.*?</sup>| <a [^>]*class="footnote-backref".*?</a>', '', s)


def strip_tags(s: str) -> str:
    return html.unescape(re.sub(r'<[^>]+>', '', s))


def github_slug(text: str) -> str:
    """GitHub의 제목 앵커 규칙: 소문자로, 글자·숫자·밑줄·하이픈·공백만 남기고, 공백을 하이픈으로."""
    s = text.strip().lower()
    s = re.sub(r'[^\w\- ]', '', s)
    return s.replace(' ', '-')


def add_heading_ids(body: str) -> tuple[str, list[tuple[int, str, str]]]:
    seen: dict[str, int] = {}
    toc: list[tuple[int, str, str]] = []

    def repl(m: re.Match) -> str:
        level, inner = int(m.group(1)), m.group(3)
        given = dict(re.findall(r'data-(id|n)="([^"]*)"', m.group(2)))  # {#이름}과 절 번호(_number가 넣는다)
        text = strip_tags(strip_footnote_marks(inner)).strip()
        if 'id' in given:
            slug = given['id']
        else:
            base = github_slug(text)
            n = seen.get(base, 0)
            seen[base] = n + 1
            slug = base if n == 0 else f'{base}-{n}'
        if 'n' in given:
            text = f'{given["n"]} {text}'
            inner = f'<span class="sec-n">{given["n"]}</span> {inner}'
        if level in (2, 3):
            toc.append((level, slug, text))
        sid = html.escape(slug)
        return f'<h{level} id="{sid}">{inner}<a class="anchor" href="#{sid}" aria-hidden="true">#</a></h{level}>'

    return re.sub(r'<h([1-6])((?: data-(?:id|n)="[^"]*")*)>(.*?)</h\1>', repl, body, flags=re.S), toc


def rewrite_links(body: str, src: PurePosixPath, md_set: set, files: set, dirs: set, repo: str, warn,
                  page: PurePosixPath | None = None, missing=None) -> str:
    """상대 링크를 사이트 주소로 바꾼다. missing(경로)이 있으면 찾을 수 없는 링크를 그 주소로 잇고 경고하지 않는다."""
    page = page or out_dir(src)

    def target(path: str, frag: str) -> str | None:
        rel = PurePosixPath(posixpath.normpath(posixpath.join(src.parent.as_posix(), urllib.parse.unquote(path))))
        if rel in md_set:
            return rel_url(out_dir(rel), page) + frag
        if rel in dirs and rel / 'README.md' in md_set:
            return rel_url(rel, page) + frag
        if rel in files:
            return posixpath.relpath(rel.as_posix(), page.as_posix()) + frag
        if rel in dirs:
            return f'https://github.com/{repo}/tree/main/{urllib.parse.quote(rel.as_posix())}' + frag
        return None

    def repl(m: re.Match) -> str:
        attr, url = m.group(1), html.unescape(m.group(2))
        if not url or re.match(r'^([a-z][a-z0-9+.-]*:|#|/)', url, re.I):
            return m.group(0)
        path, _, frag = url.partition('#')
        new = target(path, '#' + frag if frag else '')
        if new is None and missing:
            rel = posixpath.normpath(posixpath.join(src.parent.as_posix(), urllib.parse.unquote(path)))
            new = missing(rel) if not rel.startswith('..') else '#'
        if new is None:
            warn(f'{src}: 찾을 수 없는 링크 {url}')
            return m.group(0)
        return f'{attr}="{html.escape(new)}"'

    body = re.sub(r'(href|src)="([^"]*)"', repl, body)
    # 바깥 링크는 새 탭으로
    return re.sub(r'<a href="(https?://[^"]*)"', r'<a href="\1" target="_blank" rel="noopener"', body)


# ---------------------------------------------------------------- 목차

def nav_tree(md_set: set, titles: dict, nav: dict) -> list:
    """[(제목, md 경로 또는 None, 하위 항목)]"""
    hidden = {PurePosixPath(h) for h in nav['hide']}
    folders = {**FOLDER_NAMES, **nav['folders']}
    order = list(nav['order'])
    shown = {p for p in md_set if p not in hidden}

    def walk(d: PurePosixPath, top: bool) -> list:
        depth = 0 if str(d) == '.' else len(d.parts)
        inside = [p for p in shown if depth == 0 or p.parts[:depth] == d.parts]
        items = []
        readme = PurePosixPath('README.md')
        if top and HOME in shown:
            items.append((titles[HOME], HOME, []))
        if top and readme in shown:
            items.append(('소개', readme, []))
        # 확장자를 뺀 이름으로 정렬해 본문(x.md)이 보조 문서(x-연구-자료.md)보다 앞에 온다.
        for p in sorted((p for p in inside if len(p.parts) == depth + 1 and p.name != 'README.md' and p != HOME), key=lambda p: p.with_suffix('').as_posix()):
            items.append((titles[p], p, []))
        sections = []
        for name in sorted({p.parts[depth] for p in inside if len(p.parts) > depth + 1}):
            sub = PurePosixPath(*d.parts, name) if depth else PurePosixPath(name)
            children = walk(sub, False)
            sub_readme = sub / 'README.md'
            if sub_readme in shown:
                sections.append((name, titles[sub_readme], sub_readme, children))
            elif children:
                sections.append((name, folders.get(name, name), None, children))
        # 절은 configure.yaml의 nav.order 순서, 나머지는 보이는 이름 순서(예: 1차 사료, 연구 문헌)로 둔다.
        rank = lambda x: (order.index(x[0]) if x[0] in order else len(order), x[1])
        items.extend((t, md, ch) for _, t, md, ch in sorted(sections, key=rank))
        return items

    return walk(PurePosixPath('.'), True)


def nav_html(tree: list, current: PurePosixPath) -> str:
    page = out_dir(current)

    def contains(items) -> bool:
        return any(p == current or contains(ch) for _, p, ch in items)

    def walk(items) -> str:
        out = []
        for title, md, children in items:
            t = html.escape(title)
            cur = ' aria-current="page"' if md == current else ''
            link = f'<a href="{rel_url(out_dir(md), page)}"{cur}>{t}</a>' if md else f'<span>{t}</span>'
            if children:
                opened = ' open' if md == current or contains(children) else ''
                out.append(f'<li class="section"><details{opened}><summary>{link}</summary><ul>{walk(children)}</ul></details></li>')
            else:
                out.append(f'<li>{link}</li>')
        return ''.join(out)

    return f'<ul>{walk(tree)}</ul>'


def toc_html(toc: list) -> str:
    if not toc:
        return ''
    items = ''.join(f'<li class="l{lvl}"><a href="#{html.escape(s)}">{html.escape(t)}</a></li>' for lvl, s, t in toc)
    return f'<p class="toc-title">이 문서의 목차</p><ul>{items}</ul>'


# ---------------------------------------------------------------- 역링크

BACKLINKS_MARK = '<!--rs-backlinks-->'  # 템플릿에서 본문 바로 뒤


def mentions(body: str, page: str, md_of: dict[str, PurePosixPath]) -> tuple[dict, dict]:
    """완성된 본문에서 ({가리킨 문서: 절 목록}, {인용한 문헌의 키: 절 목록}). 절은 (앵커, 제목)이고 첫 제목 앞이면 ('', '')이다."""
    docs, cites, here = {}, {}, ('', '')
    for m in re.finditer(r'<h([1-6]) id="([^"]*)">(.*?)</h\1>|<li id="(fn(\d+))"|<a\b[^>]*?\bhref="([^"]*)"', body, re.S):
        if m[1]:
            name = strip_tags(strip_footnote_marks(re.sub(r'<a class="anchor".*?</a>', '', m[3]))).strip()
            here = (html.unescape(m[2]), name) if m[1] != '1' else ('', '')
            # 제목 안에 건 링크도 센다.
            urls = re.findall(r'href="([^"]*)"', m[3])
        elif m[4]:
            here, urls = (m[4], f'각주 {m[5]}'), []
        else:
            urls = [m[6]]
        for url in map(html.unescape, urls):
            if url.startswith('#ref-'):
                found, key = cites, url[5:]
            elif not url or re.match(r'[a-z][a-z0-9+.-]*:|#|/', url, re.I):
                continue
            else:
                path = urllib.parse.unquote(re.split(r'[?#]', url)[0])
                found, key = docs, md_of.get(posixpath.normpath(posixpath.join(page, path))) if path.endswith('/') else None
            if key and here not in found.setdefault(key, []):
                found[key].append(here)
    return docs, cites


def backlinks_html(found: list[tuple[str, str, list]]) -> str:
    """이 문서를 언급한 문서 목록. found는 [(주소, 제목, 절 목록)]."""
    if not found:
        return ''
    rows = ''
    for url, title, places in found:
        named = [p for p in places if p[0]]
        links = ', '.join(f'<a href="{html.escape(url)}#{html.escape(urllib.parse.quote(slug))}">{html.escape(name)}</a>' for slug, name in named[:3])
        more = f' 외 {len(named) - 3}곳' if len(named) > 3 else ''
        rows += f'<li><a href="{html.escape(url)}">{html.escape(title)}</a>{f"<span> › {links}{more}</span>" if links else ""}</li>\n'
    return f'<section class="backlinks" aria-labelledby="backlinks-title">\n<h2 id="backlinks-title">이 문서를 언급한 문서</h2>\n<ul>\n{rows}</ul>\n</section>'


def cited_by_html(found: list[tuple[str, str, list]]) -> str:
    links = ', '.join(f'<a href="{html.escape(url)}{"#" + html.escape(urllib.parse.quote(places[0][0])) if places[0][0] else ""}">{html.escape(title)}</a>'
                      for url, title, places in found)
    return f'<span class="cited-by">이 문헌을 인용한 다른 문서: {links}</span>'


# ---------------------------------------------------------------- 검색

def search_entry(url: str, title: str, body: str, snaps: list[dict]) -> dict:
    """검색 색인의 한 문서. u 주소, t 제목, x 본문, s 절 목록([앵커, 절 제목, x에서 시작하는 곳]).

    보관한 지난 판(v/)의 site.js도 이 색인을 읽으므로 u, t, x의 뜻은 바꾸지 않는다.
    시작하는 곳은 JavaScript의 문자열 길이(UTF-16)로 센다. 확장 한자는 두 칸이다."""
    def clean(s: str) -> str:
        s = strip_footnote_marks(s).replace('aria-hidden="true">#</a>', '></a>')
        return re.sub(r'\s+', ' ', strip_tags(s)).strip()

    body = re.sub(r'<table class="csv-data">.*?</table>', '', body, flags=re.S)
    # js static의 결과를 그 블록이 있는 절에 넣는다.
    body = re.sub(r'<!--rs-snap:(\d+)-->', lambda m: html.escape(snaps[int(m[1])].get('words', '')) + ' ', body)
    marks = [(m.start(), html.unescape(m[2]), clean(m[3]))
             for m in re.finditer(r'<h([1-6]) id="([^"]*)">(.*?)</h\1>', body, re.S) if m.start()]
    notes = re.search(r'<section class="footnotes".*?<li id="([^"]*)"', body, re.S)
    if notes:
        marks.append((notes.start(), html.unescape(notes[1]), '각주'))
    marks.sort()
    text, sections = '', []
    for (start, slug, name), end in zip([(0, '', '')] + marks, [m[0] for m in marks] + [len(body)]):
        part = clean(body[start:end])
        text += ' ' if text and part else ''
        sections.append([slug, name, len(text.encode('utf-16-le')) // 2])
        text += part
    return {'u': url, 't': title, 'x': text, 's': sections}


# ---------------------------------------------------------------- 빌드

# 모든 페이지의 푸터에 붙는다. configure.yaml의 footer가 있으면 그 옆에 놓인다.
POWERED_BY = ('<p class="powered-by">Powered by <a href="https://github.com/Easy-H/research-site-kit" '
              'target="_blank" rel="noopener">research-site-kit</a></p>')


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument('--docs', required=True, type=Path)
    ap.add_argument('--repo', required=True, help='owner/name')
    ap.add_argument('--endpoint', default='', help='제안 접수처 주소. 비우면 제안하기 버튼을 넣지 않는다')
    ap.add_argument('--out', default='_build/site', type=Path)
    ap.add_argument('--archive', type=Path, help='지난 판을 모아 둔 폴더. 적으면 바뀐 문서의 판을 더하고 사이트의 v/에 넣는다')
    a = ap.parse_args()

    global HOME
    docs, out = a.docs.resolve(), a.out.resolve()
    name = a.repo.split('/')[1]
    warnings: list[str] = []  # 하나라도 있으면 빌드가 실패한다
    notices: list[str] = []   # 알리기만 한다
    snaps: list[dict] = []
    cfg = load_config(docs, warnings.append)

    md_list, other = collect(docs)
    md_set, files = set(md_list), set(other)
    dirs = {p for f in md_list + other for p in f.parents} - {PurePosixPath('.')}
    front = {p: paper.front_matter((docs / p).read_text(encoding='utf-8')) for p in md_list}
    sources = {p: text for p, (_, text) in front.items()}
    titles = {p: h1(sources[p]) or p.stem for p in md_list}
    if cfg['home']:
        HOME = PurePosixPath(cfg['home'])
        if HOME not in md_set:
            warnings.append(f'configure.yaml: home 문서 {HOME}가 없습니다')
            HOME = None
    for h in cfg['nav']['hide']:
        if PurePosixPath(h) not in md_set:
            warnings.append(f'configure.yaml: nav.hide의 {h}가 없습니다')
    tm = cfg['time_machine']
    for h in tm['hide']:
        if PurePosixPath(h) not in md_set:
            warnings.append(f'configure.yaml: time_machine.hide의 {h}가 없습니다')
    for c in tm['hide_commits']:
        if not isinstance(c, str) or not re.fullmatch(r'[0-9a-fA-F]{7,40}', c):
            warnings.append(f'configure.yaml: time_machine.hide_commits에는 커밋 해시를 7자 이상, 따옴표로 감싸 적습니다: {c}')
    site_name = cfg['title'] or titles.get(PurePosixPath('README.md'), name)
    tree = nav_tree(md_set, titles, cfg['nav'])
    theme = cfg['theme']
    footer = (f'<div>{MD.render(cfg["footer"])}</div>' if cfg['footer'] else '') + POWERED_BY
    # 배포마다 바뀌는 자산 주소(브라우저가 예전 CSS·JS를 쓰지 않게)
    digest = hashlib.sha256()
    for f in sorted((HERE / 'assets').rglob('*')):
        if f.is_file():
            digest.update(f.read_bytes())
    digest.update(json.dumps(cfg, ensure_ascii=False, sort_keys=True).encode())
    ver = digest.hexdigest()[:10]
    template_text = (HERE / 'template.html').read_text(encoding='utf-8')
    if not a.endpoint:
        # 접수처가 없으면 제안하기 버튼과 모달을 넣지 않는다.
        template_text = re.sub(r'[ \t]*<!-- feedback:start -->.*?<!-- feedback:end -->\n?', '', template_text, flags=re.S)
    template = Template(template_text)

    if out.exists():
        shutil.rmtree(out)
    out.mkdir(parents=True)
    shutil.copytree(HERE / 'assets', out / 'assets')
    for f in other:
        (out / f).parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(docs / f, out / f)

    commits = last_commits(docs)
    base_url = site_url(cfg, a.repo)
    refs = load_bibliography(cfg['bibliography'], docs, warnings.append)
    vault = None
    if a.archive:
        head = head_commit(docs)
        if any(p.parts[0] == 'v' for p in md_list + other):
            warnings.append('지난 판을 보관하려면 맨 위에 v 폴더가 없어야 합니다(보관한 판의 주소로 씁니다)')
        elif not head:
            warnings.append('지난 판을 보관하려면 git 저장소여야 합니다')
        else:
            vault = archive.Archive(a.archive.resolve(), out, head, base_url, {f.as_posix() for f in other})
    # 목차에서 뺀 문서는 사이트맵과 피드에도 넣지 않는다. 문서 저장소에 같은 이름의 파일이 있으면 그것을 그대로 둔다.
    listed = [md for md in md_list if md.as_posix() not in cfg['nav']['hide']]
    has_feed = cfg['feed'] and any(unicodedata.normalize('NFC', md.as_posix()) in commits for md in listed)
    search, pages = [], []
    # 다른 문서의 번호를 참조할 수 있게, 모든 문서를 읽어 번호를 매긴 다음 본문을 만든다.
    plain_titles = {md: strip_tags(MD.renderInline(titles[md])).strip() for md in md_list}
    envs, parsed, bodies, tocs, tables = {}, {}, {}, {}, {}
    for md in md_list:
        page = out_dir(md)
        base = posixpath.relpath(md.parent.as_posix(), page.as_posix())
        env = {'xref': {}, 'docs': tables, 'number_sections': cfg['number_sections'], 'number_captions': caption_kinds(cfg), 'warn': warnings.append, 'notice': notices.append,
               'bib': refs, 'read': lambda rel: (docs / rel).read_bytes() if rel in files else None,
               'base': './' if base == '.' else base + '/', 'page': page.as_posix(), 'md': md, 'snaps': snaps,
               **run_python(md, sources[md], docs, out / page / '_run', warnings.append)}
        for mark in missing_footnotes(sources[md]):
            warnings.append(f'{md}: 내용이 없는 각주 {mark}')
        envs[md], parsed[md] = env, MD.parse(sources[md], env)
        tables[md] = {'title': plain_titles[md], 'xref': env['xref']}
    for md in md_list:
        env = envs[md]
        resolve_links(parsed[md], env)
        body, toc = add_heading_ids(MD.renderer.render(parsed[md], MD.options, env))
        for slug in set(re.findall(r'<h[1-6] id="([^"]+)"', body)) & {k for k, v in env['xref'].items()}:
            if body.count(f' id="{slug}"') > 1:
                warnings.append(f'{md}: 이름 {slug}: 절 제목의 주소와 겹칩니다')
        body = rewrite_links(body, md, md_set, files, dirs, a.repo, warnings.append)
        bodies[md], tocs[md] = body.replace('data-run-img="', 'src="'), toc
    for md in md_list:
        for target, place, where in envs[md].get('places', []):
            if f' id="{html.escape(place)}"' not in bodies[target]:
                notices.append(f'{where}{target}에 {place}이라는 자리가 없습니다')
    for md in md_list:
        page, env, body, toc, plain_title = out_dir(md), envs[md], bodies[md], tocs[md], plain_titles[md]
        has_math = 'class="math ' in body
        # 제목 바로 아래에 둔다. 제목으로 시작하지 않는 문서면 맨 위에 둔다.
        commit = commits.get(unicodedata.normalize('NFC', md.as_posix()))
        info = paper.read(cfg, front[md][0], md.as_posix() if front[md][0] else 'configure.yaml', warnings.append)
        full_url = urllib.parse.quote(page_url(md, base_url), safe=':/')
        summary = description(sources[md], {k: env.get(k, {}) for k in ('number_sections', 'static', 'bib', 'md')} | {'xref': {}})
        pages.append({'url': full_url, 'summary': summary, 'authors': [x['name'].strip('{}') for x in info['authors']], 'md': md, 'page': page.as_posix(), 'title': plain_title, 'commit': commit, 'info': info,
                      'extra': data_files(md, sources[md]) | linked_files(md, sources[md], docs, files)})
        cut = body.index('</h1>') + len('</h1>\n') if body.startswith('<h1') else 0
        root = '../' * (0 if str(page) == '.' else len(page.parts)) or './'
        feed_link = f'<p class="feed-link"><a href="{root}feed.xml">Atom 피드</a></p>' if has_feed else ''
        dest = out / page / 'index.html'
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_text(template.substitute(
            title=html.escape(titles[md]),
            site_name=html.escape(site_name),
            link_preview=link_preview(plain_title, site_name, summary, full_url) + paper.head(info, plain_title, full_url, commit[1] if commit else None)
            + (f'\n<link rel="alternate" type="application/atom+xml" title="{html.escape(site_name)}" href="{root}feed.xml">' if has_feed else ''),
            root=root,
            nav=nav_html(tree, md),
            toc=toc_html(toc),
            content=body[:cut] + META_MARK + body[cut:],
            repo=html.escape(a.repo),
            endpoint=html.escape(a.endpoint.rstrip('/')),
            doc_path=html.escape(md.as_posix()),
            repo_url=html.escape(f'https://github.com/{a.repo}'),
            ver=ver,
            theme_style=theme_style(theme),
            default_theme=theme['default'] if theme['default'] in ('light', 'dark') else '',
            html_class='' if theme['animation'] else ' no-motion',
            footer=f'<footer class="site-footer">{footer}{feed_link}</footer>',
            math_css=MATH_CSS if has_math else '',
            math_js=(MATH_JS if has_math else '') + (MERMAID_JS if '<pre class="mermaid">' in body else '')
            + (JS_RUN_START if 'class="js-run"' in body else ''),
        ), encoding='utf-8')
        search.append(('' if str(page) == '.' else page.as_posix() + '/', titles[md], body))

    fill_snaps(out, a.repo, snaps, warnings.append, notices.append)
    if not any(archive.MAP_MARK in body for body in bodies.values()):
        for name in ('map.js', 'land.json'):  # 지도가 없는 사이트에는 넣지 않는다
            (out / 'assets' / name).unlink()
    # 인용 정보에는 이 본문의 판이 들어가므로, 본문이 완성된 뒤에 넣는다.
    seen: set[str] = set()
    # 이 문서를 언급한 문서와, 같은 문헌을 인용한 문서. 목차에서 뺀 문서가 언급한 것은 세지 않는다.
    linked: dict[PurePosixPath, list] = {}
    cited: dict[str, list] = {}
    if cfg['backlinks']:
        md_of = {out_dir(md).as_posix(): md for md in md_list}
        for md in md_list:
            if md.as_posix() in cfg['nav']['hide']:
                continue
            to_docs, to_refs = mentions(bodies[md], out_dir(md).as_posix(), md_of)
            for target, places in to_docs.items():
                linked.setdefault(target, []).append((md, places))
            for key, places in to_refs.items():
                cited.setdefault(key, []).append((md, places))
    libs = {'math': tag_urls(MATH_CSS + MATH_JS), 'mermaid': tag_urls(MERMAID_JS)}
    for p in pages:
        dest = out / p['page'] / 'index.html'
        history = ''
        # 기록이 일부만 있으면(commits가 비면) 만들지 않는다.
        if tm['enabled'] and commits and p['md'].as_posix() not in tm['hide']:
            versions = old_versions(p['md'], docs, cfg, a.repo, md_set, files, dirs, seen, tables)
            if versions:
                history = timemachine.write(out / p['page'] / '_history', versions, libs)
            # 판이 하나뿐이어도 나중에 바뀌면 이 주소로 지금 판이 열린다.
            p['v'] = versions[0]['sha'] if versions else p['commit'][0] if p['commit'] else ''
        text = dest.read_text(encoding='utf-8')
        version, new = '', False
        if vault:
            article = text[text.index('<article'):text.rindex('</article>')]
            version, new = vault.version(p['page'], article, p['extra'])
        names = [x['name'] for x in p['info']['authors']]
        pinned = vault.url(p['page'], version) if vault else f'{page_url(p["md"], base_url)}?v={p["v"][:10]}' if p.get('v') else ''
        cite = citation(p['md'], p['title'], site_name, names, base_url, a.repo, p['commit'], p['info']['doi'], pinned)
        # 문장을 골라 보낸 제안에 남길 판. 판의 주소가 없으면 GitHub의 그 커밋으로 잇는다.
        sha = p.get('v') or (p['commit'][0] if p['commit'] else '')
        seen_as = (sha[:7], urllib.parse.quote(pinned or f'https://github.com/{a.repo}/blob/{sha}/{p["md"].as_posix()}', safe=':/?=%')) if sha else ('', '')
        text = text.replace(META_MARK, page_meta(p['md'], a.repo, p['commit'], cite, p['info'], history, seen_as), 1)
        if new:
            vault.save(p['page'], version, text.replace(BACKLINKS_MARK, ''), p['extra'])
        # 다른 문서가 바뀌었다고 이 문서의 새 판이 생기지 않게, 판을 정하고 보관한 뒤에 넣는다.
        others = lambda found: [(rel_url(out_dir(md), PurePosixPath(p['page'])), plain_titles[md], places) for md, places in found if md != p['md']]
        text = text.replace(BACKLINKS_MARK, backlinks_html(others(linked.get(p['md'], []))), 1)
        text = re.sub(r'(<li id="ref-([^"]+)">.*?)(</li>)', lambda m: m[1] + (cited_by_html(o) if (o := others(cited.get(html.unescape(m[2]), []))) else '') + m[3], text)
        dest.write_text(text, encoding='utf-8')
    for c in tm['hide_commits'] if tm['enabled'] and commits else []:
        if isinstance(c, str) and not any(s.startswith(c.lower()) for s in seen):
            warnings.append(f'configure.yaml: time_machine.hide_commits의 {c}는 문서의 판이 아닙니다')
    if vault and (size := vault.publish()) > 700_000_000:
        notices.append(f'보관한 판이 {size // 1_000_000}MB입니다. GitHub Pages 사이트는 1GB까지입니다')
    (out / 'assets' / 'search.json').write_text(json.dumps([search_entry(*s, snaps) for s in search], ensure_ascii=False), encoding='utf-8')
    shown = [p for p in pages if p['md'] in listed]
    if PurePosixPath('sitemap.xml') not in files:
        (out / 'sitemap.xml').write_text(feed.sitemap(shown), encoding='utf-8')
    if has_feed and PurePosixPath('feed.xml') not in files:
        text = feed.atom([p for p in shown if p['commit']], site_name, urllib.parse.quote(base_url, safe=':/'), a.repo.split('/')[0])
        (out / 'feed.xml').write_text(text, encoding='utf-8')
    (out / '.nojekyll').write_text('')
    for w in notices:
        # GitHub Actions에서는 실행 요약에 경고로 보인다.
        print(f'::warning::{w}' if os.environ.get('GITHUB_ACTIONS') else f'알림: {w}')
    for w in warnings:
        print('경고:', w, file=sys.stderr)
        if os.environ.get('GITHUB_ACTIONS'):
            # 실행 요약과 PR의 Checks에 오류로 보인다.
            print('::error::' + w.replace('%', '%25').replace('\r', '%0D').replace('\n', '%0A'))
    print(f'{len(md_list)}개 문서, {len(other)}개 파일 → {out}')
    return 1 if warnings else 0


if __name__ == '__main__':
    sys.exit(main())
