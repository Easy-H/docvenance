// 마지막 판과 베타를 한 사이트로 모을 때 덧붙이는 것: 정정 안내, 판본 목록, 주소, 색인.
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join as path } from 'node:path';
import { fileURLToPath } from 'node:url';
import { retractedNote } from '../build/meta.js';
import * as llms from '../output/llms.js';
import { git } from '../shared/gitlog.js';
import { esc, join, quote, relative, sha256, suffix } from '../shared/text.js';
import { filesIn, resolveUrl } from './archive.js';
import { ATTR, DETAIL, json, link, MD_LINK, read, RECORD, under, up, write } from './common.js';
import * as corrections from './corrections.js';
import { language, LANGUAGES, setLanguage, tr } from '../shared/i18n.js';

/** 그 판에서 문서(md)가 있던 페이지. 그 판에 없던 문서는 null. 첫 화면 설정처럼 주소를 바꾸는 것이 판마다 다를 수 있다.
 *  hidden을 적지 않은 옛 기록에서는, 목차에서 뺀 문서를 지금의 주소에서 찾되 그 자리에 다른 문서가 있으면 버린다. */
export function pagesOf(detail, current) {
  const known = new Map([...Object.entries(detail.hidden ?? {}), ...Object.entries(detail.pages).map(([page, d]) => [d.md, page])]);
  return md => known.get(md) ?? (detail.hidden || detail.pages[current.pageOf(md)] ? null : current.pageOf(md));
}

/** 정정과 철회 안내의 링크. 영향받은 판은 사이트에 있는 것으로 잇고, 전에 보관한 페이지가 없으면 GitHub의 그 커밋으로 잇는다. */
export function noticeLinks(out, record, current, prefix = '') {
  const titles = current.translated?.[prefix.slice(0, -1)];
  const beta = md => `beta/${betaPrefix(out, current, prefix, md)}${quote(under(current.pageOf(md)), '/')}`;
  const at = (dir, md) => {
    const detail = json(path(out, 'v', dir, DETAIL), null), page = detail ? pagesOf(detail, current)(md) : current.pageOf(md);
    const found = page !== null && [prefix, ''].find(p => existsSync(path(out, 'v', dir, p, page, 'index.html')));
    return typeof found === 'string' ? `rs-top:v/${dir}/${found}${quote(under(page), '/')}` : '';
  };
  return {
    from: [out, record, current],
    link: md => link(`rs-top:${beta(md)}`, (titles ?? current).title(md)),
    version: (md, c) => at(c.slice(0, 10), md) || `https://github.com/${current.repo}/tree/${c}`,
    edition: (md, v) => at(record.editions.find(x => x.version === v)?.dir ?? '-', md),
  };
}

/** 베타의 번역 사이트에 그 문서가 있으면 prefix(<언어>/), 없으면 ''. */
const betaPrefix = (out, current, prefix, md) => existsSync(path(out, 'beta', prefix, current.pageOf(md), 'index.html')) ? prefix : '';

/** 정정과 철회가 가리키는 베타 문서의 주소. prefix는 안내를 붙이는 번역 사이트다. */
const betaUrl = (current, links, prefix, md) => `${current.url}beta/${betaPrefix(links.from[0], current, prefix, md)}${quote(under(current.pageOf(md)), '/')}`;

/** tree의 정식 판(version) 화면에 지금의 정정과 철회를 덧붙인다. 원문은 고치지 않는다. */
export function applyNotices(tree, list, version, current, links, pageOf = null) {
  const shown = list.filter(c => !c.editions.length || c.editions.includes(version));
  // 덧붙이는 글은 그 화면을 만든 때의 언어를 따른다. 설정이 없던 옛 커밋의 판은 한국어다.
  const before = language(), index = path(tree, 'index.html');
  if (existsSync(index)) setLanguage(read(index).match(/<html lang="(\w+)"/)?.[1]);
  const detail = json(path(tree, DETAIL), null);
  pageOf ??= detail ? pagesOf(detail, current) : current.pageOf;
  const about = Map.groupBy(shown, c => pageOf(c.doc));
  // 고정본(v/)과 베타는 저마다의 판으로 따로 다룬다.
  for (const file of filesIn(tree).filter(f => /(^|\/)index\.(html|md)$/.test(f) && !/^(v|beta)\//.test(f))) {
    // 번역 사이트(<언어>/)의 페이지에는 같은 문서의 안내를 그 언어로 붙인다.
    const prefix = LANGUAGES.map(l => `${l}/`).find(p => file.startsWith(p) && existsSync(path(tree, p, 'assets'))) ?? '';
    const page = dirname(file.slice(prefix.length)), said = about.get(page) ?? [], at = path(tree, file), text = read(at);
    if (!text.includes('<!--rs-corrections-->')) continue;
    const html = path(tree, dirname(file), 'index.html');
    if (existsSync(html)) setLanguage(read(html).match(/<html lang="(\w+)"/)?.[1]);
    let next;
    if (file.endsWith('.html')) {
      next = text.replace('<!--rs-corrections-->', corrections.banner(said, prefix ? noticeLinks(...links.from, prefix) : links));
      if (said.some(c => c.type === 'retraction')) next = next.replace(/(<dialog class="fb cite" id="cite"[^]*?<\/div>\s*<div>)/, `$1${retractedNote()}`);
    } else {
      next = text.replace('<!--rs-corrections-->', said.map(c => `> **${tr(c.type === 'retraction' ? 'corrections.retracted' : 'corrections.corrected')}** (${c.date}). ${tr('corrections.reason')} ${betaUrl(current, links, prefix, c.notice)}\n>\n`).join(''));
    }
    writeFileSync(at, next);
  }
  if (existsSync(index)) setLanguage(read(index).match(/<html lang="(\w+)"/)?.[1]);
  // AI 색인은 원문 사이트와 번역 사이트에 하나씩 있다.
  const here = shown.filter(c => !detail || detail.pages[pageOf(c.doc)]);
  for (const prefix of ['', ...LANGUAGES.map(l => `${l}/`)]) {
    const file = path(tree, prefix, 'llms.txt'), lang = prefix.slice(0, -1);
    if (!here.length || !existsSync(file) || (prefix && !existsSync(path(tree, prefix, 'assets')))) continue;
    if (existsSync(path(tree, prefix, 'index.html'))) setLanguage(read(path(tree, prefix, 'index.html')).match(/<html lang="(\w+)"/)?.[1]);
    let text = read(file);
    // 직접 작성한 색인은 고치지 않는다. 자동으로 만든 것에만 판의 상태가 적혀 있다.
    if (detail && text.includes(llms.status({ kind: 'stable', version }))) text = llms.retract(text, detail.translated?.[lang] ?? detail, here.filter(c => c.type === 'retraction').map(c => pageOf(c.doc)));
    const title = current.translated?.[lang]?.title ?? current.title;
    writeFileSync(file, `${text}\n## ${tr('corrections.title')}\n\n${here.map(c => `- ${tr(c.type === 'retraction' ? 'corrections.retraction' : 'corrections.correction')}(${c.date}): [${title(c.doc)}](${current.url}_corrections/), ${tr('corrections.reason')} ${betaUrl(current, links, prefix, c.notice)}`).join('\n')}\n`);
  }
  setLanguage(before);
}

/** tree(v/<dir>/)의 화면마다 「이 판은 …」 옆에 마지막 판과 견주는 링크를 단다. 배포하는 사본에만 달고 보관본은 고치지 않는다. */
export function linkSince(tree, dir) {
  const detail = json(path(tree, DETAIL), null);
  if (!detail) return;
  const before = language();
  for (const file of filesIn(tree).filter(f => /(^|\/)index\.html$/.test(f))) {
    const lang = LANGUAGES.find(l => file.startsWith(`${l}/`) && existsSync(path(tree, l, 'assets'))) ?? '';
    const page = dirname(file.slice(lang ? lang.length + 1 : 0));
    // 목차에서 뺀 문서는 본문을 기록하지 않아 견줄 수 없다.
    if (!(lang ? detail.translated?.[lang]?.pages : detail.pages)?.[page]) continue;
    const at = path(tree, file), text = read(at);
    setLanguage(text.match(/<html lang="(\w+)"/)?.[1]);
    const query = new URLSearchParams({ from: dir, page, ...(lang && { lang }) });
    writeFileSync(at, text.replace(/(<p class="old-version" role="note">[^]*?)<\/p>/, (whole, note) => `${note} · <a href="rs-top:_compare/?${esc(String(query))}">${tr('since.title')}</a></p>`));
  }
  setLanguage(before);
}

/** 그 판의 문서: [{md, page, title}]. 목차에서 뺀 문서는 제목을 기록하지 않아 주소를 쓴다. */
const docsOf = detail => [...Object.entries(detail.hidden ?? {}).map(([md, page]) => ({ md, page, title: page })),
  ...Object.entries(detail.pages).map(([page, d]) => ({ md: d.md, page, title: d.title }))];

/** 마지막 판에서 삭제했거나 주소를 옮긴 문서의 자리를 정리한다. 원래 주소에는 안내 페이지를 두어 인용한 주소가 열리게 하고,
 *  배포하는 사본의 지난 판 안내문은 「최신 판 보기」를 새 주소나 「최신 판에는 없는 문서」로 바꾼다. */
export function writeGone(out, record, shell, current) {
  const details = record.editions.map(e => json(path(out, 'v', e.dir, DETAIL), null));
  if (!details.at(-1)) return;
  const now = new Map(docsOf(details.at(-1)).map(d => [d.md, d.page]));
  const there = (...parts) => existsSync(path(out, ...parts, 'index.html'));
  const before = language(), gone = new Map();
  for (const [i, e] of record.editions.slice(0, -1).entries()) {
    if (!details[i]) continue;
    const sites = [['', docsOf(details[i])], ...Object.entries(details[i].translated ?? {}).map(([lang, t]) =>
      [`${lang}/`, Object.entries(t.pages).map(([page, d]) => ({ md: d.md, page, title: d.title }))])];
    for (const [prefix, docs] of sites) {
      for (const { md, page, title } of docs) {
        const moved = now.get(md);
        if (moved === page) continue;  // 그대로 있다
        const address = prefix + under(page), taken = [...now.values()].includes(page);
        if (!there(address) || gone.has(address)) gone.set(address, { i, md, prefix, page, title, moved });
        const at = path(out, 'v', e.dir, address, 'index.html');
        if (!existsSync(at)) continue;
        const text = read(at);
        setLanguage(text.match(/<html lang="(\w+)"/)?.[1]);
        const latest = moved === undefined ? address : there(prefix + under(moved)) ? prefix + under(moved) : under(moved);
        writeFileSync(at, text.replace(/(<p class="old-version" role="note">[^<]*)<a href="rs-top:[^"]*">([^<]*)<\/a>/, (_, start, label) => {
          if (moved !== undefined) return `${start}${link(`rs-top:${quote(latest, '/')}`, label)}`;
          // 그 주소를 다른 문서가 쓰면 잇지 않는다.
          return start + (taken ? tr('gone.note') : link(`rs-top:${quote(address, '/')}`, tr('gone.note')));
        }));
      }
    }
  }
  const links = noticeLinks(out, record, current);
  for (const [address, { i, md, prefix, page, title, moved }] of gone) {
    if (there(address)) continue;  // 그 주소를 다른 문서가 쓴다
    const last = record.editions[i], since = record.editions[i + 1].version;
    setLanguage(prefix.slice(0, -1) || before);
    const notices = current.corrected.filter(c => c.doc === md && (!c.editions.length || c.editions.includes(last.version)));
    const to = moved !== undefined && (there(prefix + under(moved)) ? prefix + under(moved) : under(moved));
    const content = `<h1 id="문서">${esc(title)}</h1>\n${notices.length ? corrections.banner(notices, links) : ''}`
      + `<p>${moved === undefined ? tr('gone.removed', { version: esc(since) }) : `${tr('gone.moved', { version: esc(since) })} ${link(`rs-top:${quote(to, '/')}`, tr('gone.newAddress'))}`}</p>\n`
      + `<ul>\n<li>${link(`rs-top:v/${last.dir}/${quote(address, '/')}`, tr('editions.textOf', { version: last.version }))}</li>\n<li>${link('rs-top:versions/', tr('editions.all'))}</li>\n</ul>`;
    const folder = address.replace(/\/$/, '');
    write(path(out, address, 'index.html'), shell(folder, title, content).replace('</head>', '<meta name="robots" content="noindex">\n</head>'));
  }
  setLanguage(before);
}

/** 견주는 페이지(_compare/)를 쓴다. 비교 코드는 빌더의 것을 그대로 옮겨 브라우저가 계산한다. */
function writeCompare(out, record, shell, libs) {
  const source = name => path(dirname(fileURLToPath(import.meta.url)), name);
  for (const [from, to] of [['diff.js', 'editions/diff.js'], ['matcher.js', 'editions/matcher.js'], ['browser/text.js', 'shared/text.js'], ['browser/view.js', 'view.js']]) {
    mkdirSync(dirname(path(out, '_compare', to)), { recursive: true });
    cpSync(source(from), path(out, '_compare', to));
  }
  const data = { editions: record.editions.map(({ version, dir }) => ({ version, dir })), libs };
  write(path(out, '_compare/index.html'), shell('_compare', tr('since.title'), `<div data-editions-compare="${esc(JSON.stringify(data))}"></div>\n<noscript><p>${tr('since.noScript')}</p></noscript>\n<script type="module" src="view.js"></script>`));
}

/** 판본 목록, 판마다의 달라진 내용, 정정 이력 페이지를 쓴다. shell은 build/template.js의 shellOf가 만든 것이다. */
export function writePages(out, record, shell, current, libs) {
  const editions = record.editions.toReversed();
  write(path(out, 'versions/index.html'), shell('versions', tr('editions.title'), `<h1 id="판본">${tr('editions.title')}</h1>\n<p>${link('rs-top:beta/', tr('editions.viewBeta'))}${tr('editions.workInProgress')}</p>\n<ul>\n${editions.map(e =>
    `<li><strong>${link(`rs-top:v/${e.dir}/`, tr('editions.editionName', { version: e.version }))}</strong> <time datetime="${e.date}">${e.date}</time>${e !== editions[0] ? ` · ${link(`rs-top:_compare/?from=${encodeURIComponent(e.dir)}`, tr('since.title'))}` : ''}${e.from ? ` · ${link(`rs-top:versions/${e.dir}/changes/`, tr('editions.changesSince', { version: e.from }))}` : ` · ${tr('editions.first')}`}</li>\n`).join('')}</ul>\n`));
  for (const [i, e] of record.editions.entries()) {
    if (!e.from) continue;
    const before = record.editions[i - 1], here = p => `rs-top:v/${e.dir}/${quote(under(p), '/')}`, then = p => `rs-top:v/${before.dir}/${quote(under(p), '/')}`;
    const rows = e.rows.map(r => `<li>${tr({ added: 'changes.added', changed: 'changes.changed', removed: 'changes.removed' }[r.how])} · ${link(r.how === 'removed' ? then(r.was) : here(r.page), r.title)}`
      + (r.how === 'changed' ? ` · ${link(then(r.was), tr('editions.textOf', { version: e.from }))}` : '') + '</li>\n').join('');
    const data = (e.changes ?? []).map(c => `<li>${esc(c.file)} ${tr(c.how === 'added' ? 'changes.added' : 'changes.changed')} · ${tr('changes.usedIn')} ${c.pages.map(p => link(here(p.page), p.title)).join(', ')}</li>\n`).join('');
    write(path(out, `versions/${e.dir}/changes/index.html`), shell(`versions/${e.dir}/changes`, `${e.from} → ${e.version}`,
      `<h1 id="달라진-내용">${esc(e.from)} → ${esc(e.version)}</h1>\n${rows ? `<h2 id="문서">${tr('changes.documents')}</h2>\n<ul>\n${rows}</ul>\n` : `<p>${tr('changes.textUnchanged')}</p>\n`}`
      + (data ? `<h2 id="데이터">${tr('folder.data')}</h2>\n<ul>\n${data}</ul>\n<p>${tr('changes.valuesHint')}</p>\n` : '')));
  }
  if (record.editions.length > 1) writeCompare(out, record, shell, libs);
  if (current.corrected.length) {
    const links = noticeLinks(out, record, current);
    const summaries = new Map(current.docs.map(d => [d.md, d.summary]));
    const groups = [...Map.groupBy(current.corrected, c => c.doc)].filter(([md]) => !current.docs.find(d => d.md === md)?.hidden)
      .map(([md, list]) => ({ id: corrections.anchorOf(current.pageOf(md)), title: current.docs.some(d => d.md === md) ? links.link(md) : esc(md), list }));
    write(path(out, '_corrections/index.html'), shell('_corrections', tr('corrections.title'), corrections.pageBody(groups, links, md => summaries.get(md))));
  }
}

/** 첫 발행 전: /beta/ 주소는 같은 문서의 기본 주소로 안내한다. 복사해 둔 베타 링크가 발행 뒤에도 작업본을 가리키게 한다. */
export function writeStubs(out, pages) {
  for (const page of pages) {
    const file = `beta/${under(page)}index.html`, to = esc(up(file) + quote(under(page), '/'));
    write(path(out, file), `<!DOCTYPE html>\n<html lang="${language()}"><head><meta charset="utf-8"><meta name="robots" content="noindex"><meta http-equiv="refresh" content="0; url=${to}"><title>${tr('editions.beta')}</title></head>`
      + `<body><p><a href="${to}">${tr('editions.openBeta')}</a></p></body></html>\n`);
  }
}

/** 비교 파일의 함께 쓰는 파일 주소를 from 폴더에서 본 것에서 to 폴더에서 본 것으로 바꾼다. */
export function relink(file, from, to) {
  const diff = JSON.parse(read(file));
  if (!diff.html) return;
  const edition = from.split('/').slice(0, 2).join('/') + '/';  // 이 밖의 파일(함께 쓰는 파일, 앞 판의 그림)은 v/에 있다
  diff.html = diff.html.replace(ATTR, (whole, attr, value) => {
    const p = resolveUrl(from, value);
    return p?.startsWith('v/') && !p.startsWith(edition) ? `${attr}="${esc(quote(relative(p, to)))}"` : whole;
  });
  writeFileSync(file, JSON.stringify(diff));
}

/** rs-top:으로 적어 둔 주소를 그 파일에서 사이트 맨 위로 가는 상대 주소로 바꾼다. */
export function place(out) {
  for (const file of filesIn(out)) {
    if (!/\.(html|json)$/.test(file) || file.startsWith('assets/')) continue;
    const at = path(out, file), text = read(at);
    if (text.includes('="rs-top:')) writeFileSync(at, text.replaceAll('="rs-top:', `="${up(file)}`));
  }
}

/** 발행 뒤의 기본 색인: 마지막 판의 고정 주소를 안내한다. */
export function rootIndex(out, edition, ownLlms) {
  const file = path(out, 'llms.txt'), base = `v/${edition.dir}/`;
  if (ownLlms) {  // 직접 작성한 것을 우선하고, 배포하는 사본에 상태를 적는다
    if (existsSync(file)) writeFileSync(file, read(file).replace(/^(# .*\n)/, `$1\n${tr('llms.released', { version: edition.version })}\n`));
    return;
  }
  const frozen = path(out, base, 'llms.txt');
  if (!existsSync(frozen)) return;
  let text = read(frozen).replace(MD_LINK, (whole, open, url) => /^[a-z][a-z0-9+.-]*:|^#/i.test(url) ? whole : open + join(base, url) + (url.endsWith('/') ? '/' : ''));
  if (existsSync(path(out, `versions/${edition.dir}/changes/index.html`))) text += `\n## ${tr('editions.comparePrevious')}\n\n- [${edition.from} → ${edition.version}](versions/${edition.dir}/changes/)\n`;
  if (existsSync(path(out, '_corrections/index.html')) && !text.includes('_corrections/')) text += `- [${tr('corrections.title')}](_corrections/)\n`;
  writeFileSync(file, text);
}

/** 지금 공개된 사이트가 마지막으로 베타를 만든 커밋. 읽지 못하면 null. */
export async function liveBeta(docs, url) {
  try {
    const answer = await fetch(`${url}v/${RECORD}`, { signal: AbortSignal.timeout(10_000), cache: 'no-store' });
    const sha = answer.ok ? (await answer.json()).beta : null;
    return typeof sha === 'string' && /^[0-9a-f]{40}$/.test(sha) && git(docs, 'cat-file', '-e', `${sha}^{commit}`) !== null ? sha : null;
  } catch {
    return null;
  }
}

/** from 사이트의 page 문서와 그 문서가 부르는 파일을 to 사이트에 덮어쓴다. 다른 문서와, 이미 있는 화면 코드는 두고 간다. */
export function copyPage(from, to, page) {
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
export function sinceRelease(docs, edition, sha, detail, pages, site) {
  const edited = new Set(git(docs, 'diff', '--name-only', '--no-renames', '--relative', '-z', edition.commit, sha)?.toString().split('\0'));
  const before = new Set(Object.values(detail.pages).map(d => d.md)), now = new Set(pages.filter(d => !d.hidden).map(d => d.md));
  const counts = [['수정', [...now].filter(md => before.has(md) && edited.has(md))], ['추가', [...now].filter(md => !before.has(md))], ['삭제', [...before].filter(md => !now.has(md))]]
    .filter(([, list]) => list.length).map(([name, list]) => `문서 ${name} ${list.length}개`);
  // 번역 파일(a.en.md)은 문서 목록에 없으므로 따로 센다. 더하거나 지운 것도 센다.
  const translated = [...edited].filter(file => !before.has(file) && !now.has(file) && LANGUAGES.some(l => {
    const base = `${file.slice(0, -`.${l}.md`.length)}.md`;
    return file.endsWith(`.${l}.md`) && before.has(base) && now.has(base);
  }));
  if (translated.length) counts.push(`번역 변경 ${translated.length}개`);
  const altered = list => Object.entries(list).filter(([file, d]) => existsSync(path(site, file)) && sha256(readFileSync(path(site, file))) !== d.hash).map(([file]) => file);
  const data = altered(detail.data);
  if (data.length) counts.push(`자료 수정 ${data.length}개`);
  const images = altered(detail.images ?? {}).filter(file => !data.includes(file));
  if (images.length) counts.push(`그림 수정 ${images.length}개`);
  return `${edition.version} 판 뒤로 ${counts.join(', ') || '바뀐 문서가 없습니다'}`;
}
