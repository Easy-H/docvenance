// 고칠 곳을 알리는 글(파일, 행, 고치는 법)과 init이 만드는 파일.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { build, git, maker, read, run, tempDir } from './helpers.js';

test('잘못마다 파일, 행, 고치는 법을 알린다', async () => {
  const r = await maker()({
    'README.md': '---\nauthors: [홍길동]\n---\n# 가\n\n[끊김](b.md)\n\n각주[^x]\n\n[또](없음.md) [또](없음.md)\n',
    'sub/b.md': '# 나\n',
    'configure.yaml': 'titel: 가\nnav:\n  hide: [x.md]\ncorrections:\n  - {doc: README.md}\n',
  });
  assert.equal(r.code, 1);
  for (const said of [
    'configure.yaml: 1행: 알 수 없는 설정 titel\n  고치기: 이름을 바꿉니다: titel → title',
    'configure.yaml: 3행: nav.hide의 x.md가 없습니다',
    'configure.yaml: 5행: corrections의 1번째',
    'README.md: 6행: 찾을 수 없는 링크 b.md\n  고치기: sub/b.md',
    'README.md: 8행: 내용이 없는 각주 [^x]\n  고치기: ',
    'README.md: 10행: 찾을 수 없는 링크',
  ]) assert.ok(r.stderr.includes(said), `${said}\n---\n${r.stderr}`);
});

test('YAML을 읽지 못하면 행과 까닭을 우리말로 알린다', async () => {
  const r = await maker()({ 'README.md': '# 가\n', 'configure.yaml': 'title: 가\nurl: a: b\n' });
  assert.equal(r.code, 1);
  assert.match(r.stderr, /configure\.yaml: 2행: 한 줄에 「이름: 값」이 두 번 있습니다 \(설정을 읽지 못했습니다\)\n  고치기: /);
});

test('GitHub Actions에서는 저장소 맨 위에서 본 파일과 행을 적는다', async () => {
  for (const [sub, prefix] of [['', ''], ['docs', 'docs/']]) {
    const top = tempDir(), docs = join(top, sub);
    mkdirSync(docs, { recursive: true });
    writeFileSync(join(docs, 'README.md'), '# 가\n\n[끊김](없음.md)\n');
    git(top, 'init', '-q');
    const r = await build(docs, join(tempDir(), 'out'), ['--no-stills'], { GITHUB_ACTIONS: 'true' });
    assert.ok(r.stdout.includes(`::error file=${prefix}README.md,line=3::README.md: 3행: 찾을 수 없는 링크`), r.stdout);
  }
});

test('init은 바로 빌드되는 파일을 만들고, 이미 있는 파일은 고치지 않는다', async () => {
  const top = tempDir(), docs = join(top, 'docs');
  git(top, 'init', '-q');
  mkdirSync(docs);
  writeFileSync(join(docs, 'README.md'), '# 내 글\n');
  let r = await run(['init', docs]);
  assert.equal(r.code, 0, r.said);
  assert.match(r.stdout, /이미 있음 docs\/README\.md/);
  assert.match(r.stdout, /github:chess-freak\/outpost#v2 preview docs/);
  assert.match((await run(['init', docs, '--repo', 'Owner/notes'])).stdout, /https:\/\/owner\.github\.io\/notes\//);
  assert.equal(read(docs, 'README.md'), '# 내 글\n');
  for (const name of ['site.yml', 'check.yml']) assert.match(read(top, '.github/workflows', name), /build\.yml@v2\n[^]*docs_dir: docs/);
  r = await build(docs, join(tempDir(), 'out'), ['--no-stills']);
  assert.equal(r.code, 0, r.said);
  writeFileSync(join(docs, 'configure.yaml'), 'title: 고침\n');
  assert.equal((await run(['init', docs])).code, 0);
  assert.equal(read(docs, 'configure.yaml'), 'title: 고침\n');
});

test('init은 저장소 맨 위에서는 docs_dir을 적지 않고, git이 없어도 된다', async () => {
  const top = tempDir();
  const r = await run(['init', top]);
  assert.equal(r.code, 0, r.said);
  assert.ok(existsSync(join(top, 'README.md')));
  assert.ok(!read(top, '.github/workflows/site.yml').includes('docs_dir'));
});

test('exclude에 적은 파일과 폴더는 페이지도 파일도 만들지 않고, 없는 것을 적어도 된다', async () => {
  const make = maker();
  let r = await make({ 'README.md': '# 가\n', 'AGENTS.md': '# 지침\n', 'drafts/a.md': '# 초안\n', 'drafts/a.csv': 'x\n1\n', 'configure.yaml': 'exclude: [AGENTS.md, CLAUDE.md, drafts/]\n' }, ['--no-stills']);
  assert.equal(r.code, 0, r.said);
  for (const p of ['AGENTS', 'AGENTS.md', 'drafts']) assert.ok(!existsSync(join(r.out, p)), p);
  assert.doesNotMatch(read(r.out, 'llms.txt') + read(r.out, 'sitemap.xml') + read(r.out, 'assets/search.json'), /AGENTS|drafts|지침|초안/);
  r = await make({ 'README.md': '# 가\n\n[지침](AGENTS.md)\n' }, ['--no-stills']);
  assert.equal(r.code, 1);
  assert.match(r.stderr, /README\.md: 3행: 찾을 수 없는 링크 AGENTS\.md/);
});
