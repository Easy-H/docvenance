// Release에 붙일 자료 묶음.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { filesIn } from '../site/editions/archive.js';
import { commit, git, read, run, tempDir, writeFiles } from './helpers.js';

const pack = (...resources) => JSON.stringify({ resources });
const FILES = { 'README.md': '# 소개\n\n[표](data/인구.csv)\n\n[딴 표](<빠진 것.csv>)\n', '숨김.md': '# 비밀 문서\n\n[표](data/인구.csv)\n', '빠진 것.csv': 'x\n1\n', 'data/인구.csv': `지역,인구\n${'가,10\n'.repeat(200)}`, 'data/a.bin': 'x', 'data/s.json': '{"fields": [{"name": "지역"}]}', 'data/남.csv': 'x\n',
  LICENSE: '조건', 'configure.yaml': 'nav: {hide: [숨김.md]}\n', '사유.md': '# 잘못 [옮김]\n', 'data/datapackage.json': pack({ path: ['인구.csv'], schema: 's.json' }, { path: 'a.bin' }, { path: 'https://example.com/b.csv' }) };

function repo(files = FILES) {
  const top = tempDir(), docs = join(top, 'docs'), out = join(top, 'release');
  const save = more => { writeFiles(docs, more); commit(docs, '고침', '2026-01-02T03:04:06Z'); };
  save(files);
  const make = async (version, folder = docs) => { rmSync(out, { recursive: true, force: true }); return run(['bundle', folder, '--repo', 'owner/repo', '--version', version, '--out', out]); };
  const open = () => { const to = tempDir(), [zip] = readdirSync(out).filter(f => f.endsWith('.zip')); execFileSync('unzip', ['-q', join(out, zip), '-d', to]); return { zip, to, files: filesIn(to).map(f => f.normalize('NFC')).filter(f => !statSync(join(to, f)).isDirectory()).sort() }; };
  return { docs, out, save, make, open };
}

test('버전을 적지 않으면 가장 가까운 태그를 쓰되, 판의 태그는 쓰지 않는다', async () => {
  const { docs, out, save } = repo();
  git(docs, 'tag', 'v1.0');
  save({ 'README.md': '# 고침\n' });
  git(docs, 'tag', 'edition/2026.12');
  const r = await run(['bundle', docs, '--repo', 'owner/repo', '--out', out]);
  assert.equal(r.code, 0, r.said);
  assert.match(readdirSync(out).find(f => f.endsWith('.zip')), /^repo-v1\.0-1-g[0-9a-f]{10}-data\.zip$/);
});

test('적은 파일만 담고, 목록이 실제 파일과 맞는다', async () => {
  const { docs, out, make, open, save } = repo(), r = await make('v1.0/가');
  assert.equal(r.code, 0, r.said);
  assert.ok(r.said.includes('묶음에 없는 자료: 빠진 것.csv') && r.said.includes('넣지 않습니다: https://example.com/b.csv'), r.said);
  const { zip, to, files } = open(), manifest = JSON.parse(read(to, 'MANIFEST.json')), first = readFileSync(join(out, zip));
  assert.equal(zip, 'repo-v1.0--data.zip');
  assert.deepEqual(files, ['LICENSE', 'MANIFEST.json', 'data/a.bin', 'data/datapackage.json', 'data/s.json', 'data/인구.csv'].sort());
  assert.deepEqual(manifest.files.map(f => f.path).sort(), files.filter(f => f !== 'MANIFEST.json'));
  for (const f of manifest.files) {
    const data = readFileSync(join(to, f.path));
    assert.deepEqual([f.bytes, f.sha256], [data.length, createHash('sha256').update(data).digest('hex')], f.path);
    assert.ok(data.equals(readFileSync(join(docs, f.path))));
  }
  assert.equal(manifest.commit, git(docs, 'rev-parse', 'HEAD').toString().trim());
  // 커밋하지 않은 것은 담지 않는다. 같은 커밋이면 같은 파일이다.
  writeFiles(docs, { 'data/인구.csv': '아직\n' });
  await make('v1.0/가');
  assert.ok(readFileSync(join(out, zip)).equals(first));

  save({ 'data/datapackage.json': pack({ path: '없음.csv' }) });
  const bad = await make('v2');
  assert.ok(bad.code === 1 && bad.stderr.includes('커밋에 없습니다: data/없음.csv'));
  save({ 'data/datapackage.json': pack({ path: '인구.csv' }), 'data/인구.csv': 'version https://git-lfs.github.com/spec/v1\n' });
  assert.ok((await make('v2')).stderr.includes('Git LFS'));
});

test('앞 버전 뒤로 바뀐 자료와 정정을 설명에 적는다', async () => {
  const { docs, out, make, save } = repo();
  await make('v1');
  assert.ok(!read(out, 'notes.md').includes('바뀐 자료'));
  git(docs, 'tag', 'v1');
  save({ 'note.txt': '판' });
  git(docs, 'tag', 'edition/2');  // 정식 판의 태그는 자료의 앞 버전이 아니다
  save({ 'data/인구.csv': '지역,인구\n가,20\n', 'data/b.csv': 'x\n1\n', 'data/datapackage.json': pack({ path: '인구.csv' }, { path: 'b.csv' }),
    'configure.yaml': 'nav: {hide: [숨김.md]}\ncorrections:\n  - {doc: README.md, type: correction, date: 2026-01-02, notice: 사유.md}\n  - {doc: 숨김.md, type: retraction, date: 2026-01-02, notice: 사유.md}\n' });
  git(docs, 'tag', 'v2');
  assert.equal((await make('v2')).code, 0);
  const notes = read(out, 'notes.md');
  for (const line of ['## v1 뒤로 바뀐 자료', '- 추가: `data/b.csv`', '- 수정: `data/인구.csv`', '- 뺌: `data/a.bin`', '바뀐 자료를 쓴 곳:\n\n- 소개', '- 정정(2026-01-02): 소개 — 잘못 \\[옮김\\]']) assert.ok(notes.includes(line), `${line}\n${notes}`);
  assert.ok(!notes.includes('비밀'));
});

test('폴더 하나만 사이트로 만들면 저장소 맨 위의 이용 조건을 담고, 적은 자료가 없으면 묶지 않는다', async () => {
  const { docs, out, make, open } = repo({ LICENSE: '조건', 'CITATION.cff': 'x: 1\n', 'd/README.md': '# 가\n', 'd/a.csv': 'x\n1\n', 'd/datapackage.json': pack({ path: 'a.csv' }), 'e/README.md': '# 나\n' });
  assert.equal((await make('v1', join(docs, 'd'))).code, 0);
  assert.deepEqual(open().files, ['CITATION.cff', 'LICENSE', 'MANIFEST.json', 'a.csv', 'datapackage.json']);
  const none = await make('v1', join(docs, 'e'));
  assert.ok(none.code === 0 && none.said.includes('묶음을 만들지 않습니다') && existsSync(join(out, 'notes.md')) && readdirSync(out).length === 1);
});
