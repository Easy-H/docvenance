// 데이터 피드(data-feed.xml).
import assert from 'node:assert/strict';
import { existsSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { SaxesParser } from 'saxes';
import { commit, git, maker, read, writeFiles } from './helpers.js';

const FILES = { 'README.md': '# 가 & 나\n\n[표](d/a.csv) \n\n[그래프](g.vl.json)\n', '나.md': '# 나\n\n[표](d/a.csv)를 본다.\n', '숨김.md': '# 숨김\n\n[표](d/b.csv)\n', 'd/a.csv': 'x\n1\n', 'd/b.csv': 'x\n1\n',
  'g.vl.json': '{"data": {"url": "d/a.csv"}, "mark": "bar"}', 'configure.yaml': 'nav: {hide: [숨김.md]}\n' };

test('데이터가 바뀔 때마다 파일과 커밋에 하나씩 알린다', async () => {
  const make = maker(), args = ['--no-stills'];
  const entries = r => {
    const text = read(r.out, 'data-feed.xml');
    const p = new SaxesParser({ xmlns: true }); p.on('error', e => { throw e; }); p.write(text).close();
    return [...text.matchAll(/<entry>\n<id>(.*?)<\/id>\n<title>(.*?)<\/title>[^]*?<content type="html">(.*?)<\/content>/g)].map(m => m.slice(1));
  };
  const step = async (files, message, date) => {
    writeFiles(make.docs, files);
    commit(make.docs, message, date);
    return entries(await make({}, args));
  };
  let r = await make(FILES, args);
  assert.ok(!existsSync(join(r.out, 'data-feed.xml')) && !r.page().includes('data-feed'));  // git 기록이 없다

  const first = await step({}, '처음', '2026-01-01T00:00:00Z');
  assert.deepEqual(first.map(e => e[1]), ['d/a.csv 추가']);  // 세 군데에 써도 하나이고, 목차에서 뺀 문서의 것은 없다
  assert.ok(first[0][2].includes('가 &amp;amp; 나') && first[0][2].includes('%EB%82%98/') && !first[0][2].includes('숨김'));
  const second = await step({ 'd/a.csv': 'x\n비밀\n' }, '<b>값</b> 고침', '2026-01-02T00:00:00Z'), secret = git(make.docs, 'rev-parse', 'HEAD').toString().trim();
  assert.deepEqual(second.map(e => e[1]), ['d/a.csv 수정', 'd/a.csv 추가']);
  assert.equal(second[1][0], first[0][0]);
  assert.ok(second[0][2].includes(`/commit/${secret}`) && !read(make.out, 'data-feed.xml').includes('비밀'));
  assert.deepEqual(entries(await make({}, args)), second);  // 다시 만들어도 그대로다

  renameSync(join(make.docs, 'd/a.csv'), join(make.docs, 'd/c.csv'));
  const files = Object.fromEntries(['README.md', '나.md', 'g.vl.json'].map(f => [f, FILES[f].replace('a.csv', 'c.csv')]));
  const third = await step(files, '이름', '2026-01-03T00:00:00Z');
  assert.deepEqual(third.map(e => e.slice(0, 2)), second.map(e => e.slice(0, 2)));  // 이름만 바꾼 것은 알리지 않고, 지난 소식의 ID도 그대로다

  const hidden = entries(await make({ 'configure.yaml': `nav: {hide: [숨김.md]}\ntime_machine: {enabled: true, hide_commits: ["${secret.slice(0, 7)}"]}\n` }, args));
  assert.deepEqual(hidden.map(e => e[1]), ['d/a.csv 추가']);
  r = await make({ 'configure.yaml': 'feed: false\n' }, args);
  assert.ok(!existsSync(join(r.out, 'data-feed.xml')) && !r.page().includes('data-feed'));
});
