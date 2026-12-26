"""빌더가 만든 파일을 본다. 브라우저 동작은 test_browser.py에 있다."""
import json
import re
import shutil
from datetime import datetime
from urllib.parse import unquote
from xml.etree import ElementTree

import pytest
from conftest import ROOT, build, commit, versions


def section(html, start, end='</section>'):
    at = html.index(start)
    return html[at:html.index(end, at)]


# ---------------------------------------------------------------- 본문

def test_no_warnings(site):
    # 예제에 일부러 틀리게 적은 번호 하나만 알린다.
    assert '표 7이라고 적은 링크를 실제 번호인 표 1(으)로' in site.stdout + site.stderr
    assert '빌드 실패' not in site.stderr and (site.stdout + site.stderr).count('README.md:') == 1


def test_blocks(site):
    page = site.page('기능')
    assert '알림이다' in page and '[!NOTE]' not in page
    assert page.count('type="checkbox" disabled') == 2
    assert '파이썬결과말' in page
    assert re.search(r'<td[^>]*>10</td>', page)
    assert '>표 1</a>' in page and '>그림 1</a>' in page
    assert '정적결과말' in site.page('cases')


def test_cross_document_references(site):
    links = re.findall(r'<a href="([^"]*)" data-preview="doc"(?: class="xref")?>([^<]*)</a>', site.page('.'))
    there = 'cases/건주 여진/'
    assert links[:8] == [
        (there + '#fig-map', '그림 1'), (there + '#tbl-a', '건주 표 1'), (there + '#eq-e', '식 (1)'), (there + '#sec-d', '자료 절'),
        ('cases/#fig-s', '그림 1'), ('cases/#fig-m', '그림 2'), ('./#sec-c', '이 절'), (there, '문서')]


def test_file_links_are_marked(site):
    kinds = dict(re.findall(r'<a href="([^"]*)" data-preview="(csv|text|image)">', site.page('.')))
    assert kinds == {'data/표.csv': 'csv', 'data/엑셀.csv': 'csv', 'data/셈.py': 'text', 'cases/지도.svg': 'image'}


def test_link_text_follows_the_real_number(make):
    r = make({'README.md': '# 가\n\n[그림 9](#b) [앞의 그림 1](#a) [**그림 9**](#b) [표](b.md#없음) [밖](https://example.com/a.csv)\n\n'
                           + ''.join(f'```mermaid id={x} caption="{x}"\ngraph LR; A-->B\n```\n\n' for x in 'ab'), 'b.md': '# 나\n'})
    page = (r.out / 'index.html').read_text(encoding='utf-8')
    assert r.code == 0
    assert 'class="xref">그림 2</a>' in page and 'class="xref">앞의 그림 1</a>' in page and '<strong>그림 9</strong>' in page
    assert '실제 번호인 그림 2' in r.stdout + r.stderr and 'b.md에 없음이라는 자리가 없습니다' in r.stdout + r.stderr
    assert not re.search(r'example\.com/a\.csv"[^>]*data-preview', page)


def test_backlinks(site):
    found = re.sub(r'<[^>]+>', '', section(site.page('cases/건주 여진'), '<section class="backlinks"'))
    assert '소개 › 비교, 각주 1' in found
    assert '숨김' not in found  # nav.hide로 뺀 문서
    cited = re.findall(r'<span class="cited-by">(.*?)</span>', site.page('cases/건주 여진'))
    assert len(cited) == 1 and '소개' in cited[0]


def test_backlinks_can_be_turned_off(make):
    r = make({'README.md': '# 가\n\n[나](b.md)\n', 'b.md': '# 나\n', 'configure.yaml': 'backlinks: false\n'})
    assert r.code == 0 and 'class="backlinks"' not in (r.out / 'b/index.html').read_text(encoding='utf-8')


def test_feedback_only_with_endpoint(site, make):
    assert 'data-fb-form' in site.page('.')
    r = make({'README.md': '# 가\n'})
    assert 'data-fb-form' not in (r.out / 'index.html').read_text(encoding='utf-8')


# ---------------------------------------------------------------- 검색 색인

def test_search_index(site):
    index = {d['u']: d for d in json.loads((site.out / 'assets/search.json').read_text(encoding='utf-8'))}
    doc = index['긴 글/']
    text = doc['x'].encode('utf-16-le')  # 절이 시작하는 곳은 JavaScript의 글자 수로 센다
    starts = [(slug, text[at * 2:].decode('utf-16-le')[:len(name)] == name) for slug, name, at in doc['s']]
    assert starts == [('', True), ('자료', True), ('특수--절', True), ('마지막', True)]
    assert '정적결과말' in index['cases/']['x']
    assert index['']['s'][-1][:2] == ['fn1', '각주']


def test_search_index_keeps_old_keys(site):
    # 보관한 지난 판의 site.js가 지금 색인을 읽는다.
    for d in json.loads((site.out / 'assets/search.json').read_text(encoding='utf-8')):
        assert isinstance(d['u'], str) and isinstance(d['t'], str) and isinstance(d['x'], str)


# ---------------------------------------------------------------- 사이트맵과 피드

SITE = 'https://owner.github.io/repo/'
ATOM = '{http://www.w3.org/2005/Atom}'


def locations(out):
    urls = ElementTree.parse(out / 'sitemap.xml').getroot()
    return {u[0].text: [x.text for x in u[1:]] for u in urls}


def test_sitemap(site):
    found = locations(site.out)
    paths = {unquote(u.removeprefix(SITE)) for u in found}
    assert paths == {'', '기능/', '긴 글/', 'cases/', 'cases/건주 여진/'}  # 숨김과 보관한 판(v/)은 없다
    assert all(u.isascii() for u in found)
    assert all(re.fullmatch(r'\d{4}-\d\d-\d\d', date) for (date,) in found.values())


def test_feed(site):
    root = ElementTree.parse(site.out / 'feed.xml').getroot()
    entries = root.findall(ATOM + 'entry')
    get = lambda e, name: e.findtext(ATOM + name)
    assert {get(e, 'title') for e in entries} == {'소개', '기능', '만주 연구', '사례', '건주 여진 & 부'}
    assert {e.find(ATOM + 'link').get('href') for e in entries} == set(locations(site.out))
    times = [datetime.fromisoformat(get(e, 'updated').replace('Z', '+00:00')) for e in entries]
    assert times == sorted(times, reverse=True) and all(t.tzinfo for t in times)
    assert get(root, 'updated') == get(entries[0], 'updated')
    ids = [get(e, 'id') for e in entries]
    assert len(set(ids)) == len(ids) and all(re.match(r'tag:owner\.github\.io,\d{4}-\d\d-\d\d:/repo/', i) for i in ids)
    assert entries[0].find(f'{ATOM}author/{ATOM}name').text == '홍길동'


def test_feed_is_linked_from_every_page(site):
    for page in [p for p in site.out.rglob('index.html')]:
        links = re.findall(r'href="([^"]*feed\.xml)"', page.read_text(encoding='utf-8'))
        assert len(links) == 2 and {(page.parent / x).resolve() for x in links} == {(site.out / 'feed.xml').resolve()}, page


def test_no_feed_without_history_or_when_turned_off(make, tmp_path):
    r = make({'README.md': '# 가\n'})
    assert not (r.out / 'feed.xml').exists() and 'feed.xml' not in (r.out / 'index.html').read_text(encoding='utf-8')
    assert locations(r.out) == {SITE: []}
    commit(r.docs, '첫 판')
    assert (make({}).out / 'feed.xml').exists()
    assert not (make({'configure.yaml': 'feed: false\n'}).out / 'feed.xml').exists()


def test_own_files_are_kept_and_odd_text_is_valid_xml(make):
    r = make({'README.md': '# A & B < C\n\n글\x0b "따옴표" 끝\n', 'sitemap.xml': '<내것/>'})
    commit(r.docs, '첫 판')
    r = make({})
    assert (r.out / 'sitemap.xml').read_text(encoding='utf-8') == '<내것/>'
    assert ElementTree.parse(r.out / 'feed.xml').getroot().findtext(f'{ATOM}entry/{ATOM}title') == 'A & B < C'


# ---------------------------------------------------------------- 판 보관

def test_archive_grows_only_for_changed_page(site, tmp_path):
    docs, archive = tmp_path / 'docs', tmp_path / 'archive'
    shutil.copytree(site.docs, docs)
    shutil.copytree(site.archive, archive)
    before = versions(archive)
    with (docs / 'cases/README.md').open('a', encoding='utf-8') as f:
        f.write('\n## 새 절\n\n[건주](건주%20여진.md) [@lee]\n')
    commit(docs, '사례만 고침')
    code, _, stderr = build(docs, tmp_path / 'out', '--archive', archive, '--endpoint', 'https://relay.example.com')
    assert code == 0, stderr
    # 건주 여진은 새로 언급됐지만 본문이 그대로이므로 판이 늘지 않는다.
    assert versions(archive) == {**before, 'cases': before['cases'] + 1}
    for old in (tmp_path / 'out/v').rglob('index.html'):
        text = old.read_text(encoding='utf-8')
        assert 'class="backlinks"' not in text and 'class="cited-by"' not in text


# ---------------------------------------------------------------- 빌드를 막아야 하는 잘못

@pytest.mark.parametrize('text, message', [
    ('[끊김](없음.md)', '찾을 수 없는 링크'),
    ('[@nokey]', '그런 이름이나 참고문헌이 없습니다'),
    ('각주[^x]', '내용이 없는 각주'),
    ('[끊김](없음.csv)', '찾을 수 없는 링크'),
    ('```python run\n1 / 0\n```', 'ZeroDivisionError'),
])
def test_mistakes_fail_the_build(make, text, message):
    r = make({'README.md': f'# 가\n\n{text}\n', 'b.md': '# 나\n\n```mermaid id=fig-x\ngraph LR; A-->B\n```\n\n## 절 {#s}\n'})
    assert r.code == 1 and message in r.stderr


def test_unknown_setting_fails(make):
    r = make({'README.md': '# 가\n', 'configure.yaml': 'titel: 오타\n'})
    assert r.code == 1 and 'titel' in r.stderr


def test_errors_are_annotated_on_github(make):
    r = make({'README.md': '# 가\n\n[끊김](%EA%B0%80.md)\n'}, env={'GITHUB_ACTIONS': 'true'})
    assert r.code == 1
    assert [line for line in r.stdout.splitlines() if line.startswith('::error::README.md') and '%25EA' in line]


# ---------------------------------------------------------------- 화면 코드

def test_site_js_has_no_duplicate_names():
    # 한 함수 안에 같은 이름을 두 번 선언하면 뒤의 것이 앞의 것을 조용히 덮는다.
    text = (ROOT / 'site/assets/site.js').read_text(encoding='utf-8')
    main = text[text.index('// 문서 사이트의 화면 동작'):]
    names = [m for line in main.splitlines() for m in (re.findall(r'^  function (\w+)', line) or
             (re.findall(r'(?:^  var |, )(\w+)(?= = |[,;])', line) if line.startswith('  var ') and '(' not in line else re.findall(r'^  var (\w+)', line)))]
    assert sorted({n for n in names if names.count(n) > 1}) == []
