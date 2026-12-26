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
import posixpath
import re
import shutil
import sys
import urllib.parse
from pathlib import Path, PurePosixPath
from string import Template

import yaml
from markdown_it import MarkdownIt
from mdit_py_plugins.dollarmath import dollarmath_plugin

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
_fence = MD.renderer.rules['fence']


def _math_fence(self, tokens, idx, options, env):
    token = tokens[idx]
    lang = token.info.strip().lower()
    if lang == 'math':
        return f'<div class="math block">\n{html.escape(token.content)}</div>\n'
    if lang == 'mermaid':
        # Mermaid(순서도, xychart 등): 원문을 pre.mermaid에 담고 브라우저에서 Mermaid가 그린다.
        return f'<pre class="mermaid">{html.escape(token.content)}</pre>\n'
    return _fence(tokens, idx, options, env)


MD.add_render_rule('fence', _math_fence)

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
              '<style>.markdown pre.mermaid { padding: 0; background: none; text-align: center; }</style>')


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
            return line[2:].strip()
    return None


def rel_url(dest: PurePosixPath, page: PurePosixPath) -> str:
    """page 폴더에서 dest 폴더로 가는 상대 주소(끝에 /)."""
    r = posixpath.relpath(dest.as_posix(), page.as_posix())
    return './' if r == '.' else r + '/'


# ---------------------------------------------------------------- 본문 다듬기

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
        level, inner = int(m.group(1)), m.group(2)
        text = strip_tags(inner).strip()
        base = github_slug(text)
        n = seen.get(base, 0)
        seen[base] = n + 1
        slug = base if n == 0 else f'{base}-{n}'
        if level in (2, 3):
            toc.append((level, slug, text))
        sid = html.escape(slug)
        return f'<h{level} id="{sid}">{inner}<a class="anchor" href="#{sid}" aria-hidden="true">#</a></h{level}>'

    return re.sub(r'<h([1-6])>(.*?)</h\1>', repl, body, flags=re.S), toc


def rewrite_links(body: str, src: PurePosixPath, md_set: set, files: set, dirs: set, repo: str, warn) -> str:
    page = out_dir(src)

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
    a = ap.parse_args()

    global HOME
    docs, out = a.docs.resolve(), a.out.resolve()
    name = a.repo.split('/')[1]
    warnings: list[str] = []
    cfg = load_config(docs, warnings.append)

    md_list, other = collect(docs)
    md_set, files = set(md_list), set(other)
    dirs = {p for f in md_list + other for p in f.parents} - {PurePosixPath('.')}
    sources = {p: (docs / p).read_text(encoding='utf-8') for p in md_list}
    titles = {p: h1(sources[p]) or p.stem for p in md_list}
    if cfg['home']:
        HOME = PurePosixPath(cfg['home'])
        if HOME not in md_set:
            warnings.append(f'configure.yaml: home 문서 {HOME}가 없습니다')
            HOME = None
    for h in cfg['nav']['hide']:
        if PurePosixPath(h) not in md_set:
            warnings.append(f'configure.yaml: nav.hide의 {h}가 없습니다')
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

    search = []
    for md in md_list:
        body, toc = add_heading_ids(MD.render(sources[md]))
        body = rewrite_links(body, md, md_set, files, dirs, a.repo, warnings.append)
        page = out_dir(md)
        root = '../' * (0 if str(page) == '.' else len(page.parts)) or './'
        dest = out / page / 'index.html'
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_text(template.substitute(
            title=html.escape(titles[md]),
            site_name=html.escape(site_name),
            root=root,
            nav=nav_html(tree, md),
            toc=toc_html(toc),
            content=body,
            repo=html.escape(a.repo),
            endpoint=html.escape(a.endpoint.rstrip('/')),
            doc_path=html.escape(md.as_posix()),
            source_url=html.escape(f'https://github.com/{a.repo}/blob/main/{urllib.parse.quote(md.as_posix())}'),
            repo_url=html.escape(f'https://github.com/{a.repo}'),
            ver=ver,
            theme_style=theme_style(theme),
            default_theme=theme['default'] if theme['default'] in ('light', 'dark') else '',
            html_class='' if theme['animation'] else ' no-motion',
            footer=f'<footer class="site-footer">{footer}</footer>',
            math_css=MATH_CSS if 'class="math ' in body else '',
            math_js=(MATH_JS if 'class="math ' in body else '') + (MERMAID_JS if '<pre class="mermaid">' in body else ''),
        ), encoding='utf-8')
        search.append({
            'u': '' if str(page) == '.' else page.as_posix() + '/',
            't': titles[md],
            'x': re.sub(r'\s+', ' ', strip_tags(body.replace('aria-hidden="true">#</a>', '></a>'))).strip(),
        })

    (out / 'assets' / 'search.json').write_text(json.dumps(search, ensure_ascii=False), encoding='utf-8')
    (out / '.nojekyll').write_text('')
    for w in warnings:
        print('경고:', w, file=sys.stderr)
    print(f'{len(md_list)}개 문서, {len(other)}개 파일 → {out}')
    return 1 if warnings else 0


if __name__ == '__main__':
    sys.exit(main())
