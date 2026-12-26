"""빌더가 만든 파일을 본다. 브라우저 동작은 test_browser.py에 있다."""
import json
import re
import shutil
import subprocess
import sys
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
    assert re.search(r'<td[^>]*>10</td>', page)
    assert '>표 1</a>' in page and '>그림 1</a>' in page and '>그래프 1</a>' in page


def test_cross_document_references(site):
    links = re.findall(r'<a href="([^"]*)" data-preview="doc"(?: class="xref")?>([^<]*)</a>', site.page('.'))
    there = 'cases/건주 여진/'
    assert links[:8] == [
        (there + '#fig-map', '그림 1'), (there + '#tbl-a', '건주 표 1'), (there + '#eq-e', '식 (1)'), (there + '#sec-d', '자료 절'),
        ('cases/#fig-s', '그래프 1'), ('cases/#fig-m', '그림 1'), ('./#sec-c', '이 절'), (there, '문서')]


def test_file_links_are_marked(site):
    kinds = dict(re.findall(r'<a href="([^"]*)" data-preview="(csv|text|image)">', site.page('.')))
    assert kinds == {'data/표.csv': 'csv', 'data/엑셀.csv': 'csv', 'data/셈.py': 'text', 'cases/지도.svg': 'image'}


def test_file_alone_in_a_paragraph_is_opened(site):
    page = site.page('기능')
    table = section(page, '<figure class="csv-table" id="값-목록">', '</figure>')
    assert '<strong class="cap-n">표 1:</strong> <strong>값</strong> 목록</figcaption>' in table
    assert 'href="../data/표.csv" download="표.csv"' in table
    place = section(page, '<figure class="fig" id="주요-유적">', '</figure>')
    assert 'href="../data/유적.geojson" download' in place and '그림 1:</strong> 주요 유적' in place
    assert place.count('class="js-snap') == 2 and 'alt="지도: 졸본, 국내성"' in place  # 인쇄와 스크립트가 없을 때 쓸 그림
    assert 'data-preview="map">지도 파일</a>' in page
    assert (site.out / 'assets/map.js').exists()
    kept = next((site.out / 'v').glob('*/기능')).parent
    assert (kept / 'data/유적.geojson').exists() and (kept / 'assets/map.js').exists()


def test_graph_and_page_are_opened(site):
    page = site.page('기능')
    graph = section(page, '<figure class="fig" id="이름별-값">', '</figure>')
    assert '그래프 1:</strong> 이름별 값' in graph and 'data-preview="graph"' in graph
    assert graph.count('class="js-snap') == 2 and '<svg' in graph
    frame = section(page, '<figure class="fig" id="기준-바꾸기">', '</figure>')
    assert '그래프 2:</strong> 기준 바꾸기' in frame and 'target="_blank" rel="noopener">따로 열기' in frame
    assert re.search(r'_run/page\d+-1-light\.png', frame)
    assert 'data-preview="graph">그래프 파일</a>' in page and 'data-preview="page">페이지 파일</a>' in page
    kept = next((site.out / 'v').glob('*/기능')).parent
    assert all((kept / f).exists() for f in ('charts/값.vl.json', 'charts/기준.html', 'data/표.csv'))


def test_scores_molecules_and_vega_are_opened(site):
    page = site.page('형식')
    for name, kind, label, link in (('짧은-가락', 'score', '그림 1', '악보 파일'), ('짧은-노래', 'score', '그림 2', '악보 파일'),
                                    ('약의-구조', 'mol', '그림 3', '구조식 파일(SMILES)'), ('원-그래프', 'graph', '그래프 1', '그래프 파일(Vega)')):
        figure = section(page, f'<figure class="fig" id="{name}">', '</figure>')
        assert f'data-preview="{kind}"' in figure and f'{label}:</strong>' in figure and f'{link} 내려받기' in figure
        assert figure.count('class="js-snap') == 2 and figure.count('<svg') >= 2
    assert '아스피린' in page and page.count('data-preview="score">악보 파일</a>') == 1
    kept = next((site.out / 'v').glob('*/형식')).parent
    assert all((kept / f).exists() for f in ('files/가락.abc', 'files/노래.musicxml', 'files/약.smi', 'charts/원.vg.json', 'data/표.csv'))


def test_media_diagrams_maps_and_models_are_opened(site):
    page = site.page('자료')
    for name, kind, label, link in (('인물-관계', 'dot', '그림 1', '그래프 파일(Graphviz) 내려받기'), ('가-구역', 'map', '그림 2', 'TopoJSON 내려받기'), ('답사-지점', 'map', '그림 3', 'KML 내려받기'),
                                    ('걸은-길', 'map', '그림 4', 'GPX 내려받기'), ('돌기둥', 'model', '그림 5', '3D 파일 내려받기'), ('탑-모형', 'model', '그림 6', '3D 파일 내려받기'),
                                    ('단백질-나선', 'model', '그림 7', '3D 파일 내려받기'), ('두-쪽-문서', 'pdf', '', 'PDF 열기')):
        figure = section(page, f'<figure class="fig" id="{name}">', '</figure>')
        assert f'data-preview="{kind}"' in figure and link in figure and figure.count('class="js-snap') == 2
        assert f'{label}:</strong>' in figure if label else 'cap-n' not in figure  # 자료에는 번호를 붙이지 않는다
        assert '<svg' in figure if kind == 'dot' else re.search(rf'_run/{kind}\d+-1-dark\.png', figure)
    assert 'data-wait' not in page
    for name, tag, file in (('짧은-소리', 'audio', '소리.mp3'), ('짧은-영상', 'video', '영상.mp4')):
        figure = section(page, f'<figure class="fig" id="{name}">', '</figure>')
        assert f'<{tag} controls preload="metadata"' in figure and f'src="../files/{file}"' in figure and 'js-run' not in figure
    kept = next((site.out / 'v').glob('*/자료')).parent
    assert all((kept / 'files' / f).exists() for f in ('두 쪽.pdf', '소리.mp3', '영상.mp4', '관계.dot', '걸은 길.gpx', '탑.glb')) and (kept / 'assets/map.js').exists()


def test_big_models_wait_for_the_reader(make, tmp_path):
    import struct
    (tmp_path / 'docs').mkdir()
    n = 110_000
    # 겹치지 않게 흩어 놓는다. 겹치면 그래픽 카드가 없는 컴퓨터(GitHub Actions)에서 그리는 데 몇 분이 걸린다.
    corner = lambda i: (i % 400, i // 400)
    (tmp_path / 'docs/a.stl').write_bytes(bytes(80) + struct.pack('<I', n) + b''.join(
        struct.pack('<12fH', 0, 0, 1, x, y, 0, x + .5, y, 0, x, y + .5, 0, 0) for x, y in map(corner, range(n))))
    r = make({'README.md': '# 가\n\n[큰 것](a.stl)\n'})
    page = (r.out / 'index.html').read_text(encoding='utf-8')
    assert r.code == 0 and 'data-wait="6"' in page and page.count('class="js-snap') == 2, r.stdout + r.stderr


def test_stuck_page_does_not_stop_the_build(tmp_path):
    # 끝나지 않는 페이지는 포기하고 나머지 페이지의 그림을 만든다.
    for name, script in (('stuck', 'for (;;);'), ('fine', "const b = document.querySelector('.js-run'); b.querySelector('.run-out').textContent = '됨'; b.classList.add('ready')")):
        (tmp_path / name).mkdir()
        (tmp_path / name / 'index.html').write_text(f'<!doctype html><meta charset="utf-8"><div class="js-run" data-snap="{int(name == "fine")}"><div class="run-out"></div></div>'
                                                    f'<script>addEventListener("load", () => {{ {script} }})</script>', encoding='utf-8')
    code = ("import json, sys; from pathlib import Path; sys.path.insert(0, sys.argv[1]); import jssnap; jssnap.TIMEOUT = 6; "
            "print(json.dumps(jssnap.take(Path(sys.argv[2]), {'stuck': [0], 'fine': [1]}, 'a/b')))")
    done = subprocess.run([sys.executable, '-c', code, str(ROOT / 'site'), str(tmp_path)], capture_output=True, text=True, timeout=60)
    stuck, fine = json.loads(done.stdout).values()
    assert stuck['error'] == '6초 안에 끝나지 않았습니다' and fine['light'] == fine['dark'] == '됨', done.stderr


def test_wrong_media_diagrams_maps_and_models(make):
    bad = {'a.pdf': '글', 'b.dot': '글', 'c.topojson': '{"type": "FeatureCollection"}', 'd.kml': '<gpx/>', 'e.gpx': '<gpx>', 'f.stl': '글', 'g.glb': '글', 'h.pdb': '글',
           'i.mp4': 'version https://git-lfs.github.com/spec/v1\n', 'j.mp3': ''}
    r = make({'README.md': '# 가\n\n' + ''.join(f'[{f}]({f})\n\n' for f in [*bad, 'k.gv']), **bad, 'k.gv': 'graph { a -> b }'})
    said = r.stdout + r.stderr
    assert r.code == 0, r.stderr
    for f in bad:
        assert f'{f}을(를) 펼치지 못해' in said
    assert 'Git LFS' in said and '관계도(23행)의 대기 그림을 만들지 못했습니다' in said


def test_stills_are_the_same_every_time(site, tmp_path):
    # 다르면 본문이 그대로여도 배포할 때마다 새 판이 생긴다.
    docs = tmp_path / 'docs'
    shutil.copytree(site.docs, docs, ignore=lambda d, names: [n for n in names if n in ('.git', '기능.md', 'README.md', '숨김.md', '긴 글.md', 'cases')])
    (docs / 'configure.yaml').write_text('title: 시험\n', encoding='utf-8')
    pages = []
    for name in 'ab':
        code, _, stderr = build(docs, tmp_path / name)
        assert code == 0, stderr
        # PNG로 찍은 것은 색이 조금 달라질 수 있어 판을 비교할 때 뺀다(archive.py의 MAP_STILL).
        pages.append([re.sub(r'(\.png)\?v=\w+', r'\1', (tmp_path / name / page / 'index.html').read_text(encoding='utf-8')) for page in ('형식', '자료')])
    assert pages[0] == pages[1]


def test_broken_scores_and_molecules(make):
    r = make({'README.md': '# 가\n\n' + ''.join(f'[{f}]({f})\n\n' for f in ('a.abc', 'b.musicxml', 'c.mxl', 'd.smi', 'e.vg.json', 'f.abc', 'g.smi')),
              'a.abc': '글', 'b.musicxml': '<svg/>', 'c.mxl': 'x', 'd.smi': '가나다', 'e.vg.json': '{"mark": "bar"}',
              'f.abc': 'X:1\nK:C\n[[ C|\n', 'g.smi': 'CC((('})
    said = r.stdout + r.stderr
    assert r.code == 0, r.stderr
    for f in ('a.abc', 'b.musicxml', 'c.mxl', 'd.smi', 'e.vg.json'):
        assert f'{f}을(를) 펼치지 못해' in said
    assert '악보(13행)에서 오류가 났습니다' in said and '구조식(15행)의 대기 그림을 만들지 못했습니다: CC(((' in said


def test_mhchem_matches_katex():
    # 화학식 확장은 site.js가 불러온다. KaTeX의 버전만 올리면 어긋난다.
    version = re.search(r'npm/(katex@[\d.]+)/dist', (ROOT / 'site/build.py').read_text(encoding='utf-8'))[1]
    assert f'{version}/dist/contrib/mhchem.min.js' in (ROOT / 'site/assets/site.js').read_text(encoding='utf-8')


def test_broken_graphs_and_pages(make):
    r = make({'README.md': '# 가\n\n[아님](a.vl.json)\n\n[오류](b.html)\n\n[보통](c.json)\n', 'a.vl.json': '{"a": 1}', 'c.json': '{"mark": "bar"}',
              'b.html': '<p>글</p><script>없는함수()</script>'})
    said = r.stdout + r.stderr
    assert r.code == 0 and 'a.vl.json을(를) 펼치지 못해' in said and '웹 페이지(5행)에서 오류가 났습니다' in said and '없는함수' in said
    page = (r.out / 'index.html').read_text(encoding='utf-8')
    assert 'data-preview="text">보통</a>' in page and page.count('<figure') == 1


def test_linked_files_are_followed(tmp_path):
    sys.path.insert(0, str(ROOT / 'site'))
    from pathlib import PurePosixPath as P
    import build as builder
    files = {'x/p.html': '<script type="module" src="lib/a.js"></script><style>b{background:url(bg.png)}</style>', 'x/lib/a.js': "import './b.js'; fetch('../../d/v%20w.csv')",
             'x/lib/b.js': '', 'x/bg.png': '', 'd/v w.csv': '', 'd/other.csv': '', 'g.vl.json': '{"layer": [{"data": {"url": "d/other.csv"}}, {"data": {"url": "https://example.com/a.csv"}}]}'}
    for name, text in files.items():
        (tmp_path / name).parent.mkdir(parents=True, exist_ok=True)
        (tmp_path / name).write_text(text, encoding='utf-8')
    found = lambda source: builder.linked_files(P('x/doc.md'), source, tmp_path, {P(f) for f in files})
    assert found('[가](p.html)') == {'x/p.html', 'x/lib/a.js', 'x/lib/b.js', 'x/bg.png', 'd/v w.csv'}
    assert found('[나](../g.vl.json)') == {'g.vl.json', 'd/other.csv'}


def test_map_still_does_not_make_a_new_version(make, tmp_path):
    archive = tmp_path / 'archive'
    place = '{"type": "Point", "coordinates": [127, %d]}'
    r = make({'README.md': '# 가\n\n[곳](a.geojson)\n', 'a.geojson': place % 37})
    commit(r.docs, '첫 판')
    make({}, '--archive', archive)
    article = lambda: (r.out / 'index.html').read_text(encoding='utf-8')
    assert re.search(r'_run/map1-1-light\.png\?v=', article())
    # 다시 찍은 그림이 눈에 보이지 않게 달라진 것처럼, 저장된 판의 비교값이 그림에 기대지 않는지 본다.
    sys.path.insert(0, str(ROOT / 'site'))
    from archive import Archive
    vault = Archive(archive, r.out, ('f' * 40, '2026-01-01'), SITE, {'a.geojson'})
    text = article()
    body = text[text.index('<article'):text.rindex('</article>')]
    first = vault.version('.', body, set())[0]
    for still in (r.out / '_run').glob('map*.png'):
        still.write_bytes(still.read_bytes() + b'x')
    assert vault.version('.', re.sub(r'\?v=[0-9a-f]{10}', '?v=0123456789', body), set()) == (first, False)
    (r.out / 'a.geojson').write_text(place % 38, encoding='utf-8')
    assert vault.version('.', body, set())[1]


def test_which_links_are_opened(make):
    r = make({'README.md': """# 가

## 겹침

[겹침](a.csv)

[탭](b.tsv){#내표}

자료: [글과 함께](a.csv)

- [목록](a.csv)

> [인용문](a.csv)

[둘](a.csv)
[이상](b.tsv)

[코드](c.py)

[문서](d.md)

[깨짐](bad.geojson)

[표 1](#겹침-1), [표 2](#내표)

```geojson
{"type": "Point", "coordinates": [127, 37]}
```
""", 'a.csv': 'x,y\n1,2\n', 'b.tsv': 'x\ty\n1\t2\n', 'c.py': 'x = 1\n', 'd.md': '# 라\n', 'bad.geojson': '{"a": 1}'})
    page = (r.out / 'index.html').read_text(encoding='utf-8')
    assert r.code == 0, r.stderr
    assert re.findall(r'<figure class="[\w-]+" id="([^"]*)">', page) == ['겹침-1', '내표']  # 절 제목의 주소는 그대로다
    assert page.count('class="csv-data"') == 2 and '<td style="text-align:right">2</td>' in page
    assert 'bad.geojson을(를) 펼치지 못해' in r.stdout + r.stderr and '>깨짐</a>' in page
    assert page.count('class="js-run" data-preview="map"') == 1


def test_no_map_files_without_maps(make):
    r = make({'README.md': '# 가\n\n[값](a.csv)\n', 'a.csv': 'x\n1\n'})
    assert r.code == 0 and not (r.out / 'assets/map.js').exists() and not (r.out / 'assets/land.json').exists()


CAPTIONS = """# 가

![배치](a.svg)

![](a.svg)

문장 속 ![작은 것](a.svg) 이미지.

[![배지](a.svg)](https://example.com)

- ![목록](a.svg)

<img src="a.svg" alt="설명 없이">

![이름](a.svg){#fig-b}

```mermaid id=flow caption="흐름"
graph LR; A-->B
```

```mermaid id=bars caption="막대"
---
config: {}
---
%% 주석
xychart-beta
  bar [1, 2]
```

[값](a.csv){#tbl-p}

[@fig-b] [@bars] [@tbl-p] [그림 1](#배치)
"""


@pytest.mark.parametrize('setting, captions, links', [
    ('', ['그림 1: 배치', '그림 2: 이름', '그림 3: 흐름', '그래프 1: 막대', '표 1: 값'], ['그림 2', '그래프 1', '표 1', '그림 1']),
    ('number_captions: false', ['배치', '이름', '흐름', '막대', '값'], ['「이름」', '「막대」', '「값」', '그림 1']),
    ('number_captions: {graph: false}', ['그림 1: 배치', '그림 2: 이름', '그림 3: 흐름', '막대', '표 1: 값'], ['그림 2', '「막대」', '표 1', '그림 1']),
])
def test_caption_numbers(make, setting, captions, links):
    r = make({'README.md': CAPTIONS, 'a.svg': '<svg xmlns="http://www.w3.org/2000/svg"/>', 'a.csv': 'x\n1\n', 'configure.yaml': setting + '\n'})
    assert r.code == 0, r.stderr
    page = (r.out / 'index.html').read_text(encoding='utf-8')
    text = lambda pattern: [re.sub(r'<[^>]+>', '', m) for m in re.findall(pattern, page, re.S)]
    assert text(r'<figcaption>(.*?)</figcaption>') == captions
    assert text(r'<a [^>]*class="xref[^"]*"[^>]*>(.*?)</a>') == links
    assert '<figure class="fig" id="배치">' in page
    assert re.search(r'id="tbl-p">\s*<figcaption>', page)  # 번호를 꺼도 표의 설명은 위에 있다
    assert ('번호를 끈 그림을(를) 가리킵니다' in r.stdout + r.stderr) == (setting == 'number_captions: false')


@pytest.mark.parametrize('value', ['yes please', '{figure: 1}', '[table]', '{chart: false}'])
def test_wrong_caption_setting_fails(make, value):
    r = make({'README.md': '# 가\n', 'configure.yaml': f'number_captions: {value}\n'})
    assert r.code == 1 and 'number_captions' in r.stderr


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
    assert paths == {'', '기능/', '형식/', '자료/', '긴 글/', 'cases/', 'cases/건주 여진/'}  # 숨김과 보관한 판(v/)은 없다
    assert all(u.isascii() for u in found)
    assert all(re.fullmatch(r'\d{4}-\d\d-\d\d', date) for (date,) in found.values())


def test_feed(site):
    root = ElementTree.parse(site.out / 'feed.xml').getroot()
    entries = root.findall(ATOM + 'entry')
    get = lambda e, name: e.findtext(ATOM + name)
    assert {get(e, 'title') for e in entries} == {'소개', '기능', '여러 형식', '자료 파일', '만주 연구', '사례', '건주 여진 & 부'}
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
    ('[그래프](g.vl.json)', '데이터 파일이 없습니다: 없음.csv'),
    ('```python run\n1\n```', 'python run 블록(3행)은 이제 실행하지 않습니다'),
    ('```js run id=a\n1\n```', 'js run 블록(3행)은 이제 실행하지 않습니다'),
    ('- 가\n\n  ```js  static\n  1\n  ```', 'js static 블록(5행)은 이제 실행하지 않습니다'),
    ('```mermaid id=a color=red\npie\n```', '모르는 옵션 color=red'),
    ('```geojson\n{"type": 1\n```', 'JSON이 아닙니다'),
])
def test_mistakes_fail_the_build(make, text, message):
    r = make({'g.vl.json': '{"mark": "bar", "data": {"url": "없음.csv"}}', 'README.md': f'# 가\n\n{text}\n', 'b.md': '# 나\n\n```mermaid id=fig-x\ngraph LR; A-->B\n```\n\n## 절 {#s}\n'})
    assert r.code == 1 and message in r.stderr


def test_removed_blocks_leave_a_place_in_old_versions(make):
    block = '```{}\n{}\n```\n\n'
    conf = {'configure.yaml': 'time_machine: true\n'}
    r = make({'README.md': '# 가\n\n' + block.format('python run', 'print(1)') + block.format('js run', 'display(1)'), **conf})
    commit(r.docs, '블록')
    assert r.code == 1
    (r.docs / 'README.md').write_text('# 가\n\n' + block.format('python run', 'print(2)') + block.format('js run', 'display(1)'), encoding='utf-8')
    commit(r.docs, '코드 고침')
    r = make({'README.md': '# 가\n\n```python\nprint("그냥 코드")\n```\n'})
    commit(r.docs, '파일로 옮김')
    r = make({})
    assert r.code == 0, r.stderr
    text = '\n'.join(json.loads(f.read_text(encoding='utf-8')).get('html', '') for f in (r.out / '_history').glob('*.json'))
    assert text.count('이 자리에 그림이 있었음') == 4 and text.count('그림 코드가 바뀜') == 1
    assert 'display(1)' not in text and 'print(1)' not in text and '그냥 코드' in text


def test_unknown_setting_fails(make):
    r = make({'README.md': '# 가\n', 'configure.yaml': 'titel: 오타\n'})
    assert r.code == 1 and 'titel' in r.stderr


def test_errors_are_annotated_on_github(make):
    r = make({'README.md': '# 가\n\n[끊김](%EA%B0%80.md)\n'}, env={'GITHUB_ACTIONS': 'true'})
    assert r.code == 1
    assert [line for line in r.stdout.splitlines() if line.startswith('::error::README.md') and '%25EA' in line]


# ---------------------------------------------------------------- 워크플로

@pytest.mark.parametrize('text, needed', [
    ('```geojson', True), ('[지도](../data/a.geojson)', True), ('[그래프](charts/a.vl.json){#a}', True),
    ('[페이지](charts/a.html)', True), ('[페이지](<charts/가 나.html>)', True), ('[페이지]: charts/a.html', True),
    ('[악보](a.abc)', True), ('[악보](a.musicxml)', True), ('[구조](a.smi)', True), ('[그래프](a.vg.json)', True), ('[문서](a.pdf#page=2)', True), ('[관계](a.dot)', True), ('[길](a.gpx)', True), ('[모형](a.glb)', True), ('[소리](a.mp3)', False), ('[밖](https://example.com/a.pdf)', False), ('[값](a.json)', False), ('[표](a.csv)', False), ('[밖](https://example.com/a.html)', False), ('```js run', False), ('a.html 파일', False)])
def test_workflow_installs_chrome_driver_when_needed(tmp_path, text, needed):
    # 빠지면 빌드는 성공하지만 인쇄용 정적 그림이 없다.
    flow = (ROOT / '.github/workflows/build.yml').read_text(encoding='utf-8')
    line = next(x for x in flow.splitlines() if 'if grep' in x and 'geojson' in x)
    (tmp_path / 'docs').mkdir()
    (tmp_path / 'docs/a.md').write_text(f'# 가\n\n{text}\n', encoding='utf-8')
    done = subprocess.run(['bash', '-c', f'{line}\n exit 0\nfi\nexit 1'], cwd=tmp_path)
    assert (done.returncode == 0) == needed


# ---------------------------------------------------------------- 화면 코드

def test_site_js_has_no_duplicate_names():
    # 한 함수 안에 같은 이름을 두 번 선언하면 뒤의 것이 앞의 것을 조용히 덮는다.
    text = (ROOT / 'site/assets/site.js').read_text(encoding='utf-8')
    main = text[text.index('// 문서 사이트의 화면 동작'):]
    names = [m for line in main.splitlines() for m in (re.findall(r'^  function (\w+)', line) or
             (re.findall(r'(?:^  var |, )(\w+)(?= = |[,;])', line) if line.startswith('  var ') and '(' not in line else re.findall(r'^  var (\w+)', line)))]
    assert sorted({n for n in names if names.count(n) > 1}) == []
