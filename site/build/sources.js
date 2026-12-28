// 문서 폴더에서 무엇이 있는지 읽는다: 문서와 파일, git의 기록, 문서가 쓰는 파일.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, join as path } from 'node:path';
import { filesFrom } from '../data/usage.js';
import { fileKind, linkTarget, parse, urlsIn } from '../markdown/index.js';
import * as gitlog from '../shared/gitlog.js';
import { compare, esc, isOutside, join, loose, parent, Problem, unesc, unquote } from '../shared/text.js';
import { blobUrl, nfc } from './site.js';
import { tr } from '../shared/i18n.js';

const SKIP = new Set(['.git', '.github', 'node_modules', '__pycache__', '.venv', '_build', 'site', 'configure.yaml']);

// ---------------------------------------------------------------- 문서 모으기

/** 문서와 그 밖의 파일. 폴더 이름부터 견주는 순서로 늘어놓는다. */
export function collect(docs, excluded = new Set()) {
  const md = [], other = [];
  const walk = folder => {
    for (const { name } of readdirSync(path(docs, folder), { withFileTypes: true }).sort((a, b) => compare(a.name, b.name))) {
      if (SKIP.has(name) || /^[._]/.test(name)) continue;
      const p = join(folder, name), stat = statSync(path(docs, p), { throwIfNoEntry: false });
      if (excluded.has(p.normalize('NFC'))) continue;
      if (stat?.isDirectory()) walk(p);
      else if (stat?.isFile()) (name.endsWith('.md') ? md : other).push(p);
    }
  };
  walk('.');
  return { md, other };
}

/** 한 자리에 둘 이상을 쓰게 되면 멈춘다. 나중에 쓴 것만 남아 글이나 파일이 말없이 사라지기 때문이다. */
export function checkPages(site, mdList) {
  const pages = Map.groupBy(mdList, md => join(site.page(md), 'index.html')), clashes = [];
  for (const [dest, from] of pages) {
    if (site.files.has(dest)) from.push(dest);  // 저장소에 있는 HTML 파일
    if (from.length > 1) clashes.push([`${dest}에 둘 이상을 쓸 수 없습니다.`, ...from.map(f => `  ${f}`)].join('\n'));
  }
  if (clashes.length) throw new Problem(`${clashes.join('\n')}\n하나의 이름을 바꾸거나 합친 뒤 다시 빌드하세요.`);
}

/** 파일마다 마지막으로 바뀐 커밋: 경로 → {sha, date, time}. git 기록이 없거나 일부만 받았으면 비어 있다. */
export function lastCommits(docs) {
  const out = new Map();
  // 일부만 받은 기록(shallow)에서는 모든 파일이 마지막 커밋에 바뀐 것처럼 나오므로 쓰지 않는다.
  if (gitlog.git(docs, 'rev-parse', '--is-shallow-repository')?.toString().trim() !== 'false') return out;
  const log = gitlog.git(docs, 'log', '--relative', '--name-only', '--format=%x01%H %cs %cI');
  for (const commit of log ? loose(log).split('\x01').slice(1) : []) {
    const [head, ...names] = commit.split('\n'), [sha, date, time] = head.split(' ');
    for (const name of names.filter(Boolean).map(nfc)) if (!out.has(name)) out.set(name, { sha, date, time });
  }
  return out;
}

/** 저장소 안에서 문서 폴더가 있는 자리. prefix는 저장소 맨 위에서 본 경로(맨 위면 '')이고, kindOf(경로)는 저장소에 있는 파일이면 'blob', 폴더면 'tree', 없으면 undefined다. */
export function repoPlace(docs) {
  const prefix = gitlog.git(docs, 'rev-parse', '--show-prefix')?.toString().trim() ?? '';
  let known = null;
  const kindOf = p => {
    if (!known) {  // 폴더 밖을 가리키는 링크가 있을 때만 읽는다. 무시하는 파일은 GitHub에 없으므로 뺀다
      known = new Map([['.', 'tree']]);
      const top = gitlog.git(docs, 'rev-parse', '--show-toplevel')?.toString().replace(/\n$/, '');
      const files = top ? loose(gitlog.git(top, 'ls-files', '-co', '--exclude-standard', '-z') ?? Buffer.alloc(0)).split('\0') : [];
      for (const f of files.filter(Boolean).map(nfc)) {
        known.set(f, 'blob');
        for (let d = parent(f); !known.has(d); d = parent(d)) known.set(d, 'tree');
      }
    }
    return known.get(nfc(p));
  };
  return { prefix, kindOf };
}

/** 폴더마다 그 폴더의 README.md가 링크한 저장소 안의 경로를 적힌 차례대로. 목차의 순서를 정한다(site.js). */
export function readmeLinks(sources) {
  return new Map([...sources].filter(([md]) => basename(md) === 'README.md').map(([md, source]) => [parent(md),
    parse(source).flatMap(t => t.type === 'inline' ? t.children : []).filter(c => c.type === 'link_open').map(c => linkTarget(c.attrGet('href'), md)?.path).filter(Boolean)]));
}

/** 문서가 링크한 그래프와 웹 페이지가 쓰는 저장소 안의 파일. 판을 보관할 때 함께 담는다. */
export function linkedFiles(md, source, docs, files) {
  const links = parse(source).flatMap(t => t.type === 'inline' ? t.children : []).filter(c => c.type === 'link_open').map(c => linkTarget(c.attrGet('href'), md)?.path);
  return filesFrom(links.filter(p => p && ['graph', 'page'].includes(fileKind(p))), p => files.has(p), p => readFileSync(path(docs, p)));
}

/** 펼친 표나 그래프가 보이는 데이터 파일들. 그래프는 그것이 읽는 파일이고, 값을 직접 적었으면 그래프 파일이다. 저장소 밖의 데이터를 읽으면 언제 바뀌었는지 알 수 없으므로 비어 있다. */
export function dataFiles(p, docs, files) {
  if (fileKind(p) === 'csv') return [p];
  if (fileKind(p) !== 'graph') return [];
  const text = loose(readFileSync(path(docs, p))), urls = urlsIn(JSON.parse(text));
  if (urls.some(isOutside)) return [];
  if (urls.length) return urls.map(u => linkTarget(unesc(u).split(/[?#]/)[0], p)?.path).filter(f => files.has(f));
  return /"(values|datasets)"\s*:/.test(text) ? [p] : [];
}

/** 펼친 표와 그래프의 내려받기 링크 뒤에, 데이터가 마지막으로 바뀐 날짜를 넣는다. changes(파일)은 바뀐 값을 담은 파일의 주소다(data/datadiff.js). */
export function addDataDates(text, page, site, docs, commitOf, changes) {
  return text.replace(/(<div class="file-tools">(?:<span class="csv-more">[^<]*<\/span>)?<a href="([^"]*)" download[^>]*>[^<]*<\/a>)(<\/div>)/g, (whole, start, href, end) => {
    const p = join(page, unquote(unesc(href)));
    if (!site.files.has(p)) return whole;
    const found = dataFiles(p, docs, site.files).map(f => ({ f, commit: commitOf(f) }));
    if (!found.length || found.some(x => !x.commit)) return whole;  // 커밋하지 않은 파일
    const sorted = [...new Map(found.map(x => [x.f, x])).values()].sort((a, b) => new Date(b.commit.time) - new Date(a.commit.time)), { f, commit } = sorted[0];
    const records = sorted.map(x => changes(x.f)).filter(Boolean).join(' ');
    return `${start}<span class="data-date">${tr('folder.data')} <a href="${esc(blobUrl(site.repo, site.ref, site.source(f), 'commits'))}" target="_blank" rel="noopener" title="${esc(tr('doc.historyOf', { name: f.split('/').at(-1) }))}"${records && ` data-changes="${esc(records)}"`}><time datetime="${commit.date}">${commit.date}</time></a>${tr('data.updatedSuffix')}</span>${end}`;
  });
}
