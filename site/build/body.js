// 만든 본문 HTML을 다듬는다: 제목의 주소와 목차, 검색 색인.
import { slugger } from '../markdown/index.js';
import { esc, squeeze, stripFootnoteMarks, stripTags, unesc } from '../shared/text.js';
import { tr } from '../shared/i18n.js';

// ---------------------------------------------------------------- 본문 다듬기

const HEADING = /<h([1-6])((?: data-(?:id|n)="[^"]*")*)>(.*?)<\/h\1>/gs;

/** {body, toc: [{level, slug, text}]} */
export function addHeadingIds(body) {
  const toc = [], next = slugger();
  body = body.replace(HEADING, (_, level, attrs, inner) => {
    const given = Object.fromEntries([...attrs.matchAll(/data-(id|n)="([^"]*)"/g)].map(m => [m[1], m[2]]));  // {#이름}과 절 번호(markdown/이 넣는다)
    let text = stripTags(stripFootnoteMarks(inner)).trim();
    const slug = given.id ?? next(text);
    if (given.n) {
      text = `${given.n} ${text}`;
      inner = `<span class="sec-n">${given.n}</span> ${inner}`;
    }
    if (level === '2' || level === '3') toc.push({ level, slug, text });
    return `<h${level} id="${esc(slug)}">${inner}<a class="anchor" href="#${esc(slug)}" aria-hidden="true">#</a></h${level}>`;
  });
  return { body, toc };
}

// ---------------------------------------------------------------- 검색

/** 검색 색인의 한 문서. u 주소, t 제목, x 본문, s 절 목록([앵커, 절 제목, x에서 시작하는 곳]).
 *  보관한 지난 판(v/)의 site.js도 이 색인을 읽으므로 u, t, x의 뜻은 바꾸지 않는다. */
export function searchEntry(url, title, body) {
  const clean = s => squeeze(stripTags(stripFootnoteMarks(s).replaceAll('aria-hidden="true">#</a>', '></a>')));
  body = body.replace(/<table class="csv-data">.*?<\/table>/gs, '').replace(/<!--rs-nb-->.*?<!--\/rs-nb-->/gs, '');
  const marks = [...body.matchAll(/<h([1-6]) id="([^"]*)">(.*?)<\/h\1>/gs)].filter(m => m.index).map(m => ({ at: m.index, slug: unesc(m[2]), name: clean(m[3]) }));
  const notes = body.match(/<section class="footnotes".*?<li id="([^"]*)"/s);
  if (notes) marks.push({ at: notes.index, slug: unesc(notes[1]), name: tr('footnote.title') });
  marks.sort((a, b) => a.at - b.at);
  marks.unshift({ at: 0, slug: '', name: '' });
  let text = '';
  const sections = marks.map(({ at, slug, name }, i) => {
    const part = clean(body.slice(at, marks[i + 1]?.at));
    if (text && part) text += ' ';
    const start = text.length;
    text += part;
    return [slug, name, start];
  });
  return { u: url, t: title, x: text, s: sections };
}
