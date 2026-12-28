// 번역 문서(a.en.md): 언어마다 사이트를 한 벌 더 만들고, 없는 번역과 오래된 번역을 알린다.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { chromium } from 'playwright';
import { expect } from 'playwright/test';
import { commit, maker, read, serve, writeFiles } from './helpers.js';

const FILES = {
  'README.md': '# 인구 연구\n\n[방법](method.md)과 [자료](data.md), [영어 첫 화면](README.en.md).\n',
  'README.en.md': '# Population study\n\n[Method](method.en.md#how-we-count), [data](data.md).\n',
  'method.md': '# 방법\n\n## 세는 법\n\n[인구](a.csv)\n',
  'method.en.md': '# Method\n\n## How we count\n\n[Population](a.csv)\n\nSee [the start](README.md).\n',
  'data.md': '# 자료\n\n아직 번역이 없다.\n',
  'a.csv': '코드,인구\nA,10\n',
};

test('번역이 있는 언어의 사이트를 /en/에 만들고, 빠진 번역을 알린다', async () => {
  const make = maker(), made = await make(FILES, ['--no-stills']);
  assert.equal(made.code, 0, made.said);
  assert.match(made.said, /en 번역이 없는 문서 1개: data\.md/);
  const ko = made.page(), en = made.page('en'), method = made.page('en/method'), data = made.page('en/data');
  assert.ok(!existsSync(join(made.out, 'README.en/index.html')) && !existsSync(join(made.out, 'method.en')), '번역은 원문의 사이트에 문서로 넣지 않는다');
  assert.match(ko, /<html lang="ko"/);
  assert.match(ko, /<select class="lang-switch"[^>]*><option value="\.\/" lang="ko" selected>한국어<\/option><option value="en\/" lang="en">English<\/option>/);
  assert.match(ko, /href="en\/"[^>]*>영어 첫 화면/);
  assert.match(en, /<html lang="en"/);
  assert.match(en, /<h1[^>]*>Population study/);
  assert.match(en, /<option value="\.\.\/" lang="ko">/);
  assert.match(en, /href="method\/#how-we-count"/);
  assert.match(en, /href="data\/"/);
  assert.match(method, /Table 1:/);
  assert.match(method, /href="\.\.\/"[^>]*>the start/);
  assert.doesNotMatch(method, /class="translation-note"/);
  assert.match(data, /class="translation-note"[^>]*>This page is not yet available in English/);
  assert.match(data, /아직 번역이 없다/);
  assert.match(read(made.out, 'en/assets/search.json'), /How we count/);
  assert.doesNotMatch(read(made.out, 'assets/search.json'), /How we count/);
  assert.match(read(made.out, 'en/llms.txt'), /## Documents/);
});

test('exclude로 뺀 문서는 번역도 뺀다', async () => {
  const made = await maker()({ 'README.md': '# 가\n', 'note.md': '# 나\n', 'note.en.md': '# B\n', 'configure.yaml': 'exclude: [note.md]\n' }, ['--no-stills']);
  assert.equal(made.code, 0, made.said);
  assert.ok(!existsSync(join(made.out, 'note.en')) && !existsSync(join(made.out, 'en')));
});

test('검색 엔진에 알리는 언어는 그 문서를 쓴 언어다', async () => {
  const made = await maker()({ 'README.md': '# 가\n', 'README.en.md': '# A\n', 'note.md': '# 나\n', 'configure.yaml': 'license: CC-BY-4.0\n' }, ['--no-stills']);
  assert.equal(made.code, 0, made.said);
  for (const [page, language] of [['', 'ko'], ['en', 'en'], ['en/note', 'ko']]) {
    assert.match(made.page(page), new RegExp(`citation_language" content="${language}"[^]*"inLanguage":"${language}"`), page);
  }
});

test('번역이 없는 사이트에는 언어 고르기가 없다', async () => {
  const made = await maker()({ 'README.md': '# 가\n' }, ['--no-stills']);
  assert.equal(made.code, 0, made.said);
  assert.doesNotMatch(made.page(), /lang-switch/);
  assert.ok(!existsSync(join(made.out, 'en')));
});

test('번역 문서의 잘못은 번역 파일의 이름으로 알린다', async () => {
  const made = await maker()({ 'README.md': '# 가\n', 'README.en.md': '# A\n\n[missing](none.md)\n' }, ['--no-stills']);
  assert.equal(made.code, 1);
  assert.match(made.said, /README\.en\.md: .*none\.md/);
});

test('원문이 번역보다 뒤에 바뀌면 알리고, 판을 발행해도 언어를 오간다', async () => {
  const make = maker(), { docs, out, top } = make, args = ['--archive', join(top, 'archive'), '--no-stills'];
  writeFiles(docs, { ...FILES, 'configure.yaml': 'version: "1"\ncorrections:\n  - {doc: method.md, type: correction, date: 2026-01-02, notice: data.md}\n' });
  commit(docs, 'one', '2026-01-01T00:00:00Z');
  writeFiles(docs, { 'method.md': `${FILES['method.md']}\n덧붙임.\n` });
  commit(docs, 'two', '2026-01-03T00:00:00Z');
  const made = await make({}, args);
  assert.equal(made.code, 0, made.said);
  assert.match(made.said, /en 번역보다 원문이 뒤에 바뀐 문서 1개: method\.md/);
  // 원문은 판 1 뒤에 바뀌었으므로 베타에만 표시한다. 정정 안내는 번역에도 붙는다.
  assert.match(read(out, 'beta/en/method/index.html'), /The original was changed \(2026-01-03\) after this translation/);
  for (const at of ['en/method', 'v/1/en/method']) {
    const page = read(out, at, 'index.html');
    assert.doesNotMatch(page, /class="translation-note"/, at);
    assert.match(page, /This document has been corrected/, at);
  }
  assert.match(read(out, 'v/1/en/method/index.html'), /This is edition 1/);
  assert.match(read(out, 'v/1/method/index.html'), /1 판/);

  const base = (await serve(join(out, 'x'))).replace(/repo\/$/, ''), browser = await chromium.launch({ channel: 'chrome' }), errors = [], failed = [];
  try {
    const page = await browser.newPage({ reducedMotion: 'reduce' });
    page.on('pageerror', e => errors.push(e.message));
    page.on('response', r => { if (r.status() >= 400 && r.url().startsWith(base)) failed.push(r.url()); });
    await page.route(u => !u.href.startsWith(new URL(base).origin), route => route.abort());
    for (const at of ['method/', 'v/1/method/', 'beta/method/']) {
      await page.goto(base + at);
      await page.selectOption('[data-lang-switch]', { label: 'English' });
      await expect(page.locator('h1')).toContainText('Method');
      await expect(page).toHaveURL(base + at.replace('method/', 'en/method/'));
      await expect(page.locator('[data-lang-switch] option:checked')).toHaveText('English');
      await expect(page.locator('.csv-data td').first()).toBeVisible();
    }
  } finally {
    await browser.close();
  }
  assert.deepEqual([errors, failed], [[], []]);
});
