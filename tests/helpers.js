// tests/_docs의 예제 문서로 사이트를 만들어 두고 테스트에 넘긴다. 실행: npm test
import { execFileSync, spawn } from 'node:child_process';
import { appendFileSync, cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { devNull, tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer, listen } from '../site/preview/server.js';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const CLI = join(ROOT, 'site/cli.js');
export const SITE = 'https://owner.github.io/repo/';
const FILLER = '채움 글이다. '.repeat(150) + '\n\n';
// 긴 절 끝에 있는 말까지 내려가는지 보는 문서. 확장 한자(𠀀)는 JavaScript에서 두 글자로 센다.
const LONG = `# 만주 연구\n\n첫머리 𠀀𠀁 글.\n\n## 자료\n\n${FILLER.repeat(4)}여기 여**진족**이 있다.\n\n`
  + `## 특수 & 절\n\n${FILLER}누르하치 여진족 Apple\n\n<details><summary>접은 글</summary>\n\n숨은코드말\n\n</details>\n\n## 마지막\n\n홍타이지\n`;

export const read = (...parts) => readFileSync(join(...parts), 'utf8');

process.setMaxListeners(0);

/** 테스트 파일이 끝나면 지우는 폴더 */
export function tempDir() {
  const dir = mkdtempSync(join(tmpdir(), 'rs-test-'));
  process.on('exit', () => rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }));
  return dir;
}

export function writeFiles(dir, files) {
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, name)), { recursive: true });
    writeFileSync(join(dir, name), text);
  }
}

/** 명령을 실행한다: {code, stdout, stderr, said(둘 다)} */
export function run(args, env = {}, cwd = ROOT) {
  const { GITHUB_ACTIONS, GITHUB_STEP_SUMMARY, ...clean } = process.env;
  const child = spawn(process.execPath, [CLI, ...args], { cwd, env: { ...clean, ...env } });
  let stdout = '', stderr = '';
  child.stdout.setEncoding('utf8').on('data', s => { stdout += s; });
  child.stderr.setEncoding('utf8').on('data', s => { stderr += s; });
  return new Promise(done => child.on('close', code => done({ code, stdout, stderr, said: stdout + stderr })));
}

export const build = (docs, out, args = [], env) => run(['build', docs, '--repo', 'owner/repo', '--out', out, ...args], env);

/** date를 적으면 그때 커밋한 것으로 한다. */
export function commit(docs, message, date) {
  git(docs, 'init', '-q');
  git(docs, 'add', '-A');
  gitAt(date, docs, 'commit', '-q', '-m', message);
}

export const git = (docs, ...args) => gitAt(null, docs, ...args);

function gitAt(date, docs, ...args) {
  // 개발자의 git 설정(서명, 훅)에 영향을 받지 않게 한다.
  const who = ['AUTHOR', 'COMMITTER'].flatMap(w => [[`GIT_${w}_NAME`, 'test'], [`GIT_${w}_EMAIL`, 'test@example.com']]);
  return execFileSync('git', args, { cwd: docs, env: { ...process.env, GIT_CONFIG_GLOBAL: devNull, GIT_CONFIG_NOSYSTEM: '1', ...Object.fromEntries(who), ...(date && { GIT_COMMITTER_DATE: date }) } });
}

/** {경로: 내용}으로 작은 사이트를 만드는 함수. 같은 함수를 다시 부르면 파일을 더하거나 고쳐 다시 만든다. */
export function maker() {
  const top = tempDir(), docs = join(top, 'docs'), out = join(top, 'out');
  mkdirSync(docs);
  const make = async (files, args, env) => {
    writeFiles(docs, files);
    return { ...await build(docs, out, args, env), docs, out, page: (name = '.') => read(out, name, 'index.html') };
  };
  return Object.assign(make, { top, docs, out });
}

/** 예제 문서를 두 번 커밋하고 판 1을 발행한 사이트. 주소는 GitHub Pages처럼 /repo/ 아래다. */
export async function exampleSite() {
  const top = tempDir(), docs = join(top, 'docs'), out = join(top, 'www/repo'), archive = join(top, 'archive');
  cpSync(join(ROOT, 'tests/_docs'), docs, { recursive: true });
  writeFileSync(join(docs, '긴 글.md'), LONG);
  writeFileSync(join(docs, 'CITATION.cff'), 'cff-version: 1.2.0\nversion: "1"\n');
  commit(docs, '첫 판');
  appendFileSync(join(docs, 'README.md'), '\n둘째 판에서 더한 말.\n');
  commit(docs, '둘째 판');
  const result = await build(docs, out, ['--archive', archive, '--endpoint', 'https://relay.example.com']);
  if (result.code !== 0) throw new Error(result.stderr);
  return { ...result, docs, out, archive, page: name => read(out, name, 'index.html') };
}

/** 예제 사이트를 띄운다. 주소는 …/repo/ 이다. */
export async function serve(out) {
  const server = createServer(() => dirname(out));
  const port = await listen(server);
  server.unref();
  return `http://127.0.0.1:${port}/repo/`;
}
