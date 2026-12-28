// 코드 블록과 수식 블록: Mermaid, math, geojson.
import { esc, Problem, squeeze, W } from '../shared/text.js';
import { checkGeojson } from './check.js';
import { captionLabel, lineOf, MD, parse, warnOf } from './core.js';
import { embedBox } from './embeds.js';
import { tr } from '../shared/i18n.js';

const plainFence = MD.renderer.rules.fence;
export const renderFence = (tokens, idx, options, env, self) => {
  const t = tokens[idx], label = t.meta?.label;
  const { kind, opts } = blockInfo(t.info);
  if (kind === 'math') return equation(t.content, opts.id, label);
  if (kind === 'mermaid') {
    // Mermaid(순서도, xychart 등): 원문을 pre.mermaid에 담고 브라우저에서 Mermaid가 그린다.
    const pre = `<pre class="mermaid">${esc(t.content)}</pre>`;
    return Object.keys(opts).length ? figure(pre, opts, label) : pre + '\n';
  }
  if (t.info.trim().toLowerCase() === 'geojson' && env.xref) {
    // GitHub과 같이 블록에 적은 GeoJSON을 지도로 그린다.
    try {
      checkGeojson(t.content);
      return embedBox(env, { kind: 'map', line: lineOf(t), text: t.content });
    } catch (e) {
      if (!(e instanceof Problem)) throw e;
      warnOf(env)(`${env.md}: ${lineOf(t)}행: geojson 블록: ${e.message}`);
    }
  }
  return plainFence(tokens, idx, options, env, self);
};

function equation(tex, name, label) {
  const math = `<div class="math block">\n${esc(tex)}</div>`;
  return label ? `<div class="eq" id="${esc(name)}">${math}<span class="eq-n">${label.replace(`${tr('ref.equation')} `, '')}</span></div>\n` : math + '\n';
}

export const renderMathLabel = (tokens, idx) => equation(tokens[idx].content, tokens[idx].info, tokens[idx].meta?.label);

// 머리글에 옵션(id=… caption="…")을 적을 수 있는 코드 블록
const BLOCK_OPTIONS = { mermaid: ['id', 'caption'], math: ['id'] };
// 코드를 실행하던 블록. 이제 실행하지 않는다.
const REMOVED = /^\s*(?:python\s+run|js\s+run|js\s+static)(?=\s|$)/i;

/** 셸처럼 따옴표를 읽어 낱말로 나눈다. 따옴표가 닫히지 않았으면 null. */
function shellWords(s) {
  const out = [];
  let word = null, open = '';
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (open) {
      if (c === open) open = '';
      else word += c === '\\' && open === '"' && /["\\]/.test(s[i + 1] ?? '') ? s[++i] : c;
    } else if (/\s/.test(c)) {
      if (word !== null) out.push(word);
      word = null;
    } else {
      word ??= '';
      if (c === '"' || c === "'") open = c;
      else if (c === '\\') {
        if (++i === s.length) return null;
        word += s[i];
      } else word += c;
    }
  }
  if (word !== null) out.push(word);
  return open ? null : out;
}

/** 코드 블록 머리글(mermaid id=… caption="…")을 {kind, opts, errors}로 읽는다. 해당하는 블록이 아니면 kind가 null이다. */
export function blockInfo(info) {
  const m = info.trim().match(/^(mermaid|math)(?:\s+(.*))?$/i);
  if (!m) return { kind: null, opts: {}, errors: [] };
  const kind = m[1].toLowerCase(), opts = {}, errors = [], list = shellWords(m[2] ?? '');
  if (!list) return { kind, opts, errors: ['따옴표가 닫히지 않았습니다'] };
  for (const word of list) {
    const [, key, value] = word.match(/^([^=]*)=([^]*)$/) ?? [];
    if (!BLOCK_OPTIONS[kind].includes(key)) errors.push(`모르는 옵션 ${word}`);
    else if (key in opts) errors.push(`${key}를 두 번 적었습니다`);
    else if (!value || key !== 'caption' && !new RegExp(`^[${W}-]+$`, 'u').test(value)) errors.push(`${key}의 값이 잘못되었습니다: '${value}'`);
    else opts[key] = value;
  }
  return { kind, opts, errors };
}

export function checkBlocks(md, source, warn) {
  for (const t of parse(source)) {
    if (t.type !== 'fence') continue;
    const { kind, errors } = blockInfo(t.info), old = t.info.match(REMOVED);
    for (const e of errors) warn(`${md}: ${lineOf(t)}행: ${kind} 블록: ${e}`, '예: ```mermaid id=fig-a caption="설명"');
    if (old) {
      warn(`${md}: ${lineOf(t)}행: ${squeeze(old[0])} 블록은 이제 실행하지 않습니다. 결과를 파일로 저장해 링크하세요`
        + '(그래프는 .vl.json, 조작하는 화면은 .html, 표는 .csv, 그림은 이미지)');
    }
  }
}

function figure(inner, { id, caption }, label) {
  const tag = caption ? 'figure' : 'div';
  return `<${tag} class="fig"${id ? ` id="${esc(id)}"` : ''}>${inner}${caption ? `<figcaption>${captionLabel(label)}${esc(caption)}</figcaption>` : ''}</${tag}>\n`;
}
