"""버전 고정 인용: 인용한 시점의 페이지를 v/<커밋>/<페이지>/에 그대로 보관한다.

- 본문이나 본문이 쓰는 파일(그림, 데이터)이 지난 판과 달라졌을 때만 새 판을 만든다. 한 번 만든 판은 고치지 않는다.
- 판마다 그 페이지, 정적 그림(_run), 본문이 쓰는 파일, 그때의 CSS·JS를 함께 두어 나중에 사이트가 바뀌어도 그대로 열린다.
- 보관 폴더는 워크플로가 연구 저장소의 site-archive 브랜치에 저장한다. index.json에 페이지별 판 목록이 있다."""
from __future__ import annotations

import hashlib
import html
import json
import posixpath
import re
import shutil
import urllib.parse
from pathlib import Path

ASSETS = ('assets/site.js', 'assets/style.css')
MAP = {'assets/map.js', 'assets/land.json'}  # 지도가 있는 페이지만
MAP_MARK = 'data-preview="map"'  # 지도와, 지도로 미리 보일 링크에 붙는 속성
# 지도, 웹 페이지, PDF, 3D 모델의 정적 그림. 같은 데이터로 찍어도 눈에 보이지 않을 만큼 색이 달라지므로 판을 비교할 때 뺀다. 데이터 파일은 비교에 들어간다.
MAP_STILL = re.compile(r'(_run/(?:map|page|pdf|model)\d+-\d+-\w+\.png)(\?v=[0-9a-f]+)?')
ATTR = re.compile(r'\b(href|src)="([^"]*)"')


class Archive:
    def __init__(self, folder: Path, out: Path, head: tuple[str, str], base_url: str, files: set[str]):
        self.folder, self.out, self.head, self.base_url, self.files = folder, out, head, base_url, files
        self.index_path = folder / 'index.json'
        folder.mkdir(parents=True, exist_ok=True)
        self.index = json.loads(self.index_path.read_text(encoding='utf-8')) if self.index_path.exists() else {}

    def resolve(self, page: str, url: str) -> str | None:
        """페이지 안의 상대 주소 → 사이트 맨 위에서 본 경로. 바깥 주소면 None."""
        url = html.unescape(url)
        if not url or re.match(r'([a-z][a-z0-9+.-]*:|#|/)', url, re.I):
            return None
        return posixpath.normpath(posixpath.join(page, urllib.parse.unquote(re.split(r'[?#]', url)[0])))

    def kept(self, page: str, path: str) -> bool:
        run = posixpath.normpath(posixpath.join(page, '_run')) + '/'
        return path in self.files or path in ASSETS or path.startswith(run)

    def used(self, page: str, text: str, extra: set[str]) -> list[str]:
        """이 페이지가 쓰는 파일. extra는 펼친 그래프와 웹 페이지가 읽는 파일이다."""
        found = {p for _, u in ATTR.findall(text) if (p := self.resolve(page, u)) and self.kept(page, p)}
        run = self.out / page / '_run'
        found |= {f.relative_to(self.out).as_posix() for f in run.rglob('*') if f.is_file()} if run.exists() else set()
        found |= MAP if MAP_MARK in text else set()
        return sorted(p for p in found | (extra & self.files) if (self.out / p).is_file())

    def version(self, page: str, article: str, extra: set[str]) -> tuple[str, bool]:
        """(이 본문의 판, 새로 만든 판인가)"""
        # 미리보기 표시(build.py의 resolve_links)는 본문이 아니다.
        digest = hashlib.sha256(MAP_STILL.sub(r'\1', re.sub(r' data-preview="\w+"', '', article)).encode())
        for p in self.used(page, article, extra):
            if MAP_STILL.search(p):
                continue
            digest.update(p.encode() + b'\0' + hashlib.sha256((self.out / p).read_bytes()).digest())
        digest = digest.hexdigest()
        versions = self.index.setdefault(page, [])
        if versions and versions[-1]['digest'] == digest:
            return versions[-1]['version'], False
        name, n = self.head[0][:10], 1
        while (self.folder / (v := name if n == 1 else f'{name}-{n}') / page / 'index.html').exists():
            n += 1
        versions.append({'version': v, 'commit': self.head[0], 'date': self.head[1], 'digest': digest})
        return v, True

    def url(self, page: str, version: str) -> str:
        return f'{self.base_url}v/{version}/' + ('' if page == '.' else page + '/')

    def save(self, page: str, version: str, text: str, extra: set[str]) -> None:
        here = posixpath.normpath(posixpath.join('v', version, page))
        root = posixpath.relpath('.', here) + '/'

        def repl(m: re.Match) -> str:
            path = self.resolve(page, m[2])
            if path is None or self.kept(page, path):
                return m[0]
            url = html.unescape(m[2])
            tail = url[len(re.split(r'[?#]', url)[0]):]  # 다른 문서는 지금 사이트의 것으로 잇는다
            slash = '/' if re.split(r'[?#]', url)[0].endswith(('/', '.')) else ''
            return f'{m[1]}="{html.escape(urllib.parse.quote(posixpath.relpath(path, here)) + slash + tail)}"'

        files = self.used(page, text, extra)
        text = re.sub(r'[ \t]*<!-- feedback:start -->.*?<!-- feedback:end -->\n?', '', text, flags=re.S)
        text = ATTR.sub(repl, text)
        text = re.sub(r'data-root="[^"]*"', f'data-root="{root}"', text, count=1)
        latest = self.base_url + ('' if page == '.' else page + '/')
        text = text.replace('</head>', f'<meta name="robots" content="noindex">\n<link rel="canonical" href="{html.escape(urllib.parse.quote(latest, safe=":/"))}">\n</head>', 1)
        now = posixpath.relpath(page, here) + '/'
        text = text.replace('<article class="markdown">\n', '<article class="markdown">\n<p class="old-version" role="note">'
                            f'{self.head[1]}에 보관한 판({version[:7]})입니다. <a href="{html.escape(urllib.parse.quote(now))}">최신 판 보기</a></p>\n', 1)
        base = self.folder / version
        (base / page).mkdir(parents=True, exist_ok=True)
        (base / page / 'index.html').write_text(text, encoding='utf-8')
        for p in files:
            (base / p).parent.mkdir(parents=True, exist_ok=True)
            if not (base / p).exists():
                shutil.copy2(self.out / p, base / p)

    def publish(self) -> int:
        """목록을 적고 사이트의 v/에 넣는다. 보관한 크기(바이트)를 돌려준다."""
        self.index_path.write_text(json.dumps(self.index, ensure_ascii=False, indent=1, sort_keys=True) + '\n', encoding='utf-8')
        shutil.copytree(self.folder, self.out / 'v', ignore=shutil.ignore_patterns('.git'))
        return sum(f.stat().st_size for f in (self.out / 'v').rglob('*') if f.is_file())
