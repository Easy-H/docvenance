// [@이름]과 {#이름}의 표기를 읽고, 정해진 참조와 인용을 그린다. 번호는 numbering.js가 매긴다.
import * as bib from '../data/bib.js';
import { esc, W } from '../shared/text.js';
import { tr } from '../shared/i18n.js';

// 상호 참조: 이름을 붙인 그림, 표, 수식, 절에 문서 순서대로 번호를 매기고, 본문의 [@이름]을 「그림 1」 같은 링크로 바꾼다.
//   ![설명](그림.png){#fig-map}      표 다음 문단의 ": 설명 {#tbl-a}"      $$ … $$ (eq-a)      ## 제목 {#sec-a}
//   mermaid의 id=… caption="…", ```math id=…
// 같은 [@키]가 참고문헌(configure.yaml의 bibliography)에 있으면 (홍길동, 2024) 같은 인용이 되고, 인용한 문헌의 목록이 문서 끝에 붙는다.
//   [@kim2024]   [@kim2024, 12쪽; @lee2023]   홍길동[-@kim2024](연도만)
// 다른 문서의 것은 보통 링크([그림 1](문서.md#이름))로 가리킨다(resolveLinks).
// env에 xref가 있을 때(문서 본문을 만들 때)만 동작한다.
export const MARK = new RegExp(`\\s*\\{#([${W}-]+)\\}\\s*$`, 'u');
export const ONLY_MARK = new RegExp(`^${MARK.source}`, 'u');
const REF = /\[(-?@[^[\]\n]+)\](?!\()/y;
const REF_ITEM = new RegExp(`^\\s*(-?)@([${W}][${W}:./+-]*)\\s*(?:,\\s*(.+?))?\\s*$`, 'u');

export function refRule(state, silent) {
  if (!state.env.xref) return false;
  REF.lastIndex = state.pos;
  const m = REF.exec(state.src);
  const parts = m?.[1].split(';').map(p => p.match(REF_ITEM));
  if (!parts?.every(Boolean)) return false;
  if (!silent) state.push('xref', '', 0).meta = { src: m[0], items: parts.map(p => ({ key: p[2], onlyYear: !!p[1], at: p[3] })) };
  state.pos += m[0].length;
  return true;
}

export const renderXref = (tokens, idx, options, env) => {
  const { mode, src, items } = tokens[idx].meta;
  if (mode === 'ref') {
    const { text } = env.xref.get(items[0].key);
    return `<a class="xref${text.startsWith(tr('cite.title', { title: '' })[0]) ? ' xref-title' : ''}" href="#${esc(items[0].key)}">${esc(text)}</a>`;
  }
  if (mode === 'cite') {
    return `(${items.map(({ key, onlyYear, at }) => {
      const e = env.bib.get(key);
      const text = (onlyYear ? '' : bib.short(e) + ', ') + bib.year(e) + (env.suffix.get(key) ?? '') + (at ? `, ${at}` : '');
      return `<a class="ref-cite" href="#ref-${esc(key)}">${esc(text)}</a>`;
    }).join('; ')})`;
  }
  return esc(src);
};

/** 글 끝의 {#이름}을 떼어 내고 이름을 돌려준다. */
export function takeMark(inline) {
  const last = inline.children.at(-1), m = last?.type === 'text' ? last.content.match(MARK) : null;
  if (!m) return null;
  last.content = last.content.slice(0, m.index);
  if (!last.content) inline.children.pop();
  return m[1];
}
