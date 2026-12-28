// 수식: GitHub과 같이 $...$(문장 안), $$...$$(따로 한 줄)를 받고, $$ … $$ (이름)으로 식에 이름을 붙인다.
// mdit-py-plugins의 dollarmath(MIT)를 옮긴 것이다. $5 같은 금액이 수식으로 읽히지 않게, 숫자에 붙은 $는 수식으로 보지 않는다.

const LABEL = /\$\$\s*\(([^()$\r\n]+)\)\s*$/;
const digit = c => c !== undefined && /\p{Nd}/u.test(c);

/** 앞에 \가 홀수 개 붙었는가. */
function escaped(src, pos) {
  let n = 0;
  while (src[pos - n - 1] === '\\') n++;
  return n % 2 === 1;
}

function inline(state, silent) {
  const { src, pos } = state;
  if (src[pos] !== '$' || digit(src[pos - 1]) || escaped(src, pos)) return false;
  const double = src[pos + 1] === '$', width = double ? 2 : 1;
  let end = pos + width;
  for (;; end++) {
    end = src.indexOf('$', end);
    if (end < 0) return false;
    if (!escaped(src, end) && (!double || src[end + 1] === '$')) break;
  }
  const text = src.slice(pos + width, end);
  if (!text || digit(src[end + width])) return false;
  if (!silent) {
    const token = state.push(double ? 'math_inline_double' : 'math_inline', 'math', 0);
    token.content = text;
    token.markup = '$'.repeat(width);
  }
  state.pos = end + width;
  return true;
}

function block(state, startLine, endLine, silent) {
  if (state.sCount[startLine] - state.blkIndent >= 4) return false;
  const start = state.bMarks[startLine] + state.tShift[startLine];
  if (!state.src.startsWith('$$', start) || start + 2 > state.eMarks[startLine]) return false;
  for (let line = startLine; line < endLine; line++) {
    const from = state.bMarks[line] + state.tShift[line];
    const text = state.src.slice(from, state.eMarks[line]);
    if (line === startLine && text.trim().length <= 3) continue;
    const label = text.trimEnd().endsWith('$$') ? null : text.match(LABEL);
    if (!label && !text.trimEnd().endsWith('$$')) continue;
    if (silent) return true;
    state.line = line + 1;
    const token = state.push(label ? 'math_block_label' : 'math_block', 'math', 0);
    token.block = true;
    token.content = state.src.slice(start + 2, from + (label ? label.index : text.trimEnd().length - 2));
    token.markup = '$$';
    token.map = [startLine, state.line];
    if (label) token.info = label[1].replace(/\s+/g, '-');
    return true;
  }
  return false;
}

export default function dollarmath(md) {
  md.inline.ruler.before('escape', 'math_inline', inline);
  md.block.ruler.before('fence', 'math_block', block);
  const tex = token => md.utils.escapeHtml(token.content.trim());
  md.renderer.rules.math_inline = (tokens, i) => `<span class="math inline">${tex(tokens[i])}</span>`;
  md.renderer.rules.math_inline_double = (tokens, i) => `<div class="math inline">${tex(tokens[i])}</div>`;
  md.renderer.rules.math_block = (tokens, i) => `<div class="math block">\n${tex(tokens[i])}\n</div>\n`;
}
