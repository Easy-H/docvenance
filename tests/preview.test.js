// docvenance preview: 저장하면 다시 만들어 새로고침하는지 본다.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { rmSync, statSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import { join } from 'node:path';
import { test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { CLI, commit, git, tempDir, writeFiles } from './helpers.js';

const DOCS = { 'README.md': '# 가\n\n첫 글\n\n[소리](a.mp3)\n\n[지도](a.geojson)\n', 'a.mp3': '0123456789', 'a.geojson': '{"type": "Point", "coordinates": [127, 37]}' };

/** 미리보기를 띄운다: {url, output(), text(경로), until(조건), stop()} */
async function start(t, docs, ...args) {
  const child = spawn(process.execPath, [CLI, 'preview', docs, '--no-open', ...args]);
  let output = '';
  for (const s of [child.stdout, child.stderr]) s.setEncoding('utf8').on('data', d => { output += d; });
  const closed = new Promise(done => child.on('close', done));
  const until = async (check, what) => {
    for (const end = Date.now() + 15_000; Date.now() < end; await sleep(50)) {
      const found = await check();
      if (found) return found;
      if (child.exitCode !== null) break;
    }
    throw new Error(`${what}\n${output}`);
  };
  t.after(() => { child.kill(); });  // 테스트가 실패해도 남지 않게 한다
  const url = await until(() => output.match(/http:\/\/127\.0\.0\.1:\d+\//)?.[0], '주소가 나오지 않습니다');
  const text = async (path = '', headers = {}) => (await fetch(url + path, { headers })).text();
  return { url, output: () => output, text, until, stop: () => { child.kill('SIGINT'); return closed; } };
}

test('저장하면 다시 만들어 새로고침한다', async t => {
  const docs = tempDir();
  writeFiles(docs, DOCS);
  const p = await start(t, docs);
  let page = await p.text();
  assert.ok(page.includes('첫 글') && page.includes('EventSource') && page.includes('data-preview="map"') && !page.includes('data-snap'));
  assert.ok(!(await p.text('', { 'Sec-Fetch-Dest': 'iframe' })).includes('EventSource'));

  let reloads = 0;
  const events = await fetch(p.url + '__preview', { signal: t.signal }), reader = events.body.getReader();
  (async () => { for (let r; !(r = await reader.read()).done;) if (Buffer.from(r.value).includes('data:')) reloads++; })().catch(() => {});
  await sleep(1000);  // 띄우기 전에 저장한 것이 늦게 알려지는 일이 있다
  const before = reloads;
  writeFileSync(join(docs, 'README.md'), '# 가\n\n둘째 글 [끊김](none.md)\n');
  await p.until(() => reloads > before && p.output().includes('none.md'), '새로고침하지 않습니다');
  page = await p.text();
  assert.ok(page.includes('둘째 글'));  // 잘못이 있어도 보인다
  assert.match(p.output(), /찾을 수 없는 링크 none\.md[^]*고칠 것이 있습니다/);

  const times = () => p.output().match(/만들었습니다|고칠 것이/g).length, was = times();
  writeFiles(docs, { '.git/HEAD': 'x', '_build/a.html': 'x', 'node_modules/a.js': 'x' });
  await sleep(1000);
  assert.equal(times(), was);  // 사이트에 들어가지 않는 파일
  writeFiles(docs, { 'README.md': '# 가\n', '새 폴더/나.md': '# 나\n\n새 문서\n' });
  await p.until(async () => (await p.text(encodeURI('새 폴더/나/'))).includes('새 문서'), '새 문서가 보이지 않습니다');
  await p.stop();
});

test('커밋이 있으면 태그의 판과 /beta/를 배포본처럼 보이고, version을 올려 커밋하면 새 판이 보인다', async t => {
  const docs = tempDir(), config = v => `version: ${v}\n`;
  writeFiles(docs, { 'README.md': '# 가\n\n첫 판의 글\n', 'configure.yaml': config(1) });
  commit(docs, '첫 판');
  git(docs, 'tag', 'edition/1');
  writeFiles(docs, { 'README.md': '# 가\n\n발행 뒤의 글\n' });
  commit(docs, '고침');
  writeFiles(docs, { 'README.md': '# 가\n\n저장만 한 글\n' });
  const p = await start(t, docs);
  assert.ok((await p.text()).includes('첫 판의 글'));
  assert.ok((await p.text('v/1/')).includes('첫 판의 글'));
  assert.ok((await p.text('beta/')).includes('저장만 한 글'));

  writeFiles(docs, { 'configure.yaml': config(2) });
  commit(docs, '판올림');
  await p.until(async () => (await p.text('v/2/')).includes('저장만 한 글'), '새 판이 보이지 않습니다');
  assert.ok((await p.text()).includes('저장만 한 글') && (await p.text('v/1/')).includes('첫 판의 글'));
  // 다시 띄우거나 커밋해도 만든 판은 다시 만들지 않는다.
  git(docs, 'tag', 'edition/2');
  const made = () => ['1', '2'].map(v => statSync(join(docs, '_build/preview/archive', v, 'index.html')).mtimeMs);
  const before = made();
  await p.stop();
  writeFiles(docs, { 'README.md': '# 가\n\n셋째 글\n' });
  commit(docs, '또 고침');
  const next = await start(t, docs);
  assert.ok((await next.text('beta/')).includes('셋째 글') && (await next.text()).includes('저장만 한 글'));
  assert.deepEqual(made(), before);
  await next.stop();
  // 빌드 조건이 다르면 다시 만든다.
  const other = await start(t, docs, '--repo', 'other/repo');
  assert.notDeepEqual(made(), before);
  await other.stop();
  assert.equal(git(docs, 'worktree', 'list').toString().trim().split('\n').length, 1);
  assert.equal(git(docs, 'status', '--porcelain').toString(), '');
});

test('사이트를 만들 수 없으면 앞의 것을 그대로 보인다', async t => {
  const docs = tempDir(), bad = join(docs, '나.md');
  writeFiles(docs, DOCS);
  const p = await start(t, docs);
  await sleep(500);
  writeFileSync(bad, Buffer.from([0x23, 0x20, 0xb0, 0xa1]));  // UTF-8이 아닌 문서
  await p.until(() => p.output().includes('앞서 만든 것을 그대로 보입니다'), '알리지 않습니다');
  assert.ok(p.output().includes('나.md: UTF-8이 아닙니다'));
  assert.ok((await p.text()).includes('첫 글'));
  rmSync(bad);
  await p.until(() => p.output().match(/만들었습니다/g).length >= 2, '다시 만들지 않습니다');
  await p.stop();
});

test('가장 큰 포트가 쓰이고 있으면 아무 포트나 쓴다', async t => {
  const docs = tempDir();
  writeFiles(docs, DOCS);
  const other = http.createServer().listen(65_535, '127.0.0.1');
  t.after(() => other.close());
  await new Promise(done => { other.on('listening', done); other.on('error', done); });  // 다른 프로그램이 이미 쓰고 있어도 된다
  const p = await start(t, docs, '--port', '65535');
  assert.notEqual(new URL(p.url).port, '65535');
  assert.ok((await p.text()).includes('첫 글'));
  await p.stop();
});

test('포트가 쓰이고 있으면 다음 것을 쓰고, 나눠 받기와 바깥 경로를 바르게 다룬다', async t => {
  const docs = tempDir();
  writeFiles(docs, DOCS);
  const other = http.createServer().listen(0, '127.0.0.1');
  t.after(() => other.close());
  await new Promise(done => other.on('listening', done));
  const { port } = other.address(), p = await start(t, docs, '--port', String(port));
  assert.notEqual(new URL(p.url).port, String(port));
  const part = await fetch(p.url + 'a.mp3', { headers: { Range: 'bytes=2-4' } });  // Safari의 재생기
  assert.deepEqual([part.status, part.headers.get('content-range'), await part.text()], [206, 'bytes 2-4/10', '234']);
  assert.equal((await fetch(p.url + '..%2f..%2f..%2fetc/hosts')).status, 404);
  assert.equal((await fetch(p.url + '없음')).status, 404);
  await p.stop();
});
