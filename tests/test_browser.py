"""Chrome으로 화면 동작을 본다. 바깥 주소(CDN, GitHub API)는 막고, 라이브러리를 불러오는 테스트만 연다."""
import re
from urllib.parse import unquote

import pytest
from playwright.sync_api import expect, sync_playwright

SEARCH = '[data-search]'
RESULTS = '.search-results li'
# 칠한 말이 화면(상단 막대 아래)에 보이는가
FOUND = '''() => [...(CSS.highlights.get('rs-find') || [])].some(r => {
  const b = r.getBoundingClientRect(); return b.height && b.top >= 52 && b.bottom <= innerHeight })'''


@pytest.fixture(scope='session')
def playwright():
    with sync_playwright() as p:
        yield p


@pytest.fixture
def open_page(playwright, url):
    # Chrome은 테스트마다 새로 연다. Mac의 Chrome은 켜고 20초쯤 지나면 업데이터를 띄우는데,
    # 그 뒤에는 업데이터가 끝날 때까지 browser.close()가 돌아오지 않는다.
    browser = playwright.chromium.launch(channel='chrome')
    errors = []

    def run(path='', network=False, **options):
        # 움직임을 끈다. 부드러운 스크롤이 이어지는 동안에는 마우스를 올린 링크가 밑에서 빠져나간다.
        context = browser.new_context(**{'viewport': {'width': 1200, 'height': 700}, 'reduced_motion': 'reduce', **options})
        if not network:
            context.route(lambda u: not u.startswith(url), lambda route: route.abort())
        page = context.new_page()
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.goto(url + path)
        return page
    yield run
    browser.close()
    assert errors == []


def address(page):
    return unquote(page.url)


def search(page, text):
    page.fill(SEARCH, text)
    expect(page.locator(RESULTS).first).to_be_visible()


# ---------------------------------------------------------------- 검색

def test_search_goes_to_section_and_paints(open_page):
    page = open_page('긴 글/')
    search(page, '여진족')
    expect(page.locator(RESULTS + ' .sec').first).to_have_text('자료')
    page.press(SEARCH, 'Enter')
    page.wait_for_function(FOUND)
    assert address(page).endswith('/긴 글/#자료')  # 검색어가 주소에 남지 않는다
    page.keyboard.press('Escape')
    assert not page.evaluate("CSS.highlights.has('rs-find')")


def test_search_keyboard_and_other_page(open_page):
    page = open_page()
    search(page, '여진족')
    page.press(SEARCH, 'ArrowDown')
    expect(page.locator(SEARCH)).to_have_attribute('aria-activedescendant', 'search-0')
    page.press(SEARCH, 'ArrowDown')
    expect(page.locator(SEARCH)).to_have_attribute('aria-activedescendant', 'search-1')
    page.press(SEARCH, 'Enter')
    page.wait_for_url(re.compile('#'))
    page.wait_for_function(FOUND)
    assert address(page).endswith('/긴 글/#특수--절')


def test_search_scattered_words_and_no_result(open_page):
    page = open_page()
    search(page, '𠀁 홍타이지')
    expect(page.locator(RESULTS)).to_have_count(1)
    search(page, '없는말없는말')
    expect(page.locator(RESULTS)).to_have_text('찾은 문서가 없습니다.')


def test_search_opens_folded_text(open_page):
    page = open_page('긴 글/')
    search(page, '숨은코드말')
    page.press(SEARCH, 'Enter')
    page.wait_for_function(FOUND)


def test_search_on_narrow_screen(open_page):
    page = open_page('긴 글/', viewport={'width': 390, 'height': 750})
    page.click('[data-search-open]')
    search(page, '여진족')
    page.locator(RESULTS + ' a').first.click()
    page.wait_for_function(FOUND)
    expect(page.locator(SEARCH)).to_be_hidden()


# ---------------------------------------------------------------- 참조와 역링크

@pytest.mark.parametrize('name, text', [
    ('fig-map', '그림 1: 지도'), ('tbl-a', '표 설명'), ('eq-e', '(1)'), ('sec-d', '돌아간다'),
    ('fig-s', '정적 그림'), ('fig-m', '그 문서에서 볼 수 있습니다'), ('sec-c', '비교')])
def test_preview(open_page, name, text):
    page = open_page()
    page.locator(f'article.markdown p a[href$="#{name}"]').first.hover()
    expect(page.locator('.preview')).to_contain_text(text)
    if name == 'fig-map':
        page.wait_for_function("document.querySelector('.preview img').naturalWidth > 0")
    if name == 'fig-s':
        expect(page.locator('.preview .run-light')).to_be_visible()
        expect(page.locator('.preview .run-dark')).to_be_hidden()


def test_preview_of_document(open_page):
    page = open_page()
    page.get_by_role('link', name='문서', exact=True).first.hover()
    expect(page.locator('.preview')).to_contain_text('건주 여진 & 부')
    expect(page.locator('.preview')).to_contain_text('돌아간다')  # 첫 문단


@pytest.mark.parametrize('name, texts', [
    ('표', ['이름', '10']), ('옛 표', ['행0', '전체 12행 중 처음 8행']), ('코드', ['x14 = 14', '처음 15줄']), ('그림', [])])
def test_preview_of_file(open_page, name, texts):
    page = open_page()
    page.get_by_role('article').get_by_role('link', name=name, exact=True).hover()
    preview = page.locator('.preview')
    expect(preview).to_be_visible()
    for text in texts:
        expect(preview).to_contain_text(text)
    if name == '그림':
        page.wait_for_function("document.querySelector('.preview img').naturalWidth > 0")
    if name == '코드':
        expect(preview).not_to_contain_text('x15')


def test_touch_previews_files_and_follows_documents(open_page):
    page = open_page(has_touch=True)
    page.get_by_role('link', name='코드', exact=True).tap()
    expect(page.locator('.preview')).to_contain_text('x0 = 0')
    expect(page.locator('.preview-go')).to_have_text('파일 열기')
    page.locator('a[href$="#fig-map"]').first.tap()
    page.wait_for_url(re.compile('#fig-map'))


def test_touch_goes_there_when_preview_fails(open_page):
    page = open_page(has_touch=True)
    page.route('**/*.svg', lambda r: r.abort() if r.request.resource_type == 'image' else r.continue_())
    page.get_by_role('link', name='그림', exact=True).tap()
    page.wait_for_url(re.compile(r'\.svg$'))


def test_backlink_opens_section_and_is_not_printed(open_page):
    page = open_page('cases/건주 여진/')
    page.emulate_media(media='print')
    expect(page.locator('.backlinks')).to_be_hidden()
    expect(page.locator('.cited-by').first).to_be_hidden()
    page.emulate_media(media='screen')
    page.locator('.backlinks li span a').first.click()
    page.wait_for_url(re.compile('#sec-c'))


# ---------------------------------------------------------------- 그 밖의 화면

def test_csv_table_sorts_and_filters(open_page):
    page = open_page('기능/')
    first = page.locator('.csv-data tbody tr').first
    page.locator('.csv-data th .sort-button').nth(1).click()
    before = first.inner_text().split()[1]
    page.locator('.csv-data th .sort-button').nth(1).click()
    assert {before, first.inner_text().split()[1]} == {'1', '10'}  # 글자가 아니라 수로 정렬한다
    page.fill('.file-tools input', '나')
    expect(page.locator('.csv-data tbody tr:visible')).to_have_count(1)


def test_map(open_page):
    page = open_page('기능/', network=True)
    box = page.locator('[id="주요-유적"] .js-run')
    expect(box).to_have_class(re.compile('ready'), timeout=20000)
    expect(page.locator('.js-run.ready')).to_have_count(page.locator('.js-run').count(), timeout=20000)  # 늦게 끝나면 밑의 글이 밀려 마우스를 올린 링크가 움직인다
    expect(box.locator('.run-fallback')).to_be_hidden()
    box.locator('path[aria-label="졸본"]').press('Enter')
    expect(box.locator('.leaflet-popup-content')).to_contain_text('세기')
    page.keyboard.press('Escape')
    page.get_by_role('link', name='그림 1', exact=True).hover()
    expect(page.locator('.preview .run-light img')).to_be_visible()  # 본문 지도의 미리보기는 정적 그림
    page.get_by_role('link', name='지도 파일').hover()
    expect(page.locator('.preview .rs-map path[aria-label="국내성"]')).to_be_visible(timeout=20000)
    assert page.evaluate("document.querySelector('.preview').getBoundingClientRect().bottom <= innerHeight")
    page.emulate_media(media='print')
    expect(box.locator('.run-out')).to_be_hidden()
    expect(box.locator('.run-light img')).to_be_visible()


def test_graph(open_page):
    page = open_page('기능/', network=True, color_scheme='light')
    box = page.locator('[id="이름별-값"] .js-run')
    expect(box).to_have_class(re.compile('ready'), timeout=20000)
    bars = box.locator('.run-out .mark-rect path')
    expect(bars).to_have_count(3)
    assert bars.first.get_attribute('fill') == '#257de0'
    page.click('[data-theme-toggle]')
    expect(box.locator('.run-out .mark-rect path').first).to_have_attribute('fill', '#338ced')
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    page.get_by_role('link', name='그래프 파일', exact=True).hover()
    expect(page.locator('.preview .mark-rect path')).to_have_count(3, timeout=20000)
    page.emulate_media(media='print')
    page.evaluate("document.querySelector('article').style.width = '500px'")  # 종이는 화면보다 좁다
    assert box.locator('.run-out svg').first.bounding_box()['width'] <= 500


def test_page_in_frame(open_page):
    page = open_page('기능/', color_scheme='null')
    box = page.locator('[id="기준-바꾸기"] .js-run')
    expect(box).to_have_class(re.compile('ready'), timeout=20000)
    inside = box.frame_locator('iframe')
    expect(inside.locator('#out')).to_have_text('2 이상: 2개')
    assert box.locator('iframe').bounding_box()['height'] == 260
    inside.locator('input').fill('5')
    dark = "document.querySelector('.rs-page').contentWindow.matchMedia('(prefers-color-scheme: dark)').matches"
    before = page.evaluate(dark)
    page.click('[data-theme-toggle]')
    page.wait_for_function(f'{dark} !== {str(before).lower()}')
    # Safari는 안쪽 문서의 color-scheme이 틀과 다르면 바탕을 기기의 테마로 칠해 글자가 안 보인다.
    assert page.evaluate("[document.querySelector('.rs-page').style.colorScheme, document.querySelector('.rs-page').contentDocument.documentElement.style.colorScheme]") == ['light' if before else 'dark'] * 2
    expect(inside.locator('#out')).to_have_text('5 이상: 1개')  # 테마를 바꿔도 읽는 사람이 바꾼 값은 남는다
    page.get_by_role('link', name='페이지 파일').hover()
    expect(page.locator('.preview').frame_locator('iframe').locator('#out')).to_have_text('2 이상: 2개')
    page.emulate_media(media='print')
    expect(box.locator('.run-out')).to_be_hidden()
    expect(box.locator('.run-light img')).to_be_visible()


def test_page_of_one_theme_is_left_alone(open_page):
    page = open_page('기능/', color_scheme='dark')
    page.route('**/charts/*.html', lambda r: r.fulfill(content_type='text/html', body='<!doctype html><p>밝은 바탕만 생각한 페이지</p>'))
    page.reload()
    page.wait_for_function("document.querySelector('.rs-page')?.closest('.js-run').classList.contains('ready')")
    assert page.evaluate("document.querySelector('.rs-page').contentDocument.documentElement.style.colorScheme") == ''


def test_scores_molecules_and_chemistry(open_page):
    page = open_page('형식/', network=True, color_scheme='light')
    expect(page.locator('.js-run.ready')).to_have_count(4, timeout=20000)
    expect(page.locator('p .math .katex')).to_have_count(2)
    assert page.locator('.katex-error').count() == 0
    ink = lambda name, el: page.locator(f'[id="{name}"] .run-out {el}').first.evaluate("e => { const s = getComputedStyle(e); return s.fill === 'none' ? s.stroke : s.fill }")
    parts = (('짧은-가락', '.abcjs-note path'), ('짧은-노래', 'path.vf-notehead'))
    before = [ink(*p) for p in parts]
    assert set(before) == {'rgb(31, 35, 40)'}
    page.click('[data-theme-toggle]')
    expect(page.locator('.js-run.ready')).to_have_count(4)
    assert not set(before) & {ink(*p) for p in parts}
    expect(page.locator('[id="약의-구조"] .run-out svg')).to_have_count(2)
    page.get_by_role('link', name='악보 파일', exact=True).hover()
    expect(page.locator('.preview .abcjs-note').first).to_be_visible(timeout=20000)
    page.get_by_role('link', name='구조식 파일', exact=True).hover()
    expect(page.locator('.preview .rs-mol svg')).to_have_count(2, timeout=20000)


def test_pdf_diagrams_maps_and_media(open_page):
    page = open_page('자료/', network=True, color_scheme='light')
    expect(page.locator('.js-run.ready')).to_have_count(8, timeout=30000)
    paper = page.locator('[id="두-쪽-문서"]')
    expect(paper.locator('.file-tools')).to_contain_text('2 / 2')  # 주소의 #page=2
    expect(paper.get_by_role('button', name='다음 쪽')).to_be_disabled()
    paper.get_by_role('button', name='이전 쪽').click()
    expect(paper.locator('.file-tools')).to_contain_text('1 / 2')
    expect(paper.locator('canvas')).to_have_attribute('aria-label', '두 쪽 문서 1쪽')
    page.click('[data-theme-toggle]')
    expect(paper.locator('.file-tools')).to_contain_text('1 / 2')  # 테마를 바꿔도 읽던 쪽에 있다
    expect(page.locator('[id="인물-관계"] .run-out g.node')).to_have_count(4, timeout=20000)
    ink = page.locator('[id="인물-관계"] .run-out g.node').evaluate_all("els => els.map(e => getComputedStyle(e.querySelector('text')).fill)")
    assert ink[2] == 'rgb(31, 35, 40)' and ink[0] != ink[2]  # 칠한 도형 안의 글은 바탕에 맞춘다
    spot = page.locator('[id="답사-지점"] .rs-map path[aria-label="출발지"]')
    spot.evaluate('e => e.focus({ preventScroll: true })')  # 화면이 움직이는 동안에는 아래의 링크가 마우스 밑에서 빠져나간다
    page.keyboard.press('Enter')
    popup = page.locator('[id="답사-지점"] .leaflet-popup-content')
    expect(popup).to_contain_text('첫날 아침')
    assert 'styleUrl' not in popup.inner_text()
    assert page.evaluate("Promise.all([...document.querySelectorAll('.rs-media > :first-child')].map(m => m.readyState ? m.duration : new Promise(r => m.onloadedmetadata = () => r(m.duration))))") == [
        pytest.approx(1, abs=.2)] * 2
    expect(page.locator('.js-run.ready')).to_have_count(8, timeout=20000)
    page.keyboard.press('Escape')
    for name, inside in (('PDF 파일', 'canvas'), ('소리 파일', 'audio'), ('영상 파일', 'video'), ('관계 파일', 'svg g.node'), ('길 파일', '.rs-map path[aria-label="쉼터"]')):
        page.get_by_role('link', name=name, exact=True).hover()
        expect(page.locator(f'.preview {inside}').first).to_be_visible(timeout=20000)
    page.emulate_media(media='print')
    expect(page.locator('[id="짧은-소리"] .print-only')).to_have_text('소리 파일: 소리.mp3')
    expect(page.locator('[id="짧은-소리"] audio')).to_be_hidden()
    expect(paper.locator('.run-light img')).to_be_visible()


def test_models(open_page):
    page = open_page('자료/', network=True, color_scheme='light')
    expect(page.locator('.js-run.ready')).to_have_count(8, timeout=30000)
    for name in ('돌기둥', '탑-모형', '단백질-나선'):
        view = page.locator(f'[id="{name}"] .run-out .rs-3d')
        view.scroll_into_view_if_needed()
        before = view.screenshot()
        view.focus()
        for _ in range(3):
            page.keyboard.press('ArrowRight')
        page.wait_for_timeout(200)
        assert view.screenshot() != before, name
    page.click('[data-theme-toggle]')
    expect(page.locator('.js-run.ready')).to_have_count(8)
    # 누르기 전에는 휠이 화면을 내린다
    page.locator('[id="탑-모형"] .run-out .rs-3d').scroll_into_view_if_needed()
    page.locator('[id="탑-모형"] .run-out .rs-3d').hover()
    top = page.evaluate('scrollY')
    page.mouse.wheel(0, -200)
    page.wait_for_function('top => scrollY < top', arg=top)
    page.get_by_role('link', name='3D 파일', exact=True).hover()
    expect(page.locator('.preview .rs-3d canvas')).to_be_visible(timeout=20000)


def test_big_model_opens_on_click(open_page):
    page = open_page('자료/', network=True)
    expect(page.locator('.js-run.ready')).to_have_count(8, timeout=30000)
    page.evaluate('''() => { const at = [...document.querySelectorAll('.js-run')].find(b => b.closest('#탑-모형'));
      at.rsClear && at.rsClear(); at.querySelector('.run-out').replaceChildren(); at.classList.remove('ready'); at.dataset.wait = '7'; window.rsRenderEmbeds(); }''')
    box = page.locator('[id="탑-모형"] .js-run')
    expect(box.locator('.run-fallback')).to_be_visible()
    box.get_by_role('button', name='3D로 돌려 보기 (7MB)').click()
    expect(box).to_have_class(re.compile('ready'), timeout=20000)
    assert box.get_by_role('button').count() == 0


@pytest.mark.parametrize('body, expected', [('height: 100vh', 480), ('height: 900px', 916)])
def test_frame_height(open_page, body, expected):
    page = open_page('기능/')
    page.route('**/charts/*.html', lambda r: r.fulfill(content_type='text/html', body=f'<!doctype html><style>body {{ {body} }}</style>'))
    page.reload()
    page.wait_for_function(f"document.querySelector('.rs-page')?.offsetHeight === {expected}")
    page.wait_for_timeout(500)
    assert page.locator('.rs-page').bounding_box()['height'] == expected


@pytest.mark.parametrize('name', ['주요-유적', '이름별-값'])
def test_without_network_shows_still(open_page, name):
    box = open_page('기능/').locator(f'[id="{name}"] .js-run')
    expect(box.locator('.run-note')).to_be_visible()
    expect(box.locator('.run-light :is(img, svg)').first).to_be_visible()


def test_theme_toggle_is_remembered(open_page):
    page = open_page(color_scheme='light')
    page.click('[data-theme-toggle]')
    page.reload()
    expect(page.locator('html')).to_have_attribute('data-theme', 'dark')


def test_suggest_from_selected_text(open_page):
    page = open_page()
    page.locator('article.markdown p', has_text='주석이 있다').click(click_count=3)
    page.locator('button.pick').click()
    expect(page.locator('[data-fb-quote] blockquote')).to_contain_text('주석이 있다.')


def test_time_machine(open_page):
    page = open_page()
    expect(page.locator('article')).to_contain_text('둘째 판에서 더한 말')
    page.click('[data-tm]')
    page.locator('.tm-list button, .tm-list a').last.click()
    expect(page.locator('body')).to_have_class(re.compile('tm-old'))
    expect(page.locator('article')).not_to_contain_text('둘째 판에서 더한 말')
    expect(page.locator('article a[href$="#fig-map"]').first).to_contain_text('그림 1')


def test_archived_page_still_works(open_page, site):
    old = next((site.out / 'v').glob('*/index.html')).parent.relative_to(site.out)
    page = open_page(f'{old}/')
    expect(page.locator('.old-version')).to_be_visible()
    page.locator('a[href$="#fig-map"]').first.hover()
    expect(page.locator('.preview')).to_contain_text('지도')
    search(page, '홍타이지')
    page.press(SEARCH, 'Enter')
    page.wait_for_url(re.compile('/repo/(?!v/).*#'))


def test_libraries_load_from_cdn(open_page):
    # 주소나 무결성 해시가 틀리면 수식과 다이어그램이 원문 그대로 남는다.
    expect(open_page('cases/건주 여진/', network=True).locator('.math .katex').first).to_be_visible(timeout=20000)
    expect(open_page('cases/', network=True).locator('.mermaid svg').first).to_be_visible(timeout=20000)
    # 수식이 없는 문서에서 다른 문서의 수식을 미리 보면 KaTeX를 그때 불러온다.
    page = open_page(network=True)
    page.locator('a[href$="#eq-e"]').first.hover()
    expect(page.locator('.preview .katex').first).to_be_visible(timeout=20000)
