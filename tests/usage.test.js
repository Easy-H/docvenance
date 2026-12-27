// 데이터가 쓰인 곳: 문서 아래의 「근거 자료」와, 바뀐 데이터를 쓴 절 알림.
import assert from 'node:assert/strict';
import { readFileSync, renameSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { commit, git, maker, writeFiles } from './helpers.js';

const FILES = {
  'README.md': '# 소개\n\n첫 글.\n', 'data/pop.csv': '지역,인구\n가,10\n', 'data/raw.csv': '원,값\n가,1\n', 'data/etc.csv': 'x\n1\n', 'data/count.ipynb': '{}',
  '지역별 인구.md': '# 지역별 인구\n\n## 가 지역\n\n가 지역은 10명이다. [원표](data/pop.csv)를 본다.\n\n[인구](data/pop.csv)\n\n## 딴 절\n\n글이다.\n',
  '추이.md': '# 인구 추이\n\n## 흐름\n\n[추이](g.vl.json)\n', '무관.md': '# 무관\n\n[딴 표](data/etc.csv)\n', 'g.vl.json': '{"data": {"url": "data/pop.csv"}, "mark": "bar"}',
  'data/datapackage.json': JSON.stringify({ resources: [{ path: 'pop.csv', sources: [{ title: '집계 노트북', path: 'count.ipynb' }] },
    { path: 'count.ipynb', sources: [{ path: 'raw.csv' }, { title: '통계청', path: 'https://example.com/a?b=1&c=2' }] }, { path: 'raw.csv', sources: [{ path: 'pop.csv' }] }] }),
};
const used = html => html.match(/<section class="data-used"[^]*?<\/section>/)?.[0] ?? '';
const plain = html => html.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();

test('데이터를 쓴 곳과 출처를 문서 아래에 보인다', async () => {
  const r = await maker()(FILES, ['--no-stills']), here = used(r.page('지역별 인구')), there = used(r.page('추이'));
  assert.equal(r.code, 0, r.said);
  // 내려받기 버튼은 세지 않는다. 출처가 돌고 돌면 한 번만 적는다.
  assert.equal(plain(here), '근거 자료 pop.csv › 가 지역, 표 1 · 다른 문서: 「인구 추이」 그래프 1출처: 집계 노트북출처: raw.csv출처: 통계청');
  assert.equal(plain(there), '근거 자료 pop.csv › 그래프 1 · 다른 문서: 「지역별 인구」 가 지역, 표 1출처: 집계 노트북출처: raw.csv출처: 통계청');
  assert.ok(there.includes('href="../data/pop.csv"') && there.includes('href="https://example.com/a?b=1&amp;c=2"'));
  for (const html of [here, there]) {
    for (const [, id] of html.matchAll(/href="#([^"]+)"/g)) assert.ok(r.page(html === here ? '지역별 인구' : '추이').includes(` id="${decodeURIComponent(id)}"`), id);
  }
  assert.equal(used(r.page()), '');
});

test('목차에서 뺀 문서와 backlinks: false', async () => {
  const make = maker(), hidden = await make({ ...FILES, 'configure.yaml': 'nav: {hide: [추이.md]}\n' }, ['--no-stills']);
  assert.ok(!used(hidden.page('지역별 인구')).includes('다른 문서'));
  const off = await make({ 'configure.yaml': 'backlinks: false\n' }, ['--no-stills']);
  assert.ok(used(off.page('지역별 인구')).includes('표 1') && !used(off.page('지역별 인구')).includes('다른 문서'));
});

test('다른 문서가 같은 데이터를 써도 보관한 판이 늘지 않는다', async () => {
  const make = maker(), archive = join(make.top, 'archive'), args = ['--no-stills', '--archive', archive];
  writeFiles(make.docs, FILES);
  commit(make.docs, '처음');
  await make({}, args);
  const count = () => Object.fromEntries(Object.entries(JSON.parse(readFileSync(join(archive, 'index.json'), 'utf8'))).map(([k, v]) => [k, v.length]));
  const was = count();
  writeFiles(make.docs, { '셋째.md': '# 셋째\n\n[표](data/pop.csv)\n' });
  commit(make.docs, '셋째');
  assert.ok(used((await make({}, args)).page('추이')).includes('셋째'));
  assert.deepEqual(count(), { ...was, 셋째: 1 });
});

test('바뀐 데이터를 쓴 절을 알린다', async () => {
  const make = maker(), summary = join(make.top, 'summary.md');
  writeFiles(make.docs, FILES);
  commit(make.docs, '처음');
  const look = async (env = {}, base = 'HEAD') => {
    const r = await make({}, ['--no-stills', '--base', base], env);
    assert.equal(r.code, 0, r.said);  // 알리기만 한다
    return r.said.split('\n').filter(l => l.startsWith('  ') || l.includes('데이터가 바뀐 곳을') || l.includes('쓴 절이 없'));
  };
  const reset = () => { git(make.docs, 'reset', '-q', '--hard'); git(make.docs, 'clean', '-fdq'); };
  assert.deepEqual(await look(), ['바뀐 데이터를 쓴 절이 없습니다']);

  // 같은 절에서 두 번 써도 한 건이고, 무관한 문서는 나오지 않는다.
  writeFiles(make.docs, { 'data/pop.csv': '지역,인구\n가,20\n' });
  const both = ['  data/pop.csv → 인구 추이 › 흐름 (그래프 1)', '  data/pop.csv → 지역별 인구 › 가 지역 (글 속의 링크, 표 1)'];
  assert.deepEqual((await look({ GITHUB_ACTIONS: '1', GITHUB_STEP_SUMMARY: summary })).sort(), both);
  const table = readFileSync(summary, 'utf8');
  assert.ok(table.includes('| data/pop.csv | 지역별 인구 › 가 지역 | 글 속의 링크, 표 1 |') && !table.includes('무관'));
  reset();

  // 원자료를 고치면 거기서 나온 데이터를 쓴 절도 나온다.
  writeFiles(make.docs, { 'data/raw.csv': '원,값\n가,2\n' });
  assert.ok((await look()).includes('  data/raw.csv → 인구 추이 › 흐름 (그래프 1 · pop.csv의 출처)'));
  reset();

  // 고친 데이터를 더는 쓰지 않는 절도 나온다. 절의 제목만 바꾼 것은 끊긴 것이 아니다.
  writeFiles(make.docs, { 'data/pop.csv': '지역,인구\n가,20\n', '지역별 인구.md': '# 지역별 인구\n\n## 가 지역\n\n10명이다.\n', '추이.md': FILES['추이.md'].replace('흐름', '새 제목') });
  assert.deepEqual((await look()).sort(), ['  data/pop.csv → 인구 추이 › 새 제목 (그래프 1)', '  data/pop.csv → 지역별 인구 › 가 지역 (이제 이 자료를 쓰지 않음)']);
  reset();

  rmSync(join(make.docs, 'data/etc.csv'));
  writeFiles(make.docs, { '무관.md': '# 무관\n\n표를 뺐다.\n' });
  assert.deepEqual(await look(), ['  data/etc.csv → 무관 (이제 이 자료를 쓰지 않음 · 파일을 지움)']);
  reset();

  renameSync(join(make.docs, 'data/etc.csv'), join(make.docs, 'data/new.csv'));
  writeFiles(make.docs, { '무관.md': '# 무관\n\n[딴 표](data/new.csv)\n' });
  assert.deepEqual(await look(), ['바뀐 데이터를 쓴 절이 없습니다']);
  reset();
  assert.match((await look({}, '없는커밋'))[0], /견주지 않았습니다\. 기준 커밋 없는커밋/);
});
