// 정정과 철회 공지.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import { expect } from 'playwright/test';
import { filesIn } from '../site/archive.js';
import { browserTest } from './browser.js';
import { commit, git, maker, read, serve, writeFiles } from './helpers.js';

const plain = html => html.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
const banner = html => html.match(/<div class="old-version correction[^]*?<\/div>/)?.[0] ?? '';
const FILES = { 'README.md': '# 소개\n', '인구.md': '# 인구 & 지역\n\n[표](a.csv)\n', 'a.csv': '지역,인구\n가,10\n', '사유.md': '# 인구를 잘못 옮김\n\n10명을 20명으로 고쳤다.\n' };
const entry = (more = {}) => `- ${JSON.stringify({ doc: '인구.md', type: 'correction', date: '2027-01-10', notice: '사유.md', ...more })}\n`;

test('정정해도 보관한 판은 그대로이고, 최신 판에서 사유와 영향받은 판을 찾는다', async () => {
  const make = maker(), archive = join(make.top, 'archive'), args = ['--no-stills', '--archive', archive];
  const step = async files => {
    writeFiles(make.docs, files);
    commit(make.docs, '고침');
    const r = await make({}, args);
    assert.equal(r.code, 0, r.said);
    return { r, sha: git(make.docs, 'rev-parse', 'HEAD').toString().slice(0, 10), index: JSON.parse(read(archive, 'index.json')) };
  };
  const a = await step(FILES), first = Object.fromEntries(filesIn(archive).filter(f => f !== 'index.json').map(f => [f, read(archive, f)]));
  assert.match(a.r.page(`v/${a.sha}/인구`), /<a href="\.\.\/\.\.\/\.\.\/_corrections\/#doc-%EC%9D%B8%EA%B5%AC">정정 이력<\/a>/);
  assert.ok(plain(a.r.page('_corrections')).includes('알린 정정이나 철회가 없습니다'));  // 보관한 판의 링크가 끊기지 않는다

  const b = await step({ 'a.csv': '지역,인구\n가,20\n' });
  const c = await step({ 'configure.yaml': `corrections:\n${entry({ versions: [a.sha] })}` });
  assert.deepEqual(c.index, b.index);  // 알리는 것만으로는 새 판이 생기지 않는다
  for (const [f, text] of Object.entries(first)) assert.equal(read(archive, f), text, f);
  const said = banner(c.r.page('인구'));
  assert.equal(plain(said), `정정한 문서입니다 (2027-01-10) 사유: 인구를 잘못 옮김 · 영향받은 판: ${a.sha.slice(0, 7)}`);
  assert.ok(said.includes(`href="../v/${a.sha}/%EC%9D%B8%EA%B5%AC/"`));
  assert.ok(c.r.page(`v/${a.sha}/인구`).includes('>10</td>') && c.r.page('인구').includes('>20</td>'));
  const list = c.r.page('_corrections');
  assert.ok(list.includes('<h2 id="doc-인구"><a href="../%EC%9D%B8%EA%B5%AC/">인구 &amp; 지역</a></h2>') && list.includes('10명을 20명으로 고쳤다.'));
  assert.ok(c.r.page().includes('href="./_corrections/"') && !banner(c.r.page()));
});

test('철회한 사실은 대신 볼 문서가 없거나 문서를 지워도 남고, 목차에서 뺀 문서는 모으지 않는다', async () => {
  const r = await maker()({ ...FILES, '숨김.md': '# 숨김\n', 'configure.yaml': `nav: {hide: [숨김.md]}\ncorrections:\n${entry()}${entry({ type: 'retraction', date: '2027-02-01' })}`
    + entry({ doc: '지움.md', type: 'retraction' }) + entry({ doc: '숨김.md', replacement: 'README.md' }) }, ['--no-stills']);
  assert.equal(r.code, 0, r.said);
  assert.match(plain(banner(r.page('인구'))), /^철회된 문서입니다 \(2027-02-01\).*정정한 문서입니다/);
  assert.ok(r.page('인구').includes('<div class="retracted">') && !r.page('숨김').includes('<div class="retracted">'));
  assert.ok(plain(banner(r.page('숨김'))).includes('대신 볼 문서: 소개'));
  const list = r.page('_corrections').match(/<article[^]*<\/article>/)[0];
  assert.ok(list.includes('지움.md') && !list.includes('숨김'));
});

test('잘못 적으면 알린다', async () => {
  const run = async yaml => { const r = await maker()({ ...FILES, 'configure.yaml': yaml }, ['--no-stills']); assert.equal(r.code, 1, yaml); return r.stderr; };
  for (const [more, says] of [[{ doc: '없음.md' }, 'doc 문서 없음.md가 없습니다'], [{ type: '정정' }, 'type에는'], [{ date: '2027-02-30' }, 'date에는'], [{ notice: 'x.md' }, 'notice 문서 x.md가 없습니다'],
    [{ versions: ['abc'] }, 'versions에는'], [{ replacement: 'x.md' }, 'replacement 문서 x.md가 없습니다'], [{ reason: 'x' }, '알 수 없는 항목 reason']]) {
    assert.ok((await run(`corrections:\n${entry(more)}`)).includes(says), says);
  }
  assert.ok((await run('corrections: 인구.md\n')).includes('목록을 적습니다'));
  assert.equal((await maker()({ ...FILES, 'configure.yaml': 'corrections:\n  - {doc: 인구.md, type: correction, date: 2027-01-10, notice: 사유.md}\n' }, ['--no-stills'])).code, 0);  // 따옴표 없는 날짜
});

browserTest('모은 페이지가 열리고, 옛 판을 볼 때도 정정 안내가 남는다', async open => {
  const make = maker();
  for (const [text, more] of [['10명', {}], ['20명', { 'configure.yaml': `time_machine: true\ncorrections:\n${entry({ type: 'retraction' })}` }]]) {
    writeFiles(make.docs, { ...FILES, '인구.md': `# 인구\n\n${text}\n`, ...more });
    commit(make.docs, text);
  }
  const old = git(make.docs, 'rev-parse', 'HEAD^').toString().slice(0, 10), r = await make({ 'configure.yaml': `time_machine: true\ncorrections:\n${entry({ type: 'retraction', versions: [old] })}` }, ['--no-stills', '--endpoint', 'https://relay.example.com']);
  assert.equal(r.code, 0, r.said);
  const page = await open(), top = (await serve(r.out)).replace(/repo\/$/, 'out/');
  await page.context().unrouteAll();
  await page.goto(`${top}_corrections/`);
  await expect(page.locator('article h2')).toHaveText('인구');
  await expect(page.locator('[data-fb-open]')).toHaveCount(0);
  await page.fill('[data-search]', '인구');
  await expect(page.locator('.search-results li').first()).toBeVisible();
  await page.keyboard.press('Escape');
  await page.locator('article li a', { hasText: old.slice(0, 7) }).click();
  await expect(page.locator('article')).toContainText('10명');
  await expect(page.locator('.correction')).toContainText('철회된 문서입니다');
  assert.match(await page.locator('#cite p').first().textContent(), /「인구」.*인용한 판/);  // 안내가 인용문 자리를 차지하지 않는다
  await page.locator('.tm-bar button', { hasText: '최신 판으로' }).click();
  await expect(page.locator('article')).toContainText('20명');
  await expect(page.locator('.correction')).toHaveCount(1);
  await page.locator('[data-cite]').click();
  await expect(page.locator('#cite .retracted')).toBeVisible();
  await page.screenshot({ path: process.env.SHOT || undefined });
});
