// 제안을 받는 방법: configure.yaml의 feedback과 --endpoint, 접수처 없이 GitHub의 새 이슈 화면을 여는 github-url.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import { chromium, expect } from 'playwright/test';
import { commit, maker, read, serve, writeFiles } from './helpers.js';

const A = 'https://a.example.com', B = 'https://b.example.com';
const relay = url => `feedback:\n  endpoint: ${url}\n`;
const endpointOf = html => html.match(/data-endpoint="([^"]*)" data-fb-via="([^"]*)"/).slice(1);

test('configure.yaml의 접수처를 쓰고, --endpoint가 있으면 그것이 먼저다', async () => {
  const make = maker();
  let r = await make({ 'README.md': '# 가\n', 'configure.yaml': relay(`${A}/`) });
  assert.equal(r.code, 0, r.said);
  assert.deepEqual(endpointOf(r.page()), [A, 'relay']);
  assert.ok(r.page().includes('name="consent"') && !r.page().includes('GitHub에서 등록하기'));
  r = await make({}, ['--endpoint', B]);
  assert.deepEqual(endpointOf(r.page()), [B, 'relay']);
});

test('github-url은 접수처 없이 제안하기를 넣고, 접수처가 있으면 쓰지 않는다', async () => {
  const make = maker();
  let r = await make({ 'README.md': '# 가\n', 'configure.yaml': 'feedback:\n  mode: github-url\n' });
  assert.equal(r.code, 0, r.said);
  assert.deepEqual(endpointOf(r.page()), ['', 'github-url']);
  assert.ok(r.page().includes('GitHub에서 등록하기') && !r.page().includes('name="consent"'));
  assert.doesNotMatch(r.page(), /(relay|github):(start|end)/);
  r = await make({}, ['--endpoint', B]);
  assert.deepEqual(endpointOf(r.page()), [B, 'relay']);
});

test('feedback의 잘못된 값은 알리고 제안하기를 넣지 않는다', async () => {
  const r = await maker()({ 'README.md': '# 가\n', 'configure.yaml': 'feedback:\n  mode: issue\n  endpoint: relay.example.com\n' });
  assert.equal(r.code, 1);
  assert.match(r.said, /feedback\.mode/);
  assert.match(r.said, /feedback\.endpoint/);
  assert.ok(!r.page().includes('data-fb-form'));
});

test('접수처를 바꾸면 판을 새로 내지 않아도 기본 주소와 /beta/에 바로 적용된다', async () => {
  const make = maker(), args = ['--no-stills', '--archive', join(make.top, 'archive')];
  const step = async config => {
    writeFiles(make.docs, { 'README.md': '# 가\n', 'configure.yaml': config });
    commit(make.docs, '고침');
    const r = await make({}, args);
    assert.equal(r.code, 0, r.said);
    return r;
  };
  await step('version: 1\n');
  const frozen = read(make.out, 'v/1/index.html');
  for (const url of [A, B]) {
    const r = await step(`version: 1\n${relay(url)}`);
    assert.deepEqual(endpointOf(r.page()), [url, 'relay']);
    assert.deepEqual(endpointOf(read(make.out, 'beta/index.html')), [url, 'relay']);
    assert.equal(read(make.out, 'v/1/index.html'), frozen);  // 보관한 판은 발행할 때의 것
  }
});

test('github-url로 제안하면 내용을 채운 새 이슈 화면을 연다', async () => {
  const r = await maker()({ 'README.md': '# 가\n\n본문.\n', 'configure.yaml': 'feedback:\n  mode: github-url\n' }, ['--no-stills']);
  assert.equal(r.code, 0, r.said);
  const base = (await serve(r.out)).replace(/repo\/$/, 'out/'), browser = await chromium.launch({ channel: 'chrome' });
  try {
    const context = await browser.newContext({ permissions: ['clipboard-read', 'clipboard-write'] });
    const listed = [];
    // 바깥은 모두 막는다. 이슈 목록은 라벨 없이 읽고 본문의 표시로 고른다.
    await context.route(url => !url.href.startsWith(new URL(base).origin), route => {
      const url = route.request().url();
      if (!url.startsWith('https://api.github.com/')) return route.abort();
      listed.push(url);
      return route.fulfill({ json: [{ number: 3, title: '[제안] 가', html_url: 'https://github.com/owner/repo/issues/3', created_at: '2026-01-01T00:00:00Z', body: '<!-- doc: README.md -->' }] });
    });
    const page = await context.newPage();
    await page.addInitScript(() => { window.opened = []; window.open = url => { window.opened.push(url); }; });
    await page.goto(base);
    await expect(page.locator('[data-fb-list] a')).toHaveText('가 #3');
    assert.ok(listed.length && listed.every(url => !url.includes('labels=')));

    await page.locator('[data-fb-open]').first().click();
    await page.locator('[name=body]').fill('고칠 곳 & 100% #1');
    await page.locator('[name=evidence]').fill('사료 3쪽');
    await page.locator('form button[type=submit]').click();
    const [url] = await page.evaluate(() => window.opened), made = new URL(url);
    assert.equal(made.origin + made.pathname, 'https://github.com/owner/repo/issues/new');
    assert.equal(made.searchParams.get('title'), '[제안] 가');
    assert.match(made.searchParams.get('body'), /### 제안 내용\n\n고칠 곳 & 100% #1\n\n### 근거 자료\n\n사료 3쪽\n\n<!-- doc: README\.md -->$/);
    await expect(page.locator('[name=body]')).toHaveValue('고칠 곳 & 100% #1');

    // 긴 글은 주소에 담지 않고 복사해 둔다.
    const long = '긴 글. '.repeat(300).trim();
    await page.locator('[name=body]').fill(long);
    await page.locator('form button[type=submit]').click();
    await expect(page.locator('[data-fb-status]')).toContainText('복사해 두었습니다');
    const link = await page.locator('[data-fb-status] a').getAttribute('href');
    assert.ok(link.length <= 6000 && new URL(link).searchParams.get('body').includes('붙여 넣어'));
    assert.ok((await page.evaluate(() => navigator.clipboard.readText())).includes(long));
  } finally {
    await browser.close();
  }
});
