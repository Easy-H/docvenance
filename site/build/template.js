// 페이지의 틀: template.html을 읽고, 어느 페이지나 같은 값을 채운다.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, join as path } from 'node:path';
import { fileURLToPath } from 'node:url';
import { filesIn } from '../editions/archive.js';
import * as corrections from '../editions/corrections.js';
import { MD } from '../markdown/index.js';
import { compare, esc, quote, replaceOnce, sha256 } from '../shared/text.js';
import { configAt, feedbackOf, feedbackParts, themeStyle } from './config.js';
import { language, tr, translateMarkup } from '../shared/i18n.js';

/** 빌더의 site/ 폴더. template.html과 assets/가 여기에 있다. */
export const HERE = dirname(dirname(fileURLToPath(import.meta.url)));

export const BACKLINKS_MARK = '<!--rs-backlinks-->';  // 템플릿에서 본문 바로 뒤

// 모든 페이지의 푸터에 붙는다. configure.yaml의 footer가 있으면 그 옆에 놓인다.
const POWERED_BY = '<p class="powered-by">Powered by <a href="https://easy-h.github.io/docvenance/about/" '
  + 'target="_blank" rel="noopener">docvenance</a></p>';

export const fill = (text, values) => text.replace(/\$(?:\{(\w+)\}|(\w+))/g, (_, a, b) => values[a ?? b]);

/** 틀과, 배포마다 바뀌는 자산 주소, 제안을 받는 방법을 정한다. {template, pageTemplate, ver, footer, asks} */
export function loadTemplate({ docs, cfg, cssFiles, endpoint, feedback, warn }) {
  const footer = (cfg.footer ? `<div>${MD.render(cfg.footer)}</div>` : '') + POWERED_BY;
  // 배포마다 바뀌는 자산 주소(브라우저가 예전 CSS·JS를 쓰지 않게)
  const digest = createHash('sha256').update(JSON.stringify(cfg));
  for (const f of filesIn(path(HERE, 'assets')).sort(compare)) digest.update(readFileSync(path(HERE, 'assets', f)));
  for (const f of cssFiles) digest.update(readFileSync(path(docs, f)));
  const ver = digest.digest('hex').slice(0, 10);
  let pageTemplate = translateMarkup(readFileSync(path(HERE, 'template.html'), 'utf8'));
  if (language() !== 'ko') {
    // 화면 코드가 읽을 사전은 site.js보다 먼저 불러온다.
    pageTemplate = replaceOnce(pageTemplate, '<html lang="ko"', `<html lang="${language()}"`);
    pageTemplate = replaceOnce(pageTemplate, '<script src="${root}assets/site.js', `<script src="\${root}assets/${language()}.js?v=$ver"></script>\n<script src="\${root}assets/site.js`);
  }
  // 접수처도 github-url도 없으면 제안하기 버튼과 모달을 넣지 않는다.
  const own = feedbackOf(cfg.feedback, endpoint, warn, configAt(docs)), asks = feedback ?? own;
  const template = feedbackParts(pageTemplate, asks.mode);
  return { template, pageTemplate, ver, footer, asks };
}

/** 어느 페이지나 같은 값. root는 사이트 맨 위로 가는 상대 주소다. */
export function commonValues(job, root) {
  const { lang, cfg, repo, siteName, ver, aliases, aliasText, asks, footer, isStable, stage, corrected, hasFeed, changes, css } = job;
  return {
    site_name: esc(siteName), lang_switch: '', root, ver, aliases: aliases.length ? sha256(aliasText).slice(0, 8) : '', repo: esc(repo), endpoint: esc(asks.endpoint), fb_via: asks.mode, csv_rows: cfg.csv_row_limit || '', repo_url: esc(`https://github.com/${repo}`),
    theme_style: themeStyle(cfg.theme), default_theme: ['light', 'dark'].includes(cfg.theme.default) ? cfg.theme.default : '', html_class: cfg.theme.animation ? '' : ' no-motion',
    footer: `<footer class="site-footer">${footer}${(isStable ? stage.notices : corrected.length) ? `<p class="feed-link"><a href="${root}${isStable && lang ? '../' : ''}${corrections.PAGE}/">${tr('정정과 철회')}</a></p>` : ''}${hasFeed ? `<p class="feed-link"><a href="${root}feed.xml">${tr('Atom 피드')}</a></p>` : ''}${changes.length ? `<p class="feed-link"><a href="${root}data-feed.xml">${tr('데이터 피드')}</a></p>` : ''}</footer>`,
    custom_css: css ? `<link rel="stylesheet" href="${root}${esc(quote(css))}?v=${ver}">` : '',
  };
}

export function feedLink({ hasFeed, changes, siteName }, root) {
  return (hasFeed ? `\n<link rel="alternate" type="application/atom+xml" title="${esc(siteName)}" href="${root}feed.xml">` : '')
    + (changes.length ? `\n<link rel="alternate" type="application/atom+xml" title="${esc(tr('{name}: 데이터 변경', { name: siteName }))}" href="${root}data-feed.xml">` : '');
}

/** 문서가 아닌 페이지(정정 이력, 판본 목록, 비교)의 HTML을 만드는 함수. page는 페이지 폴더다. */
export function shellOf(job) {
  const plainTemplate = feedbackParts(job.pageTemplate, '');
  return (page, title, content) => {
    const root = '../'.repeat(page.split('/').length);
    return replaceOnce(fill(plainTemplate, { ...commonValues(job, root), endpoint: '', fb_via: '', title: esc(title), toc: '', nav: job.site.navHtml(job.tree, `${page}.md`), link_preview: feedLink(job, root),
      content, doc_path: '', math_css: '', math_js: '' }), BACKLINKS_MARK, '');
  };
}
