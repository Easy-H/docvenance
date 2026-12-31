// 판본: configure.yaml의 version이나 metadata의 CITATION.cff로 발행하고, 그 뒤의 수정은 베타에 둔다.
import assert from 'node:assert/strict';
import { existsSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { expect } from 'playwright/test';
import { filesIn } from '../site/editions/archive.js';
import { Diff, markImages } from '../site/editions/diff.js';
import { browserTest } from './browser.js';
import { createServer, listen } from '../site/preview/server.js';
import { commit, git, maker, read, writeFiles } from './helpers.js';

const cff = v => `cff-version: 1.2.0\nversion: "${v}"\n`;
const doc = n => `# 인구 연구\n\n가 지역 인구는 ${n}명이다.\n\n[인구](data/p.csv)\n`;
const data = n => `region,pop\n가,${n}\n나,7\n`;
const METADATA = 'metadata: CITATION.cff\n';

/** raw가 아니면 metadata: CITATION.cff를 적어 둔다. */
function project({ raw = false } = {}) {
  const make = maker(), archive = join(make.top, 'archive');
  const step = async (files, args = []) => {
    const config = files['configure.yaml'];
    if (!raw && (config !== undefined || !existsSync(join(make.docs, 'configure.yaml')))) files = { ...files, 'configure.yaml': METADATA + (config ?? '') };
    writeFiles(make.docs, files);
    commit(make.docs, '고침');
    const r = await make({}, ['--archive', archive, '--no-stills', ...args]);
    return r;
  };
  const record = () => JSON.parse(read(archive, 'editions.json'));
  return { make, archive, step, record, out: (...p) => read(make.out, ...p), has: (...p) => existsSync(join(make.out, ...p)) };
}

/** 사이트 안의 링크가 모두 있는 파일을 가리키는가. */
function checkLinks(out) {
  for (const file of filesIn(out).filter(f => /\.(html|md)$|(^|\/)llms\.txt$/.test(f))) {
    const text = read(out, file);
    const urls = file.endsWith('.html') ? [...text.matchAll(/\s(?:href|src|data-from)="([^"]*)"/g)] : [...text.matchAll(/\]\(([^)\s]+)\)/g)];
    for (const [, url] of urls) {
      if (!url || /^([a-z][a-z0-9+.-]*:|#|\/)/i.test(url)) continue;
      const to = join(out, dirname(file), decodeURIComponent(url.split(/[?#]/)[0]));
      assert.ok(existsSync(url.split(/[?#]/)[0].endsWith('/') ? join(to, 'index.html') : to), `${file}: ${url}`);
    }
    assert.ok(!/rs-top:|rs-data:|<!--rs-(corrections|compare)/.test(text), file);
  }
}

test('판 번호가 없거나 false면 판을 관리하지 않는 보통 사이트를 만든다', async () => {
  const p = project();
  for (const files of [{ 'README.md': doc(10), 'data/p.csv': data(10), 'CITATION.cff': 'cff-version: 1.2.0\n' },
    { 'CITATION.cff': cff('') }, { 'CITATION.cff': cff('1'), 'configure.yaml': 'version: false\n' }]) {
    const r = await p.step(files);
    assert.equal(r.code, 0, r.said);
    assert.ok(!p.out('index.html').includes('베타') && p.out('index.html').includes('data-cite'));
    assert.ok(!p.has('beta/index.html') && !p.has('versions/index.html'));
    assert.deepEqual(filesIn(p.archive), []);
  }
  checkLinks(p.make.out);
});

test('첫 발행 전에는 베타를 바로 보이고, /beta/는 같은 문서로 안내한다', async () => {
  const p = project();
  const r = await p.step({ 'README.md': doc(10), 'data/p.csv': data(10), 'CITATION.cff': cff('1') }, ['--no-publish']);
  assert.equal(r.code, 0, r.said);
  assert.ok(p.out('index.html').includes('베타 · 아직 정식 판본이 없습니다') && !p.out('index.html').includes('data-cite'));
  assert.ok(p.out('index.html').includes('data-beta-link="https://owner.github.io/repo/beta/"'));
  assert.ok(p.out('llms.txt').includes('아직 정식 판본이 없습니다') && !p.out('llms.txt').includes('v/'));
  assert.ok(p.out('beta/index.html').includes('url=../'));
  checkLinks(p.make.out);
});

test('configure.yaml의 version으로 발행하고, metadata의 version이 있으면 그것을 쓴다', async () => {
  const p = project({ raw: true }), config = text => ({ 'configure.yaml': text });
  const versions = () => p.record().editions.map(e => e.version);
  // 따옴표가 없어도 1.10을 1.1로 읽지 않는다
  let r = await p.step({ 'README.md': doc(10), 'data/p.csv': data(10), ...config('version: 1.10\n') });
  assert.equal(r.code, 0, r.said);
  assert.deepEqual(versions(), ['1.10']);
  // CITATION.cff에 version이 없으면 configure.yaml의 것
  r = await p.step({ 'CITATION.cff': 'cff-version: 1.2.0\n', ...config('version: 2\nmetadata: CITATION.cff\n') });
  assert.deepEqual(versions(), ['1.10', '2'], r.said);
  r = await p.step({ 'CITATION.cff': cff('3'), ...config('version: 2\nmetadata: CITATION.cff\n') });
  assert.match(r.said, /판 번호: 3 \(CITATION\.cff, configure\.yaml의 2 대신\)/);
  assert.deepEqual(versions(), ['1.10', '2', '3']);
  // 끄면 새 판만 내지 않고, 낸 판은 그대로 연다
  r = await p.step({ 'CITATION.cff': cff('4'), ...config('version: false\nmetadata: CITATION.cff\n') });
  assert.equal(r.code, 0, r.said);
  assert.deepEqual(versions(), ['1.10', '2', '3']);
  assert.ok(p.has('v/1.10/index.html') && p.has('beta/index.html'));
});

test('metadata에 적지 않은 CITATION.cff는 읽지 않고 알린다', async () => {
  const p = project({ raw: true });
  const r = await p.step({ 'README.md': doc(10), 'data/p.csv': data(10), 'CITATION.cff': cff('1'), 'configure.yaml': 'title: 시험\n' });
  assert.equal(r.code, 0, r.said);
  assert.match(r.said, /metadata에 적어야/);
  assert.deepEqual(filesIn(p.archive), []);
});

test('설정이 생기기 전에 낸 판은 그때처럼 CITATION.cff를 읽어 되살린다', async () => {
  const make = maker(), old = 'cff-version: 1.2.0\nversion: "1"\nauthors: [{family-names: 홍, given-names: 길동}]\n';
  writeFiles(make.docs, { 'README.md': doc(10), 'data/p.csv': data(10), 'CITATION.cff': old });
  commit(make.docs, '옛 판');
  git(make.docs, 'tag', 'edition/1');
  writeFiles(make.docs, { 'configure.yaml': METADATA, 'README.md': doc(20) });
  commit(make.docs, '설정을 옮김');
  const r = await make({}, ['--archive', join(make.top, 'archive'), '--local', '--no-stills']);
  assert.equal(r.code, 0, r.said);
  assert.ok(r.page().includes('10명') && r.page().includes('홍길동'));
});

test('version을 적으면 발행하고, 그 뒤의 수정은 베타에만 보인다', async () => {
  const p = project();
  await p.step({ 'README.md': doc(10), 'data/p.csv': data(10) });
  let r = await p.step({ 'CITATION.cff': cff('1.1.0') });
  assert.equal(r.code, 0, r.said);
  assert.match(r.said, /1\.1\.0 판을 발행했습니다/);
  r = await p.step({ 'README.md': doc(15), 'data/p.csv': data(15), '조사.md': '# 조사\n\n새 기록\n' });
  assert.equal(r.code, 0, r.said);
  assert.ok(p.out('index.html').includes('10명') && p.out('beta/index.html').includes('15명'));
  assert.ok(!p.has('조사/index.html') && p.has('beta/조사/index.html'));
  assert.ok(!p.out('llms.txt').includes('조사') && !p.out('assets/search.json').includes('새 기록'));
  assert.ok(p.out('beta/index.html').includes('noindex') && !p.has('beta/llms.txt') && !p.has('beta/sitemap.xml'));
  checkLinks(p.make.out);

  await p.step({ 'README.md': doc(20), 'data/p.csv': data(20) });
  r = await p.step({ 'CITATION.cff': cff('1.2.0') });
  assert.equal(r.code, 0, r.said);
  assert.ok(p.out('index.html').includes('20명') && p.has('조사/index.html') && p.out('v/1.1.0/index.html').includes('10명'));
  assert.ok(p.out('index.html').includes('data-cite') && p.out('index.html').includes('https://owner.github.io/repo/v/1.2.0/'));
  const diff = JSON.parse(p.out('_diff.json'));
  assert.ok(diff.html.includes('<del>10명') && diff.html.includes('<ins>20명') && !diff.html.includes('15'));
  const changed = filesIn(join(p.make.out, '_data')).map(f => p.out('_data', f)).join('');
  assert.ok(changed.includes('"10","20"') && !changed.includes('"15"'));
  assert.ok(p.out('versions/1.2.0/changes/index.html').includes('추가 · <a'));
  assert.ok(p.out('llms.txt').includes('정식 판본 1.2.0') && p.out('llms.txt').includes('](v/1.2.0/index.md)'));
  checkLinks(p.make.out);
  assert.deepEqual(p.record().editions.map(e => e.version), ['1.1.0', '1.2.0']);

  // 다시 배포해도, version을 지우거나 잘못 적거나 되돌려도 판은 늘지 않고 안정판은 그대로다.
  const frozen = () => filesIn(join(p.archive, '1.2.0')).map(f => [f, read(p.archive, '1.2.0', f)]), before = frozen();
  for (const [files, said] of [[{}, null], [{ 'CITATION.cff': 'cff-version: 1.2.0\n', 'README.md': doc(22) }, /새 판을 내지 않습니다/], [{ 'CITATION.cff': 'version: [\n' }, /발행을 보류/],
    [{ 'CITATION.cff': cff('1.1.0') }, /이미 발행한 번호/], [{ 'CITATION.cff': cff('1.2.0') }, null]]) {
    r = await p.step({ ...files, 'note.txt': String(Math.random()) });
    assert.equal(r.code, 0, r.said);
    if (said) assert.match(r.said, said);
    assert.equal(p.record().editions.length, 2);
    assert.ok(p.out('index.html').includes('20명'));
    assert.deepEqual(frozen(), before);
  }
  assert.ok(p.out('beta/index.html').includes('22명'));
});

test('판올림 뒤의 수정을 한꺼번에 올려도 그 판에 섞이지 않는다', async () => {
  const p = project();
  await p.step({ 'README.md': doc(10), 'data/p.csv': data(10), 'CITATION.cff': cff('1.0') });
  writeFiles(p.make.docs, { 'CITATION.cff': cff('1.10'), 'README.md': doc(20) });
  commit(p.make.docs, '판올림');
  const r = await p.step({ 'README.md': doc(30) });
  assert.equal(r.code, 0, r.said);
  assert.ok(p.out('index.html').includes('20명') && p.out('beta/index.html').includes('30명'));
  assert.equal(p.record().editions.at(-1).version, '1.10');  // 1.1로 읽지 않는다
});

test('발행할 원고에 잘못이 있으면 발행하지 않고, 고쳐서 올리면 발행한다', async () => {
  const p = project();
  await p.step({ 'README.md': doc(10), 'data/p.csv': data(10), 'CITATION.cff': cff('1') });
  let r = await p.step({ 'CITATION.cff': cff('2'), 'README.md': doc(20) + '\n[없음](없음.md)\n' });
  assert.equal(r.code, 1);
  assert.equal(p.record().editions.length, 1);
  r = await p.step({ 'README.md': doc(21) });
  assert.equal(r.code, 0, r.said);
  assert.deepEqual(p.record().editions.map(e => e.version), ['1', '2']);
  assert.ok(p.out('index.html').includes('21명'));
});

test('저장할 권한이 없으면 새 판을 내지 않고 알린다', async () => {
  const p = project();
  const r = await p.step({ 'README.md': doc(10), 'data/p.csv': data(10), 'CITATION.cff': cff('1') }, ['--no-publish']);
  assert.equal(r.code, 0, r.said);
  assert.match(r.said, /contents: write/);
  assert.ok(p.out('index.html').includes('아직 정식 판본이 없습니다'));
  assert.deepEqual(filesIn(p.archive), []);
});

test('정정과 철회는 판올림 없이 반영하고, 베타가 깨져도 공지만 낼 수 있다', async () => {
  const p = project();
  await p.step({ 'README.md': doc(10), 'data/p.csv': data(10), 'CITATION.cff': cff('1.0') });
  const frozen = read(p.archive, '1.0', 'index.html');
  const notice = { '사유.md': '# 사유\n\n중복 집계.\n', 'configure.yaml': 'corrections:\n  - {doc: README.md, type: retraction, date: 2026-01-02, notice: 사유.md}\n' };
  let r = await p.step(notice);
  assert.equal(r.code, 0, r.said);
  for (const file of ['index.html', 'v/1.0/index.html']) {
    assert.ok(p.out(file).includes('철회된 문서입니다') && p.out(file).includes('beta/%EC%82%AC%EC%9C%A0/'), file);
    assert.match(p.out(file), /<dialog class="fb cite"[^]*?<div class="retracted">/);
  }
  for (const file of ['index.md', 'v/1.0/index.md']) assert.ok(p.out(file).includes('**철회된 문서입니다**'), file);
  assert.ok(p.out('llms.txt').includes('## 정정과 철회') && p.has('_corrections/index.html'));
  assert.equal(read(p.archive, '1.0', 'index.html'), frozen);  // 보관한 원문은 고치지 않는다
  checkLinks(p.make.out);

  // 베타에 잘못이 있으면 배포가 막힌다. 공지만 내면 마지막으로 성공한 베타에 지금의 공지를 얹는다.
  writeFiles(p.make.docs, { '사유2.md': '# 둘째 사유\n', 'configure.yaml': METADATA + 'corrections:\n  - {doc: README.md, type: retraction, date: 2026-02-02, notice: 사유2.md}\n', 'README.md': doc(99) + '\n[없음](없음.md)\n' });
  commit(p.make.docs, '깨진 원고');
  assert.equal((await p.make({}, ['--archive', p.archive, '--no-stills'])).code, 1);
  r = await p.make({}, ['--archive', p.archive, '--no-stills', '--notices-only']);
  assert.equal(r.code, 0, r.said);
  assert.ok(p.out('index.html').includes('2026-02-02') && !p.out('beta/index.html').includes('99명'));
  assert.ok(p.has('beta/사유2/index.html'));
});

test('공지만 낼 때는 공개된 사이트의 마지막 베타를 쓴다', async () => {
  const p = project(), server = createServer(() => p.make.out), url = `http://127.0.0.1:${await listen(server)}/`;
  server.unref();
  await p.step({ 'README.md': doc(10), 'data/p.csv': data(10), 'CITATION.cff': cff('1'), 'configure.yaml': `url: ${url}\n` });
  const stored = read(p.archive, 'editions.json');  // Release에는 발행한 때의 기록만 남는다
  await p.step({ 'README.md': doc(15) });
  writeFiles(p.archive, { 'editions.json': stored });
  writeFiles(p.make.docs, { 'README.md': doc(99) + '\n[없음](없음.md)\n' });
  commit(p.make.docs, '깨진 원고');
  const r = await p.make({}, ['--archive', p.archive, '--no-stills', '--notices-only']);
  assert.equal(r.code, 0, r.said);
  assert.ok(p.out('beta/index.html').includes('15명'));
});

test('영향받은 판을 적으면 그 판에만 알린다', async () => {
  const p = project();
  await p.step({ 'README.md': doc(10), 'data/p.csv': data(10), 'CITATION.cff': cff('1') });
  const r = await p.step({ 'CITATION.cff': cff('2'), '사유.md': '# 사유\n', 'configure.yaml': 'corrections:\n  - {doc: README.md, type: correction, date: 2026-01-02, notice: 사유.md, editions: ["1"]}\n' });
  assert.equal(r.code, 0, r.said);
  assert.ok(p.out('v/1/index.html').includes('정정한 문서입니다') && !p.out('index.html').includes('정정한 문서입니다') && !p.out('v/2/index.html').includes('정정한 문서입니다'));
});

browserTest('앞 판과 비교', async open => {
  const p = project();
  await p.step({ 'README.md': doc(10), 'data/p.csv': data(10), 'CITATION.cff': cff('1.1.0') });
  await p.step({ 'CITATION.cff': cff('1.2.0'), 'README.md': doc(20), 'data/p.csv': data(20) });
  const server = createServer(() => p.make.out);
  const url = `http://127.0.0.1:${await listen(server)}/`;
  server.unref();
  for (const at of ['', 'v/1.2.0/']) {
    const page = await open('', { network: true });
    await page.goto(url + at);
    await page.click('[data-compare]');
    await expect(page.locator('article ins').first()).toHaveText(/20/);
    await expect(page.locator('article del').first()).toHaveText(/10/);
    await page.locator('.tm-bar button', { hasText: '원문으로' }).click();
    await expect(page.locator('article ins')).toHaveCount(0);
    await page.locator('.data-date a[data-changes]').dispatchEvent('click');
    await expect(page.locator('#changes')).toContainText('1.1.0 → 1.2.0');
  }
  const old = await open('', { network: true });
  await old.goto(url + '?v=abcdef1');
  await expect(old.locator('.tm-bar')).toContainText('더 이상 제공하지 않아');
});

browserTest('지난 판을 마지막 판과 브라우저에서 견준다', async open => {
  const p = project();
  await p.step({ 'README.md': doc(10), 'README.en.md': '# Study\n\nThere are 10 people.\n', 'data/p.csv': data(10), '옛.md': '# 옛 글\n\n지울 글\n', 'CITATION.cff': cff('1.1.0') });
  await p.step({ 'CITATION.cff': cff('1.2.0'), 'README.md': doc(20), 'data/p.csv': data(20) });
  const frozen = read(p.archive, '1.1.0', 'index.html');
  rmSync(join(p.make.docs, '옛.md'));
  await p.step({ 'CITATION.cff': cff('1.3.0'), 'README.md': doc(30), 'README.en.md': '# Study\n\nThere are 30 people.\n', '새.md': '# 새 글\n\n더한 글\n' });
  assert.equal(read(p.archive, '1.1.0', 'index.html'), frozen);  // 보관본은 고치지 않는다
  assert.ok(!p.out('v/1.3.0/index.html').includes('_compare/'));
  // 삭제한 문서의 원래 주소에는 안내를 두고, 지난 판의 안내문도 그렇게 알린다.
  checkLinks(p.make.out);
  const gone = p.out('옛/index.html');
  assert.ok(gone.includes('1.3.0 판에서 삭제되었습니다') && gone.includes('<meta name="robots" content="noindex">'), gone);
  assert.ok(gone.includes('href="../v/1.2.0/%EC%98%9B/">1.2.0 원문'), gone);  // 마지막으로 실렸던 판
  assert.ok(p.out('v/1.1.0/옛/index.html').includes('>최신 판에는 없는 문서입니다</a>'));
  assert.ok(p.out('en/옛/index.html').includes('This document was removed in edition 1.3.0.'));
  assert.ok(!p.out('sitemap.xml').includes('%EC%98%9B'));

  const server = createServer(() => p.make.out);
  const url = `http://127.0.0.1:${await listen(server)}/`;
  server.unref();
  const page = await open('', { network: true });
  await page.goto(url + 'v/1.1.0/');
  await page.locator('.old-version a', { hasText: '최신 판과 비교' }).click();
  const article = page.locator('article.markdown');
  await expect(article.locator('.tm-bar')).toContainText('1.1.0 → 1.3.0');
  await expect(article.locator('ins').first()).toHaveText(/30/);
  await expect(article.locator('del').first()).toHaveText(/10/);
  assert.equal(await article.locator('a[href$="p.csv"]').first().evaluate(a => a.href), url + 'data/p.csv');
  await article.getByRole('link', { name: '달라진 문서 모두' }).click();
  await expect(article.locator('li')).toHaveText(['수정 · 인구 연구', '추가 · 새 글', '삭제 · 옛 글']);
  await page.goto(url + '_compare/?from=1.1.0&page=.&lang=en');
  await expect(article.locator('ins').first()).toHaveText(/30/);
});

test('그림의 해시를 기록하기 전의 판과 견줄 때는 그림을 바뀐 것으로 보지 않는다', () => {
  const body = '<p><img src="a.svg" alt="도표"></p>', after = { 'a.svg': { hash: 'b'.repeat(64) } };
  assert.ok(new Diff(...markImages([body, '.'], [body, '.'], undefined, after, p => p)).same);
  assert.ok(!new Diff(...markImages([body, '.'], [body, '.'], { 'a.svg': { hash: 'a'.repeat(64), path: '1/a.svg' } }, after, p => p)).same);
});

const picture = color => `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20"><rect width="20" height="20" fill="${color}"/></svg>`;
const PNG = [
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/iZk9HQAAAABJRU5ErkJggg==',
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgYPj/HwADAgH/pLpCzwAAAABJRU5ErkJggg==',
].map(x => Buffer.from(x, 'base64'));

browserTest('그림 파일만 바꿔도 두 판의 비교에 옛 그림과 새 그림이 보인다', async open => {
  const p = project();
  const page1 = '# 그림\n\n![도표](a.svg)\n\n사진 ![점](b.png) 하나\n';
  await p.step({ 'README.md': page1, 'a.svg': picture('red'), 'b.png': PNG[0], 'CITATION.cff': cff('1') });
  const r = await p.step({ 'a.svg': picture('blue'), 'b.png': PNG[1], 'CITATION.cff': cff('2') });
  assert.equal(r.code, 0, r.said);
  assert.ok(!p.out('versions/2/changes/index.html').includes('본문은 달라지지 않았습니다'));

  const server = createServer(() => p.make.out);
  const url = `http://127.0.0.1:${await listen(server)}/`;
  server.unref();
  const sources = async (page, how) => {
    const images = page.locator(`article ${how} img`);
    await expect(images).toHaveCount(2);
    await expect.poll(() => images.evaluateAll(all => all.every(x => x.naturalWidth > 0))).toBe(true);
    return images.evaluateAll(all => Promise.all(all.map(async x => new Uint8Array(await (await fetch(x.src)).arrayBuffer()).join())));
  };
  const wanted = { del: [Buffer.from(picture('red')), PNG[0]], ins: [Buffer.from(picture('blue')), PNG[1]] };
  for (const at of ['', 'v/2/', '_compare/?from=1&page=.']) {
    const page = await open('', { network: true });
    await page.goto(url + at);
    if (!at.startsWith('_')) await page.click('[data-compare]');
    for (const how of ['del', 'ins']) assert.deepEqual(await sources(page, how), wanted[how].map(x => new Uint8Array(x).join()), `${at} ${how}`);
  }
});

browserTest('비교 화면에서도 펼친 파일을 그린다', async open => {
  const p = project();
  const page1 = text => `# 그림\n\n${text}\n\n[그래프](a.vl.json)\n\n[관계도](b.dot)\n`;
  const chart = JSON.stringify({ data: { values: [{ x: 1, y: 2 }] }, mark: 'bar', encoding: { x: { field: 'x' }, y: { field: 'y' } } });
  await p.step({ 'README.md': page1('처음 글'), 'a.vl.json': chart, 'b.dot': 'digraph { a -> b }', 'CITATION.cff': cff('1') });
  const r = await p.step({ 'README.md': page1('고친 글'), 'CITATION.cff': cff('2') });
  assert.equal(r.code, 0, r.said);

  const server = createServer(() => p.make.out);
  const url = `http://127.0.0.1:${await listen(server)}/`;
  server.unref();
  for (const at of ['', 'v/2/', '_compare/?from=1&page=.']) {
    const page = await open('', { network: true });
    await page.goto(url + at);
    if (!at.startsWith('_')) await page.click('[data-compare]');
    await expect(page.locator('article ins').first()).toBeVisible();
    await expect(page.locator('article .js-run.ready .run-out svg')).toHaveCount(2);
  }
});

test('첫 판은 판 번호를 처음 적은 커밋을 고정하고, 그 뒤의 수정은 베타에 둔다', async () => {
  const p = project();
  writeFiles(p.make.docs, { 'configure.yaml': METADATA, 'CITATION.cff': cff('1'), 'README.md': doc(10), 'data/p.csv': data(10) });
  commit(p.make.docs, '승인');
  const r = await p.step({ 'README.md': doc(15) });
  assert.equal(r.code, 0, r.said);
  assert.ok(p.out('v/1/index.html').includes('10명') && p.out('index.html').includes('10명') && p.out('beta/index.html').includes('15명'));
});

test('첫 화면을 바꿔도 지난 판의 철회 경고와 링크는 그 판의 문서를 가리킨다', async () => {
  const p = project();
  const files = { 'README.md': '# 개요\n\n본문.\n', 'guide.md': '# 설치\n\n[인구](data/p.csv)\n', 'data/p.csv': data(10), 'CITATION.cff': cff('1') };
  await p.step(files);
  const r = await p.step({ 'why.md': '# 사유\n', 'configure.yaml': 'home: guide.md\ncorrections:\n  - {doc: guide.md, type: retraction, date: 2026-01-02, notice: why.md}\n' });
  assert.equal(r.code, 0, r.said);
  const banner = file => p.out(file).includes('<div class="old-version correction retracted"');
  for (const top of ['', 'v/1/']) {
    assert.ok(banner(`${top}guide/index.html`) && p.out(`${top}guide/index.md`).includes('철회된 문서입니다'), top);
    assert.ok(!banner(`${top}index.html`) && !p.out(`${top}index.md`).includes('철회된 문서입니다'), top);
  }
  assert.ok(p.out('beta/index.html').includes('<a href="../guide/">정식 판 보기</a>'));
  // AI 색인에서도 철회한 글과 그 글만 쓴 자료를 일반 목록에서 뺀다
  for (const file of ['llms.txt', 'v/1/llms.txt']) {
    const [listed, rest] = p.out(file).split('## 철회된 문서');
    assert.ok(!listed.includes('[설치]') && !listed.includes('p.csv') && listed.includes('[개요]') && rest.includes('[설치]'), file);
  }
  checkLinks(p.make.out);
});

test('--notices-only는 이미 있던 사유 문서도 새로 쓰고, 다른 문서는 마지막 베타로 둔다', async () => {
  const p = project();
  await p.step({ 'README.md': doc(10), 'data/p.csv': data(10), '사유.md': '# 사유\n\n예전 까닭.\n', 'CITATION.cff': cff('1') });
  const r = await p.step({ '사유.md': '# 사유\n\n새 까닭.\n', 'README.md': doc(99) + '\n[없음](없음.md)\n',
    'configure.yaml': 'corrections:\n  - {doc: README.md, type: retraction, date: 2026-01-02, notice: 사유.md}\n' }, ['--notices-only']);
  assert.equal(r.code, 0, r.said);
  assert.ok(p.out('beta/사유/index.html').includes('새 까닭') && p.out('beta/사유/index.md').includes('새 까닭'));
  assert.ok(p.out('beta/index.html').includes('10명') && p.out('v/1/사유/index.html').includes('예전 까닭'));
});

test('보관한 판의 페이지가 빠졌으면 어느 것인지 알리고 배포하지 않는다', async () => {
  const p = project();
  await p.step({ 'README.md': doc(10), 'data/p.csv': data(10), 'guide.md': '# 설치\n', 'CITATION.cff': cff('1') });
  rmSync(join(p.archive, '1/guide/index.html'));
  const r = await p.step({ 'CITATION.cff': cff('2') });
  assert.notEqual(r.code, 0);
  assert.match(r.said, /v\/1\/guide\/index\.html: 1 판의 페이지가 없습니다/);
  assert.equal(p.record().editions.length, 1);
});

test('마지막 판 뒤로 바뀐 문서와 자료의 수를 알린다', async () => {
  const p = project();
  let r = await p.step({ 'README.md': doc(10), 'data/p.csv': data(10), 'guide.md': '# 설치\n', 'CITATION.cff': cff('1') });
  assert.match(r.said, /1 판 뒤로 바뀐 문서가 없습니다/);
  rmSync(join(p.make.docs, 'guide.md'));
  r = await p.step({ 'README.md': doc(15), 'data/p.csv': data(15), '조사.md': '# 조사\n' });
  assert.match(r.said, /1 판 뒤로 문서 수정 1개, 문서 추가 1개, 문서 삭제 1개, 자료 수정 1개/);
});

test('번역 사이트도 정식 판 링크, 빌드 요약, 판 비교, 철회 안내, AI 색인이 원문 사이트처럼 동작한다', async () => {
  const p = project({ raw: true });
  const config = (version, more = '') => ({ 'configure.yaml': `version: "${version}"\n${more}` });
  const english = text => `# Method\n\n${text}\n\n![A figure](fig.png)\n\n[Population](a.csv)\n`;
  const ok = r => (assert.equal(r.code, 0, r.said), r);
  ok(await p.step({ 'README.md': '# 연구\n\n[방법](method.md)\n', 'method.md': '# 방법\n\n![그림](fig.png)\n\n[인구](a.csv)\n', 'fig.png': 'png', 'a.csv': 'a,b\n1,2\n', ...config(1) }));

  // 최초의 영어 번역: 1판에는 영어 사이트가 없으므로 원문의 정식 판을 가리킨다.
  let r = ok(await p.step({ 'method.en.md': english('We count people.') }));
  assert.match(r.said, /1 판 뒤로 번역 변경 1개/);
  assert.match(p.out('beta/en/method/index.html'), /<a href="\.\.\/\.\.\/\.\.\/method\/">View released edition/);
  checkLinks(p.make.out);

  ok(await p.step(config(2)));
  assert.match(p.out('versions/2/changes/index.html'), /v\/2\/en\/method\/">방법|v\/2\/en\/method\/">Method \(English\)/);

  // 번역만 고친 새 판
  r = ok(await p.step({ 'method.en.md': english('We count households.'), ...config(3) }));
  assert.match(p.out('versions/3/changes/index.html'), /v\/3\/en\/method\/">Method \(English\)/);
  for (const at of ['en/method', 'v/3/en/method']) {
    assert.match(p.out(at, 'index.html'), /data-compare [^>]*>Compare with previous edition/, at);
    const diff = JSON.parse(p.out(at, '_diff.json'));
    assert.match(diff.html, /<ins>households/, at);
    for (const [, url] of diff.html.matchAll(/\s(?:href|src)="([^"#]+)"/g)) assert.ok(existsSync(join(p.make.out, at, url)), `${at}: ${url}`);
  }
  assert.doesNotMatch(p.out('v/3/method/index.html'), /data-compare /);
  assert.match(p.out('v/2/en/method/index.html'), /_compare\/\?from=2&amp;page=method&amp;lang=en">Compare with latest edition/);
  // 지난 판에는 대표 주소 하나만 두고 hreflang은 뺀다. 베타에는 둘 다 없다.
  const old = p.out('v/2/en/method/index.html');
  assert.deepEqual(old.match(/<link rel="canonical" href="[^"]*">/g).length, 1);
  assert.match(old, /<link rel="canonical" href="[^"]*\/en\/method\/">/);
  assert.doesNotMatch(old, /hreflang="/);
  assert.match(p.out('en/method/index.html'), /hreflang="x-default"/);
  // 지난 판의 미리보기 그림은 그 판에 보관한 파일을 가리킨다.
  const [, shared] = old.match(/<meta property="og:image" content="https:\/\/[^"]+?\/repo\/(v\/[^"]+fig\.png)">/);
  assert.ok(existsSync(join(p.make.out, shared)), shared);
  assert.doesNotMatch(p.out('beta/en/method/index.html'), /rel="canonical"|hreflang="/);
  checkLinks(p.make.out);

  // 철회: 영어 색인에서도 일반 목록에서 빼고, 사유는 영어 사이트로 잇는다.
  ok(await p.step({ 'why.md': '# 사유\n', ...config(3, 'corrections:\n  - {doc: method.md, type: retraction, date: 2026-01-02, notice: why.md}\n') }));
  for (const at of ['', 'v/2/', 'v/3/']) {
    const [listed, rest] = p.out(at, 'en/llms.txt').split('## Retracted');
    assert.ok(!listed.includes('[Method]') && !listed.includes('a.csv') && rest?.includes('[Method]'), `${at}en/llms.txt: ${p.out(at, 'en/llms.txt')}`);
    assert.match(p.out(at, 'en/llms.txt'), /\/beta\/en\/why\//, at);
    assert.match(p.out(at, 'en/method/index.md'), /This document has been retracted\*\*.*\/beta\/en\/why\//, at);
    assert.match(p.out(at, 'method/index.md'), /\/beta\/why\//, at);
  }
  checkLinks(p.make.out);
});
