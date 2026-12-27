// 다른 표기로 찾기(search_aliases).
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { expect } from 'playwright/test';
import { chromium } from 'playwright';
import { maker, read, serve } from './helpers.js';

const FILES = { 'configure.yaml': 'search_aliases: 이름.csv\n', '이름.csv': '식별자,대표,이명,이명2\ncity,선양,심양,瀋陽\ncity,,Shen Yang,\nkim1,김철수(학자),김철수,\nkim2,김철수(화가),김철수,金喆洙\n',
  'README.md': '# 소개\n\n## 하나\n\n심양에 갔다.\n\n## 둘\n\n瀋陽의 옛 성.\n', '나.md': '# 나\n\n## 셋\n\n선양과 선양 여진.\n\n## 넷\n\n金喆洙의 그림.\n\n## 다섯\n\n김철수가 썼다.\n' };

test('잘못 적은 다른 표기 파일을 알린다', async () => {
  const run = async (yaml, more = {}) => maker()({ ...FILES, 'configure.yaml': yaml, ...more }, ['--no-stills']);
  for (const v of ['없음.csv', '이름.txt', '../밖.csv', '[a, b]']) { const r = await run(`search_aliases: ${v}\n`); assert.ok(r.code === 1 && r.stderr.includes('search_aliases에는'), v); }
  assert.ok((await run('search_aliases: 이름.csv\n', { '이름.csv': 'a,b\n1,2\n' })).stderr.includes('차례로 적은 표'));
  const none = await run('');
  assert.ok(none.page().includes('data-aliases=""') && !existsSync(join(none.out, 'assets/aliases.json')));
  const good = await maker()(FILES, ['--no-stills']);
  assert.deepEqual(JSON.parse(read(good.out, 'assets/aliases.json')), [['선양', '심양', '瀋陽', 'Shen Yang'], ['김철수(학자)', '김철수'], ['김철수(화가)', '김철수', '金喆洙']]);
});

test('적은 표기를 먼저, 다른 표기를 뒤에 보이고, 여러 대상이면 고르게 한다', async () => {
  const r = await maker()(FILES, ['--no-stills']), browser = await chromium.launch({ channel: 'chrome' });
  assert.equal(r.code, 0, r.said);
  try {
    const page = await browser.newPage(), find = async q => { await page.fill('[data-search]', q); await page.waitForTimeout(50); }, items = page.locator('.search-results li');
    await page.goto((await serve(r.out)).replace(/repo\/$/, 'out/'));
    await find('심양');
    await expect(items).toHaveCount(3);
    const texts = await items.allTextContents();
    assert.ok(texts[0].includes('심양에 갔다') && !texts[0].includes('다른 표기'), texts[0]);
    assert.ok(texts.slice(1).some(t => t.includes('瀋陽의 옛 성') && t.includes('「심양」의 다른 표기 「瀋陽」')));
    await expect(items.filter({ hasText: '옛 성' }).locator('mark')).toHaveText('瀋陽');
    await find('심양 여진');
    await expect(items).toHaveCount(1);
    await expect(items.first()).toContainText('선양 여진');
    await find('shen yang');
    await expect(items).toHaveCount(3);

    await find('김철수');
    await expect(items).toHaveCount(3);  // 적은 그대로 찾은 하나와, 고를 대상 둘
    await expect(items.first()).toContainText('썼다');
    await expect(items.filter({ hasText: '그림' })).toHaveCount(0);
    for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await expect(items).toHaveCount(2);
    await items.filter({ hasText: '金喆洙의 그림' }).locator('a').click();
    await page.waitForURL(/#/);
    assert.ok(decodeURIComponent(page.url()).endsWith('/나/#넷'), page.url());
    await expect(page.locator('article')).toContainText('金喆洙의 그림');  // 원문은 바뀌지 않는다
  } finally {
    await Promise.race([browser.close(), new Promise(done => setTimeout(done, 5000).unref())]);
  }
});
