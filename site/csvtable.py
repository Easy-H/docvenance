"""```csv table 블록: CSV를 표로 만든다. 정렬과 필터는 site.js가 붙인다."""
from __future__ import annotations

import csv
import html
import io
import posixpath
import re
import urllib.parse
from pathlib import PurePosixPath

LIMIT = 1000  # 페이지가 무거워지지 않게 이만큼만 넣고, 나머지는 내려받게 한다
NUMBER = re.compile(r'[+\-−]?(\d[\d,]*)?\.?\d+(e[+-]?\d+)?%?', re.I)


def decode(data: bytes) -> str:
    try:
        return data.decode('utf-8-sig')
    except UnicodeDecodeError:
        return data.decode('cp949')  # 한국어 엑셀이 저장한 CSV


def render(body: str, opts: dict, md: PurePosixPath, read, warn, link=None) -> str:
    """read(경로)는 파일의 내용(없으면 None), link(경로)는 내려받을 주소(없으면 문서 기준 상대 경로 그대로)를 돌려준다."""
    path = opts.get('file')
    if path:
        if body.strip():
            warn('file이 있으면 블록 안에는 내용을 적지 않습니다')
        rel = PurePosixPath(posixpath.normpath(posixpath.join(md.parent.as_posix(), path)))
        data = read(rel)
        if data is None:
            warn(f'CSV 파일이 없습니다: {path}')
            return ''
        try:
            text = decode(data)
        except UnicodeDecodeError:
            warn(f'CSV 파일의 글자를 읽을 수 없습니다(UTF-8이나 CP949로 저장하세요): {path}')
            return ''
        href, name = link(rel) if link else path, rel.name
    else:
        text, name = body, f'{opts.get("id", "table")}.csv'
        href = 'data:text/csv;charset=utf-8,' + urllib.parse.quote('\ufeff' + body)
    try:
        rows = [r for r in csv.reader(io.StringIO(text, newline=''), delimiter='\t' if name.lower().endswith('.tsv') else ',') if any(c.strip() for c in r)]
    except csv.Error as e:
        warn(f'CSV를 읽지 못했습니다: {e}')
        return ''
    if not rows:
        warn('CSV에 내용이 없습니다')
        return ''
    cols = max(map(len, rows))
    top, *data = [r + [''] * (cols - len(r)) for r in rows]
    numeric = [any(r[c].strip() for r in data) and all(not r[c].strip() or NUMBER.fullmatch(r[c].strip()) for r in data) for c in range(cols)]
    style = [' style="text-align:right"' if n else '' for n in numeric]
    row = lambda tag, r: '<tr>' + ''.join(f'<{tag}{s}>{html.escape(c)}</{tag}>' for s, c in zip(style, r)) + '</tr>'
    more = f'<span class="csv-more">전체 {len(data):,}행 중 처음 {LIMIT:,}행</span>' if len(data) > LIMIT else ''
    return (f'<div class="csv-tools">{more}<a href="{html.escape(href)}" download="{html.escape(name)}">CSV 내려받기</a></div>'
            f'<div class="csv-scroll" tabindex="0"><table class="csv-data"><thead>{row("th", top)}</thead>\n<tbody>'
            + '\n'.join(row('td', r) for r in data[:LIMIT]) + '</tbody></table></div>')
