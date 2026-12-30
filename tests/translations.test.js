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

test('원문과 똑같은 파일은 번역 사이트에 다시 넣지 않는다', async () => {
  const graph = JSON.stringify({ data: { url: 'a.csv' }, mark: 'bar', encoding: { x: { field: '코드' }, y: { field: '인구', type: 'quantitative' } } });
  const files = {
    ...FILES, 'data.md': '# 자료\n\n![그림](ko.png)\n\n<img srcset="../ko.png 1x, ../both.png 2x" src="both.png" alt="">\n',
    'method.md': '# 방법\n\n![그림](both.png)\n', 'method.en.md': '# Method\n\n![A figure](both.png)\n\n![English](en.png)\n\n[Chart](c.vl.json)\n',
    'both.png': 'both', 'ko.png': 'ko', 'en.png': 'en', 'c.vl.json': graph,
  };
  const made = await maker()(files, ['--no-stills']);
  assert.equal(made.code, 0, made.said);
  for (const file of ['both.png', 'ko.png', 'en.png', 'assets/site.js', 'assets/style.css']) {
    assert.ok(existsSync(join(made.out, file)) && !existsSync(join(made.out, 'en', file)), file);
  }
  for (const file of ['a.csv', 'assets/strings.js', 'assets/search.json']) assert.ok(existsSync(join(made.out, 'en', file)), `${file}은 번역 사이트에 남는다`);
  const method = made.page('en/method'), data = made.page('en/data');
  assert.match(method, /src="\.\.\/\.\.\/both\.png"/);
  assert.match(method, /src="\.\.\/\.\.\/en\.png"/);
  assert.match(method, /src="\.\.\/\.\.\/assets\/site\.js\?v=/);
  assert.match(method, /src="\.\.\/assets\/strings\.js\?v=/);
  assert.match(data, /srcset="\.\.\/\.\.\/ko\.png 1x, \.\.\/\.\.\/both\.png 2x"/);
  assert.match(read(made.out, 'en/method/index.md'), /\]\(\.\.\/\.\.\/both\.png\)/);
});

test('번역에만 지도가 있어도 지도의 코드를 찾고, 판을 발행해도 남긴 파일이 제자리에 있다', async () => {
  const make = maker(), { docs, out, top } = make;
  const map = '```geojson\n{"type":"Point","coordinates":[127,37]}\n```\n';
  const graph = JSON.stringify({ data: { url: 'a.csv' }, mark: 'bar', encoding: { x: { field: '코드' }, y: { field: '인구', type: 'quantitative' } } });
  writeFiles(docs, { ...FILES, 'method.en.md': `# Method\n\n${map}\n[Chart](c.vl.json)\n`, 'c.vl.json': graph, 'site.css': 'body {}\n', 'configure.yaml': 'version: "1"\ntheme: {css: site.css}\n' });
  commit(docs, 'one', '2026-01-01T00:00:00Z');
  const made = await make({}, ['--archive', join(top, 'archive'), '--no-stills']);
  assert.equal(made.code, 0, made.said);
  for (const file of ['assets/map.js', 'assets/land.json']) assert.ok(existsSync(join(out, file)) && !existsSync(join(out, 'en', file)), file);
  assert.ok(!existsSync(join(out, 'en/site.css')));
  assert.match(read(out, 'en/method/index.html'), /href="\.\.\/\.\.\/site\.css/);
  // 그래프가 상대 주소로 읽는 데이터는 그래프 옆에 남는다.
  for (const at of ['', 'beta', 'v/1']) assert.ok(existsSync(join(out, at, 'en/a.csv')), at);
});

test('대표 주소(canonical)와 다른 언어(hreflang)를 알린다. 번역이 없는 페이지는 원문을 대표로 한다', async () => {
  const made = await maker()(FILES, ['--no-stills']), site = 'https://owner.github.io/repo/';
  assert.equal(made.code, 0, made.said);
  const links = name => [...made.page(name).matchAll(/<link rel="(?:canonical|alternate" hreflang="([^"]+))" href="([^"]+)">/g)].map(m => `${m[1] ?? 'canonical'} ${m[2]}`);
  const method = own => [`canonical ${site}${own}method/`, `ko ${site}method/`, `en ${site}en/method/`, `x-default ${site}method/`];
  assert.deepEqual(links('method'), method(''));
  assert.deepEqual(links('en/method'), method('en/'));
  assert.deepEqual(links('data'), [`canonical ${site}data/`]);
  assert.deepEqual(links('en/data'), [`canonical ${site}data/`]);
});

test('사이트맵 하나에 번역이 있는 페이지도 넣는다', async () => {
  const made = await maker()(FILES, ['--no-stills']), site = 'https://owner.github.io/repo/';
  assert.equal(made.code, 0, made.said);
  const found = [...read(made.out, 'sitemap.xml').matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1].slice(site.length)).sort();
  assert.deepEqual(found, ['', 'data/', 'en/', 'en/method/', 'method/']);
  assert.ok(!existsSync(join(made.out, 'en/sitemap.xml')));
});

test('링크 미리보기의 그림은 문서의 첫 그림, 없으면 공통 그림이다', async () => {
  const make = maker(), site = 'https://owner.github.io/repo/';
  const files = {
    ...FILES, 'configure.yaml': 'image: cover.png\n', 'cover.png': 'c', 'pic/그림 1.png': 'p', 'b.jpg': 'b', 'logo.svg': '<svg/>',
    'method.md': '# 방법\n\n![바깥](https://example.com/a.png) ![벡터](logo.svg)\n\n![그림](<pic/그림 1.png>)\n\n![둘째](b.jpg)\n',
    'method.en.md': '# Method\n\n<img src="b.jpg" alt="second">\n',
  };
  const made = await make(files, ['--no-stills']);
  assert.equal(made.code, 0, made.said);
  const picture = name => made.page(name).match(/<meta property="og:image" content="([^"]+)">/)?.[1];
  assert.equal(picture('method'), `${site}pic/%EA%B7%B8%EB%A6%BC%201.png`);
  assert.equal(picture('en/method'), `${site}b.jpg`);
  assert.equal(picture('data'), `${site}cover.png`);
  assert.equal(picture('en/data'), `${site}cover.png`);
  const plain = await make({ 'configure.yaml': '' }, ['--no-stills']);
  assert.equal(picture('data'), undefined);
  assert.equal(plain.code, 0, plain.said);
  const bad = await make({ 'configure.yaml': 'image: logo.svg\n' }, ['--no-stills']);
  assert.equal(bad.code, 1);
  assert.match(bad.said, /image에는 저장소 안의 PNG/);
});
