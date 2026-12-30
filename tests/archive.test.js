// 보관한 판이 함께 쓰는 파일(v/_objects)과 사이트 크기.
import assert from 'node:assert/strict';
import { appendFileSync, cpSync, existsSync, readFileSync, rmSync, truncateSync } from 'node:fs';
import { join, posix } from 'node:path';
import { test } from 'node:test';
import { filesIn } from '../site/editions/archive.js';
import { report } from '../site/output/size.js';
import { commit, maker, read, tempDir, writeFiles } from './helpers.js';

const MAP = '```geojson\n{"type": "Point", "coordinates": [127, 37]}\n```\n';
const editions = archive => JSON.parse(read(archive, 'editions.json')).editions.map(e => e.dir);
const objects = archive => filesIn(join(archive, '_objects')).map(f => f.split('/').slice(1).join('/')).sort();
const state = dir => filesIn(dir).sort().map(f => [f, read(dir, f)]);
/** 보관한 페이지에서 이름이 name인 파일의 주소들. 사이트 맨 위에서 본 경로다. */
const urls = (archive, version, page, name) => [...read(archive, version, page, 'index.html').matchAll(/(?:href|src)="([^"]*)"/g)]
  .map(m => posix.join('v', version, page, decodeURIComponent(m[1].split(/[?#]/)[0]))).filter(p => p.endsWith(`/${name}`));

/** step은 판 번호를 올려 커밋하므로, 부를 때마다 판이 하나씩 는다. */
function steps() {
  const make = maker(), archive = join(make.top, 'archive'), args = ['--archive', archive, '--no-stills'];
  let n = 0;
  const step = async (message, files, env) => {
    writeFiles(make.docs, { 'configure.yaml': `version: "${++n}"\n`, ...files });
    commit(make.docs, message);
    return make({}, args, env);
  };
  return { make, archive, step, again: () => make({}, args) };
}

test('여러 판이 같은 파일을 함께 쓰고, 판마다 그때의 내용이 열린다', async () => {
  const { make, archive, step, again } = steps(), text = n => `# 글\n\n설명 ${n}\n\n[표](<자료/a b.csv>)와 ![그림](자료/a.png)\n\n${MAP}`;
  const was = 'year\n1900\n', now = 'year\n1901\n', csv = '나/자료/a b.csv';
  for (const [i, files] of [{ [csv]: was, '나/자료/a.png': 'png' }, {}, {}, { [csv]: now }].entries()) {
    const r = await step(`${i}`, { '나/글.md': text(i), ...files });
    assert.equal(r.code, 0, r.stderr);
  }
  const kept = editions(archive);
  assert.equal(kept.length, 4);
  assert.deepEqual(objects(archive), ['a b.csv', 'a b.csv', 'a.png', 'land.json', 'map.js', 'site.js', 'strings.js', 'style.css']);
  for (const [i, v] of kept.entries()) {
    assert.deepEqual(filesIn(join(archive, v)).filter(f => /\.(csv|png)$|assets\/(site\.js|style\.css)$/.test(f)), []);
    for (const [name, data] of [['a b.csv', i < 3 ? was : now], ['a.png', 'png']]) {
      const found = urls(archive, v, '나/글', name);
      assert.ok(found.length, name);
      for (const p of found) assert.equal(read(make.out, p), data, p);
    }
    const [js] = urls(archive, v, '나/글', 'site.js');
    for (const f of ['map.js', 'land.json']) assert.ok(existsSync(join(make.out, posix.dirname(js), f)), f);  // site.js가 제 옆에서 찾는다
  }
  assert.ok(existsSync(join(make.out, csv)));  // 최신 파일의 주소는 그대로다

  const before = state(archive);
  await again();
  assert.deepEqual(state(archive), before);
});

test('내용이 같고 이름이 다른 파일도 저마다의 이름으로 열린다', async () => {
  const { make, archive, step, again } = steps();
  const r = await step('첫 판', { 'README.md': '# 글\n\n![가](a.png)와 ![나](b.png)\n', 'a.png': 'png', 'b.png': 'png' });
  assert.equal(r.code, 0, r.stderr);
  const [v] = editions(archive);
  for (const name of ['a.png', 'b.png']) assert.equal(read(make.out, urls(archive, v, '.', name)[0]), 'png');
  assert.equal((await again()).code, 0);
});

test('그래프와 웹 페이지가 읽는 파일은 원래 경로에 둔다', async () => {
  const { archive, step } = steps(), graph = JSON.stringify({ data: { url: 'a.csv' }, mark: 'bar' });
  const r = await step('첫 판', { 'README.md': '# 글\n\n[그래프](d/a.vl.json)와 [표](d/a.csv)\n\n[쪽](d/p.html)와 ![그림](d/s.svg)\n', 'd/a.csv': 'x\n1\n', 'd/a.vl.json': graph,
    'd/p.html': '<!doctype html><img src="i.png">', 'd/i.png': 'i', 'd/s.svg': '<svg xmlns="http://www.w3.org/2000/svg"/>' });
  assert.equal(r.code, 0, r.stderr);
  const [v] = editions(archive);
  for (const f of ['a.csv', 'a.vl.json', 'p.html', 'i.png', 's.svg']) assert.ok(existsSync(join(archive, v, 'd', f)), f);
  assert.deepEqual(objects(archive), ['site.js', 'strings.js', 'style.css']);
});

test('전에 문서마다 보관한 판은 고치지 않고 함께 내놓는다', async () => {
  const { make, archive, step } = steps(), old = join(archive, '0123456789');
  writeFiles(archive, { 'index.json': '{".": [{"version": "0123456789"}]}', '0123456789/index.html': '<h1>옛 판</h1>\n', '0123456789/a.png': 'png' });
  const before = state(old);
  const r = await step('첫 판', { 'README.md': '# 글\n' });
  assert.equal(r.code, 0, r.stderr);
  assert.deepEqual(state(old), before);
  assert.deepEqual(state(join(make.out, 'v/0123456789')), before);
});

test('함께 쓰는 파일이 빠졌거나 달라졌으면 빌드가 멈춘다', async () => {
  const { make, archive, step, again } = steps();
  await step('첫 판', { 'README.md': '# 글\n\n![그림](a.png)\n', 'a.png': 'png' });
  await step('둘째 판', { 'README.md': '# 글\n\n그림을 뺐다\n' });
  const backup = join(make.top, 'backup');
  cpSync(archive, backup, { recursive: true });
  const png = join(archive, '_objects', filesIn(join(archive, '_objects')).find(f => f.endsWith('a.png')));
  appendFileSync(png, 'x');
  let r = await again();
  assert.equal(r.code, 1);
  assert.match(r.said, /내용이 보관한 때와 다릅니다/);
  rmSync(png);
  r = await again();
  assert.equal(r.code, 1);
  assert.match(r.said, /a\.png: 파일이 없습니다/);
  cpSync(backup, archive, { recursive: true });
  assert.equal((await again()).code, 0);
});

test('사이트 크기를 알린다', async () => {
  const { make, archive, step } = steps(), summary = join(make.top, 'summary.md');
  const r = await step('첫 판', { 'README.md': '# 글\n\n[표](a.csv)\n', 'a.csv': 'x\n1\n' }, { GITHUB_STEP_SUMMARY: summary });
  const bytes = filesIn(make.out).reduce((n, f) => n + readFileSync(join(make.out, f)).length, 0);
  assert.ok(r.stdout.includes(`사이트 크기 ${(bytes / 1e6).toFixed(1)}MB(보관한 판 `), r.stdout);
  assert.match(read(summary), /\| 종류 \| 최신 사이트 \| 보관한 판 \|/);
  assert.match(read(summary), /\| 화면 코드 \| 0\.2MB \| 0\.2MB \|/);
  assert.match((await make({}, ['--no-stills'])).stdout, /보관한 판 제외/);
  assert.ok(existsSync(archive));
});

test('700MB부터 큰 파일과 겹친 파일을 알리고, 1GB를 넘으면 실패한다', () => {
  const dir = tempDir(), said = { notice: [], warn: [], say: [] }, to = Object.fromEntries(Object.entries(said).map(([k, l]) => [k, s => l.push(s)]));
  const check = size => {
    for (const l of Object.values(said)) l.length = 0;
    truncateSync(join(dir, 'big.pdf'), size);  // 자리만 잡은 빈 파일
    report(dir, false, to);
  };
  writeFiles(dir, { 'big.pdf': '', 'a.csv': 'same', 'b.csv': 'same' });
  check(600e6);
  assert.deepEqual([said.notice.length, said.warn.length, said.say.length], [0, 0, 1]);
  check(700e6);
  assert.deepEqual([said.notice.length, said.warn.length], [1, 0]);
  assert.ok(said.say.some(s => s.includes('700.0MB big.pdf')) && said.say.some(s => s.includes('같은 파일 2개')));
  check(1e9);
  assert.deepEqual([said.notice.length, said.warn.length], [0, 1]);
});

test('srcset과 poster의 주소도 지금 사이트와 보관한 판에서 열린다', async () => {
  const { make, archive, step } = steps();
  const text = '# 글\n\n<picture><source srcset="a.png 1x, b.png 2x"><img src="a.png" alt=""></picture>\n\n<video poster="c.png"></video>\n';
  const r = await step('첫 판', { '나/글.md': text, '나/a.png': 'a', '나/b.png': 'b', '나/c.png': 'c' });
  assert.equal(r.code, 0, r.stderr);
  const [v] = editions(archive);
  for (const at of ['나/글', posix.join('v', v, '나/글')]) {
    const html = read(make.out, at, 'index.html');
    const found = [/srcset="([^" ]+) 1x, ([^" ]+) 2x"/, /poster="([^"]+)"/].flatMap(p => html.match(p).slice(1));
    assert.deepEqual(found.map(url => read(make.out, posix.join(at, decodeURIComponent(url)))), ['a', 'b', 'c'], at);
  }
});
