"""검색 엔진이 읽는 sitemap.xml과, 바뀐 문서를 알리는 Atom 피드(feed.xml)를 만든다."""
from __future__ import annotations

import html
import re
import urllib.parse
from datetime import datetime

LIMIT = 30  # 피드에 넣는 문서 수


def text(s: str) -> str:
    """XML에 넣을 글. XML 1.0이 허용하지 않는 제어 문자는 뺀다."""
    return html.escape(re.sub(r'[^\t\n\r\x20-\ud7ff\ue000-\ufffd\U00010000-\U0010ffff]', '', s))


def sitemap(pages: list[dict]) -> str:
    """pages는 [{url, commit: (해시, 날짜, 시각) 또는 None, …}]."""
    rows = ''.join(f'<url><loc>{text(p["url"])}</loc>' + (f'<lastmod>{p["commit"][1]}</lastmod>' if p['commit'] else '') + '</url>\n' for p in pages)
    return f'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n{rows}</urlset>\n'


def entry_id(url: str, date: str) -> str:
    """피드 리더는 ID가 같은 글이 고쳐져도 알리지 않는 일이 많다. 날짜를 넣어 문서마다 하루에 한 번까지 새 글로 뜨게 한다."""
    u = urllib.parse.urlsplit(url)
    return f'tag:{u.hostname},{date}:{u.path}'


def atom(pages: list[dict], site_name: str, base: str, owner: str) -> str:
    """최근에 바뀐 순서. pages의 항목에는 title, summary, authors도 있고 commit은 모두 있어야 한다."""
    recent = sorted(pages, key=lambda p: datetime.fromisoformat(p['commit'][2].replace('Z', '+00:00')), reverse=True)[:LIMIT]
    people = lambda names: ''.join(f'<author><name>{text(n)}</name></author>\n' for n in names)
    rows = ''.join(
        f'<entry>\n<id>{text(entry_id(p["url"], p["commit"][1]))}</id>\n<title>{text(p["title"])}</title>\n'
        f'<link href="{text(p["url"])}"/>\n<updated>{p["commit"][2]}</updated>\n{people(p["authors"])}'
        f'<summary>{text(p["summary"])}</summary>\n</entry>\n' for p in recent)
    return (f'<?xml version="1.0" encoding="UTF-8"?>\n<feed xmlns="http://www.w3.org/2005/Atom" xml:lang="ko">\n<id>{text(base)}</id>\n'
            f'<title>{text(site_name)}</title>\n<link href="{text(base)}"/>\n<link rel="self" type="application/atom+xml" href="{text(base)}feed.xml"/>\n'
            f'<updated>{recent[0]["commit"][2]}</updated>\n{people([owner])}{rows}</feed>\n')
