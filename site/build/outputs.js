// 빌드의 마지막 단계: 사이트 전체의 파일을 쓰고, 알림을 찍고, 만든 것의 정보를 모은다.
import { writeFileSync } from 'node:fs';
import { join as path } from 'node:path';
import * as datadict from '../data/datadict.js';
import * as corrections from '../editions/corrections.js';
import * as feed from '../output/feed.js';
import * as llms from '../output/llms.js';
import { annotation } from '../shared/report.js';
import { esc, normal, quote } from '../shared/text.js';
import { MATH_CSS, MATH_JS, MERMAID_JS, tagUrls } from './libs.js';
import { linksFrom, titleOf, write } from './pages.js';
import { tr } from '../shared/i18n.js';

const list = v => typeof v === 'string' ? [v] : v;

/** 정정과 철회 페이지, 검색 색인, llms.txt, 사이트맵, 피드. shell은 template.js의 shellOf가 만든 것이다. */
export function writeSiteFiles(job, docsRead, shell) {
  const { out, repo, cfg, site, tree, stage, isStable, isBeta, siteName, corrected, about, hasFeed, changes, read, notice } = job;
  const { files } = site;
  if (corrected.length && !isStable) {
    const page = corrections.PAGE, links = linksFrom(job, page), summaries = new Map(docsRead.map(d => [d.md, d.summary]));
    const groups = [...about].filter(([md]) => !site.hidden.has(md)).map(([md, list]) => ({ id: corrections.anchorOf(site.page(md)), title: site.md.has(md) ? links.link(md) : esc(md), list }));
    write(path(out, page, 'index.html'), shell(page, tr('corrections.title'), corrections.pageBody(groups, links, md => summaries.get(md))));
  }
  writeFileSync(path(out, 'assets/search.json'), JSON.stringify(docsRead.filter(d => !site.hidden.has(d.md)).map(d => d.search)));
  const shown = docsRead.filter(d => !site.hidden.has(d.md));
  if (cfg.llms && files.has('llms.txt') && !isStable) {
    if (corrected.length) notice('llms.txt를 직접 두었으므로 정정과 철회가 자동으로 적히지 않습니다. 정정 이력(_corrections/) 링크를 적어 두세요');
  } else if (cfg.llms && !files.has('llms.txt')) {
    const byMd = new Map(shown.map(d => [d.md, d])), inOrder = items => items.flatMap(x => [...(x.md ? [byMd.get(x.md)] : []), ...inOrder(x.children)]);
    if (!isBeta) writeFileSync(path(out, 'llms.txt'), llms.index(site, { status: stage ? llms.status(stage) : '', siteName, summary: docsRead.find(d => d.page === '.')?.summary, docs: inOrder(tree), about: isStable ? new Map() : about, title: titleOf(job),
      bibliography: list(cfg.bibliography).map(normal), corrections: !isStable && corrected.length ? corrections.PAGE : null, read }));
  }
  // 사이트맵은 원문 사이트에 하나만 둔다. 번역이 있는 페이지의 주소도 넣고, 원문을 그대로 보이는 페이지는 뺀다.
  if (!isBeta && !job.lang && !files.has('sitemap.xml')) {
    const root = quote(site.url, ':/');
    const translated = [...site.translations].flatMap(([lang, found]) => shown.filter(d => found.has(d.md))
      .map(d => ({ url: `${root}${lang}/${d.page === '.' ? '' : quote(`${d.page}/`, '/')}`, commit: job.commitOf(found.get(d.md)) })));
    writeFileSync(path(out, 'sitemap.xml'), feed.sitemap([...shown, ...translated]));
  }
  if (hasFeed && !files.has('feed.xml')) {
    writeFileSync(path(out, 'feed.xml'), feed.atom(shown.filter(d => d.commit), siteName, quote(site.url, ':/'), repo.split('/')[0]));
  }
  if (changes.length && !files.has('data-feed.xml')) writeFileSync(path(out, 'data-feed.xml'), feed.dataAtom(changes, siteName, quote(site.url, ':/'), repo.split('/')[0]));
  writeFileSync(path(out, '.nojekyll'), '');
}

/** 알림과 경고를 찍는다. log: 'all' | 'errors' | 'none' */
export function printMessages({ site, warnings, notices }, log) {
  const github = !!process.env.GITHUB_ACTIONS;
  // 옛 원고를 다시 만들 때의 알림은 지금 고칠 수 없으므로 찍지 않는다(log).
  if (log === 'all') for (const w of notices) console.log(github ? `::warning::${w}` : `알림: ${w}`);  // GitHub Actions에서는 실행 요약에 경고로 보인다.
  if (log !== 'none') for (const w of warnings) {
    console.error('경고:', w);
    // 실행 요약과 PR의 Checks에 오류로 보인다.
    if (github) console.log(annotation(w, site.source('.') === '.' ? '' : `${site.source('.')}/`));
  }
}

/** 부른 쪽(editions/)이 쓰는, 만든 것의 정보. */
export function summarize(job, docsRead, shell) {
  const { cfg, site, siteName, rootUrl, warnings, corrected, cssFiles, read } = job;
  const { files } = site;
  return {
    language: cfg.language, siteName, url: rootUrl, warnings, shell, libs: { math: tagUrls(MATH_CSS + MATH_JS), mermaid: tagUrls(MERMAID_JS) }, llms: cfg.llms, ownLlms: files.has('llms.txt'), corrected, pageOf: md => site.page(md), title: titleOf(job),
    // 그래프, 웹 페이지, CSS가 상대 주소로 읽는 파일. 자리를 옮기면 안 된다
    fixed: new Set([...docsRead.flatMap(d => [...d.extra]), ...cssFiles]),
    docs: docsRead.map(d => ({ md: d.md, translated: site.file(d.md) !== d.md, page: d.page, title: d.title, summary: d.summary, hidden: site.hidden.has(d.md), body: d.body,
      data: [...new Set(d.uses.map(u => u.file))].filter(f => files.has(f)) })),
    key: file => datadict.primaryKeyOf(datadict.find(file, read)),
  };
}
