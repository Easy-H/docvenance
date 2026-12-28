// 화면 동작: 검색, 참조와 역링크의 미리보기, 표, 테마, 제안하기, 이전 판. 펼친 파일은 browser-embeds.test.js에서 본다.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { expect } from 'playwright/test';
import { commit, maker, serve } from './helpers.js';
import { address, browserTest, choose, RESULTS, search, SEARCH, site } from './browser.js';

// 칠한 말이 화면(상단 막대 아래)에 보이는가
const FOUND = () => [...(CSS.highlights.get('rs-find') || [])].some(r => {
  const b = r.getBoundingClientRect();
  return b.height && b.top >= 52 && b.bottom <= innerHeight;
});


// ---------------------------------------------------------------- 검색

browserTest('검색한 절로 가서 칠한다', async open => {
  const page = await open('긴 글/');
  await search(page, '여진족');
  await expect(page.locator(RESULTS + ' .sec').first()).toHaveText('자료');
  await page.press(SEARCH, 'Enter');
  await page.waitForFunction(FOUND);
  assert.ok(address(page).endsWith('/긴 글/#자료'));  // 검색어가 주소에 남지 않는다
  await page.keyboard.press('Escape');
  assert.ok(!await page.evaluate(() => CSS.highlights.has('rs-find')));
});

browserTest('키보드로 골라 다른 문서로 간다', async open => {
  const page = await open();
  await search(page, '여진족');
  for (const id of ['search-0', 'search-1']) {
    await page.press(SEARCH, 'ArrowDown');
    await expect(page.locator(SEARCH)).toHaveAttribute('aria-activedescendant', id);
  }
  await page.press(SEARCH, 'Enter');
  await page.waitForURL(/#/);
  await page.waitForFunction(FOUND);
  assert.ok(address(page).endsWith('/긴 글/#특수--절'));
});

browserTest('떨어진 낱말과 없는 말', async open => {
  const page = await open();
  await search(page, '𠀁 홍타이지');
  await expect(page.locator(RESULTS)).toHaveCount(1);
  await search(page, '없는말없는말');
  await expect(page.locator(RESULTS)).toHaveText('찾은 문서가 없습니다.');
});

browserTest('접어 둔 글을 펼친다', async open => {
  const page = await open('긴 글/');
  await search(page, '숨은코드말');
  await page.press(SEARCH, 'Enter');
  await page.waitForFunction(FOUND);
});

browserTest('좁은 화면의 검색', async open => {
  const page = await open('긴 글/', { viewport: { width: 390, height: 750 } });
  await page.click('[data-search-open]');
  await search(page, '여진족');
  await page.locator(RESULTS + ' a').first().click();
  await page.waitForFunction(FOUND);
  await expect(page.locator(SEARCH)).toBeHidden();
});


// ---------------------------------------------------------------- 참조와 역링크

for (const [name, text] of [['fig-map', '그림 1: 지도'], ['tbl-a', '표 설명'], ['eq-e', '(1)'], ['sec-d', '돌아간다'],
  ['fig-s', '정적 그림'], ['fig-m', '그 문서에서 볼 수 있습니다'], ['sec-c', '비교']]) {
  browserTest(`참조 미리보기: ${name}`, async open => {
    const page = await open();
    await page.locator(`article.markdown p a[href$="#${name}"]`).first().hover();
    await expect(page.locator('.preview')).toContainText(text);
    if (name === 'fig-map') await page.waitForFunction(() => document.querySelector('.preview img').naturalWidth > 0);
    if (name === 'fig-s') {
      await expect(page.locator('.preview .run-light')).toBeVisible();
      await expect(page.locator('.preview .run-dark')).toBeHidden();
    }
  });
}

browserTest('문서 미리보기', async open => {
  const page = await open();
  await page.getByRole('link', { name: '문서', exact: true }).first().hover();
  await expect(page.locator('.preview')).toContainText('건주 여진 & 부');
  await expect(page.locator('.preview')).toContainText('돌아간다');  // 첫 문단
});

for (const [name, texts] of [['표', ['이름', '10']], ['옛 표', ['행0', '전체 12행 중 처음 8행']], ['코드', ['x14 = 14', '처음 15줄']], ['그림', []]]) {
  browserTest(`파일 미리보기: ${name}`, async open => {
    const page = await open(), preview = page.locator('.preview');
    await page.getByRole('article').getByRole('link', { name, exact: true }).hover();
    await expect(preview).toBeVisible();
    for (const text of texts) await expect(preview).toContainText(text);
    if (name === '그림') await page.waitForFunction(() => document.querySelector('.preview img').naturalWidth > 0);
    if (name === '코드') await expect(preview).not.toContainText('x15');
  });
}

browserTest('손가락으로 누르면 파일은 미리 보이고 문서는 연다', async open => {
  const page = await open('', { hasTouch: true });
  await page.getByRole('link', { name: '코드', exact: true }).tap();
  await expect(page.locator('.preview')).toContainText('x0 = 0');
  await expect(page.locator('.preview-go')).toHaveText('파일 열기');
  await page.locator('a[href$="#fig-map"]').first().tap();
  await page.waitForURL(/#fig-map/);
});

browserTest('미리 볼 수 없으면 그 파일을 연다', async open => {
  const page = await open('', { hasTouch: true });
  await page.route('**/*.svg', r => r.request().resourceType() === 'image' ? r.abort() : r.continue());
  await page.getByRole('link', { name: '그림', exact: true }).tap();
  await page.waitForURL(/\.svg$/);
});

browserTest('역링크는 그 절을 열고, 인쇄하지 않는다', async open => {
  const page = await open('cases/건주 여진/');
  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('.backlinks')).toBeHidden();
  await expect(page.locator('.cited-by').first()).toBeHidden();
  await page.emulateMedia({ media: 'screen' });
  await page.locator('.backlinks li span a').first().click();
  await page.waitForURL(/#sec-c/);
});


// ---------------------------------------------------------------- 그 밖의 화면

browserTest('CSV 표의 정렬과 필터', async open => {
  const page = await open('기능/'), first = page.locator('.csv-data tbody tr').first(), button = page.locator('.csv-data th .sort-button').nth(1);
  const value = async () => (await first.innerText()).split(/\s+/)[1];
  await button.click();
  const before = await value();
  await button.click();
  assert.deepEqual(new Set([before, await value()]), new Set(['1', '10']));  // 글자가 아니라 수로 정렬한다
  await page.fill('.file-tools input', '나');
  await expect(page.locator('.csv-data tbody tr:visible')).toHaveCount(1);
});

browserTest('앞부분만 넣은 CSV 표는 찾은 범위를 알린다', async open => {
  const r = await maker()({ 'README.md': '# 가\n\n[긴 표](a.csv)\n\n[짧은 표](b.csv)\n', 'a.csv': '이름\n가\n나\n다\n', 'b.csv': '이름\n가\n나\n', 'configure.yaml': 'csv_row_limit: 2\n' });
  assert.equal(r.code, 0, r.stderr);
  const page = await open('', { network: true });
  await page.goto((await serve(r.out)).replace(/repo\/$/, 'out/'));
  const status = page.locator('.file-tools [role=status]'), inputs = page.locator('.file-tools input');
  await expect(status).toHaveText(['2행', '2행']);
  await inputs.nth(0).fill('다');
  await inputs.nth(1).fill('다');
  await expect(status).toHaveText(['0 / 2행 (처음 2행에서만 찾음)', '0 / 2행']);
  await page.emulateMedia({ media: 'print' });  // 종이에서도 잘린 표인 줄 알 수 있다
  await expect(page.locator('.csv-more')).toBeVisible();
  await expect(page.locator('.csv-more')).toHaveText('전체 3행 중 처음 2행');
  for (const hidden of [status, inputs, page.locator('.file-tools a')]) await expect(hidden.locator('visible=true')).toHaveCount(0);
});

browserTest('theme.css로 색과 폭을 바꾸고, 인쇄는 흰 바탕으로 한다', async open => {
  const r = await maker()({ 'README.md': '# 가\n\n글\n', 'a.css': ':root { --bg: #fffdf7; --content-width: 30rem; }\n', 'configure.yaml': 'theme: {css: a.css, accent: "#3949ab"}\n' });
  assert.equal(r.code, 0, r.stderr);
  const page = await open('', { network: true, colorScheme: 'light' }), at = (await serve(r.out)).replace(/repo\/$/, 'out/');
  await page.goto(at);
  const bg = color => expect(page.locator('body')).toHaveCSS('background-color', color);
  const width = () => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--content-width').trim());
  await bg('rgb(255, 253, 247)');
  assert.equal(await width(), '30rem');
  await page.click('[data-theme-toggle]');
  await bg('rgb(15, 17, 23)');  // 따로 적지 않은 어두운 테마는 기본 색 그대로다
  await page.click('[data-theme-toggle]');
  await page.emulateMedia({ media: 'print' });
  await bg('rgb(255, 255, 255)');
});

browserTest('그림이나 표 하나를 인용한다', async open => {
  const page = await open('기능/', { permissions: ['clipboard-read', 'clipboard-write'] }), dialog = page.locator('#cite-figure');
  const texts = () => dialog.locator('[data-copy] + *').allTextContents();
  await choose(page.locator('[id="값-목록"]'), '표 1 인용');
  await expect(dialog.locator('.fb-head strong')).toHaveText('표 1 인용하기');
  const [text, url, bibtex] = await texts();
  assert.match(text, /^홍길동\. 「기능」, 표 1 「값 목록」\. 『시험 연구』\. 1판\. [\d-]+ 수정\. https:\/\/owner\.github\.io\/repo\/기능\/#값-목록 \(인용한 판: (\S+)\)$/);
  assert.equal(url, text.match(/인용한 판: (\S+)\)/)[1]);
  assert.match(url, /\/repo\/v\/1\/기능\/#값-목록$/);
  const key = bibtex.match(/^@misc\{([^,]+),/)[1];
  await expect(dialog.locator('pre + p')).toContainText(`\\cite[표 1]{${key}}`);
  await dialog.locator('[data-copy]').nth(1).click();
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), url);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();

  await choose(page.locator('[id="이름별-값"]'), '그래프 1 인용');
  assert.match((await texts())[0], /, 그래프 1 「이름별 값」\./);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: '인용', exact: true }).click();  // 문서의 인용은 그대로다
  await expect(page.locator('#cite [data-copy] + p')).not.toContainText('표 1');
  await page.keyboard.press('Escape');

  // 인용한 주소는 보관한 판의 그 표로 간다. 「인용」이라는 글은 미리보기, 틀의 제목, 인쇄물에 섞이지 않는다.
  await expect(page.locator('.rs-page').first()).toHaveAttribute('title', /기준 바꾸기$/);
  await page.locator('article').getByRole('link', { name: '표 1', exact: true }).hover();
  await expect(page.locator('.preview figcaption')).toHaveText('표 1: 값 목록');
  await page.emulateMedia({ media: 'print' });
  await expect(page.locator(':is(.file-tools > a, .fig-menu, .fig-more, .fig-list, .data-date, .cite-figure):visible')).toHaveCount(0);
  await page.emulateMedia({ media: 'screen' });
  await page.goto(new URL(new URL(url).pathname.replace('/repo/', '') + new URL(url).hash, page.url().replace(/repo\/.*/, 'repo/')).href);
  await expect(page.locator('.old-version')).toBeVisible();
  await expect(page.locator('[id="값-목록"]')).toBeInViewport();
});

browserTest('그림에 딸린 것은 「⋯」 메뉴에 모은다', async open => {
  const page = await open('기능/', { viewport: { width: 360, height: 700 } }), table = page.locator('[id="값-목록"]'), graph = page.locator('[id="이름별-값"]');
  const more = page.getByRole('button', { name: '표 1 더 보기' }), list = table.locator('.fig-list');
  await expect(list).toBeHidden();
  await page.locator('h1').hover();
  await expect(more).toHaveCSS('opacity', '0');
  await table.locator('table').hover();  // 표에 마우스를 올리면 보인다
  await expect(more).toHaveCSS('opacity', '1');
  await page.locator('h1').hover();
  await expect(more).toHaveCSS('opacity', '0');
  await more.focus();
  await expect(more).toHaveCSS('opacity', '1');
  await more.click();
  await expect(more).toHaveAttribute('aria-expanded', 'true');
  await expect(list.locator('> a')).toHaveAttribute('download', '표.csv');
  await expect(list.locator('.data-date')).toBeVisible();
  const box = await list.boundingBox();
  assert.ok(box.x >= 0 && box.x + box.width <= 360, JSON.stringify(box));  // 좁은 화면에서도 넘치지 않는다
  await page.keyboard.press('Escape');
  await expect(list).toBeHidden();
  await expect(more).toBeFocused();
  await more.click();
  await graph.locator('.fig-more').click();  // 하나만 열린다
  await expect(list).toBeHidden();
  await expect(graph.locator('.fig-list')).toBeVisible();
  await page.locator('h1').click();
  await expect(page.locator('.fig-list:visible')).toHaveCount(0);
  await choose(table, '표 1 인용');
  await page.keyboard.press('Escape');  // 창을 닫으면 메뉴 단추로 돌아온다
  await expect(more).toBeFocused();
  const touch = await open('기능/', { hasTouch: true, isMobile: true, viewport: { width: 360, height: 700 } });
  await expect(touch.locator('.fig-more').first()).toHaveCSS('opacity', '1');  // 마우스가 없으면 늘 보인다
});

browserTest('판의 주소가 없으면 그림의 자리는 사이트 주소에만 붙인다', async open => {
  const make = maker();
  await make({ 'README.md': '# 가 {{x}}\n\n![**둘** "a" $x$](a.svg)\n', 'a.svg': '<svg xmlns="http://www.w3.org/2000/svg"/>', 'configure.yaml': 'number_captions: false\n' });
  commit(make.docs, '첫 판');
  const r = await make({});
  assert.equal(r.code, 0, r.stderr);
  const page = await open('', { network: true });
  await page.goto((await serve(r.out)).replace(/repo\/$/, 'out/'));
  await choose(page.locator('figure'), '인용');  // 이미지도 같은 메뉴를 쓴다
  const [text, url] = await page.locator('#cite-figure [data-copy] + *').allTextContents(), id = await page.locator('figure').getAttribute('id');
  assert.ok(text.startsWith('「가 {{x}}」, 「둘 "a"'), text);
  assert.match(text, /\(인용한 판: https:\/\/github\.com\/owner\/repo\/blob\/[0-9a-f]{40}\/README\.md\)$/);
  assert.equal(url, `https://owner.github.io/repo/#${id}`);
  await expect(page.locator('#cite-figure pre + p')).toBeHidden();
});

browserTest('테마를 기억한다', async open => {
  const page = await open('', { colorScheme: 'light' });
  await page.click('[data-theme-toggle]');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});

browserTest('고른 문장으로 제안한다', async open => {
  const page = await open();
  await page.locator('article.markdown p', { hasText: '주석이 있다' }).click({ clickCount: 3 });
  await page.getByRole('button', { name: '이 문장에 제안하기' }).click();
  await expect(page.locator('[data-fb-quote] blockquote')).toContainText('주석이 있다.');
});

browserTest('고른 문장을 인용한다', async open => {
  const page = await open();
  await page.locator('article.markdown p', { hasText: '주석이 있다' }).click({ clickCount: 3 });
  await page.getByRole('button', { name: '이 문장 인용', exact: true }).click();
  const dialog = page.locator('#cite-figure');
  await expect(dialog.locator('.fb-head strong')).toHaveText('이 문장 인용하기');
  await expect(dialog.locator('p').first()).toContainText('주석이 있다.');
  const url = await dialog.locator('p', { hasText: ':~:text=' }).last().textContent();
  assert.match(url, /\/v\/1\/.*#.*:~:text=/);
});

browserTest('인용한 주소의 텍스트 조각은 고른 문장을 가리킨다', async open => {
  const page = await open('긴 글/');
  // 낱말 가운데만 골라도 낱말 끝까지 넓힌다. 주소를 열면 그 문장이 화면에 보여야 한다.
  const picked = await page.evaluate(() => {
    const all = [...document.querySelectorAll('article.markdown p')], p = all.filter(x => x.firstChild.nodeType === 3 && x.textContent.trim().split(' ').length > 1).pop();
    const range = document.createRange();
    range.setStart(p.firstChild, 1); range.setEnd(p.firstChild, p.firstChild.length - 1);
    getSelection().removeAllRanges(); getSelection().addRange(range);
    return p.textContent.trim();
  });
  await page.getByRole('button', { name: '이 문장 인용', exact: true }).click();
  const url = await page.locator('#cite-figure p', { hasText: ':~:text=' }).last().textContent();
  const start = decodeURIComponent(url.split(':~:text=')[1].split(',')[0]);
  assert.ok(picked.startsWith(start.replace(/-$/, '')), `${start} / ${picked}`);
});

browserTest('보관한 지난 판', async open => {
  const page = await open('v/1/');
  await expect(page.locator('.old-version')).toBeVisible();
  await page.locator('a[href$="#fig-map"]').first().hover();
  await expect(page.locator('.preview')).toContainText('지도');
  await search(page, '홍타이지');
  await page.press(SEARCH, 'Enter');
  await page.waitForURL(/\/repo\/v\/1\/.*#/);  // 검색은 그 판 안에 머문다
});
