// 철칙 6번: 핵심 연구 기능은 정적 호스팅만으로 동작한다. 접수처와 바깥 서비스 없이 되는지, 인용한 판이 남는지 본다.
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { chromium } from 'playwright';
import { expect } from 'playwright/test';
import { filesIn } from '../site/archive.js';
import { RESULTS, search } from './browser.js';
import { commit, git, maker, read, serve, writeFiles } from './helpers.js';

const RELAY = 'https://relay.example.com', WITH = ['--no-stills', '--endpoint', RELAY], SITE = 'https://owner.github.io/repo/';
const FILES = { 'README.md': '# 인구 연구\n\n가 지역에는 10명이 살았다.\n\n[인구](a.csv)\n', '사유.md': '# 고친 까닭\n', 'a.csv': '코드,인구\nA,10\n', 'datapackage.json': JSON.stringify({ resources: [{ path: 'a.csv', schema: { fields: [{ name: '코드' }, { name: '인구', type: 'integer' }], primaryKey: '코드' } }] }),
  'configure.yaml': 'time_machine: true\ncorrections:\n  - {doc: README.md, type: correction, date: 2026-01-02, notice: 사유.md}\n' };

/** 사이트를 열고, 바깥으로 나간 요청을 [방법, 주소]로 모은다. 접수처만 흉내 내고 나머지는 모두 막는다. */
async function visit(out, run) {
  const base = (await serve(out)).replace(/repo\/$/, 'out/'), browser = await chromium.launch({ channel: 'chrome' }), outside = [], errors = [];
  try {
    const page = await browser.newPage({ reducedMotion: 'reduce' });
    page.on('pageerror', e => errors.push(e.message));
    page.on('request', r => { if (/^https?:/.test(r.url()) && !r.url().startsWith(new URL(base).origin)) outside.push([r.method(), r.url()]); });
    await page.route(u => !u.href.startsWith(new URL(base).origin), route => route.request().url().startsWith(RELAY)
      ? route.fulfill({ status: 200, headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' }, json: { url: 'https://github.com/owner/repo/issues/1' } }) : route.abort());
    await page.goto(base);
    await run(page, base, outside);
  } finally {
    await Promise.race([browser.close(), new Promise(done => setTimeout(done, 5000).unref())]);
  }
  assert.deepEqual(errors, []);
}

/** 검색, 인용, 행 인용, 내려받기, 이전 판 비교 */
async function research(page) {
  await expect(page.locator('article')).toContainText('20명이 살았다');
  await expect(page.locator('.csv-data td').last()).toHaveText('20');
  await expect(page.locator('article, main').first()).toContainText('고친 까닭');
  await page.click('[data-cite]');
  await expect(page.locator('#cite')).toContainText('인용한 판: https://');
  await page.keyboard.press('Escape');
  await page.locator('.csv-data tbody tr').first().hover();
  await page.locator('.row-cite').first().click();
  await expect(page.locator('#cite-figure')).toContainText('-row-A');
  await page.keyboard.press('Escape');
  const [file] = await Promise.all([page.waitForEvent('download'), page.evaluate(() => [...document.querySelectorAll('article a[download]')].find(a => /a\.csv$/.test(a.href)).click())]);
  assert.match(readFileSync(await file.path(), 'utf8'), /A,20/);
  await search(page, '살았다');
  await expect(page.locator(RESULTS).first()).toContainText('인구 연구');
  await page.keyboard.press('Escape');
  await page.click('[data-tm]');
  await page.locator('.tm-list button, .tm-list a').last().click();
  await expect(page.locator('article')).toContainText('10명이 살았다');
}

async function twice() {
  const make = maker();
  writeFiles(make.docs, FILES);
  commit(make.docs, '첫 판');
  writeFiles(make.docs, { 'README.md': FILES['README.md'].replace('10명', '20명'), 'a.csv': '코드,인구\nA,20\n' });
  commit(make.docs, '둘째 판');
  return make;
}

test('접수처를 적지 않으면 제안하기가 없고, 바깥이 모두 막혀도 읽고 인용하고 비교한다', async () => {
  const make = await twice(), r = await make({}, ['--no-stills']);
  assert.equal(r.code, 0, r.said);
  for (const f of filesIn(r.out).filter(f => f.endsWith('.html'))) assert.doesNotMatch(read(r.out, f), /data-fb-(open|form)|workers\.dev|relay\.example|data-endpoint="[^"]/, f);
  await visit(r.out, async (page, base, outside) => {
    await research(page);
    assert.deepEqual(outside, []);
  });
});

test('접수처는 제안을 보낼 때 한 번만 부른다', async () => {
  const make = await twice(), r = await make({}, WITH);
  assert.equal(r.code, 0, r.said);
  await visit(r.out, async (page, base, outside) => {
    const calls = () => outside.filter(([method, url]) => method !== 'OPTIONS' && url.startsWith(RELAY));
    await research(page);
    assert.deepEqual(calls(), []);
    await page.goto('about:blank');
    await page.goto(base);
    await page.locator('[data-fb-open]').first().click();
    await page.locator('[name=body]').fill('고칠 곳이 있습니다');
    await page.locator('form button[type=submit]').click();
    await expect(page.locator('[data-fb-status]')).toContainText('접수되었습니다');
    assert.deepEqual(calls(), [['POST', `${RELAY}/submit`]]);
  });
});

test('10명을 인용한 뒤 20명으로 고치고 설명까지 바꿔도, 인용한 주소마다 그때의 값이 열린다', async () => {
  const make = maker(), archive = join(make.top, 'archive'), kept = [];
  const step = async files => {
    writeFiles(make.docs, files);
    commit(make.docs, '고침');
    const r = await make({}, ['--no-stills', '--archive', archive]);
    assert.equal(r.code, 0, r.said);
    const path = r.page().match(new RegExp(`인용한 판: ${SITE}(v/[^/]+/)`))[1];
    kept.push([path, read(make.out, path, 'index.html')]);
  };
  await step(FILES);
  await step({ 'README.md': FILES['README.md'].replace('10명', '20명'), 'a.csv': '코드,인구\nA,20\n' });
  await step({ 'README.md': FILES['README.md'].replace('10명이 살았다', '20명이 살았다고 본다') });
  assert.equal(new Set(kept.map(([p]) => p)).size, 3);
  for (const [i, [path, html]] of kept.entries()) assert.equal(read(make.out, path, 'index.html'), html, `${i + 1}번째 판`);
  for (const [i, words] of [[0, ['10명이 살았다.', '>10<']], [1, ['20명이 살았다.', '>20<']], [2, ['20명이 살았다고 본다.', '>20<']]]) for (const w of words) assert.ok(kept[i][1].includes(w), `${i + 1}번째 판: ${w}`);
});

test('숨긴 커밋의 값은 어느 파일에도 나오지 않는다', async () => {
  const make = maker();
  for (const n of ['10', '98765', '20']) {
    writeFiles(make.docs, { ...FILES, 'README.md': FILES['README.md'].replace('10명', `${n}명`), 'a.csv': `코드,인구\nA,${n}\n` });
    commit(make.docs, `판${n}`);
  }
  const has = r => filesIn(r.out).filter(f => statSync(join(r.out, f)).isFile() && read(r.out, f).includes('98765')), bad = git(make.docs, 'rev-parse', 'HEAD^').toString().slice(0, 10);
  assert.ok(has(await make({}, ['--no-stills'])).length);  // 숨기지 않으면 이전 판에 있다
  const r = await make({ 'configure.yaml': `time_machine:\n  hide_commits: ["${bad}"]\n` }, ['--no-stills']);
  assert.equal(r.code, 0, r.said);
  assert.deepEqual(has(r), []);
  assert.ok(!filesIn(r.out).some(f => statSync(join(r.out, f)).isFile() && read(r.out, f).includes(bad)));
});
