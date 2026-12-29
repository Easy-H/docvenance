// 새 판을 발행한다: 커밋을 골라 정식 판을 만들고, 앞 판과 견주고, 고정한다.
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join as path } from 'node:path';
import { build } from '../build/index.js';
import * as datadict from '../data/datadict.js';
import { sharedBody } from '../output/share.js';
import { git } from '../shared/gitlog.js';
import { Problem, quote, sha256 } from '../shared/text.js';
import { DETAIL, json, read, under } from './common.js';
import { compare, inLang, linkCompare } from './compare.js';
import { imageFiles } from './diff.js';
import { freeze } from './freeze.js';
import { versionAt } from './version.js';

/** 판의 폴더 이름. 주소에 쓸 수 없거나 겹치면 판 번호의 해시를 쓴다. 커밋 해시 꼴은 전에 보관한 페이지와 겹치므로 피한다. */
function dirName(version, folder) {
  const plain = /^[0-9A-Za-z][0-9A-Za-z._-]{0,60}$/.test(version) && !/\.\.|\.$|\.lock$/.test(version) && !/^[0-9a-f]{7,}(-\d+)?$/.test(version) && !existsSync(path(folder, version));
  return plain ? version : `v-${sha256(version).slice(0, 10)}`;
}

/** 그 커밋의 작업 폴더를 만들어 run(문서 폴더)을 부른다. */
export async function atCommit(docs, sha, run) {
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

/** 판의 커밋으로 사이트를 만든다. 정식 판의 화면은 발행할 때도, 그 뒤에 다시 만들 때도 같다. */
export async function buildStable(options, record, edition, out, more = {}, log = {}) {
  const result = {}, commit = edition.commit;
  // 데이터 피드에는 판 사이의 변화만 넣는다.
  const site = record.editions;
  const changes = site.flatMap(e => (e.changes ?? []).map(c => ({ file: c.file, how: c.how, sha: e.commit, date: e.date, edition: e.version, title: `${e.version} 판`,
    url: `rs-site:versions/${e.dir}/changes/`, pages: c.pages.map(p => ({ title: p.title, url: `rs-site:${quote(under(p.page), '/')}` })) })));
  const good = await atCommit(options.docs, commit, docs => build({ ...options, docs, out, base: null, quiet: true, log: 'none', result, legacy: true, ...log,
    stage: { kind: 'stable', version: edition.version, dir: edition.dir, date: edition.date, ref: commit, changes, ...more } }));
  for (const prefix of ['', ...Object.keys(result.translated).map(l => `${l}/`)]) {
    const feed = path(out, prefix, 'data-feed.xml');
    if (existsSync(feed)) writeFileSync(feed, read(feed).replaceAll('rs-site:', quote(result.url, ':/')));
  }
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
    const pagesFrom = (docs, more) => Object.fromEntries(docs.filter(d => !d.hidden).map(d => [d.page, { md: d.md, title: d.title, data: d.data,
      body: d.body.replace(/ data-snap="\d+"|<!--\/?rs-snap:\d+-->/g, ''), ...more?.(d) }]));
    const pages = pagesFrom(result.docs);
    const translated = Object.fromEntries(Object.entries(result.translated).map(([lang, made]) => [lang,
      { pages: pagesFrom(made.docs, d => ({ translated: d.translated, body: sharedBody(tree, lang, d.page, d.body.replace(/ data-snap="\d+"|<!--\/?rs-snap:\d+-->/g, '')) })) }]));
    const hidden = Object.fromEntries(result.docs.filter(d => d.hidden).map(d => [d.md, d.page]));
    await atCommit(options.docs, sha, async docs => {
      const found = [...new Set(Object.values(pages).flatMap(d => d.data))];
      const hashOf = f => sha256(readFileSync(path(tree, f)));
      // 본문의 그림. 파일만 바뀐 것을 다음 판에서 알아챈다.
      const bodies = [...Object.entries(pages), ...Object.entries(translated).flatMap(([lang, t]) => Object.entries(t.pages).map(([page, d]) => [inLang(lang, page), d]))];
      const images = [...new Set(bodies.flatMap(([at, d]) => imageFiles(at, d.body)))].filter(f => statSync(path(tree, f), { throwIfNoEntry: false })?.isFile());
      edition.detail = { pages, translated, hidden, data: Object.fromEntries(found.map(f => [f, { hash: hashOf(f), key: keyOf(f, docs) }])),
        images: Object.fromEntries(images.map(f => [f, { hash: hashOf(f) }])) };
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
export async function publishTagged(options, folder, record, say) {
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
export function reusable(docs, record, head) {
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
export async function publishNew(options, folder, record, head, say) {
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
