// 문서의 Markdown을 읽어 번호를 매기고 본문 HTML을 만든다. 데이터가 바뀐 소식도 여기서 모은다.
import { scan } from '../data/usage.js';
import { checkBlocks, missingFootnotes, parse, plainTitle, render, resolveLinks } from '../markdown/index.js';
import * as gitlog from '../shared/gitlog.js';
import { lineIn } from '../shared/report.js';
import { esc, quote } from '../shared/text.js';
import { addHeadingIds } from './body.js';
import { captionKinds } from './config.js';

/** 다른 문서의 번호를 참조할 수 있게, 모든 문서를 읽어 번호를 매긴다. 본문은 renderBodies가 만든다. */
export function readDocuments({ cfg, site, mdList, sources, titles, refs, read, snaps, warn, notice }) {
  const { files } = site;
  const tables = new Map(), docsRead = mdList.map(md => {
    const source = sources.get(md), page = site.page(md), title = plainTitle(titles.get(md));
    const env = { xref: new Map(), docs: tables, number_sections: cfg.number_sections, number_captions: captionKinds(cfg), csv_row_limit: cfg.csv_row_limit, warn, notice, bib: refs,
      read, has: rel => files.has(rel) || site.md.has(rel) || site.dirs.has(rel) || site.translated.has(rel), canon: rel => site.canon(rel), page, md, snaps };
    checkBlocks(md, source, warn);
    for (const [i, mark] of missingFootnotes(source).entries()) warn(`${md}: ${lineIn(source, [mark], missingFootnotes(source).slice(0, i).filter(m => m === mark).length)}내용이 없는 각주 ${mark}`, `문서 아래에 「${mark}: 각주 내용」을 적습니다`);
    const tokens = parse(source, env);
    tables.set(md, { title, xref: env.xref });
    return { md, source, page, title, env, tokens };
  });
  for (const d of docsRead) Object.assign(d, scan(d.tokens, d.env, p => files.has(p), read));
  return docsRead;
}

/** 데이터가 바뀐 소식. 숨긴 커밋은 빼고, 목차에서 뺀 문서에만 쓰인 데이터는 알리지 않는다. */
export function dataChanges({ docs, repo, cfg, site, stage, isStable, hasFeed, commitOf }, docsRead) {
  const changes = [], usedIn = Map.groupBy(docsRead.filter(d => !site.hidden.has(d.md)).flatMap(d => [...new Set(d.uses.map(u => u.file))].map(file => ({ file, d }))), x => x.file);
  if (isStable && hasFeed) changes.push(...stage.changes);
  for (const [file, list] of hasFeed && !isStable ? usedIn : []) {
    if (!commitOf(file)) continue;  // 커밋하지 않은 파일
    const pages = list.map(({ d }) => ({ title: d.title, url: quote(site.pageUrl(d.md), ':/') }));
    for (const v of gitlog.revisions(docs, file)) {
      if (v.how === 'renamed' || cfg.time_machine.hide_commits.some(c => v.sha.startsWith(String(c).toLowerCase()))) continue;
      changes.push({ ...v, file: v.path, pages, url: `https://github.com/${repo}/commit/${v.sha}` });
    }
  }
  return changes;
}

/** 문서마다 body와 toc를 만든다. */
export function renderBodies({ site, warn, notice }, docsRead) {
  const bodies = new Map();
  for (const d of docsRead) {
    resolveLinks(d.tokens, d.env);
    const { body, toc } = addHeadingIds(render(d.tokens, d.env));
    for (const slug of new Set([...body.matchAll(/<h[1-6] id="([^"]+)"/g)].map(m => m[1]))) {
      if (d.env.xref.has(slug) && body.split(` id="${slug}"`).length > 2) warn(`${d.md}: ${lineIn(d.source, [`#${slug}}`, `id=${slug}`, `(${slug})`])}이름 ${slug}: 절 제목의 주소와 겹칩니다`, `그 이름을 ${slug}-2처럼 다른 것으로 바꿉니다`);
    }
    d.toc = toc;
    d.body = site.rewriteLinks(body, d.md, { warn, source: d.source });
    bodies.set(d.md, d.body);
  }
  for (const { env } of docsRead) {
    for (const { md, name, where } of env.places ?? []) if (!bodies.get(md).includes(` id="${esc(name)}"`)) notice(`${where}${md}에 ${name}이라는 자리가 없습니다`);
  }
}
