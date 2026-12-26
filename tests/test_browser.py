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


def test_search_opens_folded_code(open_page):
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
    ('fig-map', '그림 1. 지도'), ('tbl-a', '표 설명'), ('eq-e', '(1)'), ('sec-d', '돌아간다'),
    ('fig-s', '정적결과말'), ('fig-m', '그 문서에서 볼 수 있습니다'), ('sec-c', '비교')])
def test_preview(open_page, name, text):
    page = open_page()
    page.locator(f'article.markdown p a.xref[href$="#{name}"]').first.hover()
    expect(page.locator('.preview')).to_contain_text(text)
    if name == 'fig-map':
        page.wait_for_function("document.querySelector('.preview img').naturalWidth > 0")
    if name == 'fig-s':
        expect(page.locator('.preview .run-light')).to_be_visible()
        expect(page.locator('.preview .run-dark')).to_be_hidden()


def test_preview_on_touch(open_page, url):
    page = open_page(has_touch=True)
    page.locator('a.xref-doc').first.tap()
    page.locator('.preview-go').tap()
    page.wait_for_url(re.compile('#fig-map'))


def test_touch_goes_there_when_preview_fails(open_page):
    page = open_page(has_touch=True)
    page.route('**/cases/**', lambda r: r.abort() if r.request.resource_type == 'fetch' else r.continue_())
    page.locator('a.xref-doc').first.tap()
    page.wait_for_url(re.compile('#fig-map'))


def test_backlink_opens_section_and_is_not_printed(open_page):
    page = open_page('cases/건주 여진/')
    page.emulate_media(media='print')
    expect(page.locator('.backlinks')).to_be_hidden()
    expect(page.locator('.cited-by').first).to_be_hidden()
    page.emulate_media(media='screen')
    page.locator('.backlinks li span a').first.click()
    page.wait_for_url(re.compile('#sec-c'))


# ---------------------------------------------------------------- 그 밖의 화면

def test_js_run_gets_python_data(open_page):
    expect(open_page('기능/').locator('.js-run .run-out')).to_contain_text('합은 6')


def test_csv_table_sorts_and_filters(open_page):
    page = open_page('기능/')
    first = page.locator('.csv-data tbody tr').first
    page.locator('.csv-data th .sort-button').nth(1).click()
    before = first.inner_text().split()[1]
    page.locator('.csv-data th .sort-button').nth(1).click()
    assert {before, first.inner_text().split()[1]} == {'1', '10'}  # 글자가 아니라 수로 정렬한다
    page.fill('.csv-tools input', '나')
    expect(page.locator('.csv-data tbody tr:visible')).to_have_count(1)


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
    expect(page.locator('article a.xref-doc').first).to_contain_text('그림 1')


def test_archived_page_still_works(open_page, site):
    old = next((site.out / 'v').glob('*/index.html')).parent.relative_to(site.out)
    page = open_page(f'{old}/')
    expect(page.locator('.old-version')).to_be_visible()
    page.locator('a.xref-doc').first.hover()
    expect(page.locator('.preview')).to_contain_text('지도')
    search(page, '홍타이지')
    page.press(SEARCH, 'Enter')
    page.wait_for_url(re.compile('/repo/(?!v/).*#'))


def test_libraries_load_from_cdn(open_page):
    # 주소나 무결성 해시가 틀리면 수식과 다이어그램이 원문 그대로 남는다.
    expect(open_page('cases/건주 여진/', network=True).locator('.math .katex').first).to_be_visible(timeout=20000)
    expect(open_page('cases/', network=True).locator('.mermaid svg').first).to_be_visible(timeout=20000)
