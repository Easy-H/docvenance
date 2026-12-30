// 문서마다의 페이지를 쓴다. writePages가 틀에 본문을 넣고, 모든 문서를 쓴 뒤 finishPages가 문서끼리 걸친 것을 덧붙인다.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join as path } from 'node:path';
import * as bib from '../data/bib.js';
import { evidence } from '../data/usage.js';
import * as corrections from '../editions/corrections.js';
import { MAP_MARK } from '../editions/archive.js';
import { plainTitle } from '../markdown/index.js';
import * as llms from '../output/llms.js';
import * as paper from '../output/paper.js';
import { esc, quote, replaceOnce, sha256, unesc } from '../shared/text.js';
import { backlinksHtml, citedByHtml, citeIds, mentions } from './backlinks.js';
import { searchEntry } from './body.js';
import { EMBED_START, MATH_CSS, MATH_JS, MERMAID_JS } from './libs.js';
import { BETA_NOTES, citation, description, firstImage, linkPreview, pageMeta } from './meta.js';
import { tocHtml } from './site.js';
import { addDataDates, linkedFiles } from './sources.js';
import { BACKLINKS_MARK, commonValues, feedLink, fill } from './template.js';
import { tr } from '../shared/i18n.js';
import { langSwitch, searchLinks, siteRoot, translationNote } from './translations.js';

const META_MARK = '<!--rs-meta-->';

export const write = (file, text) => {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
};

/** 문서마다 페이지를 쓴다. 문서에는 설명, 주소, 검색 색인 같은 값이 더해진다. */
export function writePages(job, docsRead) {
  const { docs, out, cfg, site, tree, front, titles, siteName, refs, template, isBeta, commitOf, warn } = job;
  const { files } = site;
  for (const d of docsRead) {
    const { md, page, title, body, source } = d, data = front.get(md), commit = d.commit = commitOf(md);
    const hasMath = body.includes('class="math '), root = page === '.' ? './' : '../'.repeat(page.split('/').length);
    d.info = paper.read(cfg, data, Object.keys(data).length ? md : 'configure.yaml', warn);
    d.authors = d.info.authors.map(a => paper.bare(a.name));
    d.url = quote(site.pageUrl(md), ':/');
    d.summary = description(source, { number_sections: cfg.number_sections, bib: refs, md, xref: new Map() });
    d.extra = linkedFiles(md, source, docs, files);
    // 링크 미리보기의 그림: 문서의 첫 그림, 없으면 configure.yaml의 image. 번역 사이트도 원문 사이트의 파일을 가리킨다.
    const picture = firstImage(source, { number_sections: cfg.number_sections, bib: refs, md, xref: new Map() }, files) ?? job.image;
    // 제목 바로 아래에 둔다. 제목으로 시작하지 않는 문서면 맨 위에 둔다.
    const cut = body.startsWith('<h1') ? body.indexOf('</h1>') + '</h1>\n'.length : 0;
    const values = {
      ...commonValues(job, root), lang_switch: langSwitch(site, page), title: esc(titles.get(md)), toc: tocHtml(d.toc), nav: site.navHtml(tree, md),
      link_preview: linkPreview(title, siteName, d.summary, d.url, picture && quote(siteRoot(site), ':/') + quote(picture, '/')) + paper.head(d.info, title, d.url, commit?.date, job.site.file(md) === md ? job.site.original : job.site.lang)
        + feedLink(job, root) + (isBeta ? '\n<meta name="robots" content="noindex">' : searchLinks(site, md)),
      content: body.slice(0, cut) + META_MARK + body.slice(cut),
      doc_path: esc(site.source(md)), math_css: hasMath ? MATH_CSS : '',
      math_js: (hasMath ? MATH_JS : '') + (body.includes('<pre class="mermaid">') ? MERMAID_JS : '') + (body.includes('class="js-run"') ? EMBED_START : ''),
    };
    write(path(out, page, 'index.html'), fill(template, values));
    d.search = searchEntry(page === '.' ? '' : page + '/', titles.get(md), body);
  }
}

/** 지도가 없는 사이트에서는 지도의 자산을 뺄 수 있다. */
export const hasMap = docsRead => docsRead.some(d => d.body.includes(MAP_MARK));

/** 이 문서를 언급한 문서와, 같은 문헌을 인용한 문서. 목차에서 뺀 문서가 언급한 것은 세지 않는다. {linked, cited} */
function findMentions({ cfg, site, refs }, docsRead) {
  const linked = new Map(), cited = new Map();
  if (cfg.backlinks) {
    const mdOf = new Map(docsRead.map(d => [d.page, d.md]));
    for (const d of docsRead) {
      const found = mentions(d.body, d.page, mdOf, key => bib.year(refs.get(key)) + (d.env.suffix?.get(key) ?? ''));
      d.cites = found.cites;
      if (site.hidden.has(d.md)) continue;
      for (const [all, some] of [[linked, found.docs], [cited, found.cites]]) {
        for (const [key, places] of some) all.set(key, [...(all.get(key) ?? []), { md: d.md, title: d.title, places }]);
      }
    }
  }
  return { linked, cited };
}

/** page에서 보는 정정과 철회 안내의 링크. */
export const linksFrom = ({ repo, site, titles }, page) => ({
  version: (md, c) => `https://github.com/${repo}/tree/${c}`,
  link: md => `<a href="${esc(quote(site.linkTo(md, page)))}">${esc(plainTitle(titles.get(md)))}</a>`,
});

export const titleOf = ({ titles }) => md => plainTitle(titles.get(md));

/** 페이지마다 머리말(인용, 정정 안내), 데이터 수정일, 근거와 역링크를 넣고, 문서별 Markdown을 쓴다. */
export function finishPages(job, docsRead) {
  const { docs, out, repo, ref, cfg, site, stage, isStable, isBeta, rootUrl, siteName, about, read, commitOf } = job;
  const { linked, cited } = findMentions(job, docsRead);
  // AI 도구가 페이지에서 Markdown과 llms.txt를 찾게 한다. 저장소에 llms.txt를 직접 두었으면 그것을 그대로 둔다.
  const discovery = page => cfg.llms ? '<link rel="alternate" type="text/markdown" href="index.md">\n'
    + (isBeta ? '' : `<link rel="describedby" href="${page === '.' ? '' : '../'.repeat(page.split('/').length)}llms.txt">\n`) : '';  // 베타에는 llms.txt가 없다
  const titleText = titleOf(job);
  for (const d of docsRead) {
    const { md, page, title, commit, info } = d, dest = path(out, page, 'index.html');
    let text = readFileSync(dest, 'utf8');
    // 정식 판의 주소는 발행한 판의 것이다. 첫 발행 전과 베타에는 정식 인용이 없다.
    const pinned = isStable ? `${rootUrl}v/${stage.dir}/${stage.prefix ?? ''}${page === '.' ? '' : page + '/'}` : '';
    const quoted = !stage || isStable;
    const cite = quoted ? citation({ md, source: site.source(md), title, siteName, authors: info.authors.map(a => a.name), url: site.pageUrl(md), repo, commit, doi: info.doi, version: pinned, edition: isStable ? stage.version : null, lang: site.lang }) : null;
    if (isStable && / data-key="[\d,]+"/.test(d.body)) cite.parts.rows = true;
    // 문장을 골라 보낸 제안에 남길 판. 정식 판이 아니면 GitHub의 그 커밋으로 잇는다.
    const seen = commit ? { name: (isStable ? stage.version : commit.sha.slice(0, 7)), url: pinned || `https://github.com/${repo}/blob/${commit.sha}/${quote(site.source(md), '/')}` } : { name: '', url: '' };
    // 정식 판의 정정 안내는 배포할 때마다 지금의 것을 넣는다(editions/).
    const said = isStable ? [] : about.get(md) ?? [];
    text = replaceOnce(text, META_MARK, (isStable ? '<!--rs-corrections-->' : corrections.banner(said, linksFrom(job, page)))
      + translationNote(site, md, page, commitOf) + pageMeta({ md, source: site.source(md), repo, ref, commit, cite, info, seen, retracted: said.some(c => c.type === 'retraction'), stage, page }));
    if (stage && !isStable) text = replaceOnce(text, '<article class="markdown">\n', `<article class="markdown">\n<p class="beta-note" role="note">${tr(BETA_NOTES[stage.kind])}</p>\n`);
    // 정식 판의 「바뀐 값」은 판끼리 견준 것이다. 견줄 것이 있는 파일은 editions/가 주소를 넣는다.
    text = addDataDates(text, page, site, docs, commitOf, isStable ? file => `rs-data:${sha256(file).slice(0, 12)}` : () => '');
    // 다른 문서가 바뀌었다고 이 문서의 비교가 달라지지 않게, 근거와 역링크는 본문 바깥에 넣는다.
    const others = found => (found ?? []).filter(x => x.md !== md).map(x => ({ ...x, url: site.linkTo(x.md, page) }));
    text = replaceOnce(text, BACKLINKS_MARK, evidence(d, docsRead, site, read, cfg.backlinks) + backlinksHtml(others(linked.get(md))));
    if (cfg.backlinks) text = citeIds(text).replace(/(<li id="ref-([^"]+)">.*?)(<\/li>)/g, (_, row, key, end) => row + citedByHtml(d.cites.get(unesc(key)) ?? [], others(cited.get(unesc(key)))) + end);
    writeFileSync(dest, replaceOnce(text, '</head>', `${discovery(page)}</head>`));
    if (cfg.llms) write(path(out, llms.markdownPath(page)), llms.page(site, d, { url: d.url, version: cite?.parts.version, said, title: titleText, status: stage ? llms.status(stage) : '', marker: isStable }));
  }
}
