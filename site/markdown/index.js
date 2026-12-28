// 문서의 Markdown을 읽고 HTML로 바꾼다. GitHub과 같은 표준(CommonMark + 표·취소선·자동 링크)에
// 수식, 각주, 알림 상자, 체크리스트, 상호 참조와 인용, 파일 펼치기를 더한다.
// 문법은 저마다의 모듈에 있고, 여기서 markdown-it에 등록한다. 바깥에서는 이 파일만 부른다.
import { renderFence, renderMathLabel } from './blocks.js';
import { MD } from './core.js';
import { renderEmbed } from './embeds.js';
import { alertRule, renderFootnoteAnchor, renderFootnoteOpen, renderFootnoteRef, taskRule } from './github.js';
import { numberRule } from './numbering.js';
import { refRule, renderXref } from './refs.js';

export { blockInfo, checkBlocks } from './blocks.js';
export { MD, parse, plainInline, plainTitle, render } from './core.js';
export { fileKind, linkTarget, urlsIn } from './files.js';
export { missingFootnotes } from './github.js';
export { resolveLinks } from './links.js';
export { slugger } from './numbering.js';

Object.assign(MD.renderer.rules, {
  fence: renderFence,
  math_block_label: renderMathLabel,
  footnote_ref: renderFootnoteRef,
  footnote_anchor: renderFootnoteAnchor,
  footnote_block_open: renderFootnoteOpen,
  embed: renderEmbed,
  xref: renderXref,
});

// core 규칙은 적은 차례대로 돈다.
MD.inline.ruler.before('link', 'xref', refRule);
MD.core.ruler.push('alert', alertRule);
MD.core.ruler.push('task', taskRule);
MD.core.ruler.push('number', numberRule);
