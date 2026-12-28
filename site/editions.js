// 판본: configure.yaml의 version(metadata의 CITATION.cff에 있으면 그것)으로 정식 판을 발행하고, 그 뒤의 수정은 /beta/에 둔다.
//
// - 판 번호가 없고 발행한 적도 없으면 판을 관리하지 않는 보통 사이트를 만든다.
// - 판 번호는 있는데 아직 발행하지 못했으면, 기본 주소에 작업본을 「베타」로 보인다. /beta/는 기본 주소로 안내만 한다.
// - 처음 쓰는 version이면 그 커밋의 사이트를 한 벌 만들어 <보관 폴더>/<판>/에 고정한다(<사이트>/v/<판>/).
// - 기본 주소는 마지막 판의 커밋을 지금 빌더로 다시 만든 것이고, /beta/는 지금 커밋이다.
// - 판끼리의 비교는 발행할 때 한 번만 만든다. 정정과 철회의 안내는 배포할 때마다 지금의 것을 덧붙인다.
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join as path, resolve } from 'node:path';
import YAML from 'yaml';
import { copyArchive, filesIn, resolveUrl, share, verify } from './archive.js';
import { build, RETRACTED, currentFeedback } from './build.js';
import * as corrections from './corrections.js';
import { table } from './csvtable.js';
import { compareTables } from './datadiff.js';
import { Diff, MAJOR } from './diff.js';
import * as datadict from './datadict.js';
import { git } from './gitlog.js';
import * as llms from './llms.js';
import { metadataPath } from './paper.js';
import * as size from './size.js';
import { esc, join, loose, Problem, quote, relative, sha256, suffix, unesc } from './text.js';

const RECORD = 'editions.json';   // 발행 성공 기록: {editions: [{version, dir, commit, date, changes}], scanned, beta}
const DETAIL = '_edition.json';   // 판마다 다음 비교에 쓰는 본문과 자료
const SHARED = new Set(['.csv', '.tsv', '.pdf', '.png', '.jpg', '.jpeg', '.gif', '.webp', '.avif']);
const CODE = ['assets/site.js', 'assets/style.css'], MAP = ['assets/map.js', 'assets/land.json'];  // site.js는 map.js를 제 옆에서 찾는다
const ATTR = /\b(href|src)="([^"]*)"/g;
const MD_LINK = /(\]\()(<[^<>\n]*>|[^()\s]+)/g;

const read = file => readFileSync(file, 'utf8');
const write = (file, text) => {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
};
const json = (file, none) => existsSync(file) ? JSON.parse(read(file)) : none;
const under = page => page === '.' ? '' : page + '/';
const up = file => '../'.repeat(file.split('/').length - 1) || './';
const link = (url, text) => `<a href="${esc(url)}">${esc(text)}</a>`;

/** 저장소 안의 그 커밋에 적힌 판 번호. configure.yaml의 version을 읽고, metadata의 CITATION.cff에 version이 있으면 그것을 쓴다.
 *  legacy면 발행한 판을 다시 만드는 것이라, 두 설정이 없던 때의 커밋은 그때처럼 CITATION.cff를 읽는다.
 *  {version: 앞뒤 공백을 뺀 글 또는 null, file: 읽은 파일, why: 값이 없는 까닭, off: 판을 관리하지 않음, over: 덮어쓴 configure.yaml의 번호} */
export function versionAt(docs, sha, { legacy = false } = {}) {
  const prefix = git(docs, 'rev-parse', '--show-prefix')?.toString().trim() ?? '';
  const show = file => git(docs, 'show', `${sha}:${file}`);
  // failsafe: 1.10을 1.1로 읽지 않는다
  const read = data => YAML.parse(loose(data), { schema: 'failsafe', uniqueKeys: false, logLevel: 'error' });
  const failed = (file, e) => ({ version: null, file, why: `읽지 못했습니다: ${e.message.split('\n')[0]}` });
  const text = v => typeof v === 'string' && !['', '~', 'null'].includes(v.trim().toLowerCase()) ? v.trim() : '';
  const isOff = v => ['false', 'no', 'off'].includes(v.toLowerCase());

  let config;
  const data = show(`${prefix}configure.yaml`);
  try {
    config = (data && read(data)) || {};
  } catch (e) {
    return failed('configure.yaml', e);
  }
  const own = text(config.version);
  if (isOff(own)) return { version: null, file: 'configure.yaml', off: true };
  let ref = text(config.metadata);
  if (isOff(ref)) ref = '';

  let found = null;  // metadata의 {file, version}
  if (ref) {
    const at = metadataPath(prefix, ref), cff = at === null ? null : show(at);
    if (!cff) return { version: null, file: ref, why: '파일이 저장소에 없습니다' };
    try {
      found = { file: ref, version: text(read(cff)?.version) };
    } catch (e) {
      return failed(ref, e);
    }
  } else if (legacy && !Object.hasOwn(config, 'metadata') && !Object.hasOwn(config, 'version')) {
    const cff = show(`${prefix}CITATION.cff`) ?? show('CITATION.cff');
    try {
      if (cff) found = { file: 'CITATION.cff', version: text(read(cff)?.version) };
    } catch (e) {
      return failed('CITATION.cff', e);
    }
  }
  if (found?.version) return { version: found.version, file: found.file, ...(own && own !== found.version && { over: own }) };
  return own ? { version: own, file: 'configure.yaml' } : { version: null, file: null, off: true };
}

/** 판 번호를 읽은 곳. */
export const versionNote = ({ version, file, why, over }) => `판 번호: ${version ?? '없음'} (${file}${why ? `: ${why}` : ''}${over ? `, configure.yaml의 ${over} 대신` : ''})`;

/** 판의 폴더 이름. 주소에 쓸 수 없거나 겹치면 판 번호의 해시를 쓴다. 커밋 해시 꼴은 전에 보관한 페이지와 겹치므로 피한다. */
function dirName(version, folder) {
  const plain = /^[0-9A-Za-z][0-9A-Za-z._-]{0,60}$/.test(version) && !/\.\.|\.$|\.lock$/.test(version) && !/^[0-9a-f]{7,}(-\d+)?$/.test(version) && !existsSync(path(folder, version));
  return plain ? version : `v-${sha256(version).slice(0, 10)}`;
}

/** 그 커밋의 작업 폴더를 만들어 run(문서 폴더)을 부른다. */
async function atCommit(docs, sha, run) {
  const prefix = git(docs, 'rev-parse', '--show-prefix')?.toString().trim() ?? '';
  const temp = mkdtempSync(path(tmpdir(), 'rs-edition-')), tree = path(temp, 'tree');
  if (!git(docs, 'worktree', 'add', '--detach', '--quiet', tree, sha)) {
    rmSync(temp, { recursive: true, force: true });
    throw new Problem(`발행한 커밋 ${sha.slice(0, 10)}을 저장소에서 찾을 수 없습니다. edition/ 태그로 되살린 뒤 다시 배포하세요`);
  }
  try {
    return await run(path(tree, prefix));
  } finally {
    git(docs, 'worktree', 'remove', '--force', tree);
    rmSync(temp, { recursive: true, force: true });
  }
}

// ---------------------------------------------------------------- 비교

/** 앞 판과 견주어 tree에 <페이지>/_diff.json과 _data/<파일>.json을 만든다. 달라진 문서의 목록을 돌려준다. */
function compare(folder, tree, before, after) {
  const old = new Map(Object.entries(before.detail.pages).map(([page, d]) => [d.md, { ...d, page }]));
  const data = new Map(), changes = [], from = before.version, to = after.version;
  for (const [file, now] of Object.entries(after.detail.data)) {
    const was = before.detail.data[file];
    if (was?.hash === now.hash) continue;
    let compared = null;
    if (was && /\.(csv|tsv|json)$/i.test(file) && !/\.v[lg]\.json$/i.test(file)) {
      const a = table(readFileSync(path(folder, was.path)), file), b = table(readFileSync(path(tree, file)), file);
      if (a && b) compared = compareTables(a, b, [was.key, now.key]);
    }
    data.set(file, { how: was ? 'changed' : 'added', compared });
    if (compared) write(path(tree, `_data/${sha256(file).slice(0, 12)}.json`), JSON.stringify({ file: file.split('/').at(-1), more: false, versions: [{ sha: after.commit, date: after.date, title: `${from} → ${to}`, ...compared }] }));
  }
  const rows = [];
  for (const [page, now] of Object.entries(after.detail.pages)) {
    const was = old.get(now.md);
    old.delete(now.md);
    if (!was) {
      rows.push({ how: 'added', page, title: now.title });
      continue;
    }
    const diff = new Diff(was.body, now.body);
    if (diff.same) continue;
    const major = diff.ratio > MAJOR;
    write(path(tree, page, '_diff.json'), JSON.stringify({ from, to, major, ...(!major && { html: diff.html }) }));
    rows.push({ how: 'changed', page, title: now.title, was: was.page, diff: true });
  }
  for (const d of old.values()) rows.push({ how: 'removed', title: d.title, was: d.page });
  for (const [file, { how }] of data) {
    const pages = Object.entries(after.detail.pages).filter(([, d]) => d.data.includes(file)).map(([page, d]) => ({ page, title: d.title }));
    if (pages.length) changes.push({ file, how, pages });
  }
  return { from, rows, data: changes };
}

/** 판의 비교를 tree의 화면에 잇는다. 「앞 판과 비교」 버튼과, 표와 그래프의 「바뀐 값」 주소를 넣는다. */
function linkCompare(tree, fromDir, libs) {
  for (const file of filesIn(tree).filter(f => f.endsWith('index.html'))) {
    const at = path(tree, file), text = read(at), page = file === 'index.html' ? '' : file.slice(0, -'index.html'.length);
    const button = fromDir && existsSync(path(tree, page, '_diff.json'))
      ? `<button type="button" data-compare data-from="rs-top:v/${esc(fromDir)}/${esc(quote(page, '/'))}" data-libs="${esc(JSON.stringify(libs))}">앞 판과 비교</button>` : '';
    const next = text.replace('<!--rs-compare-->', button)
      .replace(/ data-changes="([^"]*)"/g, (_, list) => {
        const found = list.split(' ').map(x => `_data/${x.slice('rs-data:'.length)}.json`).filter(f => existsSync(path(tree, f)));
        return found.length ? ` data-changes="${found.join(' ')}"` : '';
      });
    if (next !== text) writeFileSync(at, next);
  }
}

// ---------------------------------------------------------------- 고정

/** 만든 사이트 tree를 <보관 폴더>/<판>/에 고정한다. 큰 파일과 화면 코드는 함께 쓰는 자리로 옮기고, 그 주소로 고쳐 적는다. */
function freeze(folder, tree, edition, fixed, latest) {
  const moved = new Map(), all = filesIn(tree);
  const code = [...CODE, ...all.filter(f => MAP.includes(f))], codeAt = share(folder, tree, code);
  for (const p of code) moved.set(p, join(codeAt, p.split('/').at(-1)));
  for (const p of all) {
    if (SHARED.has(suffix(p)) && !fixed.has(p)) moved.set(p, join(share(folder, tree, [p]), p.split('/').at(-1)));
  }
  for (const p of ['feed.xml', 'data-feed.xml']) moved.set(p, p);  // 피드는 기본 주소의 것을 구독한다
  const to = path(folder, edition.dir), here = join('v', edition.dir);
  for (const file of all) {
    if (moved.has(file) || file === 'sitemap.xml') continue;
    const dir = join(file, '..'), real = join(here, dir);
    const moveTo = (url, encode) => {
      const p = resolveUrl(dir, url);
      return p !== null && moved.has(p) ? encode(quote(relative(moved.get(p), real)) + unesc(url).slice(unesc(url).split(/[?#]/)[0].length)) : null;
    };
    const attrs = text => text.replace(ATTR, (whole, attr, value) => {
      const next = moveTo(value, esc);
      return next === null ? whole : `${attr}="${next}"`;
    });
    let out = null;
    if (file.endsWith('.html')) {
      out = attrs(read(path(tree, file)));
      if (file.endsWith('index.html')) {
        const page = file.slice(0, -'index.html'.length);
        out = out.replace('</head>', `<meta name="robots" content="noindex">\n<link rel="canonical" href="${esc(latest + quote(page, '/'))}">\n</head>`)
          .replace('<article class="markdown">\n', `<article class="markdown">\n<p class="old-version" role="note">${esc(edition.version)} 판(${edition.date})입니다. <a href="rs-top:${esc(quote(page, '/'))}">최신 판 보기</a> · <a href="rs-top:versions/">판본 목록</a></p>\n`);
      }
    } else if (file.endsWith('.md') || file === 'llms.txt') {
      out = read(path(tree, file)).replace(MD_LINK, (whole, open, url) => {
        const next = moveTo(url, x => x);
        return next === null ? whole : open + next;
      });
    } else if (file.endsWith('_diff.json')) {
      const diff = JSON.parse(read(path(tree, file)));
      if (diff.html) diff.html = attrs(diff.html);
      out = JSON.stringify(diff);
    }
    if (out === null) {
      mkdirSync(dirname(path(to, file)), { recursive: true });
      cpSync(path(tree, file), path(to, file), { preserveTimestamps: true });
    } else write(path(to, file), out);
  }
  const data = Object.fromEntries(Object.entries(edition.detail.data).map(([file, d]) => [file, { ...d, path: moved.has(file) ? moved.get(file).slice('v/'.length) : `${edition.dir}/${file}` }]));
  write(path(to, DETAIL), JSON.stringify({ ...edition.detail, data }));
}

/** 판의 커밋으로 사이트를 만든다. 정식 판의 화면은 발행할 때도, 그 뒤에 다시 만들 때도 같다. */
async function buildStable(options, record, edition, out, more = {}, log = {}) {
  const result = {}, commit = edition.commit;
  // 데이터 피드에는 판 사이의 변화만 넣는다.
  const site = record.editions;
  const changes = site.flatMap(e => (e.changes ?? []).map(c => ({ file: c.file, how: c.how, sha: e.commit, date: e.date, title: `${e.version} 판`,
    url: `rs-site:versions/${e.dir}/changes/`, pages: c.pages.map(p => ({ title: p.title, url: `rs-site:${quote(under(p.page), '/')}` })) })));
  const good = await atCommit(options.docs, commit, docs => build({ ...options, docs, out, base: null, quiet: true, log: 'none', result, legacy: true, ...log,
    stage: { kind: 'stable', version: edition.version, dir: edition.dir, date: edition.date, ref: commit, changes, ...more } }));
  if (existsSync(path(out, 'data-feed.xml'))) writeFileSync(path(out, 'data-feed.xml'), read(path(out, 'data-feed.xml')).replaceAll('rs-site:', quote(result.url, ':/')));
  return { good, result };
}

/** sha의 사이트를 새 판으로 발행한다. 빌드에 잘못이 있으면 발행하지 않고 null.
 *  dir을 주면 이미 발행한 판을 다시 만드는 것이라, 그 폴더에 두고 지금 빌더가 알리는 잘못으로 거르지 않는다. */
async function publishEdition(options, folder, record, sha, version, dir = null) {
  const temp = mkdtempSync(path(tmpdir(), 'rs-publish-')), tree = path(temp, 'out');
  try {
    const date = git(options.docs, 'log', '-1', '--format=%cs', sha).toString().trim(), before = record.editions.at(-1);
    const edition = { version, dir: dir ?? dirName(version, folder), commit: sha, date };
    const { good, result } = await buildStable(options, record, edition, tree, { notices: false }, { log: dir ? 'none' : 'errors' });
    if (!good && !dir) return null;
    const pages = Object.fromEntries(result.docs.filter(d => !d.hidden).map(d => [d.page, { md: d.md, title: d.title, data: d.data,
      body: d.body.replace(/ data-snap="\d+"|<!--\/?rs-snap:\d+-->/g, '') }]));
    const hidden = Object.fromEntries(result.docs.filter(d => d.hidden).map(d => [d.md, d.page]));
    await atCommit(options.docs, sha, async docs => {
      const found = [...new Set(Object.values(pages).flatMap(d => d.data))];
      edition.detail = { pages, hidden, data: Object.fromEntries(found.map(f => [f, { hash: sha256(readFileSync(path(tree, f))), key: keyOf(f, docs) }])) };
    });
    const changes = before ? compare(folder, tree, { ...before, detail: json(path(folder, before.dir, DETAIL)) }, edition) : null;
    linkCompare(tree, before?.dir, result.libs);
    freeze(folder, tree, edition, result.fixed, result.url);
    record.editions.push({ version, dir: edition.dir, commit: sha, date, ...(changes && { from: changes.from, rows: changes.rows, changes: changes.data }) });
    return record.editions.at(-1);
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}

/** 데이터 파일의 기본 키. 그때의 datapackage.json에서 읽는다. */
function keyOf(file, docs) {
  const found = datadict.find(file, p => existsSync(path(docs, p)) ? readFileSync(path(docs, p)) : null);
  return datadict.primaryKeyOf(found);
}

/** 로컬에서: 배포가 붙인 edition/<폴더> 태그의 커밋으로 발행한 판을 다시 만든다. GitHub에 접속하지 않는다. */
async function publishTagged(options, folder, record, say) {
  const { docs } = options, lines = args => git(docs, ...args)?.toString().split('\n').filter(Boolean) ?? [];
  const tagged = new Map(lines(['tag', '-l', 'edition/*']).map(t => [git(docs, 'rev-parse', `${t}^{commit}`).toString().trim(), t.slice('edition/'.length)]));
  if (!tagged.size) return;
  for (const sha of lines(['rev-list', '--topo-order', '--reverse', ...tagged.keys()]).filter(sha => tagged.has(sha))) {
    const { version } = versionAt(docs, sha, { legacy: true });
    if (!version) say(`edition/${tagged.get(sha)} 태그의 커밋에서 version을 읽지 못해 그 판을 뺍니다`, true);
    else await publishEdition(options, folder, record, sha, version, tagged.get(sha));
    record.scanned = sha;
  }
}

/** 로컬에서 남겨 둔 판을 그대로 써도 되는가. 아니면 처음부터 다시 만든다. */
function reusable(docs, record, head) {
  const tags = git(docs, 'tag', '-l', 'edition/*')?.toString().split('\n').filter(Boolean) ?? [];
  // 배포한 적이 없으면, 지금 커밋에서 첫 배포를 하는 것처럼 다시 만든다.
  if (!tags.length && record.scanned !== head) return false;
  const made = new Map(record.editions.map(e => [`edition/${e.dir}`, e.commit]));
  if (tags.some(t => made.get(t) !== git(docs, 'rev-parse', `${t}^{commit}`).toString().trim())) return false;
  // 태그가 없는 판은 미리 보기가 만든 것이다. 그 커밋이 지금 기록에 없으면 버린다.
  return record.editions.every(e => tags.includes(`edition/${e.dir}`) || git(docs, 'merge-base', '--is-ancestor', e.commit, head) !== null);
}

/** 첫 발행 때 볼 커밋: history(오래된 것부터)의 끝에서, 지금의 판 번호가 이어지는 구간. 그 번호를 적기 전의 커밋은 발행하지 않는다. */
function sinceVersion(docs, history) {
  const head = history.length - 1, { version } = versionAt(docs, history[head]);
  let from = head;
  while (version && from > 0 && versionAt(docs, history[from - 1]).version === version) from--;
  return history.slice(from);
}

/** 새로 발행할 커밋을 찾아 차례로 발행한다. 마지막으로 처리한 커밋을 돌려준다. */
async function publishNew(options, folder, record, head, say) {
  const { docs } = options, used = new Set(record.editions.map(e => e.version));
  const history = range => git(docs, 'rev-list', '--first-parent', '--reverse', range).toString().split('\n').filter(Boolean);
  let commits = [head];
  if (record.scanned && git(docs, 'merge-base', '--is-ancestor', record.scanned, head) !== null) commits = history(`${record.scanned}..${head}`);
  else if (!record.editions.length) commits = sinceVersion(docs, history(head));
  let waiting = null;  // 빌드가 실패해 아직 발행하지 못한 판이 처음 나온 곳의 앞 커밋
  let last = record.scanned ?? null;
  for (const sha of commits) {
    const { version } = versionAt(docs, sha);
    if (version && !used.has(version)) {
      const made = await publishEdition(options, folder, record, sha, version);
      if (made) {
        used.add(version);
        say(`${version} 판을 발행했습니다(커밋 ${sha.slice(0, 10)})`);
        waiting = null;
      } else {
        waiting ??= { version, before: last };
      }
    }
    last = sha;
  }
  if (waiting && !used.has(waiting.version)) {
    say(`${waiting.version} 판은 빌드에 잘못이 있어 발행하지 않았습니다. 고쳐서 올리면 발행합니다`, true);
    return waiting.before;
  }
  return head;
}

// ---------------------------------------------------------------- 조립

/** 그 판에서 문서(md)가 있던 페이지. 그 판에 없던 문서는 null. 첫 화면 설정처럼 주소를 바꾸는 것이 판마다 다를 수 있다.
 *  hidden을 적지 않은 옛 기록에서는, 목차에서 뺀 문서를 지금의 주소에서 찾되 그 자리에 다른 문서가 있으면 버린다. */
function pagesOf(detail, current) {
  const known = new Map([...Object.entries(detail.hidden ?? {}), ...Object.entries(detail.pages).map(([page, d]) => [d.md, page])]);
  return md => known.get(md) ?? (detail.hidden || detail.pages[current.pageOf(md)] ? null : current.pageOf(md));
}

/** 정정과 철회 안내의 링크. 영향받은 판은 사이트에 있는 것으로 잇고, 전에 보관한 페이지가 없으면 GitHub의 그 커밋으로 잇는다. */
function noticeLinks(out, record, current) {
  const at = (dir, md) => {
    const detail = json(path(out, 'v', dir, DETAIL), null), page = detail ? pagesOf(detail, current)(md) : current.pageOf(md);
    return page !== null && existsSync(path(out, 'v', dir, page, 'index.html')) ? `rs-top:v/${dir}/${quote(under(page), '/')}` : '';
  };
  return {
    link: md => link(`rs-top:beta/${quote(under(current.pageOf(md)), '/')}`, current.title(md)),
    version: (md, c) => at(c.slice(0, 10), md) || `https://github.com/${current.repo}/tree/${c}`,
    edition: (md, v) => at(record.editions.find(x => x.version === v)?.dir ?? '-', md),
  };
}

/** tree의 정식 판(version) 화면에 지금의 정정과 철회를 덧붙인다. 원문은 고치지 않는다. */
function applyNotices(tree, list, version, current, links, pageOf = null) {
  const shown = list.filter(c => !c.editions.length || c.editions.includes(version));
  const detail = json(path(tree, DETAIL), null);
  pageOf ??= detail ? pagesOf(detail, current) : current.pageOf;
  const about = Map.groupBy(shown, c => pageOf(c.doc));
  // 고정본(v/)과 베타는 저마다의 판으로 따로 다룬다.
  for (const file of filesIn(tree).filter(f => /(^|\/)index\.(html|md)$/.test(f) && !/^(v|beta)\//.test(f))) {
    const page = dirname(file), said = about.get(page) ?? [], at = path(tree, file), text = read(at);
    if (!text.includes('<!--rs-corrections-->')) continue;
    let next;
    if (file.endsWith('.html')) {
      next = text.replace('<!--rs-corrections-->', corrections.banner(said, links));
      if (said.some(c => c.type === 'retraction')) next = next.replace(/(<dialog class="fb cite" id="cite"[^]*?<\/div>\s*<div>)/, `$1${RETRACTED}`);
    } else {
      next = text.replace('<!--rs-corrections-->', said.map(c => `> **${c.type === 'retraction' ? '철회된' : '정정한'} 문서입니다** (${c.date}). 사유: ${current.url}beta/${quote(under(current.pageOf(c.notice)), '/')}\n>\n`).join(''));
    }
    writeFileSync(at, next);
  }
  const file = path(tree, 'llms.txt'), here = shown.filter(c => !detail || detail.pages[pageOf(c.doc)]);
  if (here.length && existsSync(file)) {
    let text = read(file);
    // 직접 작성한 색인은 고치지 않는다. 자동으로 만든 것에만 판의 상태가 적혀 있다.
    if (detail && text.includes(llms.status({ kind: 'stable', version }))) text = llms.retract(text, detail, here.filter(c => c.type === 'retraction').map(c => pageOf(c.doc)));
    writeFileSync(file, `${text}\n## 정정과 철회\n\n${here.map(c => `- ${c.type === 'retraction' ? '철회' : '정정'}(${c.date}): [${current.title(c.doc)}](${current.url}_corrections/), 사유: ${current.url}beta/${quote(under(current.pageOf(c.notice)), '/')}`).join('\n')}\n`);
  }
}

/** 판본 목록, 판마다의 달라진 내용, 정정 이력 페이지를 쓴다. shell은 build.js가 준 것이다. */
function writePages(out, record, shell, current) {
  const editions = record.editions.toReversed();
  write(path(out, 'versions/index.html'), shell('versions', '판본', `<h1 id="판본">판본</h1>\n<p>${link('rs-top:beta/', '베타 보기')}(작성 중인 최신 작업본)</p>\n<ul>\n${editions.map(e =>
    `<li><strong>${link(`rs-top:v/${e.dir}/`, `${e.version} 판`)}</strong> <time datetime="${e.date}">${e.date}</time>${e.from ? ` · ${link(`rs-top:versions/${e.dir}/changes/`, `${e.from} 판과 달라진 내용`)}` : ' · 첫 판'}</li>\n`).join('')}</ul>\n`));
  for (const [i, e] of record.editions.entries()) {
    if (!e.from) continue;
    const before = record.editions[i - 1], here = p => `rs-top:v/${e.dir}/${quote(under(p), '/')}`, then = p => `rs-top:v/${before.dir}/${quote(under(p), '/')}`;
    const rows = e.rows.map(r => `<li>${{ added: '추가', changed: '수정', removed: '삭제' }[r.how]} · ${link(r.how === 'removed' ? then(r.was) : here(r.page), r.title)}`
      + (r.how === 'changed' ? ` · ${link(then(r.was), `${e.from} 원문`)}` : '') + '</li>\n').join('');
    const data = (e.changes ?? []).map(c => `<li>${esc(c.file)} ${c.how === 'added' ? '추가' : '수정'} · 쓴 문서: ${c.pages.map(p => link(here(p.page), p.title)).join(', ')}</li>\n`).join('');
    write(path(out, `versions/${e.dir}/changes/index.html`), shell(`versions/${e.dir}/changes`, `${e.from} → ${e.version}`,
      `<h1 id="달라진-내용">${esc(e.from)} → ${esc(e.version)}</h1>\n${rows ? `<h2 id="문서">문서</h2>\n<ul>\n${rows}</ul>\n` : '<p>본문은 달라지지 않았습니다.</p>\n'}`
      + (data ? `<h2 id="데이터">데이터</h2>\n<ul>\n${data}</ul>\n<p>바뀐 값은 문서의 표와 그래프에서 데이터 수정일을 누르면 보입니다.</p>\n` : '')));
  }
  if (current.corrected.length) {
    const links = noticeLinks(out, record, current);
    const summaries = new Map(current.docs.map(d => [d.md, d.summary]));
    const groups = [...Map.groupBy(current.corrected, c => c.doc)].filter(([md]) => !current.docs.find(d => d.md === md)?.hidden)
      .map(([md, list]) => ({ id: corrections.anchorOf(current.pageOf(md)), title: current.docs.some(d => d.md === md) ? links.link(md) : esc(md), list }));
    write(path(out, '_corrections/index.html'), shell('_corrections', '정정과 철회', corrections.pageBody(groups, links, md => summaries.get(md))));
  }
}

/** 첫 발행 전: /beta/ 주소는 같은 문서의 기본 주소로 안내한다. 복사해 둔 베타 링크가 발행 뒤에도 작업본을 가리키게 한다. */
function writeStubs(out, pages) {
  for (const page of pages) {
    const file = `beta/${under(page)}index.html`, to = esc(up(file) + quote(under(page), '/'));
    write(path(out, file), `<!DOCTYPE html>\n<html lang="ko"><head><meta charset="utf-8"><meta name="robots" content="noindex"><meta http-equiv="refresh" content="0; url=${to}"><title>베타</title></head>`
      + `<body><p><a href="${to}">베타 문서 열기</a></p></body></html>\n`);
  }
}

/** 비교 파일의 함께 쓰는 파일 주소를 from 폴더에서 본 것에서 to 폴더에서 본 것으로 바꾼다. */
function relink(file, from, to) {
  const diff = JSON.parse(read(file));
  if (!diff.html) return;
  diff.html = diff.html.replace(ATTR, (whole, attr, value) => {
    const p = resolveUrl(from, value);
    return p?.startsWith('v/_objects/') ? `${attr}="${esc(quote(relative(p, to)))}"` : whole;
  });
  writeFileSync(file, JSON.stringify(diff));
}

/** rs-top:으로 적어 둔 주소를 그 파일에서 사이트 맨 위로 가는 상대 주소로 바꾼다. */
function place(out) {
  for (const file of filesIn(out)) {
    if (!/\.(html|json)$/.test(file) || file.startsWith('assets/')) continue;
    const at = path(out, file), text = read(at);
    if (text.includes('="rs-top:')) writeFileSync(at, text.replaceAll('="rs-top:', `="${up(file)}`));
  }
}

/** 발행 뒤의 기본 색인: 마지막 판의 고정 주소를 안내한다. */
function rootIndex(out, edition, ownLlms) {
  const file = path(out, 'llms.txt'), base = `v/${edition.dir}/`;
  if (ownLlms) {  // 직접 작성한 것을 우선하고, 배포하는 사본에 상태를 적는다
    if (existsSync(file)) writeFileSync(file, read(file).replace(/^(# .*\n)/, `$1\n정식 판본 ${edition.version}. 인용 전에 정정·철회 이력을 확인해 주세요.\n`));
    return;
  }
  const frozen = path(out, base, 'llms.txt');
  if (!existsSync(frozen)) return;
  let text = read(frozen).replace(MD_LINK, (whole, open, url) => /^[a-z][a-z0-9+.-]*:|^#/i.test(url) ? whole : open + join(base, url) + (url.endsWith('/') ? '/' : ''));
  if (existsSync(path(out, `versions/${edition.dir}/changes/index.html`))) text += `\n## 앞 판과 비교\n\n- [${edition.from} → ${edition.version}](versions/${edition.dir}/changes/)\n`;
  if (existsSync(path(out, '_corrections/index.html')) && !text.includes('_corrections/')) text += '- [정정과 철회](_corrections/)\n';
  writeFileSync(file, text);
}

/** 지금 공개된 사이트가 마지막으로 베타를 만든 커밋. 읽지 못하면 null. */
async function liveBeta(docs, url) {
  try {
    const answer = await fetch(`${url}v/${RECORD}`, { signal: AbortSignal.timeout(10_000), cache: 'no-store' });
    const sha = answer.ok ? (await answer.json()).beta : null;
    return typeof sha === 'string' && /^[0-9a-f]{40}$/.test(sha) && git(docs, 'cat-file', '-e', `${sha}^{commit}`) !== null ? sha : null;
  } catch {
    return null;
  }
}

/** from 사이트의 page 문서와 그 문서가 부르는 파일을 to 사이트에 덮어쓴다. 다른 문서와, 이미 있는 화면 코드는 두고 간다. */
function copyPage(from, to, page) {
  const html = join(page, 'index.html'), files = [html, join(page, 'index.md')];
  for (const [, , url] of read(path(from, html)).matchAll(ATTR)) {
    const p = resolveUrl(page, url);
    if (p !== null && !/(^|\/)index\.(html|md)$/.test(p) && suffix(p) && !(p.startsWith('assets/') && existsSync(path(to, p)))) files.push(p);
  }
  for (const file of files.filter(f => existsSync(path(from, f)))) {
    mkdirSync(dirname(path(to, file)), { recursive: true });
    cpSync(path(from, file), path(to, file), { preserveTimestamps: true });
  }
}

/** 마지막 판 뒤로 sha까지 바뀐 문서와 자료를 한 줄로. 화면에 보이지 않는 차이를 세지 않게, 만든 HTML이 아니라 원고와 파일을 견준다.
 *  detail은 그 판의 기록, pages는 지금의 문서 목록, site는 지금 만든 사이트의 폴더다. */
function sinceRelease(docs, edition, sha, detail, pages, site) {
  const edited = new Set(git(docs, 'diff', '--name-only', '--no-renames', '--relative', '-z', edition.commit, sha)?.toString().split('\0'));
  const before = new Set(Object.values(detail.pages).map(d => d.md)), now = new Set(pages.filter(d => !d.hidden).map(d => d.md));
  const counts = [['수정', [...now].filter(md => before.has(md) && edited.has(md))], ['추가', [...now].filter(md => !before.has(md))], ['삭제', [...before].filter(md => !now.has(md))]]
    .filter(([, list]) => list.length).map(([name, list]) => `문서 ${name} ${list.length}개`);
  const data = Object.entries(detail.data).filter(([file, d]) => existsSync(path(site, file)) && sha256(readFileSync(path(site, file))) !== d.hash).length;
  if (data) counts.push(`자료 수정 ${data}개`);
  return `${edition.version} 판 뒤로 ${counts.join(', ') || '바뀐 문서가 없습니다'}`;
}

/** 배포할 사이트를 만든다. folder는 발행한 판과 기록을 두는 폴더다.
 *  local이면 태그를 보고 발행한 판부터 다시 만든다(미리 보기).
 *  publish가 false면 새 판을 내지 않는다(저장할 권한이 없다). noticesOnly면 베타를 마지막으로 성공한 커밋으로 만들고, 지금의 정정과 철회만 반영한다. */
export async function deploy({ archive, publish = true, noticesOnly = false, local = false, quiet = false, ...options }) {
  const docs = resolve(options.docs), out = resolve(options.out), folder = resolve(archive);
  // 지난 판의 커밋으로 다시 만드는 화면도 지금의 접수처를 쓴다.
  Object.assign(options, { docs, out, feedback: currentFeedback(docs, options.endpoint) });
  const head = git(docs, 'log', '-1', '--format=%H')?.toString().trim();
  if (!head) throw new Problem('판을 관리하려면 git 저장소여야 합니다');
  mkdirSync(folder, { recursive: true });
  if (!local) verify(folder);  // 판을 읽고 발행하기 전에 확인한다. 미리 보기의 폴더는 아래에서 다시 만들 수 있다.
  let record = { editions: [], ...json(path(folder, RECORD), {}) };
  const notes = [], say = (text, warning = false) => {
    notes.push(text);
    if (warning && process.env.GITHUB_ACTIONS) console.log(`::warning::${text}`);
    else if (!quiet || warning) console.log(text);
  };

  if (local && record.editions.length && !reusable(docs, record, head)) {
    rmSync(folder, { recursive: true, force: true });
    mkdirSync(folder, { recursive: true });
    record = { editions: [] };
  }
  if (local && !record.editions.length) await publishTagged(options, folder, record, say);

  const now = versionAt(docs, head);
  if (now.file && !now.off) say(versionNote(now));
  if (now.off) {
    // 직접 끈 것이 아니면, 설정을 옮기지 않았을 수 있어 경고한다.
    if (record.editions.length) say('판 번호가 없어 새 판을 내지 않습니다. 이미 낸 판은 그대로 둡니다', !now.file);
  } else if (!now.version && (record.editions.length || now.why)) say(`새 판의 발행을 보류합니다. ${now.why ?? ''}`, true);
  const reused = record.editions.find(e => e.version === now.version);
  if (reused && reused !== record.editions.at(-1)) say(`${now.version}은(는) 이미 발행한 번호입니다: v/${reused.dir}/`, true);

  if (!noticesOnly) {
    if (publish) record.scanned = await publishNew(options, folder, record, head, say) ?? undefined;
    else if (now.version && !reused) say(`${now.version} 판을 발행하지 않았습니다. 판을 저장하려면 배포 워크플로에 contents: write 권한이 있어야 합니다`, true);
  }
  const latest = record.editions.at(-1);
  let good;

  if (!latest && now.off) {  // 판을 관리하지 않는다
    good = await build({ ...options, quiet, sized: false });
    copyArchive(folder, out);
  } else if (!latest) {
    const result = {};
    good = await build({ ...options, quiet, result, stage: { kind: 'unpublished', betaUrl: '' } });
    // 베타 링크의 주소는 사이트 주소가 정해진 뒤에 안다.
    for (const file of filesIn(out).filter(f => f.endsWith('index.html'))) {
      const at = path(out, file), text = read(at);
      if (text.includes(' data-beta-link="')) writeFileSync(at, text.replace(/ data-beta-link="/, ` data-beta-link="${esc(result.url)}beta/`));
    }
    writeStubs(out, result.docs.map(d => d.page));
    copyArchive(folder, out);
  } else {
    const temp = mkdtempSync(path(tmpdir(), 'rs-beta-'));
    try {
      const beta = path(temp, 'beta'), current = {}, tree = path(temp, 'stable');
      // 기본 주소에 있는 문서. 베타의 「정식 판 보기」가 가리킨다.
      const detail = json(path(folder, latest.dir, DETAIL));
      const stable = new Map([...Object.entries(detail.hidden ?? {}), ...Object.entries(detail.pages).map(([page, d]) => [d.md, page])]);
      const stage = { kind: 'beta', stable, betaUrl: '' };
      // 공지만 낼 때는 지금의 원고를 먼저 만들어, 정정과 철회와 사이트 주소를 얻는다.
      const notices = {};
      let from = head;
      if (noticesOnly) {
        await build({ ...options, out: path(temp, 'now'), quiet: true, stills: false, result: notices, stage });
        const live = await liveBeta(docs, notices.url);
        if (!live) say('공개된 사이트에서 마지막 베타를 읽지 못해, 마지막 판을 발행한 때의 것을 씁니다', true);
        from = live ?? record.beta ?? head;
      }
      const run = dir => build({ ...options, docs: dir, out: beta, quiet: true, result: current, legacy: from !== head, stage: { ...stage, ref: from === head ? 'main' : from } });
      good = from === head ? await run(docs) : await atCommit(docs, from, run);
      say(sinceRelease(docs, latest, from, detail, current.docs, beta));
      if (noticesOnly && from !== head) {  // 지금의 정정과 철회만 가져온다
        // 사유 문서만 지금의 것으로 바꾼다. 다른 문서는 마지막 베타 그대로 둔다.
        const copied = new Set(), kept = new Map(current.docs.map(d => [d.md, d.page]));
        for (const c of notices.corrected) {
          const page = notices.pageOf(c.notice);
          if (current.docs.some(d => d.page === page && d.md !== c.notice)) continue;  // 다른 문서의 자리는 덮지 않는다
          copyPage(path(temp, 'now'), beta, page);
          copied.add(c.notice);
        }
        const pageOf = md => (copied.has(md) ? null : kept.get(md)) ?? notices.pageOf(md);
        Object.assign(current, { corrected: notices.corrected, pageOf, title: notices.title, docs: notices.docs });
      }
      if (noticesOnly) record.beta = from;
      current.repo = options.repo;
      const rebuilt = await buildStable(options, record, latest, out, { notices: current.corrected.length > 0 });
      // 옛 원고는 고칠 수 없으므로, 그때의 잘못으로 배포를 막지 않는다.
      if (!rebuilt.good) say(`${latest.version} 판의 원고에 지금 빌더가 알리는 잘못이 있습니다(배포는 계속합니다)`, true);
      cpSync(path(folder, latest.dir, DETAIL), path(out, DETAIL));
      for (const file of filesIn(path(folder, latest.dir)).filter(f => f.endsWith('_diff.json') || f.startsWith('_data/'))) {
        mkdirSync(dirname(path(out, file)), { recursive: true });
        cpSync(path(folder, latest.dir, file), path(out, file));
        // 고정본의 비교는 v/<판>/에서 본 주소이므로, 함께 쓰는 파일은 기본 주소에서 다시 잇는다.
        if (file.endsWith('_diff.json')) relink(path(out, file), join('v', latest.dir, dirname(file)), dirname(file));
      }
      linkCompare(out, record.editions.at(-2)?.dir, rebuilt.result.libs);
      cpSync(beta, path(out, 'beta'), { recursive: true, preserveTimestamps: true });
      for (const file of filesIn(path(out, 'beta')).filter(f => f.endsWith('index.html'))) {
        const at = path(out, 'beta', file), text = read(at);
        if (text.includes(' data-beta-link="')) writeFileSync(at, text.replace(/ data-beta-link="/, ` data-beta-link="${esc(current.url)}beta/`));
      }
      copyArchive(folder, out);
      const links = noticeLinks(out, record, current);
      writePages(out, record, rebuilt.result.shell, current);
      const published = new Map(rebuilt.result.docs.map(d => [d.md, d.page]));
      applyNotices(out, current.corrected, latest.version, current, links, md => published.get(md) ?? null);
      rmSync(path(out, DETAIL));
      for (const e of record.editions) applyNotices(path(out, 'v', e.dir), current.corrected, e.version, current, links);
      rootIndex(out, latest, rebuilt.result.ownLlms);
      if (!rebuilt.result.llms) rmSync(path(out, 'llms.txt'), { force: true });
    } finally {
      rmSync(temp, { recursive: true, force: true });
    }
  }
  place(out);
  if (latest && !quiet) console.log(`${latest.version} 판과 베타 → ${out}`);  // 베타를 임시 폴더에서 만들므로 여기서 알린다

  if (good && !noticesOnly) record.beta = head;
  if (latest) {
    const text = JSON.stringify(record, null, 1) + '\n';
    if (publish) writeFileSync(path(folder, RECORD), text);
    write(path(out, 'v', RECORD), text);  // 다음에 공지만 낼 때 마지막 베타를 여기서 읽는다
  }
  const problems = [];
  size.report(out, true, { notice: t => say(t, true), warn: t => problems.push(t), say: quiet ? () => {} : t => console.log(t) });
  for (const p of problems) {
    console.error('경고:', p);
    if (process.env.GITHUB_ACTIONS) console.log(`::error::${p}`);
  }
  if (process.env.GITHUB_STEP_SUMMARY && notes.length) writeFileSync(process.env.GITHUB_STEP_SUMMARY, `## 판본\n\n${notes.map(n => `- ${esc(n)}`).join('\n')}\n\n`, { flag: 'a' });
  return good && !problems.length;
}
