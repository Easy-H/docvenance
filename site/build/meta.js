// 문서의 정보: 설명, 링크 미리보기, 인용문, 제목 아래의 머리말.
import * as paper from '../output/paper.js';
import { parse, plainInline } from '../markdown/index.js';
import { linkTarget } from '../markdown/files.js';
import { esc, quote, sha256, squeeze } from '../shared/text.js';
import { blobUrl } from './site.js';
import { language, tr } from '../shared/i18n.js';

// ---------------------------------------------------------------- 문서의 정보

export const h1 = text => text.split('\n').find(line => line.startsWith('# '))?.slice(2).replace(/\[\^[^\]\s]+\]/g, '').trim() || null;

/** 문서 앞부분의 문단과 목록 글. 제목, 표, 코드, 각주는 뺀다. */
export function description(source, env, limit = 150) {
  const tokens = parse(source, env);
  let text = '', skip = 0;
  for (const [i, t] of tokens.entries()) {
    if (['table_open', 'footnote_block_open'].includes(t.type)) skip++;
    else if (['table_close', 'footnote_block_close'].includes(t.type)) skip--;
    else if (t.type === 'inline' && tokens[i - 1]?.type === 'paragraph_open' && !skip) {
      text = `${text} ${squeeze(plainInline(t.children, env))}`.trim();
      const letters = [...text];
      if (letters.length > limit) return letters.slice(0, limit).join('').trimEnd() + '…';
    }
  }
  return text;
}

/** 링크 미리보기에 쓸 수 있는 그림. SVG는 대부분의 서비스가 보이지 않는다. */
export const PREVIEW_IMAGE = /\.(png|jpe?g|gif|webp)$/i;

/** 문서에 넣은 그림(![]()과 <img>) 가운데 사이트에 있는 첫 번째 것의 경로. 없으면 null. 바깥 주소의 그림과 빌더가 펼치는 그래프, 지도는 세지 않는다. */
export function firstImage(source, env, files) {
  for (const t of parse(source, env)) {
    for (const c of t.type === 'inline' ? t.children : [t]) {
      const found = c.type === 'image' ? [c.attrGet('src')]
        : c.type.startsWith('html_') ? [...c.content.replace(/<!--[^]*?-->/g, '').matchAll(/<img\b[^>]*?\ssrc\s*=\s*["']([^"']+)["']/gi)].map(m => m[1]) : [];
      for (const src of found) {
        const path = linkTarget(src.split('?')[0], env.md)?.path;
        if (path && PREVIEW_IMAGE.test(path) && files.has(path)) return path;
      }
    }
  }
  return null;
}

/** 메신저와 SNS에 주소를 붙였을 때 나오는 제목과 설명, 그림. */
export function linkPreview(title, siteName, desc, url, image) {
  const tags = [['property', 'og:type', 'article'], ['property', 'og:locale', { ko: 'ko_KR', en: 'en_US', ja: 'ja_JP' }[language()]], ['property', 'og:site_name', siteName],
    ['property', 'og:title', title], ['property', 'og:url', url], ['name', 'twitter:card', 'summary'],
    ...(image ? [['property', 'og:image', image]] : []),
    ...(desc ? [['name', 'description', desc], ['property', 'og:description', desc]] : [])];
  return tags.map(([kind, key, value]) => `<meta ${kind}="${key}" content="${esc(value)}">`).join('\n');
}

const TEX = { '\\': '\\textbackslash{}', '~': '\\textasciitilde{}', '^': '\\textasciicircum{}' };
const texEscape = s => s.replace(/[\\~^&%$#_{}]/g, c => TEX[c] ?? '\\' + c);

/** 사람이 읽을 인용문에 쓰는 주소. 한글은 그대로 두고 공백, 괄호처럼 주소를 끊는 글자만 바꾼다. */
const readableUrl = url => url.replace(/[\0-\x7f]/g, c => quote(c, ':/?=-._~'));

/** {text: 인용문, bibtex, parts}. parts는 그림과 표의 인용문을 만들 조각이다(assets/site.js). source는 저장소 맨 위에서 본 문서의 경로다. 문서는 계속 바뀌므로 지금 판을 가리키는 주소도 넣는다. 보관한 판(version)이 없으면 GitHub의 원문이다. */
export function citation({ md, source, title, siteName, authors, url, repo, commit, doi, version, edition, lang }) {
  version ||= commit ? `https://github.com/${repo}/blob/${commit.sha}/${source}` : '';
  const parts = {
    head: [...(authors.length ? [authors.map(paper.bare).join(', ')] : []), tr('cite.title', { title })].join('. '),
    rest: [...(siteName !== title ? [tr('cite.site', { site: siteName })] : []), ...(edition ? [tr('cite.edition', { version: edition })] : []), ...(commit ? [tr('cite.updated', { date: commit.date })] : []), ...(doi ? [`https://doi.org/${doi}`] : [])].join('. '),
    url: readableUrl(url), version: version && readableUrl(version),
  };
  const text = [parts.head, parts.rest, parts.url].filter(Boolean).join('. ') + (version ? ` ${tr('cite.version', { version: parts.version })}` : '');

  // LaTeX에서 한글 주소가 깨지지 않게 BibTeX에는 %로 바꾼 주소를 넣는다.
  const quoted = u => quote(u, ':/?=');
  const fields = [];
  if (authors.length) fields.push(['author', `{${authors.join(' and ')}}`]);
  fields.push(['title', `{{${texEscape(title)}}}`]);
  if (siteName !== title) fields.push(['howpublished', `{${texEscape(siteName)}}`]);
  if (commit) {
    const [year, month] = commit.date.split('-');
    fields.push(['year', `{${year}}`], ['month', 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ')[month - 1]]);
  }
  if (edition) fields.push(['edition', `{${texEscape(edition)}}`]);
  if (doi) fields.push(['doi', `{${doi}}`]);
  fields.push(['url', `{${quoted(url)}}`]);
  if (version) fields.push(['note', `{Version: \\url{${quoted(version)}}}`]);
  // 같은 저장소의 문서끼리 겹치지 않게 경로로 만든 값을 붙인다.
  const key = [repo.split('/')[1], ...(commit ? [commit.date.slice(0, 4)] : []), sha256(md).slice(0, 6), ...(lang ? [lang] : [])].join('-');
  return { text, bibtex: `@misc{${key},\n${fields.map(([k, v]) => `  ${k} = ${v}`).join(',\n')}\n}`, parts: { ...parts, key } };
}

/** 제목 아래에 놓는 저자, 최종 수정일, 변경 이력, 원문 링크, 인용, 인쇄 버튼. seen은 지금 판의 {name, url}이다.
 *  stage는 판의 상태다. null은 판을 관리하지 않는 빌드, unpublished는 첫 발행 전, beta는 작업본, stable은 정식 판이다.
 *  베타에는 정식 인용이 없다(cite가 null). */
export function pageMeta({ md, source, repo, ref, commit, cite, info, seen, retracted, stage, page }) {
  const link = (kind, text) => `<a href="${esc(blobUrl(repo, ref, source, kind))}" target="_blank" rel="noopener">${text}</a>`;
  const published = stage?.kind === 'beta' || stage?.kind === 'stable', at = page === '.' ? '' : page + '/';
  // 정식 판에서 이 문서가 있는 자리는 지금의 주소와 다를 수 있다.
  const released = stage?.stable?.get(md), prefix = released && stage.releasedIn(stage.prefix ?? '', released) ? stage.prefix ?? '' : '';
  const under = prefix + (released === '.' ? '' : released + '/');
  const items = [
    ...(commit ? [`<span>${tr('doc.lastUpdated')} <time datetime="${commit.date}">${commit.date}</time></span>`, link('commits', tr('doc.history'))] : []),
    ...(published ? [`<a href="rs-top:versions/">${tr('editions.title')}</a>`, ...(stage.kind === 'stable' ? ['<!--rs-compare-->'] : [])] : []),
    link('blob', tr('doc.viewSource')), paper.items(info).join(''),
    ...(cite ? [`<button type="button" aria-haspopup="dialog" data-cite>${tr('cite.button')}</button>`] : []),
    ...(stage && stage.kind !== 'stable' ? [`<button type="button" data-beta-link="${esc(stage.betaUrl + quote((stage.prefix ?? '') + at, '/'))}">${tr('editions.copyBetaLink')}</button>`] : []),
    ...(stage?.kind === 'beta' ? [stage.stable.has(md) ? `<a href="rs-top:${esc(quote(under, '/'))}">${tr('editions.viewReleased')}</a>` : `<span>${tr('editions.notYetReleased')}</span>`] : []),
    `<button type="button" data-print>${tr('doc.print')}</button>`];
  const meta = `${paper.byline(info)}<div class="page-meta" data-version="${esc(seen.name)}" data-version-url="${esc(seen.url)}">${items.join('')}</div>\n`;
  if (!cite) return meta;
  const copy = (extra = '') => `<button type="button" data-copy${extra}>${tr('action.copy')}</button>`;
  const close = `<button class="icon-btn" type="button" aria-label="${tr('dialog.close')}" data-close><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M6 6l12 12M18 6L6 18"/></svg></button>`;
  return `${meta}<dialog class="fb cite" id="cite" aria-labelledby="cite-title" data-parts="${esc(JSON.stringify(cite.parts))}"><div class="fb-head"><strong id="cite-title">${tr('cite.dialogTitle')}</strong>${close}</div>`
    + `<div>${retracted ? retractedNote() : ''}<strong>${tr('cite.text')}</strong>${copy(' autofocus')}<p>${esc(cite.text)}</p></div>`
    + `<div><strong>BibTeX</strong>${copy()}<pre>${esc(cite.bibtex)}</pre></div></dialog>\n`;
}

export const retractedNote = () => `<div class="retracted"><strong>${tr('cite.retracted')}</strong> ${tr('cite.retractedHint')}</div>`;

export const BETA_NOTES = {
  unpublished: 'editions.unpublishedNote',
  beta: 'editions.betaNote',
};
