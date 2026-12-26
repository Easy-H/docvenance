"""논문 메타데이터: 저자(소속, ORCID), DOI, 라이선스. configure.yaml이 기본값이고 문서 맨 위의 YAML 머리말이 우선한다."""
from __future__ import annotations

import html
import json
import re

import yaml

CC = {'BY': '저작자표시', 'BY-SA': '저작자표시-동일조건변경허락', 'BY-NC': '저작자표시-비영리', 'BY-ND': '저작자표시-변경금지',
      'BY-NC-SA': '저작자표시-비영리-동일조건변경허락', 'BY-NC-ND': '저작자표시-비영리-변경금지'}
OTHER = {'CC0-1.0': ('CC0 1.0', 'https://creativecommons.org/publicdomain/zero/1.0/deed.ko'),
         'MIT': ('MIT', 'https://opensource.org/license/mit'),
         'Apache-2.0': ('Apache 2.0', 'https://www.apache.org/licenses/LICENSE-2.0')}


def front_matter(text: str) -> tuple[dict, str]:
    """문서 맨 위의 --- … --- 를 읽는다. 행 번호가 바뀌지 않게 그 자리는 빈 줄로 둔다."""
    text = text.removeprefix('\ufeff')
    m = re.match(r'---[ \t]*\r?\n(.*?\n)---[ \t]*(?:\r?\n|$)', text, re.S)
    if not m:
        return {}, text
    try:
        data = yaml.safe_load(m[1])
    except yaml.YAMLError:
        return {}, text
    if not isinstance(data, dict):
        return {}, text  # 가로줄로 시작하는 보통 문서
    return data, '\n' * m[0].count('\n') + text[m.end():]


def orcid_ok(s: str) -> bool:
    if not re.fullmatch(r'\d{4}-\d{4}-\d{4}-\d{3}[\dX]', s):
        return False
    total = 0
    for c in s.replace('-', '')[:-1]:
        total = (total + int(c)) * 2
    return 'X' == s[-1] if (check := (12 - total % 11) % 11) == 10 else str(check) == s[-1]


def read(cfg: dict, front: dict, where: str, warn) -> dict:
    """{'authors': [{'name', 'orcid', 'affiliation'}], 'doi': str, 'license': (이름, 주소) | None}"""
    pick = lambda k: front[k] if front.get(k) is not None else cfg.get(k)
    raw = pick('authors') or []
    authors = []
    for a in raw if isinstance(raw, list) else [raw]:
        a = dict(a) if isinstance(a, dict) else {'name': a}
        for k in a.keys() - {'name', 'orcid', 'affiliation'}:
            warn(f'{where}: authors의 알 수 없는 항목 {k}')
        if not a.get('name'):
            warn(f'{where}: authors에 name이 없습니다')
            continue
        orcid = re.sub(r'^https?://orcid\.org/', '', str(a.get('orcid') or '')).upper()
        if orcid and not orcid_ok(orcid):
            warn(f'{where}: ORCID가 잘못되었습니다: {orcid}')
            orcid = ''
        authors.append({'name': str(a['name']), 'orcid': orcid, 'affiliation': str(a.get('affiliation') or '')})
    doi = re.sub(r'^(https?://(dx\.)?doi\.org/|doi:\s*)', '', str(pick('doi') or '').strip(), flags=re.I)
    if doi and not re.fullmatch(r'10\.\d{4,9}/\S+', doi):
        warn(f'{where}: DOI가 잘못되었습니다: {doi}')
        doi = ''
    lic, found = pick('license'), None
    if isinstance(lic, dict):
        found = (str(lic.get('name') or lic.get('url') or ''), str(lic.get('url') or ''))
    elif lic:
        m = re.fullmatch(r'CC[- ](BY(?:-NC)?(?:-SA|-ND)?)[- ](\d\.\d)', str(lic).strip(), re.I)
        if m and m[1].upper() in CC:
            kind = m[1].upper()
            found = (f'CC {kind} {m[2]}', f'https://creativecommons.org/licenses/{kind.lower()}/{m[2]}/deed.ko')
        else:
            found = next((v for k, v in OTHER.items() if k.lower() == str(lic).strip().lower()), (str(lic), ''))
    if found and found[1] and not re.match(r'https?://', found[1]):
        warn(f'{where}: 라이선스 주소는 http(s)로 시작해야 합니다: {found[1]}')
        found = (found[0], '')
    return {'authors': authors, 'doi': doi, 'license': found}


def out_link(url: str, text: str, extra: str = '') -> str:
    return f'<a href="{html.escape(url)}" target="_blank" rel="noopener{extra}">{html.escape(text)}</a>'


def byline(p: dict) -> str:
    """제목 아래의 저자 줄."""
    if not p['authors']:
        return ''
    one = lambda a: ('<span class="author">' + html.escape(a['name'].strip('{}'))
                     + (f' <span class="affiliation">({html.escape(a["affiliation"])})</span>' if a['affiliation'] else '')
                     + (' ' + out_link(f'https://orcid.org/{a["orcid"]}', 'ORCID') if a['orcid'] else '') + '</span>')
    return f'<div class="byline">{"".join(map(one, p["authors"]))}</div>\n'


def items(p: dict) -> list[str]:
    """제목 아래 정보 줄에 더할 DOI와 라이선스."""
    out = []
    if p['doi']:
        out.append(out_link(f'https://doi.org/{p["doi"]}', f'DOI {p["doi"]}'))
    if p['license']:
        name, url = p['license']
        out.append(out_link(url, name, ' license') if url else f'<span>{html.escape(name)}</span>')
    return out


def head(p: dict, title: str, url: str, date: str | None) -> str:
    """검색 엔진과 Zotero 같은 문헌 관리 도구가 읽는 정보."""
    if not (p['authors'] or p['doi'] or p['license']):
        return ''
    tags = [('citation_title', title)]
    for a in p['authors']:
        tags.append(('citation_author', a['name'].strip('{}')))
        if a['affiliation']:
            tags.append(('citation_author_institution', a['affiliation']))
        if a['orcid']:
            tags.append(('citation_author_orcid', f'https://orcid.org/{a["orcid"]}'))
    if date:
        tags.append(('citation_publication_date', date.replace('-', '/')))
    if p['doi']:
        tags.append(('citation_doi', p['doi']))
    tags += [('citation_public_url', url), ('citation_language', 'ko')]
    data = {'@context': 'https://schema.org', '@type': 'ScholarlyArticle', 'headline': title, 'url': url, 'inLanguage': 'ko'}
    if p['authors']:
        data['author'] = [{'@type': 'Organization' if a['name'].startswith('{') else 'Person', 'name': a['name'].strip('{}'),
                           **({'@id': f'https://orcid.org/{a["orcid"]}'} if a['orcid'] else {}),
                           **({'affiliation': {'@type': 'Organization', 'name': a['affiliation']}} if a['affiliation'] else {})}
                          for a in p['authors']]
    if date:
        data['dateModified'] = date
    if p['doi']:
        data['identifier'] = f'https://doi.org/{p["doi"]}'
    if p['license']:
        data['license'] = p['license'][1] or p['license'][0]
    text = json.dumps(data, ensure_ascii=False).replace('<', '\\u003c')
    return ('\n' + '\n'.join(f'<meta name="{k}" content="{html.escape(v)}">' for k, v in tags)
            + f'\n<script type="application/ld+json">{text}</script>')
