"""CSV 파일을 표로 만든다. 정렬과 필터는 site.js가 붙인다."""
from __future__ import annotations

import csv
import html
import io
import re

LIMIT = 1000  # 페이지가 무거워지지 않게 이만큼만 넣고, 나머지는 내려받게 한다
NUMBER = re.compile(r'[+\-−]?(\d[\d,]*)?\.?\d+(e[+-]?\d+)?%?', re.I)


def decode(data: bytes) -> str:
    try:
        return data.decode('utf-8-sig')
    except UnicodeDecodeError:
        return data.decode('cp949')  # 한국어 엑셀이 저장한 CSV


def render(data: bytes, name: str, href: str) -> str:
    """name은 파일 이름, href는 내려받을 주소. 읽을 수 없으면 ValueError를 낸다."""
    try:
        text = decode(data)
    except UnicodeDecodeError:
        raise ValueError('글자를 읽을 수 없습니다(UTF-8이나 CP949로 저장하세요)') from None
    try:
        rows = [r for r in csv.reader(io.StringIO(text, newline=''), delimiter='\t' if name.lower().endswith('.tsv') else ',') if any(c.strip() for c in r)]
    except csv.Error as e:
        raise ValueError(f'CSV를 읽지 못했습니다: {e}') from None
    if not rows:
        raise ValueError('내용이 없습니다')
    cols = max(map(len, rows))
    top, *data = [r + [''] * (cols - len(r)) for r in rows]
    numeric = [any(r[c].strip() for r in data) and all(not r[c].strip() or NUMBER.fullmatch(r[c].strip()) for r in data) for c in range(cols)]
    style = [' style="text-align:right"' if n else '' for n in numeric]
    row = lambda tag, r: '<tr>' + ''.join(f'<{tag}{s}>{html.escape(c)}</{tag}>' for s, c in zip(style, r)) + '</tr>'
    more = f'<span class="csv-more">전체 {len(data):,}행 중 처음 {LIMIT:,}행</span>' if len(data) > LIMIT else ''
    return (f'<div class="file-tools">{more}<a href="{html.escape(href)}" download="{html.escape(name)}">CSV 내려받기</a></div>'
            f'<div class="csv-scroll" tabindex="0"><table class="csv-data"><thead>{row("th", top)}</thead>\n<tbody>'
            + '\n'.join(row('td', r) for r in data[:LIMIT]) + '</tbody></table></div>\n')
