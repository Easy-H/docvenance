"""BibTeX 파일을 읽고, 본문 인용(홍길동, 2024)과 참고문헌 목록의 글을 만든다. 외부 패키지를 쓰지 않는다."""
from __future__ import annotations

import html
import re
import unicodedata

MONTHS = {m: str(i + 1) for i, m in enumerate('jan feb mar apr may jun jul aug sep oct nov dec'.split())}
ACCENTS = {'"': '\u0308', "'": '\u0301', '`': '\u0300', '^': '\u0302', '~': '\u0303', '=': '\u0304', '.': '\u0307',
           'u': '\u0306', 'v': '\u030c', 'H': '\u030b', 'c': '\u0327', 'k': '\u0328', 'r': '\u030a', 'd': '\u0323', 'b': '\u0331'}
LETTERS = {'ss': 'ß', 'o': 'ø', 'O': 'Ø', 'l': 'ł', 'L': 'Ł', 'ae': 'æ', 'AE': 'Æ', 'oe': 'œ', 'OE': 'Œ', 'aa': 'å', 'AA': 'Å', 'i': 'ı', 'j': 'ȷ'}
CJK = re.compile(r'[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7a3]')
RAW = {'url', 'doi', 'howpublished', 'author', 'editor'}  # 글로 다듬지 않고 두는 항목(이름은 나눈 뒤에 다듬는다)


def closing(s: str, i: int, close: str) -> int:
    """i부터 읽어 짝이 맞는 닫는 글자의 자리. 없으면 -1."""
    depth = 0
    while i < len(s):
        c = s[i]
        if c == '\\':
            i += 2
            continue
        if c == close and depth == 0:
            return i
        if c == '{':
            depth += 1
        elif c == '}':
            depth -= 1
            if depth < 0:
                return -1
        i += 1
    return -1


def plain(s: str) -> str:
    """LaTeX 표기를 글로 바꾼다."""
    def accent(m):
        letter = {'ı': 'i', 'ȷ': 'j'}.get(LETTERS.get(m[2], m[2]), m[2])
        return unicodedata.normalize('NFC', letter + ACCENTS[m[1]])

    s = re.sub(r'\\(["\'`^~=.])\s*\{?\\?([A-Za-z])\}?', accent, s)
    s = re.sub(r'\\([uvHckrdb])(?:\s*\{\\?([A-Za-z])\}|\s+([A-Za-z]))', lambda m: accent({1: m[1], 2: m[2] or m[3]}), s)
    s = re.sub(r'\\(' + '|'.join(sorted(LETTERS, key=len, reverse=True)) + r')(?![A-Za-z])(?:\{\}|\s+)?', lambda m: LETTERS[m[1]], s)
    s = re.sub(r'\\[A-Za-z]+\s*(?=\{)', '', s)  # \emph{…} → …
    s = re.sub(r'(?<!\\)~', ' ', s)
    s = re.sub(r'(?<!\\)[{}]', '', s)
    s = re.sub(r'\\([&%$#_{}~])', r'\1', s)
    s = s.replace('---', '—').replace('--', '–').replace('``', '“').replace("''", '”')
    return ' '.join(s.split())


def parse(text: str) -> tuple[dict[str, dict], list[str]]:
    """(인용 키 → {'type': …, 항목…}, 잘못된 점)"""
    entries: dict[str, dict] = {}
    errors: list[str] = []
    strings = dict(MONTHS)
    i, start = 0, re.compile(r'@\s*([A-Za-z]+)\s*([{(])')

    def value(s: str, i: int) -> tuple[str, int]:
        parts = []
        while True:
            i = re.compile(r'\s*').match(s, i).end()
            if i < len(s) and s[i] in '{"':
                end = closing(s, i + 1, '}' if s[i] == '{' else '"')
                if end < 0:
                    raise ValueError('괄호나 따옴표가 닫히지 않았습니다')
                parts.append(s[i + 1:end])
                i = end + 1
            else:
                m = re.compile(r'[^\s,#{}"=]+').match(s, i)
                if not m:
                    raise ValueError('값이 없습니다')
                parts.append(strings.get(m[0].lower(), m[0]))
                i = m.end()
            m = re.compile(r'\s*#').match(s, i)
            if not m:
                return ''.join(parts), i
            i = m.end()

    while m := start.search(text, i):
        kind, line = m[1].lower(), text.count('\n', 0, m.start()) + 1
        end = closing(text, m.end(), '}' if m[2] == '{' else ')')
        if end < 0:
            errors.append(f'{line}행: @{kind}의 괄호가 닫히지 않았습니다')
            break
        body, i = text[m.end():end], end + 1
        if kind in ('comment', 'preamble'):
            continue
        fields: dict[str, str] = {}
        try:
            pos = 0
            if kind != 'string':
                key, _, body = body.partition(',')
                key = key.strip()
                if not re.fullmatch(r'\w[\w:./+-]*', key):
                    raise ValueError(f'인용 키를 쓸 수 없습니다: {key!r}')
            while body[pos:].strip(' \t\r\n,'):
                f = re.compile(r'[\s,]*([\w:+-]+)\s*=').match(body, pos)
                if not f:
                    raise ValueError(f'읽을 수 없는 항목: {body[pos:].strip()[:30]!r}')
                v, pos = value(body, f.end())
                name = f[1].lower()
                fields[name] = v.strip() if name in RAW or kind == 'string' else plain(v)
        except ValueError as e:
            errors.append(f'{line}행: {e}')
            continue
        if kind == 'string':
            strings.update({k.lower(): v for k, v in fields.items()})
        elif key in entries:
            errors.append(f'{line}행: 이미 있는 인용 키 {key}')
        else:
            entries[key] = {'type': kind, **fields}
    return entries, errors


def names(raw: str) -> list[tuple[str, str]]:
    """저자 항목을 [(성, 이름)]으로 나눈다. 단체와 한글·한자 이름은 (전체, '')이다."""
    out, depth, word, words = [], 0, '', []
    for part in re.split(r'(\s+|[{}])', raw):  # 중괄호 밖의 and에서만 나눈다
        depth += (part == '{') - (part == '}')
        if part == 'and' and depth == 0:
            words.append(word)
            word = ''
        else:
            word += part
    for n in words + [word]:
        n = n.strip()
        if not n:
            continue
        if n.startswith('{') and closing(n, 1, '}') == len(n) - 1:
            out.append((plain(n), ''))
        elif ',' in n:
            last, *_, first = [plain(p) for p in n.split(',')]
            out.append((last + first.replace(' ', ''), '') if CJK.search(last) else (last, first))
        elif CJK.search(n):
            out.append((plain(n).replace(' ', '') if len(n) <= 6 else plain(n), ''))
        else:
            w = plain(n).split()
            cut = next((k for k, x in enumerate(w[:-1]) if k and x[0].islower()), len(w) - 1)  # van, de 같은 말은 성에 붙인다
            out.append((' '.join(w[cut:]), ' '.join(w[:cut])))
    return out


def year(e: dict) -> str:
    raw = e.get('year') or e.get('date', '')
    m = re.search(r'\d{4}', raw)
    return m[0] if m else raw or '연도 미상'


def people(e: dict) -> list[tuple[str, str]]:
    return names(e.get('author') or e.get('editor') or '')


def short(e: dict) -> str:
    """본문 인용에 쓰는 저자 이름."""
    who = people(e)
    if not who:
        title = e.get('title', '제목 없음')
        return f'「{title[:20]}…」' if len(title) > 21 else f'「{title}」'
    lasts = [n[0] for n in who]
    korean = bool(CJK.search(lasts[0]))
    if len(lasts) > 2 or lasts[-1] == 'others':
        return f'{lasts[0]} 외' if korean else f'{lasts[0]} et al.'
    return ('·' if korean else ' & ').join(lasts)


def suffixes(entries: dict[str, dict], keys: list[str]) -> dict[str, str]:
    """저자와 연도가 같은 문헌에 a, b를 붙인다."""
    groups: dict[tuple, list[str]] = {}
    for k in sort(entries, keys):
        groups.setdefault((short(entries[k]), year(entries[k])), []).append(k)
    return {k: chr(97 + i % 26) for g in groups.values() if len(g) > 1 for i, k in enumerate(g)}


def sort(entries: dict[str, dict], keys: list[str]) -> list[str]:
    """한글·한자 문헌을 먼저, 그 안에서 저자, 연도, 제목 순서로."""
    def order(k):
        e = entries[k]
        who = ' '.join(' '.join(n) for n in people(e)) or e.get('title', '')
        return not CJK.search(who[:1] or 'a'), who.lower(), year(e), e.get('title', '')
    return sorted(set(keys), key=order)


def link(e: dict) -> str:
    doi = re.sub(r'^(https?://(dx\.)?doi\.org/|doi:\s*)', '', e.get('doi', ''), flags=re.I).replace('\\', '')
    url = f'https://doi.org/{doi}' if doi else re.sub(r'\\([&%$#_~])', r'\1', e.get('url') or e.get('howpublished', ''))
    url = re.sub(r'^\\url\{(.*)\}$', r'\1', url)
    return f'<a href="{html.escape(url)}">{html.escape(url)}</a>' if re.match(r'https?://', url) else ''


def full(e: dict, suffix: str = '') -> str:
    """참고문헌 목록의 한 줄(HTML)."""
    esc = html.escape
    who = people(e)
    more = bool(who) and who[-1][0] == 'others'
    who = who[:-1] if more else who
    korean = bool(CJK.search(who[0][0] if who else e.get('title', '')))
    y = year(e) + suffix
    title = e.get('title', '제목 없음')
    where = e.get('journal') or e.get('journaltitle') or e.get('booktitle') or ''
    volume, issue, pages = e.get('volume', ''), e.get('number') or e.get('issue') or '', re.sub(r'(?<=\d)-(?=\d)', '–', e.get('pages', ''))
    vol = f'{volume}({issue})' if volume and issue else volume or issue
    house = e.get('publisher') or e.get('school') or e.get('institution') or e.get('organization') or e.get('howpublished') or ''
    house = '' if re.match(r'(\\url|https?:)', house) else plain(house)
    note = e.get('note', '')
    if korean:
        head = '·'.join(n[0] for n in who) + (' 외' if more else '')
        parts = [f'{esc(head)}({esc(y)})' if who else '', f'「{esc(title)}」' if where or e['type'] not in ('book', 'proceedings') else f'『{esc(title)}』']
        if not who:
            parts[1] += f'({esc(y)})'
        if where:
            parts.append(f'『{esc(where)}』' + (f' {esc(vol)}' if vol else '') + (f', {esc(pages)}' if pages else ''))
    else:
        initials = lambda s: ' '.join('-'.join(p[0] + '.' for p in w.split('-') if p) for w in s.split())
        full_names = [f'{a}, {initials(b)}' if b else a for a, b in who]
        head = (', '.join(full_names) + ', et al.') if more else (
            ', '.join(full_names[:-1]) + ', & ' + full_names[-1] if len(full_names) > 1 else ''.join(full_names))
        t = esc(title) if where else f'<em>{esc(title)}</em>'
        parts = [f'{esc(head)} ({esc(y)})' if who else '', t if who else f'{t} ({esc(y)})']
        if where:
            parts.append(('In ' if e.get('booktitle') and not e.get('journal') else '') + f'<em>{esc(where)}</em>'
                         + (f', {esc(vol)}' if vol else '') + (f', {esc(pages)}' if pages else ''))
    parts += [esc(house), esc(note)]
    text = '. '.join(p.rstrip('.') if i else p for i, p in enumerate(parts) if p)
    return ' '.join(filter(None, [re.sub(r'\.(</em>)?\.$', r'.\1', text + '.'), link(e)]))
