// 화면 동작: 펼친 파일(지도, 그래프, 악보, 3D 모델 등)과 밖에서 불러오는 라이브러리.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { expect } from 'playwright/test';
import { browserTest, choose, site } from './browser.js';
import { maker, serve } from './helpers.js';

const SLOW = { timeout: 30_000 };  // 라이브러리를 불러오는 시간
const ready = (page, count) => expect(page.locator('.js-run.ready')).toHaveCount(count, SLOW);
const boxOf = (page, name) => page.locator(`[id="${name}"] .js-run`);
const isReady = box => expect(box).toHaveClass(/ready/, SLOW);
const link = (page, name) => page.locator('article').getByRole('link', { name, exact: true });
const height = async box => (await box.boundingBox()).height;

browserTest('지도', async open => {
  const page = await open('기능/', { network: true }), box = boxOf(page, '주요-유적');
  await isReady(box);
  await ready(page, await page.locator('.js-run').count());  // 늦게 끝나면 밑의 글이 밀려 마우스를 올린 링크가 움직인다
  await expect(box.locator('.run-fallback')).toBeHidden();
  await box.locator('path[aria-label="졸본"]').press('Enter');
  await expect(box.locator('.leaflet-popup-content')).toContainText('세기');
  await page.keyboard.press('Escape');
  await link(page, '그림 1').hover();
  await expect(page.locator('.preview .run-light img')).toBeVisible();  // 본문 지도의 미리보기는 정적 그림
  await page.getByRole('link', { name: '지도 파일' }).hover();
  await expect(page.locator('.preview .rs-map path[aria-label="국내성"]')).toBeVisible(SLOW);
  assert.ok(await page.evaluate(() => document.querySelector('.preview').getBoundingClientRect().bottom <= innerHeight));
  await page.emulateMedia({ media: 'print' });
  await expect(box.locator('.run-out')).toBeHidden();
  await expect(box.locator('.run-light img')).toBeVisible();
});

browserTest('그래프', async open => {
  const page = await open('기능/', { network: true, colorScheme: 'light' }), box = boxOf(page, '이름별-값'), bars = box.locator('.run-out .mark-rect path');
  await isReady(box);
  await expect(bars).toHaveCount(3);
  assert.equal(await bars.first().getAttribute('fill'), '#257de0');
  await page.click('[data-theme-toggle]');
  await expect(bars.first()).toHaveAttribute('fill', '#338ced');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await link(page, '그래프 파일').hover();
  await expect(page.locator('.preview .mark-rect path')).toHaveCount(3, SLOW);
  await page.emulateMedia({ media: 'print' });
  await page.evaluate(() => { document.querySelector('article').style.width = '500px'; });  // 종이는 화면보다 좁다
  assert.ok((await box.locator('.run-out svg').first().boundingBox()).width <= 500);
});

browserTest('그래프의 데이터 보기', async open => {
  const page = await open('기능/'), box = page.locator('[id="이름별-값"]'), button = box.locator('.graph-data-button');  // 그래프 라이브러리를 불러오지 못해도 된다
  await expect(box.locator('.data-date')).toHaveText(/^데이터 \d{4}-\d\d-\d\d 수정$/);
  await choose(box, '데이터 보기');
  await expect(button).toHaveAttribute('aria-expanded', 'true');
  await expect(box.locator('.graph-data tbody tr')).toHaveCount(3);
  await expect(box.locator('.graph-data th')).toHaveText(['이름', '값']);
  await expect(box.locator('.graph-data-note')).toHaveCount(0);
  await expect(box.locator('.graph-data a')).toHaveAttribute('download', '표.csv');
  await box.locator('.graph-data input').fill('나');
  await expect(box.locator('.graph-data tbody tr:visible')).toHaveCount(1);
  await page.click('[data-theme-toggle]');  // 그래프를 다시 그려도 표는 그대로다
  await expect(box.locator('.graph-data tbody tr:visible')).toHaveCount(1);
  await link(page, '그래프 1').hover();
  await expect(page.locator('.preview')).toBeVisible();
  await expect(page.locator('.preview :is(.graph-data, .fig-menu)')).toHaveCount(0);
  await choose(box, '데이터 닫기');
  await expect(box.locator('.graph-data')).toBeHidden();
});

browserTest('그래프의 데이터: 직접 적은 값, 여러 파일, 행 수, 오류', async open => {
  const r = await maker()({ 'configure.yaml': 'csv_row_limit: 2\n', 'README.md': '# 가\n\n[하나](c/a.vl.json)\n\n[둘](c/b.vg.json)\n\n[셋](c/c.vl.json)\n', 'd/긴 표.csv': '\ufeffx,y\n1,"a,b"\n2,c\n3,d\n', 'd/e.json': '{"rows": [{"p": 1}, {"p": null, "q": {"r": 2}}]}',
    'c/a.vl.json': JSON.stringify({ layer: [{ data: { url: '../d/긴 표.csv' }, mark: 'bar', encoding: { x: { aggregate: 'sum', field: 'x' } } }, { data: { values: [{ 값: '<b>' }, { 값: 0 }] }, mark: 'rule' }, { data: { url: '../d/긴 표.csv' }, mark: 'line' }] }),
    'c/b.vg.json': JSON.stringify({ data: [{ name: 'k', url: '../d/e.json', format: { type: 'json', property: 'rows' } }], marks: [] }),
    'c/c.vl.json': JSON.stringify({ data: { sequence: { start: 0, stop: 3 } }, mark: 'point' }) }, ['--no-stills']);
  assert.equal(r.code, 0, r.stderr);
  const page = await open('', { network: true });
  await page.goto((await serve(r.out)).replace(/repo\/$/, 'out/'));
  const cells = box => box.locator('.graph-data tbody tr').evaluateAll(rows => rows.map(tr => [...tr.cells].map(c => c.textContent)));
  const [one, two, three] = ['하나', '둘', '셋'].map(name => page.locator(`[id="${name}"]`));
  await choose(one, '데이터 보기');
  await expect(one.locator('.graph-data table')).toHaveCount(2);  // 같은 파일은 한 번만
  assert.deepEqual(await cells(one), [['1', 'a,b'], ['2', 'c'], ['<b>'], ['0']]);
  await expect(one.locator('.csv-more')).toHaveText('전체 3행 중 처음 2행');
  await expect(one.locator('.graph-data-note')).toContainText('계산한 값');
  await page.route('**/e.json', route => route.abort());
  await choose(two, '데이터 보기');
  await expect(two.locator('.graph-data')).toContainText('읽지 못했습니다');
  await page.unroute('**/e.json');
  await choose(two, '데이터 보기');
  await expect(two.locator('.graph-data table')).toHaveCount(1);
  assert.deepEqual(await cells(two), [['1', ''], ['', '{"r":2}']]);
  await expect(two.locator('.graph-data')).toHaveCount(1);
  await expect(three.locator('.graph-data-button')).toHaveCount(0);  // 표로 보일 데이터가 없다
});

browserTest('틀 안의 웹 페이지', async open => {
  const page = await open('기능/', { colorScheme: null }), box = boxOf(page, '기준-바꾸기'), inside = box.frameLocator('iframe');
  await isReady(box);
  await expect(inside.locator('#out')).toHaveText('2 이상: 2개');
  assert.equal(await height(box.locator('iframe')), 260);
  await inside.locator('input').fill('5');
  const dark = () => document.querySelector('.rs-page').contentWindow.matchMedia('(prefers-color-scheme: dark)').matches;
  const before = await page.evaluate(dark);
  await page.click('[data-theme-toggle]');
  await expect.poll(() => page.evaluate(dark)).toBe(!before);
  // Safari는 안쪽 문서의 color-scheme이 틀과 다르면 바탕을 기기의 테마로 칠해 글자가 안 보인다.
  const schemes = await page.evaluate(() => { const f = document.querySelector('.rs-page'); return [f.style.colorScheme, f.contentDocument.documentElement.style.colorScheme]; });
  assert.deepEqual(schemes, Array(2).fill(before ? 'light' : 'dark'));
  await expect(inside.locator('#out')).toHaveText('5 이상: 1개');  // 테마를 바꿔도 읽는 사람이 바꾼 값은 남는다
  await page.getByRole('link', { name: '페이지 파일' }).hover();
  await expect(page.locator('.preview').frameLocator('iframe').locator('#out')).toHaveText('2 이상: 2개');
  await page.emulateMedia({ media: 'print' });
  await expect(box.locator('.run-out')).toBeHidden();
  await expect(box.locator('.run-light img')).toBeVisible();
});

browserTest('한 가지 테마만 생각한 웹 페이지는 그대로 둔다', async open => {
  const page = await open('기능/', { colorScheme: 'dark' });
  await page.route('**/charts/*.html', r => r.fulfill({ contentType: 'text/html', body: '<!doctype html><p>밝은 바탕만 생각한 페이지</p>' }));
  await page.reload();
  await page.waitForFunction(() => document.querySelector('.rs-page')?.closest('.js-run').classList.contains('ready'));
  assert.equal(await page.evaluate(() => document.querySelector('.rs-page').contentDocument.documentElement.style.colorScheme), '');
});

for (const [body, expected] of [['height: 100vh', 480], ['height: 900px', 916]]) {
  browserTest(`틀의 높이: ${body}`, async open => {
    const page = await open('기능/');
    await page.route('**/charts/*.html', r => r.fulfill({ contentType: 'text/html', body: `<!doctype html><style>body { ${body} }</style>` }));
    await page.reload();
    await page.waitForFunction(h => document.querySelector('.rs-page')?.offsetHeight === h, expected);
    await sleep(500);
    assert.equal(await height(page.locator('.rs-page')), expected);
  });
}

browserTest('악보, 구조식, 화학식', async open => {
  const page = await open('형식/', { network: true, colorScheme: 'light' });
  await ready(page, 4);
  await expect(page.locator('p .math .katex')).toHaveCount(2, SLOW);
  assert.equal(await page.locator('.katex-error').count(), 0);
  const inks = () => Promise.all([['짧은-가락', '.abcjs-note path'], ['짧은-노래', 'path.vf-notehead']].map(([name, el]) =>
    page.locator(`[id="${name}"] .run-out ${el}`).first().evaluate(e => { const s = getComputedStyle(e); return s.fill === 'none' ? s.stroke : s.fill; })));
  assert.deepEqual(await inks(), Array(2).fill('rgb(31, 35, 40)'));
  await page.click('[data-theme-toggle]');
  await ready(page, 4);
  for (const ink of await inks()) assert.notEqual(ink, 'rgb(31, 35, 40)');
  await expect(page.locator('[id="약의-구조"] .run-out svg')).toHaveCount(2);
  await link(page, '악보 파일').hover();
  await expect(page.locator('.preview .abcjs-note').first()).toBeVisible(SLOW);
  await link(page, '구조식 파일').hover();
  await expect(page.locator('.preview .rs-mol svg')).toHaveCount(2, SLOW);
});

// 여러 판이 함께 쓰는 파일(v/_objects)이 제자리에서 열리는지 본다.
browserTest('보관한 판의 지도와 펼친 파일', async open => {
  const kept = JSON.parse(readFileSync(join(site.out, 'v/index.json'), 'utf8'));
  for (const [name, draws] of [['기능', '.rs-map path[aria-label="국내성"]'], ['자료', '.rs-map path[aria-label="출발지"]']]) {
    const page = await open('', { network: true }), missing = [], used = [];
    page.on('response', r => {
      if (!r.url().includes('/v/')) return;
      (r.ok() || r.status() === 304 || r.status() === 206 ? used : missing).push(r.url());
    });
    await page.goto(`${page.url()}v/${kept[name].at(-1).version}/${encodeURIComponent(name)}/`);
    await expect(page.locator(draws).first()).toBeAttached(SLOW);
    if (name === '자료') await expect(page.locator('[id="두-쪽-문서"] canvas')).toBeAttached(SLOW);
    assert.deepEqual(missing, []);
    for (const f of ['site.js', 'map.js', 'land.json']) assert.ok(used.some(u => u.includes('/v/_objects/') && u.includes(`/${f}`)), f);
  }
});

browserTest('PDF, 관계도, 지도, 소리와 영상', async open => {
  const page = await open('자료/', { network: true, colorScheme: 'light' });
  await ready(page, 8);
  const paper = page.locator('[id="두-쪽-문서"]'), tools = paper.locator('.file-tools');
  await expect(tools).toContainText('2 / 2');  // 주소의 #page=2
  await expect(paper.getByRole('button', { name: '다음 쪽' })).toBeDisabled();
  await paper.getByRole('button', { name: '이전 쪽' }).click();
  await expect(tools).toContainText('1 / 2');
  await expect(paper.locator('canvas')).toHaveAttribute('aria-label', '두 쪽 문서 1쪽');
  await page.click('[data-theme-toggle]');
  await expect(tools).toContainText('1 / 2');  // 테마를 바꿔도 읽던 쪽에 있다
  const nodes = page.locator('[id="인물-관계"] .run-out g.node');
  await expect(nodes).toHaveCount(4, SLOW);
  const ink = await nodes.evaluateAll(els => els.map(e => getComputedStyle(e.querySelector('text')).fill));
  assert.ok(ink[2] === 'rgb(31, 35, 40)' && ink[0] !== ink[2], ink.join());  // 칠한 도형 안의 글은 바탕에 맞춘다
  // 화면이 움직이는 동안에는 아래의 링크가 마우스 밑에서 빠져나간다
  await page.locator('[id="답사-지점"] .rs-map path[aria-label="출발지"]').evaluate(e => e.focus({ preventScroll: true }));
  await page.keyboard.press('Enter');
  const popup = page.locator('[id="답사-지점"] .leaflet-popup-content');
  await expect(popup).toContainText('첫날 아침');
  assert.ok(!(await popup.innerText()).includes('styleUrl'));
  const seconds = await page.evaluate(() => Promise.all([...document.querySelectorAll('.rs-media > :first-child')].map(m =>
    m.readyState ? m.duration : new Promise(r => { m.onloadedmetadata = () => r(m.duration); }))));
  assert.equal(seconds.length, 2);
  for (const s of seconds) assert.ok(Math.abs(s - 1) < .2, String(s));
  await ready(page, 8);
  await page.keyboard.press('Escape');
  for (const [name, inside] of [['PDF 파일', 'canvas'], ['소리 파일', 'audio'], ['영상 파일', 'video'], ['관계 파일', 'svg g.node'], ['길 파일', '.rs-map path[aria-label="쉼터"]']]) {
    await link(page, name).hover();
    await expect(page.locator(`.preview ${inside}`).first()).toBeVisible(SLOW);
  }
  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('[id="짧은-소리"] .print-only')).toHaveText('소리 파일: 소리.mp3');
  await expect(page.locator('[id="짧은-소리"] audio')).toBeHidden();
  await expect(paper.locator('.run-light img')).toBeVisible();
});

browserTest('3D 모델을 돌려 본다', async open => {
  const page = await open('자료/', { network: true, colorScheme: 'light' }), viewOf = name => page.locator(`[id="${name}"] .run-out .rs-3d`);
  await ready(page, 8);
  for (const name of ['돌기둥', '탑-모형', '단백질-나선']) {
    const view = viewOf(name);
    await view.scrollIntoViewIfNeeded();
    const before = await view.screenshot();
    await view.focus();
    for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowRight');
    await sleep(200);
    assert.ok(!before.equals(await view.screenshot()), name);
  }
  await page.click('[data-theme-toggle]');
  await ready(page, 8);
  // 누르기 전에는 휠이 화면을 내린다
  await viewOf('탑-모형').scrollIntoViewIfNeeded();
  await viewOf('탑-모형').hover();
  const top = await page.evaluate(() => scrollY);
  await page.mouse.wheel(0, -200);
  await page.waitForFunction(top => scrollY < top, top);
  await link(page, '3D 파일').hover();
  await expect(page.locator('.preview .rs-3d canvas')).toBeVisible(SLOW);
});

browserTest('큰 3D 모델은 누르면 열린다', async open => {
  const page = await open('자료/', { network: true });
  await ready(page, 8);
  await page.evaluate(() => {
    const at = [...document.querySelectorAll('.js-run')].find(b => b.closest('#탑-모형'));
    if (at.rsClear) at.rsClear();
    at.querySelector('.run-out').replaceChildren();
    at.classList.remove('ready');
    at.dataset.wait = '7';
    window.rsRenderEmbeds();
  });
  const box = boxOf(page, '탑-모형');
  await expect(box.locator('.run-fallback')).toBeVisible();
  await box.getByRole('button', { name: '3D로 돌려 보기 (7MB)' }).click();
  await isReady(box);
  assert.equal(await box.getByRole('button').count(), 0);
});

for (const name of ['주요-유적', '이름별-값']) {
  browserTest(`인터넷이 없으면 정적 그림을 보인다: ${name}`, async open => {
    const box = boxOf(await open('기능/'), name);
    await expect(box.locator('.run-note')).toBeVisible();
    await expect(box.locator('.run-light :is(img, svg)').first()).toBeVisible();
  });
}

browserTest('수식과 다이어그램 라이브러리', async open => {
  // 주소나 무결성 해시가 틀리면 수식과 다이어그램이 원문 그대로 남는다.
  await expect((await open('cases/건주 여진/', { network: true })).locator('.math .katex').first()).toBeVisible(SLOW);
  await expect((await open('cases/', { network: true })).locator('.mermaid svg').first()).toBeVisible(SLOW);
  // 수식이 없는 문서에서 다른 문서의 수식을 미리 보면 KaTeX를 그때 불러온다.
  const page = await open('', { network: true });
  await page.locator('a[href$="#eq-e"]').first().hover();
  await expect(page.locator('.preview .katex').first()).toBeVisible(SLOW);
});
