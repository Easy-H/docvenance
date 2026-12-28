// GitHub과 같은 문법: 각주, 알림 상자, 체크리스트.
import { htmlBlock, parse, token } from './core.js';
import { tr } from '../shared/i18n.js';

const noteOf = t => ({ n: t.meta.id + 1, sub: t.meta.subId || 0 });

export const renderFootnoteRef = (tokens, idx) => {
  const { n, sub } = noteOf(tokens[idx]);
  return `<sup class="footnote-ref"><a href="#fn${n}" id="fnref${n}${sub ? `-${sub + 1}` : ''}" aria-label="${tr('footnote.label', { n })}">${n}</a></sup>`;
};
export const renderFootnoteAnchor = (tokens, idx) => {
  // 같은 각주를 여러 번 달았으면 되돌아가는 링크도 그만큼 나온다. 뒤의 글자는 iOS가 이모지로 바꾸지 않게 한다.
  const { n, sub } = noteOf(tokens[idx]);
  return ` <a href="#fnref${n}${sub ? `-${sub + 1}` : ''}" class="footnote-backref" `
    + `aria-label="${tr('footnote.back', { n })}">\u21a9\ufe0e${sub ? `<sup>${sub + 1}</sup>` : ''}</a>`;
};
export const renderFootnoteOpen = () => `<section class="footnotes" aria-label="${tr('footnote.title')}">\n<ol>\n`;

// 알림 상자: GitHub과 같이 첫 줄이 > [!NOTE]인 인용문. 다른 요소 안에 있거나 내용이 없으면 보통 인용문으로 둔다.
const ALERTS = { NOTE: 'alert.note', TIP: 'alert.tip', IMPORTANT: 'alert.important', WARNING: 'alert.warning', CAUTION: 'alert.caution' };

export function alertRule({ tokens }) {
  for (let i = tokens.length - 3; i >= 0; i--) {
    const start = tokens[i], inline = tokens[i + 2];
    if (start.type !== 'blockquote_open' || start.level || inline.type !== 'inline') continue;
    const kind = inline.content.split('\n')[0].match(/^\[!(\w+)\][ \t]*$/)?.[1].toUpperCase();
    const alone = !inline.content.includes('\n');  // 첫 문단이 [!NOTE]뿐이면 그 문단을 없앤다
    if (!Object.hasOwn(ALERTS, kind ?? '') || alone && tokens[i + 4].type === 'blockquote_close') continue;
    const end = tokens.find((t, k) => k > i && t.type === 'blockquote_close' && t.level === start.level);
    start.tag = end.tag = 'div';
    start.attrSet('class', `alert alert-${kind.toLowerCase()}`);
    const title = htmlBlock(`<p class="alert-title">${tr(ALERTS[kind])}</p>\n`, start.level + 1);
    if (alone) {
      tokens.splice(i + 1, 3, title);
      continue;
    }
    inline.children = inline.children.slice(inline.children.findIndex(t => ['softbreak', 'hardbreak'].includes(t.type)) + 1);
    inline.content = inline.content.slice(inline.content.indexOf('\n') + 1);
    tokens.splice(i + 1, 0, title);
  }
}


// 체크리스트: GitHub과 같이 - [ ]와 - [x]로 시작하는 목록 항목. 읽는 사람이 바꿀 수는 없다.
export function taskRule({ tokens }) {
  tokens.forEach((t, i) => {
    const inline = tokens[i + 2];
    if (t.type !== 'list_item_open' || inline?.type !== 'inline' || tokens[i + 1].type !== 'paragraph_open') return;
    const m = inline.content.match(/^\[([ xX])\][ \t]+(?=\S)/), first = inline.children[0];
    if (!m || first.type !== 'text' || !first.content.startsWith(m[0].trimEnd())) return;
    const done = m[1] !== ' ';
    first.content = first.content.slice(3).trimStart();
    inline.children.unshift(token('html_inline', '', 0, { content: `<input type="checkbox" disabled${done ? ' checked' : ''} aria-label="${tr(done ? 'task.done' : 'task.notDone')}"> ` }));
    t.attrSet('class', 'task');
  });
}

/** 내용([^이름]: …)이 없는 각주 표시. 코드 안의 것은 세지 않는다. */
export const missingFootnotes = source => parse(source).flatMap(t => t.type === 'inline' ? t.children : [])
  .flatMap(c => c.type === 'text' ? c.content.match(/\[\^[^\]\s]+\]/g) ?? [] : []);
