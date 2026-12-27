// 데이터에서 바뀐 값: 표를 견주는 규칙, 만들어지는 파일, 화면.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { expect } from 'playwright/test';
import { browserTest } from './browser.js';
import { compareTables } from '../site/datadiff.js';
import { commit, git, maker, read, serve, writeFiles } from './helpers.js';

const table = text => { const [names, ...rows] = text.trim().split('\n').map(l => l.split(',')); return { names, rows }; };
const diff = (a, b) => compareTables(table(a), table(b));

test('왼쪽 열로 행을 짝짓는다', () => {
  const d = diff('팀,승,패\n삼성,3,1\nKIA,2,2\nLG,1,3', '팀,승,패\nLG,1,3\n삼성,4,1\nKT,0,0');
  assert.deepEqual([d.key, d.changed, d.added, d.removed], [['팀'], [[['삼성'], '승', '3', '4']], [['KT', '0', '0']], [['KIA', '2', '2']]]);
  assert.deepEqual(d.counts, { changed: 1, rows: 1, added: 1, removed: 1 });
});

test('하나로 가릴 수 없으면 왼쪽의 여러 열을 함께 본다', () => {
  const before = '연도,리그,득점\n2024,KBO,5.1\n2024,MLB,4.4\n2025,KBO,4.8\n2025,MLB,4.5';
  const d = diff(before, before.replace('4.8', '4.9'));  // 득점은 우연히 겹치지 않는 열이다
  assert.deepEqual([d.key, d.changed, d.counts.added], [['연도', '리그'], [[['2025', 'KBO'], '득점', '4.8', '4.9']], 0]);
});

test('행을 가릴 수 없으면 더하고 뺀 행으로 본다', () => {
  const d = diff('가,나\n1,1\n1,1\n1,2', '가,나\n1,1\n1,3\n1,1\n1,1');
  assert.deepEqual([d.key, d.changed, d.added, d.removed], [[], [], [['1', '3'], ['1', '1']], [['1', '2']]]);
  const all = diff('가\n1\n2\n3', '가\n4\n5\n6');  // 짝이 하나도 없다
  assert.deepEqual([all.counts.changed, all.counts.added, all.counts.removed], [0, 3, 3]);
});

test('순서와 표기만 바뀐 것은 값이 바뀐 것이 아니다. 열을 더하고 빼고 이름을 바꾼 것을 알아챈다', () => {
  assert.deepEqual(diff('a,b\nx,1\ny,2', 'a,b\ny,2.0\nx,1').counts, { changed: 0, rows: 0, added: 0, removed: 0 });
  assert.equal(diff('a,b\nx,007', 'a,b\nx,7a').counts.changed, 1);
  const d = diff('a,b,c\nx,1,p\ny,2,q', 'a,점수,d\nx,1,0\ny,2,0');
  assert.deepEqual([d.columns, d.counts.changed], [{ added: ['d'], removed: ['c'], renamed: [['b', '점수']] }, 0]);
});

const RANKS = ['순위,팀,승률\n1,가,0.7\n2,나,0.6', '순위,팀,승률\n1,나,0.8\n2,가,0.7'];
test('기본 키를 적으면 그 열로 짝짓는다', () => {
  const keyed = (a, b, ...keys) => compareTables(table(a), table(b), keys);
  let d = keyed(...RANKS, ['팀'], ['팀']);
  assert.deepEqual([d.key, d.declared, d.note, d.counts.changed], [['팀'], true, '', 3]);
  assert.ok(d.changed.every(c => c[1] !== '팀'));
  assert.deepEqual(keyed(...RANKS, [], ['팀']).counts, d.counts);  // 적기 전의 기록에도 쓴다
  d = diff(...RANKS);
  assert.deepEqual([d.key, d.declared, d.counts.changed], [['순위'], false, 4]);

  d = keyed('값,연도,팀\n1,2024,가\n2,2025,가', '값,연도,팀\n2,2024,가\n1,2025,가', ['연도', '팀'], ['연도', '팀']);
  assert.deepEqual([d.key, d.counts.changed, d.counts.added], [['연도', '팀'], 2, 0]);

  // 겹치거나 빈 키가 있는 행만 더하고 뺀 행으로 본다.
  d = keyed('팀,승\n가,1\n나,1\n나,2\n,5', '팀,승\n가,2\n나,1\n나,3\n,6', ['팀'], ['팀']);
  assert.deepEqual([d.changed, d.added, d.removed], [[[['가'], '승', '1', '2']], [['나', '3'], ['', '6']], [['나', '2'], ['', '5']]]);
  assert.match(d.note, /겹치는 행/);

  assert.match(keyed(...RANKS, ['순위'], ['팀']).note, /기본 키가 바뀜: 순위 → 팀/);
  d = keyed('이름,승\n가,1', '팀,승\n가,1', ['이름'], ['팀']);
  assert.deepEqual([d.declared, /두 판에 모두 있지 않음: 팀/.test(d.note)], [false, true]);
});

const linkOf = page => page.match(/data-changes="([^"]*)"/)?.[1];
const DOC = { 'README.md': '# 가\n\n[표](a.csv)\n\n[그래프](a.vl.json)\n', 'a.vl.json': '{"data": {"url": "a.csv"}, "mark": "bar"}', 'configure.yaml': 'time_machine: true\n' };
/** a.csv를 차례로 고쳐 커밋한 사이트 */
async function site(values, more = {}, make = maker()) {
  writeFiles(make.docs, { ...DOC, ...more });
  values.forEach((csv, i) => { writeFiles(make.docs, { 'a.csv': csv }); commit(make.docs, `fix: 고침 ${i + 1}`, `2026-01-${String(i + 1).padStart(2, '0')}T12:00:00+09:00`); });
  const build = files => make(files ?? {}, ['--no-stills']);
  return { make, build, r: await build() };
}

test('커밋마다 바뀐 값을 적는다', async () => {
  const { r } = await site(['팀,승\n삼성,1\n', '팀,승\n삼성,2\n', '팀,승\n삼성,2\nLG,5\n']);
  assert.equal(r.code, 0, r.stderr);
  const at = linkOf(r.page()), data = JSON.parse(read(r.out, at.split('?')[0]));
  assert.equal(r.page().split(`data-changes="${at}"`).length, 3);  // 표와 그래프가 같은 파일을 쓴다
  assert.deepEqual([data.file, data.more, data.versions.map(v => [v.title, v.date.slice(0, 10), v.counts.changed, v.counts.added])], ['a.csv', false, [['고침 3', '2026-01-03', 0, 1], ['고침 2', '2026-01-02', 1, 0]]]);
});

test('옛 내용을 보이지 않기로 했으면 만들지 않는다', async () => {
  const values = ['팀,승\n삼성,1\n', '팀,승\n삼성,비밀\n', '팀,승\n삼성,3\n'];
  const all = r => existsSync(join(r.out, '_data')) ? read(r.out, linkOf(r.page()).split('?')[0]) : null;
  assert.equal(all((await site(values, { 'configure.yaml': '' })).r), null);  // 타임머신은 켜야 켜진다
  assert.equal(all((await site(values, { 'configure.yaml': 'time_machine: {enabled: true, hide: [README.md]}\n' })).r), null);
  const { make, build, r } = await site(values);
  assert.ok(all(r).includes('비밀'));
  const sha = git(make.docs, 'log', '-1', '--format=%H', '--skip=1').toString().trim();
  const hidden = await build({ 'configure.yaml': `time_machine: {enabled: true, hide_commits: ["${sha.slice(0, 8)}"]}\n` });
  assert.equal(hidden.code, 0, hidden.stderr);  // 데이터만 바뀐 커밋도 적을 수 있다
  assert.ok(!all(hidden).includes('비밀'));
  assert.deepEqual(JSON.parse(all(hidden)).versions.map(v => v.changed[0].slice(2)), [['1', '3']]);
});

test('첫 판뿐이거나 표가 아니면 만들지 않고, 많으면 줄인다', async () => {
  assert.equal(linkOf((await site(['a\n1\n'])).r.page()), undefined);
  const rows = n => 'a,b\n' + Array.from({ length: 150 }, (_, i) => `${i},${n}\n`).join('');
  const { r } = await site(Array.from({ length: 13 }, (_, n) => rows(n))), data = JSON.parse(read(r.out, linkOf(r.page()).split('?')[0]));
  assert.deepEqual([data.versions.length, data.more, data.versions[0].counts.changed, data.versions[0].changed.length], [10, true, 150, 100]);
});

browserTest('무엇을 기준으로 견주었는지 적는다', async open => {
  const pack = JSON.stringify({ resources: [{ path: 'a.csv', schema: { fields: [], primaryKey: ['팀'] } }] }), page = await open('', { network: true });
  for (const [more, said] of [[{ 'datapackage.json': pack }, '팀 기준으로 비교'], [{}, '순위 기준으로 비교(자동으로 고른 열)']]) {
    const { r } = await site(RANKS.map(t => t + '\n'), more);
    await page.goto((await serve(r.out)).replace(/repo\/$/, 'out/'));
    await page.locator('[id="표"] .fig-more').click();
    await page.locator('[id="표"] .data-date a').click();
    await expect(page.locator('#changes .changes-note').first()).toHaveText(said);
  }
});

browserTest('데이터 수정일을 누르면 바뀐 값이 뜬다', async open => {
  const { r } = await site(['팀,승,주석\n삼성,1,<b>\nKIA,3,\n', '팀,승,주석\n삼성,2,<b>\nLG,5,<i>\n']), page = await open('', { network: true });
  await page.goto((await serve(r.out)).replace(/repo\/$/, 'out/'));
  const dialog = page.locator('#changes'), date = page.locator('[id="표"] .data-date a');
  const more = page.locator('[id="표"] .fig-more');
  await more.click();
  await date.click();
  await expect(dialog.locator('h3')).toHaveText('2026-01-02 고침 2');
  await expect(dialog.locator('section > p').first()).toHaveText('값 1개 바뀜(1행) · 1행 더함 · 1행 뺌');
  await expect(dialog.locator('del')).toHaveText('1');
  await expect(dialog.locator('ins')).toHaveText('2');
  await expect(dialog.locator('.added td')).toHaveText(['LG', '5', '<i>']);
  await expect(dialog.locator('.removed td')).toHaveText(['KIA', '3', '']);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await page.locator('[id="그래프"] .fig-more').click();
  await page.locator('[id="그래프"] .data-date a').click();  // 다시 열어도 하나만 있다
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('section')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await page.route('**/_data/**', route => route.abort());  // 불러오지 못하면 GitHub으로 간다
  await page.route('https://github.com/**', route => route.fulfill({ body: 'GitHub' }));
  await more.click();
  await date.click();
  await page.waitForURL('https://github.com/owner/repo/commits/main/a.csv');
});
