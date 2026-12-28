// 발행한 판을 GitHub Release에 저장하고 되살린다. GitHub은 gh를 흉내 낸 것과 로컬 원격 저장소로 대신한다.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { chmodSync, existsSync, rmSync } from 'node:fs';
import { delimiter, join } from 'node:path';
import { test } from 'node:test';
import { filesIn } from '../site/editions/archive.js';
import { commit, git, maker, read, ROOT, writeFiles } from './helpers.js';

// releases.json에 Release를 적고, 첨부파일은 <id>/에 둔다. 공개하면 원격 저장소에 태그가 생긴다.
const FAKE_GH = `#!/usr/bin/env node
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto'), { execFileSync } = require('node:child_process');
const dir = process.env.FAKE_GH, file = path.join(dir, 'releases.json'), args = process.argv.slice(2), flag = name => args[args.indexOf(name) + 1];
if (process.env.FAKE_GH_FAIL) process.exit(1);
let list = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file)) : [];
const save = () => fs.writeFileSync(file, JSON.stringify(list));
const found = tag => list.find(r => r.tag_name === tag);
if (args[0] === 'api' && args.includes('DELETE')) { list = list.filter(r => String(r.id) !== args.at(-1).split('/').at(-1)); save(); }
else if (args[0] === 'api') console.log(JSON.stringify([list]));
else if (args[1] === 'create') {
  const [, , tag, zip] = args, id = Date.now(), data = fs.readFileSync(zip);
  fs.mkdirSync(path.join(dir, String(id)));
  fs.writeFileSync(path.join(dir, String(id), path.basename(zip)), data);
  list.push({ id, tag_name: tag, draft: args.includes('--draft'), target: flag('--target'), assets: [{ name: path.basename(zip), digest: 'sha256:' + crypto.createHash('sha256').update(data).digest('hex') }] });
  save();
} else if (args[1] === 'edit') {
  const r = found(args[2]);
  r.draft = false;
  execFileSync('git', ['--git-dir', path.join(dir, 'origin.git'), 'tag', r.tag_name, r.target]);
  save();
} else if (args[1] === 'download') fs.copyFileSync(path.join(dir, String(found(args[2]).id), flag('--pattern')), path.join(flag('--dir'), flag('--pattern')));
`;

function project() {
  const make = maker(), hub = join(make.top, 'hub'), origin = join(hub, 'origin.git');
  writeFiles(hub, { 'bin/gh': FAKE_GH });
  chmodSync(join(hub, 'bin/gh'), 0o755);
  git(make.docs, 'init', '-q', '--bare', origin);
  const env = { ...process.env, PATH: join(hub, 'bin') + delimiter + process.env.PATH, FAKE_GH: hub, GH_REPO: 'owner/repo' };
  const store = (command, folder, more) => new Promise(done => {
    const child = spawn(process.execPath, [join(ROOT, 'site/store.js'), command, folder], { cwd: make.docs, env: { ...env, ...more } });
    let said = '';
    child.stdout.on('data', s => { said += s; });
    child.stderr.on('data', s => { said += s; });
    child.on('close', code => done({ code, said }));
  });
  const publish = async (version, folder) => {
    writeFiles(make.docs, { 'README.md': `# 글\n\n${version}판의 글\n`, 'configure.yaml': `version: "${version}"\n` });
    commit(make.docs, version);
    if (!git(make.docs, 'remote').length) git(make.docs, 'remote', 'add', 'origin', origin);
    git(make.docs, 'push', '-q', 'origin', 'HEAD:refs/heads/main');
    const r = await make({}, ['--archive', folder, '--no-stills']);
    assert.equal(r.code, 0, r.said);
  };
  const list = () => existsSync(join(hub, 'releases.json')) ? JSON.parse(read(hub, 'releases.json')) : [];
  const tags = () => git(make.docs, '--git-dir', origin, 'tag', '-l').toString().trim().split('\n');
  return { make, hub, store, publish, list, tags, at: name => join(make.top, name) };
}

const state = folder => filesIn(folder).sort().map(f => [f, read(folder, f)]);
const ok = r => assert.equal(r.code, 0, r.said);

test('가장 최근 Release의 ZIP 하나로 모든 판을 되살린다', async () => {
  const p = project();
  await p.publish('1', p.at('a'));
  ok(await p.store('save', p.at('a')));
  assert.deepEqual(p.list().map(r => [r.tag_name, r.draft, r.assets.map(a => a.name)]), [['edition/1', false, ['site-archive-1.zip']]]);
  ok(await p.store('save', p.at('a')));  // 새 판이 없으면 올리지 않는다
  assert.equal(p.list().length, 1);

  ok(await p.store('restore', p.at('b')));
  assert.deepEqual(state(p.at('b')), state(p.at('a')));
  await p.publish('2', p.at('b'));
  ok(await p.store('save', p.at('b')));
  ok(await p.store('restore', p.at('c')));
  assert.ok(read(p.at('c'), '1', 'index.html').includes('1판의 글') && read(p.at('c'), '2', 'index.html').includes('2판의 글'));
  assert.deepEqual(p.tags(), ['edition/1', 'edition/2']);
});

test('한 번에 여러 판을 저장하면 태그를 판마다 붙이고, 끊긴 초안은 다시 만든다', async () => {
  const p = project();
  await p.publish('1', p.at('a'));
  await p.publish('2', p.at('a'));
  writeFiles(p.hub, { 'releases.json': JSON.stringify([{ id: 1, tag_name: 'edition/2', draft: true, assets: [] }]) });
  ok(await p.store('save', p.at('a')));
  assert.deepEqual(p.list().map(r => [r.tag_name, r.draft, r.assets[0].name]), [['edition/2', false, 'site-archive-2.zip']]);
  assert.deepEqual(p.tags(), ['edition/1', 'edition/2']);
});

test('Release를 읽지 못하거나 지워졌으면 멈춘다', async () => {
  const p = project();
  await p.publish('1', p.at('a'));
  ok(await p.store('save', p.at('a')));
  let r = await p.store('restore', p.at('b'), { FAKE_GH_FAIL: '1' });
  assert.equal(r.code, 1, r.said);
  rmSync(join(p.hub, 'releases.json'));
  r = await p.store('restore', p.at('c'));
  assert.equal(r.code, 1);
  assert.match(r.said, /발행한 판을 찾을 수 없습니다: edition\/1/);
});

test('Release가 없으면 전에 쓰던 site-archive 브랜치에서 가져오고, 첫 저장에 그대로 담는다', async () => {
  const p = project();
  writeFiles(p.at('old'), { 'index.json': '{}', '0123456789/index.html': '<h1>옛 판</h1>\n' });
  writeFiles(p.make.docs, { 'README.md': '# 글\n' });
  commit(p.make.docs, '처음');
  const env = { GIT_INDEX_FILE: p.at('index'), GIT_WORK_TREE: p.at('old') }, was = { ...process.env };
  Object.assign(process.env, env);
  git(p.make.docs, 'add', '-A');
  const tree = git(p.make.docs, 'write-tree').toString().trim();
  delete process.env.GIT_INDEX_FILE;
  delete process.env.GIT_WORK_TREE;
  Object.assign(process.env, was);
  git(p.make.docs, 'update-ref', 'refs/remotes/origin/site-archive', git(p.make.docs, 'commit-tree', tree, '-m', '보관').toString().trim());

  ok(await p.store('restore', p.at('a')));
  assert.deepEqual(state(p.at('a')), state(p.at('old')));
  await p.publish('1', p.at('a'));
  ok(await p.store('save', p.at('a')));
  ok(await p.store('restore', p.at('b')));
  assert.equal(read(p.at('b'), '0123456789/index.html'), '<h1>옛 판</h1>\n');
});
