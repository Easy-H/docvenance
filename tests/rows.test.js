// 표의 행 하나 인용하기.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import { chromium } from 'playwright';
import { expect } from 'playwright/test';
import { commit, git, maker, read, serve, writeFiles } from './helpers.js';

const pack = primaryKey => JSON.stringify({ resources: [{ path: 'a.csv', schema: { fields: [{ name: '코드' }, { name: '연도', type: 'integer' }, { name: '인구', type: 'integer' }], primaryKey } }] });
const csv = (...rows) => `코드,연도,인구\n${rows.join('\n')}\n`;
const KEY = ['코드', '연도'], ROWS = ['A01,1900,10', 'B-1,1900,30', 'B,1-1900,40', '"가 (나)/50%~#?",1900,50'], FILES = { 'README.md': '# 글\n\n[인구](a.csv)\n', 'a.csv': csv(...ROWS.slice(0, 2), ROWS[3]), 'datapackage.json': pack(KEY) };
const keyOf = r => r.page().match(/data-key="([^"]*)"/)?.[1];

async function withPage(run) {
  const browser = await chromium.launch({ channel: 'chrome' }), errors = [];
  try {
    const page = await browser.newPage({ reducedMotion: 'reduce' });
    page.on('pageerror', e => errors.push(e.message));
    await run(page);
  } finally {
    await Promise.race([browser.close(), new Promise(done => setTimeout(done, 5000).unref())]);
  }
  assert.deepEqual(errors, []);
}

test('기본 키로 모든 행을 가려낼 수 있는 표에만 붙인다', async () => {
  const make = maker(), args = ['--no-stills'];
  assert.equal(keyOf(await make(FILES, args)), '0,1');
  assert.equal(keyOf(await make({ 'datapackage.json': pack(['연도', '코드']) }, args)), '1,0');
  assert.equal(keyOf(await make({ 'datapackage.json': pack('없음') }, args)), undefined);
  assert.equal(keyOf(await make({ 'datapackage.json': pack(undefined) }, args)), undefined);
  // 보이지 않는 행에서 겹쳐도 붙이지 않는다. 표기만 다른 수는 같은 값이다.
  for (const bad of ['A01,01900,1', ',1900,1']) assert.equal(keyOf(await make({ 'datapackage.json': pack(KEY), 'configure.yaml': 'csv_row_limit: 1\n', 'a.csv': csv(ROWS[0], bad) }, args)), undefined, bad);
});

test('기본 키를 적거나 빌더를 올려도 새 판이 생기지 않고, 전에 보관한 판이면 최신 행 링크라고 알린다', async () => {
  const make = maker(), archive = join(make.top, 'archive'), args = ['--no-stills', '--archive', archive], count = () => JSON.parse(read(archive, 'index.json'))['.'].length;
  const parts = r => JSON.parse(r.page().match(/data-parts="([^"]*)"/)[1].replaceAll('&quot;', '"'));
  const step = async files => { writeFiles(make.docs, files); commit(make.docs, '고침'); const r = await make({}, args); assert.equal(r.code, 0, r.said); return r; };
  assert.equal(parts(await step({ ...FILES, 'datapackage.json': pack(undefined) })).rows, undefined);
  const was = count(), later = await step({ 'datapackage.json': pack(KEY) }), page0 = later.page();
  assert.deepEqual([count(), keyOf(later), parts(later).rows], [was, '0,1', undefined]);
  assert.equal(parts(await step({ 'a.csv': csv(...ROWS.slice(0, 2)) })).rows, true);
  assert.equal(count(), was + 1);
  await withPage(async page => {
    writeFiles(make.out, { 'index.html': page0 });  // 앞에서 만든 페이지
    await page.goto((await serve(make.out)).replace(/repo\/$/, 'out/'));
    await page.locator('tbody tr').first().hover();
    await page.locator('.row-cite').first().click();
    await expect(page.locator('#cite-figure strong', { hasText: '최신 행 링크' })).toBeVisible();
    await expect(page.locator('#cite-figure [data-copy] + p').nth(1)).toHaveText(/repo\/#인구-row-A01-1900$/);
  });
});

for (const how of ['타임머신', '판 보관']) {
  test(`정렬하고 다른 판에서 행을 더해도, 인용한 판의 같은 행이 열린다: ${how}`, async () => {
    const make = maker(), args = ['--no-stills', ...(how === '판 보관' ? ['--archive', join(make.top, 'archive')] : [])];
    writeFiles(make.docs, { ...FILES, 'configure.yaml': `time_machine: ${how === '타임머신'}\n` });
    commit(make.docs, '첫 판');
    const site = 'https://owner.github.io/repo/', first = await make({}, args);
    assert.equal(first.code, 0, first.said);
    await withPage(async page => {
      const base = (await serve(make.out)).replace(/repo\/$/, 'out/'), now = page.locator('tr.row-now'), urls = [];
      await page.goto(base);
      await page.locator('th button', { hasText: '인구' }).click({ clickCount: 2, delay: 20 });
      for (const n of [50, 30, 10]) {
        const row = page.locator('tbody tr', { hasText: new RegExp(`${n}$`) });
        await row.hover();
        await row.locator('.row-cite').click();
        const [text, url] = await page.locator('#cite-figure [data-copy] + p').allTextContents();
        assert.ok(text.includes('표 1 「인구」, 행 「') && text.includes(url), text);
        await expect(page.locator('#cite-figure strong', { hasText: '최신 행 링크' })).toHaveCount(0);
        urls.push([n, url]);
        await page.keyboard.press('Escape');
        await expect(page.locator('#cite-figure')).toBeHidden();
      }
      assert.ok(urls[2][1].endsWith('#인구-row-A01-1900') && urls[1][1].endsWith('#인구-row-B~11-1900'), urls.join('\n'));

      writeFiles(make.docs, { 'a.csv': csv('C,1900,99', ROWS[2], 'B-1,1900,31', 'A01,1900,20') });
      commit(make.docs, '고침');
      await make({}, args);
      for (const [n, url] of urls) {
        assert.ok(url.startsWith(site) && url !== site, url);
        for (const to of [url, new URL(url).href]) {
          await page.goto('about:blank');
          await page.goto(to.replace(site, base));
          await expect(now).toHaveCount(1);
          await expect(now.locator('td').last()).toHaveText(String(n));
        }
      }
      // 최신 문서에서는 지금 값이 나오고, 구분 기호가 든 다른 행과 헷갈리지 않는다.
      await page.goto('about:blank');
      await page.goto(`${base}#인구-row-B-1~11900`);
      await expect(now.locator('td').last()).toHaveText('40');
      await page.evaluate(() => { location.hash = '인구-row-Z-1900'; });
      await expect(page.locator('.row-missing')).toContainText('「Z, 1900」');
      await expect(now).toHaveCount(0);
      await page.evaluate(() => { location.hash = '없는표-row-Z'; });
      await expect(page.locator('.row-missing')).toContainText('그 표가 없습니다');
      // 키보드로 고른다.
      await page.locator('.row-cite').first().focus();
      await page.keyboard.press('ArrowDown');
      await expect(page.locator('.row-cite').nth(1)).toBeFocused();
      await page.keyboard.press('Enter');
      await expect(page.locator('#cite-figure')).toContainText('행 「B, 1-1900」');
    });
  });
}
