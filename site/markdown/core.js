// 모든 문법 모듈이 함께 쓰는 markdown-it과 토큰 도구. 문법은 index.js가 여기에 등록한다.
import MarkdownIt from 'markdown-it';
import footnotes from 'markdown-it-footnote';
import { stripFootnoteMarks, stripTags } from '../shared/text.js';
import dollarmath from './dollarmath.js';

// 수식: 빌더는 TeX를 그대로 span/div.math에 담고, 브라우저에서 KaTeX가 그린다(수식이 있는 페이지만 KaTeX를 불러온다).
export const MD = new MarkdownIt('commonmark', { html: true, linkify: true }).enable(['table', 'strikethrough', 'linkify']).use(dollarmath).use(footnotes);
MD.linkify.set({ fuzzyLink: true });  // https:// 없이 적은 주소(example.com)도 링크로 만든다
// 각주: GitHub과 같이 [^이름]과 [^이름]: 내용만 받는다(GitHub에 없는 ^[내용]은 받지 않는다).
MD.disable('footnote_inline');
const Token = MD.parse('가', {})[0].constructor;

export const parse = (text, env = {}) => MD.parse(text, env);
export const render = (tokens, env) => MD.renderer.render(tokens, MD.options, env);
const renderInline = (children, env) => MD.renderer.renderInline(children, MD.options, env);
/** 줄 안의 내용을 표시 없는 글로. */
export const plainInline = (children, env) => stripTags(stripFootnoteMarks(renderInline(children, env)));
export const plainTitle = title => stripTags(MD.renderInline(title)).trim();

export const token = (type, tag, nesting, props = {}) => Object.assign(new Token(type, tag, nesting), props);
export const htmlBlock = (content, level = 0) => token('html_block', '', 0, { content, block: true, level });
export const setMeta = (t, props) => { t.meta = { ...t.meta, ...props }; };
export const lineOf = t => t.map ? t.map[0] + 1 : 0;
const nothing = () => {};
export const warnOf = env => env.warn ?? nothing;
export const noticeOf = env => env.notice ?? nothing;

export const captionLabel = label => label ? `<strong class="cap-n">${label}:</strong> ` : '';

export const captionTokens = (children, label) => [
  token('figcaption_open', 'figcaption', 1, { block: true }),
  token('inline', '', 0, { children: [token('html_inline', '', 0, { content: captionLabel(label) }), ...children], block: true }),
  token('figcaption_close', 'figcaption', -1, { block: true })];

export const figureOpen = (name, kind = 'fig') => token('figure_open', 'figure', 1, { attrs: [['class', kind], ...(name ? [['id', name]] : [])], block: true });
export const figureClose = () => token('figure_close', 'figure', -1, { block: true });
