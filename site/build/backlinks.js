// 역링크: 이 문서를 언급한 문서와, 같은 문헌을 인용한 곳.
import { esc, isOutside, join, quote, stripFootnoteMarks, stripTags, unesc, unquote } from '../shared/text.js';
import { tr } from '../shared/i18n.js';

// ---------------------------------------------------------------- 역링크

const PLACES = /<h([1-6]) id="([^"]*)">(.*?)<\/h\1>|<li id="(fn(\d+))"|(<a class="ref-cite"[^>]*>[^<]*<\/a>)|<a\b[^>]*?\bhref="([^"]*)"/gs;
const CITE = /<a class="ref-cite" href="#ref-([^"]*)">([^<]*)<\/a>/g;

/** 완성된 본문에서 {docs: 가리킨 문서 → 절 목록, cites: 인용한 문헌의 키 → 인용한 자리 목록}. 절은 {slug, name}이고 첫 제목 앞이면 둘 다 비어 있다.
 *  인용한 자리는 {id: citeIds가 붙이는 이름, name: 절 이름, at: 쪽수 같은 말}이다. yearOf(키)는 본문 인용에 나오는 연도다. */
export function mentions(body, page, mdOf, yearOf) {
  const docs = new Map(), cites = new Map(), top = { slug: '', name: '' };
  let here = top;
  const cite = html => {
    for (const [, k, text] of html.matchAll(CITE)) {
      const key = unesc(k), said = unesc(text), year = yearOf(key), from = said.startsWith(year) ? 0 : said.indexOf(`, ${year}`) + 2;
      if (!cites.has(key)) cites.set(key, []);
      cites.get(key).push({ id: citeId(key, cites.get(key).length + 1), name: here.name, at: said.slice(from + year.length).replace(/^, /, '') });
    }
  };
  for (const [, level, id, inner, note, n, cited, href] of body.matchAll(PLACES)) {
    let urls = [href ?? ''];
    if (cited) cite(cited);
    if (level) {
      here = level === '1' ? top : { slug: unesc(id), name: stripTags(stripFootnoteMarks(inner.replace(/<a class="anchor".*?<\/a>/gs, ''))).trim() };
      urls = [...inner.matchAll(/href="([^"]*)"/g)].map(m => m[1]);  // 제목 안에 건 링크도 센다.
      cite(inner);
    } else if (note) {
      here = { slug: note, name: tr('footnote.label', { n }) };
      urls = [];
    }
    for (const url of urls.map(u => unesc(u))) {
      const path = unquote(url.split(/[?#]/)[0]);
      if (!path.endsWith('/') || isOutside(url)) continue;
      const key = mdOf.get(join(page, path));
      if (!key) continue;
      if (!docs.has(key)) docs.set(key, []);
      if (!docs.get(key).includes(here)) docs.get(key).push(here);
    }
  }
  return { docs, cites };
}

const citeId = (key, n) => `cite-${key}-${n}`;

/** 본문의 인용마다 이름을 붙인다. 번호는 mentions와 같이 문헌마다 나온 순서다. */
export function citeIds(text) {
  const seen = new Map();
  return text.replace(CITE, (whole, k) => {
    seen.set(k, (seen.get(k) ?? 0) + 1);
    return whole.replace('<a ', `<a id="${citeId(k, seen.get(k))}" `);
  });
}

/** 이 문서를 언급한 문서 목록. found는 [{url, title, places}]. */
export function backlinksHtml(found) {
  if (!found.length) return '';
  const rows = found.map(({ url, title, places }) => {
    const named = places.filter(p => p.slug);
    const links = named.slice(0, 3).map(p => `<a href="${esc(url)}#${esc(quote(p.slug))}">${esc(p.name)}</a>`).join(', ');
    return `<li><a href="${esc(url)}">${esc(title)}</a>${links && `<span> › ${links}${named.length > 3 ? ` ${tr('list.more', { n: named.length - 3 })}` : ''}</span>`}</li>\n`;
  }).join('');
  return `<section class="backlinks" aria-labelledby="backlinks-title">\n<h2 id="backlinks-title">${tr('backlinks.title')}</h2>\n<ul>\n${rows}</ul>\n</section>`;
}

/** 문헌 아래에 붙는, 이 문서와 다른 문서에서 인용한 자리. */
export function citedByHtml(own, others) {
  const links = (url, places) => places.map(({ id, name, at }) => `<a href="${esc(url)}#${esc(quote(id))}">${esc([name || tr('backlinks.top'), at].filter(Boolean).join(', '))}</a>`).join(' · ');
  return (own.length ? `<span class="cited-by">${tr('backlinks.citedIn')} ${links('', own)}</span>` : '')
    + (others.length ? `<span class="cited-by">${tr('backlinks.otherCiting')} ${others.map(({ url, title, places }) => `<a href="${esc(url)}">${esc(title)}</a> › ${links(url, places)}`).join(', ')}</span>` : '');
}
