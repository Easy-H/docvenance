// 문서 폴더를 사이트로 만들어 브라우저에 띄우고, 파일을 저장할 때마다 다시 만들어 새로고침한다.
import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, watch, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { filesIn } from '../editions/archive.js';
import { createServer, listen } from './server.js';
import { currentFeedback } from '../build/config.js';

const HERE = dirname(dirname(fileURLToPath(import.meta.url)));  // 빌더의 site/ 폴더
const EVENTS = '/__preview';
const RELOAD = `<script>new EventSource('${EVENTS}').onmessage = () => location.reload();</script>`;
// 사이트에 들어가지 않는 파일(.git, _build, node_modules 등)이 바뀐 것은 무시한다.
const ignored = file => file.split(/[\\/]/).some(part => /^[._]|~$/.test(part) || part === 'node_modules');

/** 문서 폴더의 지금 커밋. git 저장소가 아니거나 커밋이 없으면 빈 글이다. */
function headOf(docs) {
  try {
    return execFileSync('git', ['rev-parse', 'HEAD'], { cwd: docs, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return '';
  }
}

async function freePort(server, port) {
  for (let p = port; p < port + 20 && p <= 65_535; p++) {
    try {
      return await listen(server, p);
    } catch (e) {
      if (e.code !== 'EADDRINUSE') throw e;
    }
  }
  return listen(server);
}

function openBrowser(url) {
  const [command, ...args] = process.platform === 'darwin' ? ['open', url] : process.platform === 'win32' ? ['cmd', '/c', 'start', '', url] : ['xdg-open', url];
  spawn(command, args, { stdio: 'ignore', detached: true }).on('error', () => {}).unref();  // 열 수 없으면 주소를 보고 직접 연다
}

/** 만든 판을 남겨 두는 <문서 폴더>/_build/preview/archive. 빌더나 저장소 이름이 달라졌거나 만들다 끊겼으면 비운다. */
function cacheOf(docs, settings) {
  const top = join(docs, '_build'), cache = join(top, 'preview'), stamp = join(cache, 'builder'), archive = join(cache, 'archive');
  const hash = createHash('sha256').update(JSON.stringify(settings));
  for (const file of filesIn(HERE).sort()) hash.update(file).update(readFileSync(join(HERE, file)));
  const key = hash.digest('hex');
  mkdirSync(cache, { recursive: true });
  if (!existsSync(join(top, '.gitignore'))) writeFileSync(join(top, '.gitignore'), '*\n');
  if (!existsSync(stamp) || readFileSync(stamp, 'utf8') !== key || existsSync(join(cache, 'building'))) {
    rmSync(archive, { recursive: true, force: true });
    rmSync(join(cache, 'building'), { force: true });
    writeFileSync(stamp, key);
  }
  return { archive, building: join(cache, 'building') };
}

/** 끝내라는 신호(Ctrl+C)를 받을 때까지 돌아간다. */
export async function preview({ docs, repo, endpoint, port, open }) {
  docs = resolve(docs);
  const temp = mkdtempSync(join(tmpdir(), 'docvenance-')), clients = new Set();
  let shown = null, builder = null, again = false, count = 0, head = '', timer;

  /** 사이트를 새 폴더에 만들고, 다 되면 보이는 폴더를 바꾼다. 만드는 동안에는 앞의 것이 그대로 보인다. */
  function build() {
    if (builder) {
      again = true;
      return Promise.resolve();
    }
    const out = join(temp, String(++count)), start = Date.now();
    // 커밋이 있으면 배포본처럼 판과 /beta/를 나눈다. 만든 판은 남겨 두고 새 판만 더 만든다.
    head = headOf(docs);
    const cache = head && cacheOf(docs, [repo, currentFeedback(docs, endpoint)]);
    if (cache) writeFileSync(cache.building, '');
    // 빌더의 코드를 고쳐도 바로 적용되게 따로 띄운다.
    builder = spawn(process.execPath, [join(HERE, 'cli.js'), 'build', docs, '--repo', repo, '--endpoint', endpoint, '--out', out, '--no-stills', '--quiet', ...(cache ? ['--archive', cache.archive, '--local'] : [])],
      // 판을 만드는 작업 폴더도 끝낼 때 함께 지워지게 임시 폴더를 이 안에 둔다.
      { stdio: 'inherit', env: { ...process.env, TMPDIR: temp, TEMP: temp, TMP: temp } });
    return new Promise(done => builder.on('close', code => {
      builder = null;
      if (existsSync(join(out, '.nojekyll'))) {
        if (cache) rmSync(cache.building, { force: true });
        const old = shown;
        shown = out;
        if (old) rmSync(old, { recursive: true, force: true });
        for (const res of clients) res.write('data: 1\n\n');
        console.log(`${new Date().toLocaleTimeString('ko-KR')} ${code ? '고칠 것이 있습니다(위의 경고). 이대로 배포하면 실패합니다' : '만들었습니다'} (${((Date.now() - start) / 1000).toFixed(1)}초)`);
      } else {
        rmSync(out, { recursive: true, force: true });
        console.error(`사이트를 만들지 못했습니다.${shown ? ' 앞서 만든 것을 그대로 보입니다' : ''}`);
      }
      if (again) {
        again = false;
        build();
      }
      done();
    }));
  }

  const server = createServer(() => shown ?? temp, {
    // 문서에 넣은 웹 페이지(iframe)까지 저마다 새로고침하지 않게, 주소창에 연 페이지에만 넣는다.
    change: (html, req) => ['document', undefined].includes(req.headers['sec-fetch-dest']) ? html.replace(/<\/body>(?![^]*<\/body>)/, end => RELOAD + end) : html,
    first(req, res) {
      if (req.url !== EVENTS) return false;
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' }).write('\n');
      clients.add(res);
      req.on('close', () => clients.delete(res));
      return true;
    },
  });

  const stop = code => {
    builder?.kill();
    rmSync(temp, { recursive: true, force: true });
    if (head) spawn('git', ['worktree', 'prune'], { cwd: docs, stdio: 'ignore', detached: true }).unref();
    process.exit(code);
  };
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, () => stop(0));

  await build();
  if (!shown) stop(1);
  // 빌더 자신(HERE)도 지켜본다. 빌더를 고치면서 실제 문서로 확인할 수 있다.
  for (const folder of [docs, HERE]) {
    watch(folder, { recursive: true }, (_, file) => {
      if (file && ignored(file)) return;
      clearTimeout(timer);
      timer = setTimeout(build, 150);  // 한꺼번에 저장한 파일을 모아 한 번만 만든다
    });
  }
  // 커밋은 .git만 바꾸므로 따로 본다. version을 올려 커밋하면 새 판이 보인다.
  setInterval(() => {
    if (!builder && headOf(docs) !== head) build();
  }, 1000);
  // localhost는 같은 포트를 쓰는 다른 프로그램으로 이어질 수 있어(IPv6), 이 서버가 받는 주소를 그대로 쓴다.
  const url = `http://127.0.0.1:${await freePort(server, port)}/`;
  console.log(`\n  ${url}\n\n문서를 저장하면 다시 만들어 새로고침합니다. 끝내려면 Ctrl+C를 누르세요.\n`);
  if (open) openBrowser(url);
}
